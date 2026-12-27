import { spawn as nodeSpawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildSpawnSpec, killProcessTree, resolveBinary } from './processUtils.js';
import { makeProvider, makeWindow } from './storage.js';

export const ID = 'antigravity';
export const LABEL = 'Antigravity';
export const TIMEOUT_MS = 15_000;
export const DURATION_MINUTES = Object.freeze({ '5h': 300, weekly: 10080 });

const TZ_SUFFIX_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Port of collector/providers/antigravity.py:_normalize(payload).
 */
export function normalizePayload(payload) {
    if (!isPlainObject(payload))
        throw new Error('expected a JSON object');

    if (payload.status !== 'SUCCESS')
        throw new Error(payload.response || `status ${payload.status}`);

    const groups = payload.command?.data?.groups;
    if (!Array.isArray(groups))
        throw new Error('expected a list of model groups');

    const windows = [];
    for (const group of groups) {
        if (!isPlainObject(group) || typeof group.name !== 'string' || !Array.isArray(group.buckets))
            throw new Error('invalid model group name or buckets');

        const { name, buckets } = group;
        for (const bucket of buckets) {
            if (!isPlainObject(bucket) || typeof bucket.id !== 'string' ||
                typeof bucket.name !== 'string' || typeof bucket.window !== 'string') {
                throw new Error('invalid quota bucket id, name or window');
            }

            const { id, name: label, window: period } = bucket;

            // Count-based and unavailable quotas have no remaining_fraction.
            let remaining = null;
            let used = null;
            if (Object.hasOwn(bucket, 'remaining_fraction')) {
                const fraction = bucket.remaining_fraction;
                if (typeof fraction !== 'number' || !Number.isFinite(fraction) || fraction < 0 || fraction > 1)
                    throw new Error(`invalid ${id}.remaining_fraction`);
                remaining = Math.round(fraction * 100 * 10000) / 10000;
                used = Math.round((100 - remaining) * 10000) / 10000;
            }

            let resetsAt = null;
            if (bucket.reset_time !== undefined && bucket.reset_time !== null) {
                if (typeof bucket.reset_time !== 'string')
                    throw new Error(`invalid ${id}.reset_time`);
                if (!TZ_SUFFIX_RE.test(bucket.reset_time.trim()))
                    throw new Error(`${id}.reset_time has no timezone`);
                const parsedMs = Date.parse(bucket.reset_time);
                if (!Number.isFinite(parsedMs))
                    throw new Error(`invalid ${id}.reset_time`);
                resetsAt = Math.trunc(parsedMs / 1000);
            }

            const duration = Object.hasOwn(DURATION_MINUTES, period) ? DURATION_MINUTES[period] : null;
            windows.push(makeWindow(id, `${name} · ${label}`, used, remaining, duration, resetsAt));
        }
    }

    return windows;
}

function runCommand(spec, { env, timeoutMs, spawnFn, platform }) {
    return new Promise((resolve, reject) => {
        let settled = false;
        let stdout = '';
        let stderr = '';
        let timedOut = false;

        const child = spawnFn(spec.command, spec.args, {
            ...spec.options,
            env,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        const timer = setTimeout(() => {
            timedOut = true;
            void killProcessTree(child, { platform, spawnFn });
        }, timeoutMs);
        timer.unref?.();

        const finish = (err, result) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            if (err)
                reject(err);
            else
                resolve(result);
        };

        child.stdout?.setEncoding('utf8');
        child.stdout?.on('data', chunk => {
            stdout += chunk;
        });

        child.stderr?.setEncoding('utf8');
        child.stderr?.on('data', chunk => {
            stderr += chunk;
        });

        child.on('error', err => {
            finish(err);
        });

        child.on('close', code => {
            if (timedOut) {
                const err = new Error(`timed out after ${Math.round(timeoutMs / 1000)}s`);
                err.code = 'ETIMEDOUT';
                finish(err);
                return;
            }
            finish(null, { code: code ?? 0, stdout, stderr });
        });
    });
}

function parseResetEpoch(rawResetTime) {
    if (typeof rawResetTime !== 'string')
        return null;
    const trimmed = rawResetTime.trim();
    if (!trimmed || !TZ_SUFFIX_RE.test(trimmed))
        return null;
    const parsedMs = Date.parse(trimmed);
    return Number.isFinite(parsedMs) ? Math.trunc(parsedMs / 1000) : null;
}

/**
 * Normalize quota_groups from local Antigravity Tools cache (~/.antigravity_tools/accounts/<id>.json).
 * Strictly reads ONLY non-secret quota display fields (quota_groups, subscription_tier, last_updated).
 */
export function normalizeAntigravityToolsQuota(quota) {
    if (!isPlainObject(quota) || !Array.isArray(quota.quota_groups) || !quota.quota_groups.length)
        return null;

    const windows = [];
    for (const group of quota.quota_groups) {
        if (!isPlainObject(group) || !Array.isArray(group.buckets))
            continue;
        const groupName = typeof group.display_name === 'string' && group.display_name.trim()
            ? group.display_name.trim()
            : 'Antigravity';
        const isGeminiGroup = /^gemini\b/i.test(groupName);
        const isClaudeGroup = /claude/i.test(groupName);

        // Sort 5h before weekly so 5h always renders first like Antigravity Tools
        const sortedBuckets = [...group.buckets].sort((a, b) => {
            const rank = w => (w === '5h' ? 0 : w === 'weekly' ? 1 : 2);
            return rank(a?.window) - rank(b?.window);
        });

        for (const bucket of sortedBuckets) {
            if (!isPlainObject(bucket))
                continue;
            const period = typeof bucket.window === 'string' ? bucket.window.trim().toLowerCase() : '';
            const id = typeof bucket.bucket_id === 'string' && bucket.bucket_id.trim()
                ? bucket.bucket_id.trim()
                : `${groupName}-${period || windows.length}`;

            let remaining = null;
            let used = null;
            if (typeof bucket.remaining_fraction === 'number' && Number.isFinite(bucket.remaining_fraction)) {
                const clamped = Math.max(0, Math.min(1, bucket.remaining_fraction));
                remaining = Math.round(clamped * 100 * 10000) / 10000;
                used = Math.round((100 - remaining) * 10000) / 10000;
            }

            const resetsAt = parseResetEpoch(bucket.reset_time);
            const duration = Object.hasOwn(DURATION_MINUTES, period) ? DURATION_MINUTES[period] : null;
            const periodLabel = period === '5h' ? '5H' : period === 'weekly' ? '周配额' : (bucket.display_name || period);
            const prefix = isGeminiGroup ? 'Gemini' : isClaudeGroup ? 'Claude' : groupName;

            windows.push(makeWindow(id, `${prefix} ${periodLabel}`, used, remaining, duration, resetsAt));
        }
    }

    if (!windows.length)
        return null;

    const planType = typeof quota.subscription_tier === 'string' && quota.subscription_tier.trim()
        ? quota.subscription_tier.trim()
        : null;
    const updatedAt = Number.isSafeInteger(quota.last_updated) && quota.last_updated > 0
        ? new Date(quota.last_updated * 1000).toISOString()
        : undefined;

    return { windows, planType, updatedAt };
}

/**
 * Fallback reader for Antigravity Tools local quota cache when `agy` CLI is absent.
 * Respects isolated test envs (requires USERPROFILE or HOME in env unless explicit toolsDir passed).
 */
export function readAntigravityToolsCache({ env = process.env, toolsDir = null } = {}) {
    const home = (typeof env?.USERPROFILE === 'string' && env.USERPROFILE.trim())
        || (typeof env?.HOME === 'string' && env.HOME.trim())
        || '';
    const baseDir = toolsDir || (home ? path.join(home, '.antigravity_tools') : '');
    if (!baseDir)
        return null;

    try {
        const indexPath = path.join(baseDir, 'accounts.json');
        if (!fs.existsSync(indexPath))
            return null;
        const indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
        const accountId = (typeof indexData?.current_account_id === 'string' && indexData.current_account_id.trim())
            || (Array.isArray(indexData?.accounts) && typeof indexData.accounts[0]?.id === 'string' ? indexData.accounts[0].id : '');
        if (!accountId || /[/\\]|\.\./.test(accountId))
            return null;

        const accountPath = path.join(baseDir, 'accounts', `${accountId}.json`);
        if (!fs.existsSync(accountPath))
            return null;
        const accountData = JSON.parse(fs.readFileSync(accountPath, 'utf8'));
        return normalizeAntigravityToolsQuota(accountData?.quota);
    } catch {
        return null;
    }
}

/**
 * Collect Antigravity quota via `agy usage --json`, falling back to local
 * Antigravity Tools quota cache (~/.antigravity_tools) if `agy` CLI is not installed.
 */
export async function collect(options = {}) {
    const env = options.env ?? process.env;
    const platform = options.platform ?? process.platform;
    const customPath = typeof options.customPath === 'string' && options.customPath.trim()
        ? options.customPath.trim()
        : null;
    const binary = customPath ?? options.binary ?? env.AGY_BIN ?? 'agy';
    const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
    const spawnFn = options.spawn ?? nodeSpawn;

    const notFoundMessage = binary === 'agy'
        ? 'agy CLI is not in PATH'
        : `agy CLI not found at AGY_BIN=${binary}`;

    try {
        let payload;
        if (typeof options.fetchPayload === 'function') {
            payload = await options.fetchPayload();
        } else {
            const resolved = resolveBinary(binary, { platform, env, customPath });
            if (!resolved) {
                const cached = readAntigravityToolsCache({ env, toolsDir: options.toolsDir ?? null });
                if (cached) {
                    return makeProvider(ID, LABEL, 'ok', null, {
                        planType: cached.planType,
                        windows: cached.windows,
                        ...(cached.updatedAt ? { updatedAt: cached.updatedAt } : {}),
                    });
                }
                return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
            }

            const spec = buildSpawnSpec(resolved, ['usage', '--json'], { platform, env });
            const { code, stdout, stderr } = await runCommand(spec, { env, timeoutMs, spawnFn, platform });
            if (code !== 0) {
                const detail = stderr.trim() || stdout.trim();
                throw new Error(`exit ${code}${detail ? `: ${detail}` : ''}`);
            }
            payload = JSON.parse(stdout);
        }

        const windows = normalizePayload(payload);
        return makeProvider(ID, LABEL, 'ok', null, { windows });
    } catch (error) {
        if (error && error.code === 'ENOENT') {
            const cached = readAntigravityToolsCache({ env, toolsDir: options.toolsDir ?? null });
            if (cached) {
                return makeProvider(ID, LABEL, 'ok', null, {
                    planType: cached.planType,
                    windows: cached.windows,
                    ...(cached.updatedAt ? { updatedAt: cached.updatedAt } : {}),
                });
            }
            return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
        }
        if (error && error.code === 'ETIMEDOUT')
            return makeProvider(ID, LABEL, 'error', `agy usage --json timed out after ${Math.round(timeoutMs / 1000)}s`);
        return makeProvider(ID, LABEL, 'error', `agy usage --json: ${error?.message ?? String(error)}`);
    }
}
