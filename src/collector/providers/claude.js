import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { resolveBinary } from '../processUtils.js';
import { makeProvider, makeWindow } from '../storage.js';

export const ID = 'claude';
export const LABEL = 'Claude Code';

const FIVE_HOUR_MINS = 300;
const WEEKLY_MINS = 10080;
const DEFAULT_DAILY_MSG_SOFT_CAP = 200;
const DEFAULT_WEEKLY_MSG_SOFT_CAP = 1000;

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clampPercent(value) {
    return Math.round(Math.min(100, Math.max(0, value)) * 100) / 100;
}

function resolveHomeDir(options, env, platform) {
    if (typeof options.homedir === 'string' && options.homedir.trim())
        return options.homedir.trim();
    if (platform === 'win32') {
        if (typeof env.USERPROFILE === 'string' && env.USERPROFILE.trim())
            return env.USERPROFILE.trim();
        return null;
    }
    if (typeof env.HOME === 'string' && env.HOME.trim())
        return env.HOME.trim();
    return null;
}

function defaultStatsFile(options, env, platform) {
    if (options.statsFile === null)
        return null;
    if (typeof options.statsFile === 'string' && options.statsFile.trim())
        return options.statsFile.trim();
    const home = resolveHomeDir(options, env, platform);
    if (!home)
        return null;
    return platform === 'win32'
        ? path.win32.join(home, '.claude', 'stats-cache.json')
        : path.posix.join(home, '.claude', 'stats-cache.json');
}

function parseExplicitWindow(raw, id, label, defaultDuration) {
    if (!isPlainObject(raw))
        return null;
    let used = null;
    let remaining = null;
    if (typeof raw.usedPercent === 'number' && Number.isFinite(raw.usedPercent)) {
        used = clampPercent(raw.usedPercent);
        remaining = clampPercent(100 - used);
    } else if (typeof raw.remainingPercent === 'number' && Number.isFinite(raw.remainingPercent)) {
        remaining = clampPercent(raw.remainingPercent);
        used = clampPercent(100 - remaining);
    } else {
        return null;
    }
    const duration = Number.isSafeInteger(raw.windowDurationMins) && raw.windowDurationMins > 0
        ? raw.windowDurationMins
        : defaultDuration;
    const resetsAt = Number.isSafeInteger(raw.resetsAt) && raw.resetsAt >= 0
        ? raw.resetsAt
        : null;
    return makeWindow(id, label, used, remaining, duration, resetsAt);
}

/**
 * Extract Schema v1 windows from Claude Code's ~/.claude/stats-cache.json when available.
 */
export function parseStatsCache(stats, nowSec = Math.floor(Date.now() / 1000)) {
    if (!isPlainObject(stats))
        return null;

    const windows = [];
    const planType = typeof stats.planType === 'string' && stats.planType.trim()
        ? stats.planType.trim()
        : typeof stats.subscriptionType === 'string' && stats.subscriptionType.trim()
            ? stats.subscriptionType.trim()
            : null;

    // 1. Direct quota windows if present in stats cache.
    const explicit5h = parseExplicitWindow(stats.fiveHour ?? stats.primary, 'five_hour', '5h Window', FIVE_HOUR_MINS);
    const explicitWeekly = parseExplicitWindow(stats.weekly ?? stats.secondary, 'weekly', 'Weekly', WEEKLY_MINS);
    if (explicit5h)
        windows.push(explicit5h);
    if (explicitWeekly)
        windows.push(explicitWeekly);
    if (windows.length > 0)
        return { planType, windows };

    // 2. Real Claude Code stats-cache.json format (`dailyActivity` / `dailyModelTokens`).
    if (Array.isArray(stats.dailyActivity) && stats.dailyActivity.length > 0) {
        const nowDate = new Date(nowSec * 1000);
        const todayStr = nowDate.toISOString().slice(0, 10);
        const sevenDaysAgoMs = Date.UTC(
            nowDate.getUTCFullYear(),
            nowDate.getUTCMonth(),
            nowDate.getUTCDate() - 6,
        );

        let todayMsgs = 0;
        let weekMsgs = 0;
        let hasValidRow = false;

        for (const row of stats.dailyActivity) {
            if (!isPlainObject(row) || typeof row.date !== 'string')
                continue;
            const parsedMs = Date.parse(`${row.date.slice(0, 10)}T00:00:00Z`);
            if (!Number.isFinite(parsedMs))
                continue;
            const msgs = Number.isFinite(row.messageCount) && row.messageCount >= 0
                ? row.messageCount
                : 0;
            hasValidRow = true;
            if (row.date.slice(0, 10) === todayStr)
                todayMsgs += msgs;
            if (parsedMs >= sevenDaysAgoMs && parsedMs <= nowSec * 1000 + 86400_000)
                weekMsgs += msgs;
        }

        if (hasValidRow) {
            const dailyCap = Number.isFinite(stats.dailyMessageLimit) && stats.dailyMessageLimit > 0
                ? stats.dailyMessageLimit
                : DEFAULT_DAILY_MSG_SOFT_CAP;
            const weeklyCap = Number.isFinite(stats.weeklyMessageLimit) && stats.weeklyMessageLimit > 0
                ? stats.weeklyMessageLimit
                : DEFAULT_WEEKLY_MSG_SOFT_CAP;

            const todayUsed = clampPercent((todayMsgs / dailyCap) * 100);
            const weekUsed = clampPercent((weekMsgs / weeklyCap) * 100);
            windows.push(
                makeWindow('five_hour', `Today · ${todayMsgs} msgs`, todayUsed, clampPercent(100 - todayUsed), FIVE_HOUR_MINS, null),
                makeWindow('weekly', `7d · ${weekMsgs} msgs`, weekUsed, clampPercent(100 - weekUsed), WEEKLY_MINS, null),
            );
            return { planType, windows };
        }
    }

    // 3. Fallback when dailyModelTokens exists without dailyActivity.
    if (Array.isArray(stats.dailyModelTokens) && stats.dailyModelTokens.length > 0) {
        const latest = stats.dailyModelTokens[stats.dailyModelTokens.length - 1];
        if (isPlainObject(latest) && isPlainObject(latest.tokensByModel)) {
            const totalTokens = Object.values(latest.tokensByModel)
                .filter(v => typeof v === 'number' && Number.isFinite(v) && v >= 0)
                .reduce((acc, v) => acc + v, 0);
            const label = totalTokens > 0
                ? `Recent · ${Math.round(totalTokens / 1000)}k tok`
                : 'CLI Ready';
            windows.push(makeWindow('five_hour', label, 0, 100, FIVE_HOUR_MINS, null));
            return { planType, windows };
        }
    }

    return null;
}

async function readStatsFile(filePath) {
    if (!filePath)
        return null;
    try {
        const raw = await fs.readFile(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return isPlainObject(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

/**
 * Collect Claude Code readiness and optional local stats-cache activity.
 */
export async function collect(options = {}) {
    const env = options.env ?? process.env;
    const platform = options.platform ?? process.platform;
    const customPath = typeof options.customPath === 'string' && options.customPath.trim()
        ? options.customPath.trim()
        : null;
    const binary = options.binary ?? env.CLAUDE_BIN ?? 'claude';
    const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);

    const notFoundMessage = customPath
        ? `claude CLI not found at ${customPath}`
        : binary === 'claude'
            ? 'claude CLI is not in PATH'
            : `claude CLI not found at CLAUDE_BIN=${binary}`;

    const resolved = resolveBinary(binary, {
        platform,
        env,
        customPath,
        includeFallbacks: options.includeFallbacks ?? true,
        fallbackDirs: options.fallbackDirs ?? null,
    });

    const statsPath = defaultStatsFile(options, env, platform);
    const statsData = await readStatsFile(statsPath);
    const parsedStats = parseStatsCache(statsData, nowSec);

    if (parsedStats && parsedStats.windows.length > 0) {
        return makeProvider(ID, LABEL, 'ok', null, {
            planType: parsedStats.planType ?? (resolved ? 'CLI' : 'Local Stats'),
            windows: parsedStats.windows,
        });
    }

    if (resolved) {
        return makeProvider(ID, LABEL, 'ok', null, {
            planType: 'CLI',
            windows: [makeWindow('cli_ready', 'CLI Ready', 0, 100, FIVE_HOUR_MINS, null)],
        });
    }

    return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
}
