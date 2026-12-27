import {
    ALL_PROVIDER_IDS,
    DEFAULT_LOW_QUOTA_THRESHOLD,
    PROVIDER_META,
} from './constants.js';
import { resolveLocale, t } from './i18n.js';
import { activeEvent } from './resetLines.js';

export const LABELS = Object.freeze(
    Object.fromEntries(ALL_PROVIDER_IDS.map(id => [id, PROVIDER_META[id].label])),
);
export const SUMMARY_LABELS = Object.freeze(
    Object.fromEntries(ALL_PROVIDER_IDS.map(id => [id, PROVIDER_META[id].shortLabel])),
);

export const FIVE_HOUR_MINUTES = 300;
export const WEEKLY_MINUTES = 10080;
export const LOW_QUOTA_THRESHOLD = DEFAULT_LOW_QUOTA_THRESHOLD;

const DAY = 86400;
const DEFAULT_PROVIDER_IDS = Object.freeze(['codex', 'antigravity']);

function isPercent(value) {
    return Number.isFinite(value) && value >= 0 && value <= 100;
}

export function unavailableProviders(
    providerIds = DEFAULT_PROVIDER_IDS,
    message = 'Waiting for quota data',
    status = 'unavailable',
) {
    const ids = providerIds?.length ? providerIds : DEFAULT_PROVIDER_IDS;
    return ids.map(id => ({
        id,
        label: LABELS[id] ?? id,
        status,
        error: message,
        planType: null,
        windows: [],
        updatedAt: null,
    }));
}

export function parseProviders(state, providerIds = DEFAULT_PROVIDER_IDS) {
    if (state?.schemaVersion !== 1 || typeof state.updatedAt !== 'string')
        throw new Error('Expected quota schema version 1 with updatedAt');

    const ids = providerIds?.length ? providerIds : DEFAULT_PROVIDER_IDS;
    return ids.map(id => {
        const raw = state.providers?.[id];
        if (raw?.id !== id || typeof raw.label !== 'string' ||
            !['ok', 'unavailable', 'error'].includes(raw.status) ||
            (raw.error !== null && typeof raw.error !== 'string') ||
            (raw.planType != null && typeof raw.planType !== 'string') ||
            typeof raw.updatedAt !== 'string' || !Array.isArray(raw.windows))
            throw new Error(`Invalid ${id} provider entry`);
        for (const window of raw.windows) {
            if (!window || typeof window.id !== 'string' || typeof window.label !== 'string' ||
                (window.usedPercent !== null && !isPercent(window.usedPercent)) ||
                (window.remainingPercent !== null && !isPercent(window.remainingPercent)) ||
                (window.windowDurationMins !== null && !Number.isFinite(window.windowDurationMins)) ||
                (window.resetsAt !== null && !Number.isFinite(window.resetsAt)))
                throw new Error(`Invalid ${id} quota window`);
        }
        const entry = { ...raw };
        const cards = entry.resetCards;
        if (cards !== undefined && (!Number.isSafeInteger(cards?.count) || cards.count < 0 ||
            !Array.isArray(cards.expirations) || cards.expirations.length > cards.count ||
            !cards.expirations.every(ts => Number.isSafeInteger(ts) && ts > 0 && ts <= 253402300799))) {
            console.warn('Ignoring invalid reset card data');
            delete entry.resetCards;
        }
        return entry;
    });
}

export function effectiveResets(raw, records = [], clicked = null, now = Date.now() / 1000, providerIds = null) {
    const result = {};
    const ids = providerIds?.length ? providerIds : Object.keys(raw ?? {});
    for (const id of ids) {
        const state = raw?.[id];
        if (!state)
            continue;
        const local = records.filter(r => r.provider === id);
        const matches = e => local.some(r => r.eventId === e.id ||
            r.posts.some(post => (e.posts ?? []).includes(post)));
        const events = (state.events ?? []).filter(e => !matches(e));
        const fresh = clicked ? [] : (state.new_events ?? []).filter(e => !matches(e));
        for (const r of local) {
            if (now >= r.confirmedAt + DAY)
                continue;
            const event = {
                id: r.eventId,
                posts: r.posts,
                url: r.url,
                author: r.author,
                at: r.confirmedAt,
                expires: r.confirmedAt + DAY,
                phase: 'just_reset_24h',
                stage: 'confirmed',
                manual: true,
            };
            events.unshift(event);
            if (r === clicked)
                fresh.push(event);
        }
        const current = activeEvent({ events }, now * 1000);
        result[id] = { ...state, state: current?.phase ?? 'normal', events, new_events: fresh };
    }
    return result;
}

export function percentText(value) {
    return value === null || value === undefined ? '—' : `${Math.round(value)}%`;
}

export function resetText(resetsAt, now = Date.now() / 1000, locale = null) {
    const useZh = locale !== null && locale !== undefined && resolveLocale(locale) === 'zh-CN';
    if (resetsAt === null || resetsAt === undefined)
        return useZh ? t('quota.resetTimeUnavailable', {}, 'zh-CN') : 'Reset time unavailable';
    const minutes = Math.ceil((resetsAt - now) / 60);
    if (minutes <= 0)
        return useZh ? t('quota.resetDue', {}, 'zh-CN') : 'Reset due';
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes / 60) % 24;
    const remMins = minutes % 60;

    if (useZh) {
        let countdownText;
        if (days)
            countdownText = `${days}天${hours ? `${hours}小时` : ''}`;
        else if (hours)
            countdownText = `${hours}小时${remMins ? `${remMins}分钟` : ''}`;
        else
            countdownText = `${minutes}分钟`;
        return t('quota.resetsIn', { countdown: countdownText }, 'zh-CN');
    }

    if (days)
        return `Resets in ${days}d ${hours}h`;
    if (hours)
        return `Resets in ${hours}h ${remMins}m`;
    return `Resets in ${minutes}m`;
}

function lowest(windows) {
    const values = windows.map(window => window.remainingPercent).filter(value => value !== null && value !== undefined);
    return values.length ? Math.min(...values) : null;
}

function geminiWindows(provider) {
    return (provider?.windows ?? []).filter(window => /^gemini\b/i.test(window.label));
}

function remainingForDuration(provider, duration) {
    if (!provider)
        return null;
    const windows = provider.id === 'antigravity' ? geminiWindows(provider) : (provider.windows ?? []);
    return lowest(windows.filter(window => window.windowDurationMins === duration));
}

export function fiveHourRemaining(provider) {
    if (!provider)
        return null;
    const direct = remainingForDuration(provider, FIVE_HOUR_MINUTES);
    if (direct !== null)
        return direct;
    // Companion providers (Claude, Cursor, Copilot) may expose session/monthly windows without 300m duration
    if (provider.id !== 'codex' && provider.id !== 'antigravity') {
        return lowest(provider.windows ?? []);
    }
    return null;
}

export function weeklyRemaining(provider) {
    if (!provider)
        return null;
    return remainingForDuration(provider, WEEKLY_MINUTES);
}

export function lowRemaining(provider) {
    const values = [fiveHourRemaining(provider), weeklyRemaining(provider)]
        .filter(value => value !== null);
    return values.length ? Math.min(...values) : null;
}

/**
 * Format an in-character speech line reporting a provider's live 5-hour and weekly quota.
 */
export function formatQuotaSpeech(provider, { locale = 'zh-CN', lowThreshold = LOW_QUOTA_THRESHOLD } = {}) {
    if (!provider)
        return null;
    const isEn = resolveLocale(locale) === 'en-US';
    const id = provider.id;
    const label = SUMMARY_LABELS[id] ?? provider.label ?? id;

    if (provider.status !== 'ok') {
        if (isEn) {
            return `${label} isn't signed in yet—click "Sign in" on my quota card to track your 5h & weekly limits!`;
        }
        return id === 'codex'
            ? '哼，还没登录 Codex 账号呢～点额度卡片里的「登录账号」，本龙就能帮你盯 5 小时和每周额度了🔥'
            : id === 'antigravity'
                ? '喵呜～还没登录 Gemini 账号呢！点额度卡片里的「登录账号」，猫猫就帮你盯着 5 小时和每周额度喵✨'
                : `还没登录 ${label} 账号哦～点额度卡片里的「登录账号」即可查看 5 小时和每周额度！`;
    }

    if (provider.webSession && (!Array.isArray(provider.windows) || provider.windows.length === 0)) {
        if (isEn) {
            return `${label} Web account is signed in ✨ Click me anytime to open ${label} or chat!`;
        }
        return id === 'antigravity'
            ? '喵呜～已经连上你的 Gemini 网页端账号啦✨ 随时可以点我直达 Gemini 或陪你写代码喵🐾'
            : `已连上你的 ${label} 网页端账号啦✨ 随时可以点我直达工作！`;
    }

    const fiveHour = fiveHourRemaining(provider);
    const weekly = weeklyRemaining(provider);
    const mood = petMood(provider, lowThreshold);

    const fiveText = fiveHour !== null ? `${Math.round(fiveHour)}%` : null;
    const weekText = weekly !== null ? `${Math.round(weekly)}%` : null;

    const windows = Array.isArray(provider.windows) ? provider.windows : [];
    const fiveWin = windows.find(w => w?.windowDurationMins === FIVE_HOUR_MINUTES && Number.isFinite(w?.resetsAt));
    const resetHint = fiveWin ? resetText(fiveWin.resetsAt, Date.now() / 1000, isEn ? 'en-US' : 'zh-CN') : '';

    if (isEn) {
        const parts = [];
        if (fiveText) parts.push(`5h ${fiveText}`);
        if (weekText) parts.push(`Weekly ${weekText}`);
        const stats = parts.length ? parts.join(' · ') : 'Active';
        const suffix = resetHint ? ` (${resetHint})` : '';
        if (mood === 'depleted') return `${label} quota depleted (${stats})${suffix}. Time for a quick break!`;
        if (mood === 'low') return `Heads up! ${label} quota is getting low: ${stats}${suffix}.`;
        return `${label} quota check: ${stats}${suffix} — ready to code!`;
    }

    const parts = [];
    if (fiveText) parts.push(`5小时还剩 ${fiveText}`);
    if (weekText) parts.push(`每周还剩 ${weekText}`);
    const stats = parts.length ? parts.join('，') : '已连接';
    const suffix = resetHint ? `（${resetHint}）` : '';

    if (mood === 'depleted') {
        return id === 'codex'
            ? `额度见底啦：${stats}${suffix}。趁重置前陪本龙歇一会儿吧💤`
            : id === 'antigravity'
                ? `喵呜，额度用完啦：${stats}${suffix}～等重置前一起打个盹吧💤`
                : `${label} 额度已耗尽（${stats}）${suffix}，休息一下等重置吧💤`;
    }
    if (mood === 'low') {
        return id === 'codex'
            ? `咳，省着点用——${stats}${suffix}，把额度留给最要紧的代码🔥`
            : id === 'antigravity'
                ? `喵呜提醒！${stats}${suffix}，咱们优先挑重要任务做喵✨`
                : `${label} 额度偏低：${stats}${suffix}，注意省着用哦！`;
    }
    if (id === 'codex') {
        return `哼，顺手报个额度——${stats}${suffix}🔥 精力充沛，有难题尽管丢过来！`;
    }
    if (id === 'antigravity') {
        return `喵呜～报告主人！Gemini ${stats}${suffix}✨ 今天可以放心使唤猫猫啦🐾`;
    }
    return `${label} 当前额度：${stats}${suffix}，随时待命！`;
}

export function quotaCardProvider(provider) {
    if (provider.id === 'codex') {
        return { ...provider, label: 'GPT' };
    }
    if (provider.id === 'antigravity') {
        return {
            ...provider,
            label: 'Gemini',
            windows: geminiWindows(provider),
            extraWindows: (provider.windows ?? []).filter(w => !/^gemini\b/i.test(w?.label ?? '')),
        };
    }
    return {
        ...provider,
        label: SUMMARY_LABELS[provider.id] ?? provider.label ?? provider.id,
    };
}

export function summary(providers) {
    if (!Array.isArray(providers) || !providers.length)
        return '';
    return providers
        .filter(Boolean)
        .map(provider => {
            const label = SUMMARY_LABELS[provider.id] ?? provider.label ?? provider.id;
            const fiveH = fiveHourRemaining(provider);
            if (fiveH === null && provider.webSession) {
                return `${label} Web`;
            }
            return `${label} ${percentText(fiveH)}`;
        })
        .join('  ·  ');
}

export function petMood(provider, lowThreshold = LOW_QUOTA_THRESHOLD) {
    if (!provider || provider.status !== 'ok')
        return 'error';
    if (provider.webSession && (!Array.isArray(provider.windows) || provider.windows.length === 0))
        return 'idle';
    const threshold = Number.isFinite(lowThreshold)
        ? Math.max(1, Math.min(99, lowThreshold))
        : LOW_QUOTA_THRESHOLD;
    const fiveHour = fiveHourRemaining(provider);
    const weekly = remainingForDuration(provider, WEEKLY_MINUTES);
    if (fiveHour === 0 || weekly === 0)
        return 'depleted';
    if ((fiveHour !== null && fiveHour < threshold) ||
        (weekly !== null && weekly < threshold))
        return 'low';
    return 'idle';
}

function makeMockWindow(id, label, windowDurationMins, remainingPercent) {
    const clamped = Math.max(0, Math.min(100, Math.round(remainingPercent)));
    return {
        id,
        label,
        usedPercent: 100 - clamped,
        remainingPercent: clamped,
        windowDurationMins,
        resetsAt: null,
    };
}

function makeMockProvider(id, fiveHour, weekly) {
    const meta = PROVIDER_META[id];
    const label = meta?.label ?? LABELS[id] ?? id;
    const updatedAt = new Date().toISOString();

    let windows;
    if (id === 'codex') {
        windows = [
            makeMockWindow('primary', 'Primary', FIVE_HOUR_MINUTES, fiveHour),
            makeMockWindow('secondary', 'Weekly', WEEKLY_MINUTES, weekly),
        ];
    } else if (id === 'antigravity') {
        windows = [
            makeMockWindow('g5h', 'Gemini 5h', FIVE_HOUR_MINUTES, fiveHour),
            makeMockWindow('gw', 'Gemini Weekly', WEEKLY_MINUTES, weekly),
        ];
    } else {
        const short = meta?.shortLabel ?? label;
        windows = [
            makeMockWindow(`${id}-5h`, `${short} 5h`, FIVE_HOUR_MINUTES, fiveHour),
            makeMockWindow(`${id}-weekly`, `${short} Weekly`, WEEKLY_MINUTES, weekly),
        ];
    }

    return {
        id,
        label,
        status: 'ok',
        error: null,
        planType: null,
        windows,
        updatedAt,
    };
}

function makeErrorProvider(id) {
    return {
        id,
        label: LABELS[id] ?? id,
        status: 'error',
        error: 'Mock quota error',
        planType: null,
        windows: [],
        updatedAt: new Date().toISOString(),
    };
}

/**
 * Build deterministic preview/mock provider snapshots for all 5 supported providers.
 * Accepts either a flavor object (`{ providers: [...] }`) or an array of provider IDs.
 */
export function buildPreviewProviders(flavorOrIds, preset, lowThreshold = LOW_QUOTA_THRESHOLD) {
    let ids;
    if (Array.isArray(flavorOrIds) && flavorOrIds.length > 0) {
        ids = flavorOrIds;
    } else if (Array.isArray(flavorOrIds?.providers) && flavorOrIds.providers.length > 0) {
        ids = flavorOrIds.providers;
    } else {
        ids = [...DEFAULT_PROVIDER_IDS];
    }

    if (preset === 'error') {
        return ids.map(id => makeErrorProvider(id));
    }

    const threshold = Number.isFinite(lowThreshold)
        ? Math.max(2, Math.min(99, lowThreshold))
        : LOW_QUOTA_THRESHOLD;
    const lowPrimary = Math.max(1, Math.min(15, Math.floor(threshold * 0.6)));
    const lowSecondary = Math.max(1, Math.min(18, Math.floor(threshold * 0.72)));

    const byPreset = {
        idle: {
            codex: [85, 80],
            antigravity: [82, 88],
            claude: [78, 84],
            cursor: [91, 86],
            copilot: [94, 90],
        },
        low: {
            codex: [lowPrimary, 60],
            antigravity: [lowSecondary, 65],
            claude: [lowPrimary, 55],
            cursor: [lowSecondary, 58],
            copilot: [lowPrimary, 62],
        },
        depleted: {
            codex: [0, 0],
            antigravity: [0, 0],
            claude: [0, 0],
            cursor: [0, 0],
            copilot: [0, 0],
        },
        'dragon-idle-cat-low': {
            codex: [85, 80],
            antigravity: [lowSecondary, 65],
            claude: [78, 84],
            cursor: [91, 86],
            copilot: [94, 90],
        },
        'dragon-low-cat-idle': {
            codex: [lowPrimary, 60],
            antigravity: [82, 88],
            claude: [78, 84],
            cursor: [91, 86],
            copilot: [94, 90],
        },
        'dragon-sleep-cat-idle': {
            codex: [0, 0],
            antigravity: [82, 88],
            claude: [78, 84],
            cursor: [91, 86],
            copilot: [94, 90],
        },
        'dragon-idle-cat-sleep': {
            codex: [85, 80],
            antigravity: [0, 0],
            claude: [78, 84],
            cursor: [91, 86],
            copilot: [94, 90],
        },
    };

    const spec = byPreset[preset];
    if (!spec) {
        return null;
    }

    return ids.map(id => {
        const [fiveHour, weekly] = spec[id] ?? [85, 80];
        return makeMockProvider(id, fiveHour, weekly);
    });
}

function downsampleSparkline(values, maxPoints = 16) {
    if (values.length <= maxPoints) {
        return values.map(v => Math.round(v * 10) / 10);
    }
    const result = [];
    const step = (values.length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i += 1) {
        const idx = Math.round(i * step);
        result.push(Math.round(values[idx] * 10) / 10);
    }
    return result;
}

/**
 * Compute rolling quota burn rate (%/hour), ETA to 0% (seconds), whether quota will
 * deplete before `resetsAt`, and a normalized sparkline array (up to 16 points).
 *
 * @param {Array<{ ts: number, remaining: number }>} samples
 * @param {number} [nowSec]
 * @param {number|null} [resetsAt]
 */
export function computeBurnRate(samples, nowSec = Date.now() / 1000, resetsAt = null) {
    const valid = Array.isArray(samples)
        ? samples
            .filter(s => s && Number.isFinite(s.ts) && Number.isFinite(s.remaining))
            .map(s => ({
                ts: s.ts > 1e11 ? s.ts / 1000 : s.ts,
                remaining: Math.max(0, Math.min(100, s.remaining)),
            }))
            .sort((a, b) => a.ts - b.ts)
        : [];

    const sparkline = downsampleSparkline(valid.map(s => s.remaining), 16);

    if (valid.length < 2) {
        return {
            ratePerHour: 0,
            etaSeconds: null,
            willDepleteBeforeReset: false,
            sparkline,
            sampleCount: valid.length,
            trend: 'stable',
        };
    }

    // Isolate the latest continuous consumption segment after any quota reset jump (+5% or more)
    let segmentStart = 0;
    for (let i = 1; i < valid.length; i += 1) {
        if (valid[i].remaining - valid[i - 1].remaining > 5) {
            segmentStart = i;
        }
    }
    const segment = valid.slice(segmentStart);

    if (segment.length < 2) {
        return {
            ratePerHour: 0,
            etaSeconds: null,
            willDepleteBeforeReset: false,
            sparkline,
            sampleCount: valid.length,
            trend: 'stable',
        };
    }

    const first = segment[0];
    const last = segment[segment.length - 1];
    const dtSec = last.ts - first.ts;

    if (dtSec < 1) {
        return {
            ratePerHour: 0,
            etaSeconds: null,
            willDepleteBeforeReset: false,
            sparkline,
            sampleCount: valid.length,
            trend: 'stable',
        };
    }

    const deltaUsed = first.remaining - last.remaining;
    const ratePerHour = deltaUsed > 0
        ? Math.round(((deltaUsed / dtSec) * 3600) * 100) / 100
        : 0;

    let etaSeconds = null;
    if (last.remaining <= 0) {
        etaSeconds = 0;
    } else if (ratePerHour > 0) {
        etaSeconds = Math.round((last.remaining / ratePerHour) * 3600);
    }

    const normalizedNow = nowSec > 1e11 ? nowSec / 1000 : nowSec;
    const normalizedReset = (resetsAt !== null && Number.isFinite(resetsAt))
        ? (resetsAt > 1e11 ? resetsAt / 1000 : resetsAt)
        : null;

    let willDepleteBeforeReset = false;
    if (normalizedReset !== null && etaSeconds !== null) {
        const secondsUntilReset = Math.max(0, normalizedReset - normalizedNow);
        willDepleteBeforeReset = etaSeconds < secondsUntilReset;
    }

    return {
        ratePerHour,
        etaSeconds,
        willDepleteBeforeReset,
        sparkline,
        sampleCount: valid.length,
        trend: ratePerHour > 0.5 ? 'burning' : 'stable',
    };
}
