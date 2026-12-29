import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { resolveFlavor } from '../shared/flavors.js';
import { collect as collectAntigravity, ID as ANTIGRAVITY_ID, LABEL as ANTIGRAVITY_LABEL } from './antigravity.js';
import { collect as collectCodex, ID as CODEX_ID, LABEL as CODEX_LABEL } from './codex.js';
import { collectResets, DAY } from './resets.js';
import { defaultDataDir, makeProvider, readJsonSafe, writeJsonAtomic, writeStateEnvelope } from './storage.js';

const PROVIDER_LABELS = Object.freeze({
    [CODEX_ID]: CODEX_LABEL,
    [ANTIGRAVITY_ID]: ANTIGRAVITY_LABEL,
});

const DEFAULT_COLLECTORS = Object.freeze({
    [CODEX_ID]: collectCodex,
    [ANTIGRAVITY_ID]: collectAntigravity,
});

export const DEFAULT_UI_STATE = Object.freeze({
    position: null,
    size: 104,
    autoSkit: true,
    quietSkit: false,
    wanderMode: true,
    visible: true,
    cardReminders: Object.freeze([]),
});

function createEmptyResetState() {
    return {
        state: 'normal',
        events: [],
        seen: [],
        new_events: [],
        initialized: false,
        source_status: { sources: [], errors: [] },
    };
}

function visibleResetEvents(state, nowMs) {
    const rows = [];
    for (const event of state?.events ?? []) {
        if (nowMs >= event.expires * 1000 || event.phase === 'normal')
            continue;
        if (event.manual || (event.phase === 'upcoming_7d' && nowMs < event.at * 1000)) {
            rows.push(event);
            continue;
        }
        // Older collector caches may still call a public signal just_reset_24h.
        if (nowMs >= event.at * 1000 && nowMs < (event.at + DAY) * 1000 &&
            ![event.id, ...(event.posts ?? [])].some(id => state.handled?.includes(id))) {
            rows.push({ ...event, phase: 'pending' });
        }
    }
    return rows;
}

function activeResetEvent(state, nowMs) {
    const rows = visibleResetEvents(state, nowMs);
    return rows.find(e => e.manual) ?? rows.find(e => e.phase === 'upcoming_7d');
}

/**
 * Merge public resets with local manual confirmations using the exact rules
 * from extension/ai-pet@local/quotaStore.js.
 */
export function computeEffectiveResets(raw, records, clicked, nowSec, providerIds) {
    const result = {};
    const ids = Array.isArray(providerIds) ? providerIds : Object.keys(raw ?? {});

    for (const id of ids) {
        const state = raw?.[id] ?? createEmptyResetState();
        const local = records.filter(r => r.provider === id);
        const handled = local.flatMap(r => Array.isArray(r.handledIds) ? r.handledIds : []);
        const events = [...(state.events ?? [])];
        const fresh = clicked ? [] : (state.new_events ?? []).filter(e => e.phase === 'upcoming_7d');

        const last = local.at(-1);
        if (last && nowSec < last.confirmedAt + DAY) {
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

        const current = activeResetEvent({ events, handled }, nowSec * 1000);
        result[id] = {
            ...state,
            handled,
            state: current?.phase ?? 'normal',
            events,
            new_events: fresh,
        };
    }

    return result;
}

function isValidProviderEntry(entry, id) {
    return Boolean(
        entry &&
        entry.id === id &&
        typeof entry.label === 'string' &&
        ['ok', 'unavailable', 'error'].includes(entry.status) &&
        (entry.error === null || typeof entry.error === 'string') &&
        (entry.planType === null || entry.planType === undefined || typeof entry.planType === 'string') &&
        typeof entry.updatedAt === 'string' &&
        Array.isArray(entry.windows),
    );
}

function isValidResetEntry(state) {
    return Boolean(
        state &&
        Array.isArray(state.events) &&
        Array.isArray(state.new_events) &&
        Array.isArray(state.source_status?.errors) &&
        Array.isArray(state.source_status?.sources),
    );
}

function normalizeManualRecord(record, allowedProviders) {
    if (!record || typeof record !== 'object')
        return null;
    if (!allowedProviders.includes(record.provider))
        return null;
    if (typeof record.eventId !== 'string' || !Number.isSafeInteger(record.confirmedAt))
        return null;
    const ids = record.handledIds ?? record.posts;
    if (!Array.isArray(ids) || !ids.every(post => typeof post === 'string'))
        return null;
    // Legacy confirmations were tied to a single source event.
    return {
        ...record,
        handledIds: record.handledIds ? [...record.handledIds] : [record.eventId, ...record.posts],
    };
}

function sanitizeUiState(base, patch) {
    const next = {
        position: base.position ? { x: base.position.x, y: base.position.y } : null,
        size: base.size,
        autoSkit: base.autoSkit,
        quietSkit: base.quietSkit,
        wanderMode: base.wanderMode,
        visible: base.visible,
        cardReminders: [...base.cardReminders],
    };

    if (!patch || typeof patch !== 'object')
        return next;

    if (Object.hasOwn(patch, 'position')) {
        if (patch.position === null) {
            next.position = null;
        } else if (patch.position && Number.isFinite(patch.position.x) && Number.isFinite(patch.position.y)) {
            next.position = { x: Math.round(patch.position.x), y: Math.round(patch.position.y) };
        }
    }
    if (Object.hasOwn(patch, 'size') && typeof patch.size === 'number' && Number.isFinite(patch.size))
        next.size = Math.min(192, Math.max(64, Math.round(patch.size)));
    if (Object.hasOwn(patch, 'autoSkit') && typeof patch.autoSkit === 'boolean')
        next.autoSkit = patch.autoSkit;
    if (Object.hasOwn(patch, 'quietSkit') && typeof patch.quietSkit === 'boolean')
        next.quietSkit = patch.quietSkit;
    if (Object.hasOwn(patch, 'wanderMode') && typeof patch.wanderMode === 'boolean')
        next.wanderMode = patch.wanderMode;
    if (Object.hasOwn(patch, 'visible') && typeof patch.visible === 'boolean')
        next.visible = patch.visible;
    if (Object.hasOwn(patch, 'cardReminders') && Array.isArray(patch.cardReminders)) {
        const seen = new Set();
        const reminders = [];
        for (const item of patch.cardReminders) {
            if (Number.isSafeInteger(item) && item > 0 && !seen.has(item)) {
                seen.add(item);
                reminders.push(item);
            }
        }
        next.cardReminders = reminders;
    }

    return next;
}

export class CollectorService extends EventEmitter {
    constructor({
        flavor,
        dataDir,
        pollIntervalMs = 60_000,
        resetIntervalMs = 300_000,
        collectors = null,
        resetCollector = null,
        now = null,
    } = {}) {
        super();
        this.flavor = resolveFlavor(flavor);
        this.dataDir = dataDir || defaultDataDir(this.flavor);
        this.pollIntervalMs = pollIntervalMs;
        this.resetIntervalMs = resetIntervalMs;

        this.quotaFile = path.join(this.dataDir, 'quota.json');
        this.resetsFile = path.join(this.dataDir, 'resets.json');
        this.manualResetsFile = path.join(this.dataDir, 'manual-resets.json');
        this.uiStateFile = path.join(this.dataDir, 'ui-state.json');

        this._collectors = collectors ?? DEFAULT_COLLECTORS;
        this._collectResets = resetCollector ?? collectResets;
        this._now = now ?? (() => Math.floor(Date.now() / 1000));

        this._quotaMap = {};
        this._rawResets = {};
        for (const id of this.flavor.providers) {
            this._quotaMap[id] = makeProvider(
                id,
                PROVIDER_LABELS[id] ?? id,
                'unavailable',
                'Waiting for quota data',
                { updatedAt: null },
            );
            this._rawResets[id] = createEmptyResetState();
        }

        this._manualRecords = [];
        this._effectiveResets = computeEffectiveResets(
            this._rawResets,
            this._manualRecords,
            null,
            this._now(),
            this.flavor.providers,
        );
        this._uiState = sanitizeUiState(DEFAULT_UI_STATE, null);

        this._running = false;
        this._quotaTimer = null;
        this._resetTimer = null;
        this._quotaInFlight = null;
        this._resetsInFlight = null;
    }

    async _loadPersistedState() {
        try {
            const savedUi = await readJsonSafe(this.uiStateFile);
            if (savedUi && typeof savedUi === 'object')
                this._uiState = sanitizeUiState(DEFAULT_UI_STATE, savedUi);
        } catch (error) {
            console.error('[collector] Failed to load ui-state.json:', error);
        }

        try {
            const savedManual = await readJsonSafe(this.manualResetsFile);
            if (Array.isArray(savedManual)) {
                this._manualRecords = savedManual
                    .map(r => normalizeManualRecord(r, this.flavor.providers))
                    .filter(Boolean);
            }
        } catch (error) {
            console.error('[collector] Failed to load manual-resets.json:', error);
        }

        try {
            const savedQuota = await readJsonSafe(this.quotaFile);
            if (savedQuota?.schemaVersion === 1 && savedQuota.providers && typeof savedQuota.providers === 'object') {
                for (const id of this.flavor.providers) {
                    const entry = savedQuota.providers[id];
                    if (isValidProviderEntry(entry, id))
                        this._quotaMap[id] = entry;
                }
            }
        } catch (error) {
            console.error('[collector] Failed to load quota.json:', error);
        }

        try {
            const savedResets = await readJsonSafe(this.resetsFile);
            if (savedResets?.schemaVersion === 1 && savedResets.providers && typeof savedResets.providers === 'object') {
                for (const id of this.flavor.providers) {
                    const entry = savedResets.providers[id];
                    if (isValidResetEntry(entry))
                        this._rawResets[id] = entry;
                }
            }
        } catch (error) {
            console.error('[collector] Failed to load resets.json:', error);
        }

        this._effectiveResets = computeEffectiveResets(
            this._rawResets,
            this._manualRecords,
            null,
            this._now(),
            this.flavor.providers,
        );
    }

    async start() {
        if (this._running)
            return;
        this._running = true;

        await this._loadPersistedState();

        if (!this._running)
            return;

        if (this.pollIntervalMs > 0) {
            this._quotaTimer = setInterval(() => {
                this.refreshNow().catch(error => {
                    console.error('[collector] Scheduled quota refresh failed:', error);
                });
            }, this.pollIntervalMs);
            this._quotaTimer.unref?.();
        }

        if (this.resetIntervalMs > 0) {
            this._resetTimer = setInterval(() => {
                this.refreshResets().catch(error => {
                    console.error('[collector] Scheduled reset refresh failed:', error);
                });
            }, this.resetIntervalMs);
            this._resetTimer.unref?.();
        }

        // Kick off initial live polls asynchronously without blocking app startup.
        this.refreshNow().catch(error => {
            console.error('[collector] Initial quota refresh failed:', error);
        });
        this.refreshResets().catch(error => {
            console.error('[collector] Initial reset refresh failed:', error);
        });
    }

    stop() {
        this._running = false;
        if (this._quotaTimer) {
            clearInterval(this._quotaTimer);
            this._quotaTimer = null;
        }
        if (this._resetTimer) {
            clearInterval(this._resetTimer);
            this._resetTimer = null;
        }
    }

    async refreshNow() {
        if (this._quotaInFlight)
            return this._quotaInFlight;

        const run = (async () => {
            const results = await Promise.all(
                this.flavor.providers.map(async id => {
                    const fn = this._collectors[id];
                    if (typeof fn !== 'function') {
                        return [id, makeProvider(id, PROVIDER_LABELS[id] ?? id, 'unavailable', `No collector for ${id}`)];
                    }
                    try {
                        const entry = await fn();
                        return [id, entry];
                    } catch (error) {
                        return [id, makeProvider(id, PROVIDER_LABELS[id] ?? id, 'error', error?.message ?? String(error))];
                    }
                }),
            );

            const nextMap = {};
            for (const [id, entry] of results)
                nextMap[id] = entry;
            this._quotaMap = nextMap;

            await writeStateEnvelope(this.quotaFile, this._quotaMap);
            const providers = this.getQuotaProviders();
            this.emit('quota', providers);
            return providers;
        })();

        this._quotaInFlight = run;
        try {
            return await run;
        } finally {
            if (this._quotaInFlight === run)
                this._quotaInFlight = null;
        }
    }

    async refreshResets() {
        if (this._resetsInFlight)
            return this._resetsInFlight;

        const run = (async () => {
            const nowSec = this._now();
            const updated = await this._collectResets(this.flavor.providers, this._rawResets, nowSec);
            const nextRaw = {};
            for (const id of this.flavor.providers)
                nextRaw[id] = updated?.[id] ?? createEmptyResetState();

            this._rawResets = nextRaw;
            await writeStateEnvelope(this.resetsFile, this._rawResets);

            this._effectiveResets = computeEffectiveResets(
                this._rawResets,
                this._manualRecords,
                null,
                nowSec,
                this.flavor.providers,
            );
            const providers = this.getResetProviders();
            this.emit('resets', { providers, announce: true });
            return providers;
        })();

        this._resetsInFlight = run;
        try {
            return await run;
        } finally {
            if (this._resetsInFlight === run)
                this._resetsInFlight = null;
        }
    }

    async confirmReset(providerId, undo = false) {
        if (!this.flavor.providers.includes(providerId))
            return this.getResetProviders();

        const nowSec = this._now();
        const records = this._manualRecords.filter(r => r.provider !== providerId);
        let record = null;
        if (!undo) {
            const state = this._effectiveResets[providerId] ?? { ...createEmptyResetState(), handled: [] };
            const signals = visibleResetEvents(state, nowSec * 1000).filter(e => e.phase === 'pending');
            const ids = signals.flatMap(e => [e.id, ...(e.posts ?? [])]);
            record = {
                provider: providerId,
                eventId: randomUUID(),
                confirmedAt: nowSec,
                handledIds: [...new Set([...(state.handled ?? []), ...ids])],
            };
            records.push(record);
        }

        await writeJsonAtomic(this.manualResetsFile, records);
        this._manualRecords = records;

        this._effectiveResets = computeEffectiveResets(
            this._rawResets,
            records,
            record,
            nowSec,
            this.flavor.providers,
        );
        const providers = this.getResetProviders();
        this.emit('resets', { providers, announce: !undo });
        return providers;
    }

    getQuotaProviders() {
        return this.flavor.providers.map(id => this._quotaMap[id]);
    }

    getResetProviders() {
        const result = {};
        for (const id of this.flavor.providers)
            result[id] = this._effectiveResets[id] ?? createEmptyResetState();
        return result;
    }

    getUiState() {
        return sanitizeUiState(this._uiState, null);
    }

    async saveUiState(patch) {
        this._uiState = sanitizeUiState(this._uiState, patch);
        await writeJsonAtomic(this.uiStateFile, this._uiState);
        return this.getUiState();
    }
}
