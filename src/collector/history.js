import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { FIVE_HOUR_MINUTES, fiveHourRemaining, WEEKLY_MINUTES } from '../shared/quotaLogic.js';

const DEFAULT_MAX_AGE_SEC = 7 * 86400;
const DEFAULT_MAX_LINES = 2000;
const DEFAULT_PRUNE_INTERVAL = 25;
const BURN_RATE_WINDOW_SEC = 3 * 3600;
const MAX_SPARKLINE_SAMPLES = 16;
const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function lowestRemainingForDuration(provider, durationMins) {
    if (!provider || !Array.isArray(provider.windows))
        return null;
    const windows = provider.id === 'antigravity'
        ? provider.windows.filter(w => /^gemini\b/i.test(w?.label ?? ''))
        : provider.windows;
    const values = windows
        .filter(w => w?.windowDurationMins === durationMins && Number.isFinite(w?.remainingPercent))
        .map(w => w.remainingPercent);
    return values.length > 0 ? Math.min(...values) : null;
}

function nearestResetForProvider(provider) {
    if (!provider || !Array.isArray(provider.windows))
        return null;
    const windows = provider.id === 'antigravity'
        ? provider.windows.filter(w => /^gemini\b/i.test(w?.label ?? ''))
        : provider.windows;

    const fiveHourResets = windows
        .filter(w => w?.windowDurationMins === FIVE_HOUR_MINUTES && Number.isSafeInteger(w?.resetsAt))
        .map(w => w.resetsAt);
    if (fiveHourResets.length > 0)
        return Math.min(...fiveHourResets);

    const anyResets = windows
        .filter(w => Number.isSafeInteger(w?.resetsAt))
        .map(w => w.resetsAt);
    return anyResets.length > 0 ? Math.min(...anyResets) : null;
}

export function summarizeProviderForHistory(provider) {
    if (!provider || typeof provider !== 'object') {
        return { status: 'unavailable', fiveHour: null, weekly: null, resetsAt: null };
    }
    const fiveHour = provider.status === 'ok' ? fiveHourRemaining(provider) : null;
    const weekly = provider.status === 'ok' ? lowestRemainingForDuration(provider, WEEKLY_MINUTES) : null;
    const resetsAt = provider.status === 'ok' ? nearestResetForProvider(provider) : null;
    return {
        status: typeof provider.status === 'string' ? provider.status : 'unavailable',
        fiveHour: Number.isFinite(fiveHour) ? Math.round(fiveHour * 100) / 100 : null,
        weekly: Number.isFinite(weekly) ? Math.round(weekly * 100) / 100 : null,
        resetsAt: Number.isSafeInteger(resetsAt) ? resetsAt : null,
    };
}

/**
 * Compute rolling linear burn rate (%/hour) over recent non-increasing samples
 * in the last 3 hours (requiring at least 2 points), plus up to 16 recent sparkline samples.
 */
export function computeBurnRateForProvider(
    entries,
    providerId,
    currentProvider = null,
    nowSec = Math.floor(Date.now() / 1000),
) {
    const validPoints = [];
    if (Array.isArray(entries)) {
        for (const entry of entries) {
            if (!entry || !Number.isFinite(entry.ts))
                continue;
            const p = entry.providers?.[providerId];
            if (!p || p.status !== 'ok' || !Number.isFinite(p.fiveHour))
                continue;
            validPoints.push({
                ts: Math.trunc(entry.ts),
                remaining: p.fiveHour,
                resetsAt: Number.isSafeInteger(p.resetsAt) ? p.resetsAt : null,
            });
        }
    }

    validPoints.sort((a, b) => a.ts - b.ts);

    const samples = validPoints
        .slice(-MAX_SPARKLINE_SAMPLES)
        .map(pt => ({ ts: pt.ts, remaining: pt.remaining }));

    const cutoff = nowSec - BURN_RATE_WINDOW_SEC;
    const windowPoints = validPoints.filter(pt => pt.ts >= cutoff && pt.ts <= nowSec + 60);

    // Keep only the trailing non-increasing segment so quota resets do not skew burn rate.
    const segment = [];
    for (const pt of windowPoints) {
        if (segment.length > 0 && pt.remaining > segment[segment.length - 1].remaining + 0.5) {
            segment.length = 0;
        }
        segment.push(pt);
    }

    if (segment.length < 2) {
        return {
            ratePerHour: null,
            etaSeconds: null,
            willDepleteBeforeReset: false,
            samples,
        };
    }

    const t0 = segment[0].ts;
    const tLast = segment[segment.length - 1].ts;
    if (tLast <= t0) {
        return {
            ratePerHour: null,
            etaSeconds: null,
            willDepleteBeforeReset: false,
            samples,
        };
    }

    // Ordinary least squares linear regression of remaining (%) vs elapsed hours.
    const n = segment.length;
    let sumX = 0;
    let sumY = 0;
    for (const pt of segment) {
        sumX += (pt.ts - t0) / 3600;
        sumY += pt.remaining;
    }
    const meanX = sumX / n;
    const meanY = sumY / n;

    let num = 0;
    let den = 0;
    for (const pt of segment) {
        const dx = ((pt.ts - t0) / 3600) - meanX;
        const dy = pt.remaining - meanY;
        num += dx * dy;
        den += dx * dx;
    }

    const slope = den > 0 ? (num / den) : 0;
    const ratePerHour = slope < 0 ? Math.round((-slope) * 100) / 100 : 0;

    const currentFromProvider = currentProvider?.status === 'ok'
        ? fiveHourRemaining(currentProvider)
        : null;
    const currentRemaining = Number.isFinite(currentFromProvider)
        ? currentFromProvider
        : segment[segment.length - 1].remaining;

    const etaSeconds = ratePerHour > 0 && Number.isFinite(currentRemaining)
        ? Math.max(0, Math.round((currentRemaining / ratePerHour) * 3600))
        : null;

    const resetsAt = nearestResetForProvider(currentProvider)
        ?? segment[segment.length - 1].resetsAt
        ?? null;

    const willDepleteBeforeReset = Boolean(
        etaSeconds !== null &&
        resetsAt !== null &&
        (nowSec + etaSeconds) < resetsAt,
    );

    return {
        ratePerHour,
        etaSeconds,
        willDepleteBeforeReset,
        samples,
    };
}

async function writeTextAtomic(filePath, content) {
    const dir = path.dirname(filePath);
    const base = path.basename(filePath);
    await fs.mkdir(dir, { recursive: true });
    const token = crypto.randomBytes(6).toString('hex');
    const tempPath = path.join(dir, `.${base}.${process.pid}.${token}.tmp`);

    try {
        await fs.writeFile(tempPath, content, { encoding: 'utf8', mode: 0o600 });
        const delays = [15, 30, 60, 100];
        let attempt = 0;
        while (true) {
            try {
                await fs.rename(tempPath, filePath);
                return;
            } catch (error) {
                if (error && RETRYABLE_RENAME_CODES.has(error.code) && attempt < delays.length) {
                    await sleep(delays[attempt]);
                    attempt += 1;
                    continue;
                }
                throw error;
            }
        }
    } catch (error) {
        await fs.unlink(tempPath).catch(() => {});
        throw error;
    }
}

export class HistoryStore {
    constructor(
        dataDir,
        {
            maxAgeSec = DEFAULT_MAX_AGE_SEC,
            maxLines = DEFAULT_MAX_LINES,
            pruneInterval = DEFAULT_PRUNE_INTERVAL,
        } = {},
    ) {
        this.dataDir = dataDir;
        this.filePath = path.join(dataDir, 'history.jsonl');
        this.maxAgeSec = maxAgeSec;
        this.maxLines = maxLines;
        this.pruneInterval = Math.max(1, pruneInterval);
        this._appendsSincePrune = 0;
        this._cache = null;
    }

    async readEntries({ nowSec = Math.floor(Date.now() / 1000), forceReload = false } = {}) {
        if (this._cache && !forceReload) {
            const cutoff = nowSec - this.maxAgeSec;
            return this._cache.filter(entry => entry.ts >= cutoff);
        }

        let raw;
        try {
            raw = await fs.readFile(this.filePath, 'utf8');
        } catch (error) {
            if (error && error.code === 'ENOENT') {
                this._cache = [];
                return [];
            }
            throw error;
        }

        const parsed = [];
        for (const line of raw.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed)
                continue;
            try {
                const obj = JSON.parse(trimmed);
                if (obj && Number.isFinite(obj.ts) && obj.providers && typeof obj.providers === 'object') {
                    parsed.push(obj);
                }
            } catch {
                // Skip malformed JSONL line gracefully.
            }
        }

        this._cache = parsed.slice(-this.maxLines);
        const cutoff = nowSec - this.maxAgeSec;
        return this._cache.filter(entry => entry.ts >= cutoff);
    }

    async appendEntry(entry, nowSec = Math.floor(Date.now() / 1000)) {
        if (!entry || !Number.isFinite(entry.ts) || !entry.providers || typeof entry.providers !== 'object')
            return null;

        await fs.mkdir(this.dataDir, { recursive: true });
        await fs.appendFile(this.filePath, JSON.stringify(entry) + '\n', { encoding: 'utf8', mode: 0o600 });

        if (!this._cache) {
            await this.readEntries({ nowSec, forceReload: true });
        } else {
            this._cache.push(entry);
            if (this._cache.length > this.maxLines * 2) {
                this._cache = this._cache.slice(-this.maxLines);
            }
        }

        this._appendsSincePrune += 1;
        if (this._appendsSincePrune >= this.pruneInterval) {
            this._appendsSincePrune = 0;
            await this.prune(nowSec);
        }

        return entry;
    }

    async appendSnapshot(providersMapOrArray, nowSec = Math.floor(Date.now() / 1000)) {
        const providers = {};
        if (Array.isArray(providersMapOrArray)) {
            for (const p of providersMapOrArray) {
                if (p && typeof p.id === 'string') {
                    providers[p.id] = summarizeProviderForHistory(p);
                }
            }
        } else if (providersMapOrArray && typeof providersMapOrArray === 'object') {
            for (const [id, p] of Object.entries(providersMapOrArray)) {
                providers[id] = summarizeProviderForHistory(p);
            }
        }

        return this.appendEntry({ ts: Math.trunc(nowSec), providers }, nowSec);
    }

    async prune(nowSec = Math.floor(Date.now() / 1000)) {
        const all = await this.readEntries({ nowSec, forceReload: true });
        const cutoff = nowSec - this.maxAgeSec;
        const kept = all
            .filter(entry => entry.ts >= cutoff)
            .slice(-this.maxLines);

        this._cache = kept;
        const body = kept.map(entry => JSON.stringify(entry)).join('\n') + (kept.length > 0 ? '\n' : '');
        await writeTextAtomic(this.filePath, body);
        return kept.length;
    }
}
