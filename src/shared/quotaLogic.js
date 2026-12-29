import {activeEvent, visibleEvents} from './resetLines.js';

export const LABELS = {codex: 'Codex', antigravity: 'Antigravity'};
export const FIVE_HOUR_MINUTES = 300;
export const WEEKLY_MINUTES = 10080;
export const LOW_QUOTA_THRESHOLD = 25;

const DAY = 86400;
const ALL_PROVIDER_IDS = Object.keys(LABELS);
const SUMMARY_LABELS = {codex: 'GPT', antigravity: 'Gemini'};

function isPercent(value) {
    return Number.isFinite(value) && value >= 0 && value <= 100;
}

export function unavailableProviders(
    providerIds = ALL_PROVIDER_IDS,
    message = 'Waiting for quota data',
    status = 'unavailable',
) {
    const ids = providerIds?.length ? providerIds : ALL_PROVIDER_IDS;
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

export function parseProviders(state, providerIds = ALL_PROVIDER_IDS) {
    if (state?.schemaVersion !== 1 || typeof state.updatedAt !== 'string')
        throw new Error('Expected quota schema version 1 with updatedAt');

    const ids = providerIds?.length ? providerIds : ALL_PROVIDER_IDS;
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
        const entry = {...raw};
        const cards = entry.resetCards;
        if (cards !== undefined && (!Number.isSafeInteger(cards?.count) || cards.count < 0 ||
            !Array.isArray(cards.expirations) || cards.expirations.length > cards.count ||
            !cards.expirations.every(t => Number.isSafeInteger(t) && t > 0 && t <= 253402300799))) {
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
        const handled = local.flatMap(r => r.handledIds ?? [r.eventId, ...(r.posts ?? [])]);
        const events = [...(state.events ?? [])];
        const fresh = clicked ? [] : (state.new_events ?? []).filter(e => e.phase === 'upcoming_7d');
        const last = local.at(-1);
        if (last && now < last.confirmedAt + DAY) {
            const event = {
                id: last.eventId,
                at: last.confirmedAt,
                expires: last.confirmedAt + DAY,
                phase: 'just_reset_24h',
                manual: true,
            };
            events.unshift(event);
            if (last === clicked)
                fresh.push(event);
        }
        const current = activeEvent({events, handled}, now * 1000);
        result[id] = {...state, handled, state: current?.phase ?? 'normal', events, new_events: fresh};
    }
    return result;
}

export function percentText(value) {
    return value === null || value === undefined ? '—' : `${Math.round(value)}%`;
}

export function resetText(resetsAt, now = Date.now() / 1000) {
    if (resetsAt === null || resetsAt === undefined)
        return 'Reset time unavailable';
    const minutes = Math.ceil((resetsAt - now) / 60);
    if (minutes <= 0)
        return 'Reset due';
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes / 60) % 24;
    if (days)
        return `Resets in ${days}d ${hours}h`;
    if (hours)
        return `Resets in ${hours}h ${minutes % 60}m`;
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
    return remainingForDuration(provider, FIVE_HOUR_MINUTES);
}

export function lowRemaining(provider) {
    const values = [fiveHourRemaining(provider), remainingForDuration(provider, WEEKLY_MINUTES)]
        .filter(value => value !== null);
    return values.length ? Math.min(...values) : null;
}

export function quotaCardProvider(provider) {
    return provider.id === 'codex'
        ? {...provider, label: 'GPT'}
        : {...provider, label: 'Gemini', windows: geminiWindows(provider)};
}

export function resetDots(state, now = Date.now()) {
    const rows = visibleEvents(state, now);
    return {
        red: rows.some(e => e.phase === 'pending'),
        yellow: rows.some(e => e.phase === 'upcoming_7d'),
    };
}

function summaryDots(state, now) {
    if (!state)
        return '';
    const {red, yellow} = resetDots(state, now);
    return `${red ? ' 🔴' : ''}${yellow ? ' 🟡' : ''}`;
}

export function summary(providers, announcements = null, now = Date.now()) {
    if (!Array.isArray(providers) || !providers.length)
        return '';
    return providers
        .filter(Boolean)
        .map(provider => {
            const label = SUMMARY_LABELS[provider.id] ?? provider.label ?? provider.id;
            const dots = announcements ? summaryDots(announcements[provider.id], now) : '';
            return `${label} ${percentText(fiveHourRemaining(provider))}${dots}`;
        })
        .join('  ·  ');
}

export function petMood(provider) {
    if (!provider || provider.status !== 'ok')
        return 'error';
    const fiveHour = fiveHourRemaining(provider);
    const weekly = remainingForDuration(provider, WEEKLY_MINUTES);
    if (fiveHour === 0 || weekly === 0)
        return 'depleted';
    if ((fiveHour !== null && fiveHour < LOW_QUOTA_THRESHOLD) ||
        (weekly !== null && weekly < LOW_QUOTA_THRESHOLD))
        return 'low';
    return 'idle';
}
