import { EventEmitter } from 'node:events';
import path from 'node:path';
import { resolveFlavor } from '../shared/flavors.js';
import { effectiveResets } from '../shared/quotaLogic.js';
import { activeEvent, visibleEvents } from '../shared/resetLines.js';
import { AgentActivityWatcher, DEFAULT_HOOK_PORT } from './activityWatcher.js';
import { DiagnosticLog } from './diagnostics.js';
import { computeBurnRateForProvider, HistoryStore } from './history.js';
import { detectAllClis } from './processUtils.js';
import { createDefaultRegistry } from './registry.js';
import { collectResets, DAY } from './resets.js';
import { defaultDataDir, makeProvider, readJsonSafe, writeJsonAtomic, writeStateEnvelope } from './storage.js';

const ALLOWED_LOCALES = new Set(['auto', 'zh-CN', 'en-US']);
const ALLOWED_ACTIVITY_ZONES = new Set(['bottom-bar', 'bottom-right', 'bottom-left', 'bottom-half', 'full']);
const MIN_POLL_INTERVAL_MS = 15_000;
const MAX_POLL_INTERVAL_MS = 300_000;
const MIN_LOW_QUOTA_THRESHOLD = 5;
const MAX_LOW_QUOTA_THRESHOLD = 50;
const MIN_HOOK_PORT = 1024;
const MAX_HOOK_PORT = 65535;

export const DEFAULT_UI_STATE = Object.freeze({
    position: null,
    positions: Object.freeze({}),
    size: 104,
    autoSkit: true,
    quietSkit: false,
    wanderMode: true,
    visible: true,
    cardReminders: Object.freeze([]),
    locale: 'auto',
    timeZone: 'auto',
    pollIntervalMs: 60_000,
    lowQuotaThreshold: 25,
    enabledProviders: null,
    cliPaths: Object.freeze({}),
    skinId: 'classic',
    skinByPet: Object.freeze({}),
    activityZone: 'bottom-bar',
    displayMode: 'primary',
    autoHideFullscreen: false,
    stealFocus: false,
    notificationsEnabled: true,
    activityWatcherEnabled: true,
    hookPort: DEFAULT_HOOK_PORT,
    sfxEnabled: true,
    ttsEnabled: false,
    soundVolume: 0.55,
    ambientVolume: 0.35,
    hourlyChimeEnabled: false,
    stretchNudgeEnabled: false,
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

/**
 * Merge public resets with local manual confirmations using shared quotaLogic.effectiveResets.
 */
export function computeEffectiveResets(raw, records = [], clicked = null, nowSec = Math.floor(Date.now() / 1000), providerIds = null) {
    const ids = Array.isArray(providerIds) ? providerIds : Object.keys(raw ?? {});
    const seededRaw = {};
    for (const id of ids) {
        seededRaw[id] = raw?.[id] ?? createEmptyResetState();
    }
    const merged = effectiveResets(seededRaw, records, clicked, nowSec, ids);
    for (const id of ids) {
        if (!merged[id]) {
            const state = seededRaw[id];
            const current = activeEvent(state, nowSec * 1000);
            merged[id] = {
                ...state,
                state: current?.phase ?? 'normal',
            };
        }
    }
    return merged;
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

function isValidManualRecord(record, allowedProviders) {
    return Boolean(
        record &&
        allowedProviders.includes(record.provider) &&
        typeof record.eventId === 'string' &&
        Number.isSafeInteger(record.confirmedAt) &&
        typeof record.url === 'string' &&
        Array.isArray(record.posts),
    );
}

function cloneCliPaths(raw) {
    const out = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const [k, v] of Object.entries(raw)) {
            if (typeof k === 'string' && k.trim() && typeof v === 'string' && v.trim()) {
                out[k.trim()] = v.trim();
            }
        }
    }
    return out;
}

function arraysEqual(a, b) {
    if (a === b)
        return true;
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
        return false;
    for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i])
            return false;
    }
    return true;
}

function objectsEqual(a, b) {
    const keysA = Object.keys(a ?? {});
    const keysB = Object.keys(b ?? {});
    if (keysA.length !== keysB.length)
        return false;
    for (const k of keysA) {
        if (a[k] !== b[k])
            return false;
    }
    return true;
}

export function sanitizeUiState(base, patch, validProviderIds = null) {
    const validIdSet = Array.isArray(validProviderIds) && validProviderIds.length > 0
        ? new Set(validProviderIds)
        : null;

    const clonePositions = raw => {
        const out = {};
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            return out;
        for (const [k, v] of Object.entries(raw)) {
            if (typeof k === 'string' && v && Number.isFinite(v.x) && Number.isFinite(v.y)) {
                out[k] = { x: Math.round(v.x), y: Math.round(v.y) };
            }
        }
        return out;
    };

    const next = {
        position: base.position ? { x: base.position.x, y: base.position.y } : null,
        positions: clonePositions(base.positions),
        size: base.size,
        autoSkit: base.autoSkit,
        quietSkit: base.quietSkit,
        wanderMode: base.wanderMode,
        visible: base.visible,
        cardReminders: [...base.cardReminders],
        locale: base.locale ?? DEFAULT_UI_STATE.locale,
        timeZone: base.timeZone ?? DEFAULT_UI_STATE.timeZone,
        pollIntervalMs: base.pollIntervalMs ?? DEFAULT_UI_STATE.pollIntervalMs,
        lowQuotaThreshold: base.lowQuotaThreshold ?? DEFAULT_UI_STATE.lowQuotaThreshold,
        enabledProviders: Array.isArray(base.enabledProviders) ? [...base.enabledProviders] : null,
        cliPaths: cloneCliPaths(base.cliPaths),
        skinId: base.skinId ?? DEFAULT_UI_STATE.skinId,
        skinByPet: cloneCliPaths(base.skinByPet),
        activityZone: ALLOWED_ACTIVITY_ZONES.has(base.activityZone)
            ? base.activityZone
            : DEFAULT_UI_STATE.activityZone,
        displayMode: base.displayMode ?? DEFAULT_UI_STATE.displayMode,
        autoHideFullscreen: typeof base.autoHideFullscreen === 'boolean'
            ? base.autoHideFullscreen
            : DEFAULT_UI_STATE.autoHideFullscreen,
        stealFocus: typeof base.stealFocus === 'boolean'
            ? base.stealFocus
            : DEFAULT_UI_STATE.stealFocus,
        notificationsEnabled: typeof base.notificationsEnabled === 'boolean'
            ? base.notificationsEnabled
            : DEFAULT_UI_STATE.notificationsEnabled,
        activityWatcherEnabled: typeof base.activityWatcherEnabled === 'boolean'
            ? base.activityWatcherEnabled
            : DEFAULT_UI_STATE.activityWatcherEnabled,
        hookPort: base.hookPort ?? DEFAULT_UI_STATE.hookPort,
        sfxEnabled: typeof base.sfxEnabled === 'boolean'
            ? base.sfxEnabled
            : DEFAULT_UI_STATE.sfxEnabled,
        ttsEnabled: typeof base.ttsEnabled === 'boolean'
            ? base.ttsEnabled
            : DEFAULT_UI_STATE.ttsEnabled,
        soundVolume: typeof base.soundVolume === 'number' && Number.isFinite(base.soundVolume)
            ? Math.min(1, Math.max(0, base.soundVolume))
            : DEFAULT_UI_STATE.soundVolume,
        ambientVolume: typeof base.ambientVolume === 'number' && Number.isFinite(base.ambientVolume)
            ? Math.min(1, Math.max(0, base.ambientVolume))
            : DEFAULT_UI_STATE.ambientVolume,
        hourlyChimeEnabled: typeof base.hourlyChimeEnabled === 'boolean'
            ? base.hourlyChimeEnabled
            : DEFAULT_UI_STATE.hourlyChimeEnabled,
        stretchNudgeEnabled: typeof base.stretchNudgeEnabled === 'boolean'
            ? base.stretchNudgeEnabled
            : DEFAULT_UI_STATE.stretchNudgeEnabled,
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
    if (Object.hasOwn(patch, 'positions') && patch.positions && typeof patch.positions === 'object' && !Array.isArray(patch.positions)) {
        next.positions = clonePositions({ ...next.positions, ...patch.positions });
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

    if (Object.hasOwn(patch, 'locale') && typeof patch.locale === 'string' && ALLOWED_LOCALES.has(patch.locale))
        next.locale = patch.locale;
    if (Object.hasOwn(patch, 'timeZone') && typeof patch.timeZone === 'string' && patch.timeZone.trim())
        next.timeZone = patch.timeZone.trim().slice(0, 80);
    if (Object.hasOwn(patch, 'pollIntervalMs') && typeof patch.pollIntervalMs === 'number' && Number.isFinite(patch.pollIntervalMs))
        next.pollIntervalMs = Math.min(MAX_POLL_INTERVAL_MS, Math.max(MIN_POLL_INTERVAL_MS, Math.round(patch.pollIntervalMs)));
    if (Object.hasOwn(patch, 'lowQuotaThreshold') && typeof patch.lowQuotaThreshold === 'number' && Number.isFinite(patch.lowQuotaThreshold))
        next.lowQuotaThreshold = Math.min(MAX_LOW_QUOTA_THRESHOLD, Math.max(MIN_LOW_QUOTA_THRESHOLD, Math.round(patch.lowQuotaThreshold)));

    if (Object.hasOwn(patch, 'enabledProviders')) {
        if (patch.enabledProviders === null) {
            next.enabledProviders = null;
        } else if (Array.isArray(patch.enabledProviders)) {
            const seen = new Set();
            const filtered = [];
            for (const item of patch.enabledProviders) {
                if (typeof item !== 'string')
                    continue;
                const id = item.trim();
                if (!id || seen.has(id))
                    continue;
                if (validIdSet && !validIdSet.has(id))
                    continue;
                seen.add(id);
                filtered.push(id);
            }
            if (filtered.length > 0)
                next.enabledProviders = filtered;
        }
    }

    if (Object.hasOwn(patch, 'cliPaths') && patch.cliPaths && typeof patch.cliPaths === 'object' && !Array.isArray(patch.cliPaths)) {
        const mergedPaths = { ...next.cliPaths };
        for (const [k, v] of Object.entries(patch.cliPaths)) {
            if (typeof k !== 'string' || !k.trim())
                continue;
            const key = k.trim();
            if (v === null || v === '' || (typeof v === 'string' && !v.trim())) {
                delete mergedPaths[key];
            } else if (typeof v === 'string') {
                mergedPaths[key] = v.trim();
            }
        }
        next.cliPaths = mergedPaths;
    }

    if (Object.hasOwn(patch, 'skinId') && typeof patch.skinId === 'string' && patch.skinId.trim())
        next.skinId = patch.skinId.trim().slice(0, 64);
    if (Object.hasOwn(patch, 'skinByPet') && patch.skinByPet && typeof patch.skinByPet === 'object' && !Array.isArray(patch.skinByPet)) {
        const mergedSkins = { ...next.skinByPet };
        for (const [k, v] of Object.entries(patch.skinByPet)) {
            if (typeof k !== 'string' || !k.trim())
                continue;
            const key = k.trim();
            if (v === null || v === '' || (typeof v === 'string' && !v.trim())) {
                delete mergedSkins[key];
            } else if (typeof v === 'string') {
                mergedSkins[key] = v.trim().slice(0, 64);
            }
        }
        next.skinByPet = mergedSkins;
    }
    if (Object.hasOwn(patch, 'activityZone') && typeof patch.activityZone === 'string' && ALLOWED_ACTIVITY_ZONES.has(patch.activityZone))
        next.activityZone = patch.activityZone;
    if (Object.hasOwn(patch, 'displayMode') && typeof patch.displayMode === 'string' && patch.displayMode.trim())
        next.displayMode = patch.displayMode.trim().slice(0, 64);
    if (Object.hasOwn(patch, 'autoHideFullscreen') && typeof patch.autoHideFullscreen === 'boolean')
        next.autoHideFullscreen = patch.autoHideFullscreen;
    if (Object.hasOwn(patch, 'stealFocus') && typeof patch.stealFocus === 'boolean')
        next.stealFocus = patch.stealFocus;
    if (Object.hasOwn(patch, 'notificationsEnabled') && typeof patch.notificationsEnabled === 'boolean')
        next.notificationsEnabled = patch.notificationsEnabled;
    if (Object.hasOwn(patch, 'activityWatcherEnabled') && typeof patch.activityWatcherEnabled === 'boolean')
        next.activityWatcherEnabled = patch.activityWatcherEnabled;
    if (Object.hasOwn(patch, 'hookPort') && typeof patch.hookPort === 'number' && Number.isFinite(patch.hookPort))
        next.hookPort = Math.min(MAX_HOOK_PORT, Math.max(MIN_HOOK_PORT, Math.round(patch.hookPort)));
    if (Object.hasOwn(patch, 'sfxEnabled') && typeof patch.sfxEnabled === 'boolean')
        next.sfxEnabled = patch.sfxEnabled;
    if (Object.hasOwn(patch, 'ttsEnabled') && typeof patch.ttsEnabled === 'boolean')
        next.ttsEnabled = patch.ttsEnabled;
    if (Object.hasOwn(patch, 'soundVolume') && typeof patch.soundVolume === 'number' && Number.isFinite(patch.soundVolume))
        next.soundVolume = Math.min(1, Math.max(0, patch.soundVolume));
    if (Object.hasOwn(patch, 'ambientVolume') && typeof patch.ambientVolume === 'number' && Number.isFinite(patch.ambientVolume))
        next.ambientVolume = Math.min(1, Math.max(0, patch.ambientVolume));
    if (Object.hasOwn(patch, 'hourlyChimeEnabled') && typeof patch.hourlyChimeEnabled === 'boolean')
        next.hourlyChimeEnabled = patch.hourlyChimeEnabled;
    if (Object.hasOwn(patch, 'stretchNudgeEnabled') && typeof patch.stretchNudgeEnabled === 'boolean')
        next.stretchNudgeEnabled = patch.stretchNudgeEnabled;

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
        registry = null,
        enableActivityWatcher = false,
        enableSessionWatch = false,
        activityWatcherOptions = null,
    } = {}) {
        super();
        this.flavor = resolveFlavor(flavor);
        this.dataDir = dataDir || defaultDataDir(this.flavor);
        this.pollIntervalMs = pollIntervalMs;
        this._pollingDisabled = pollIntervalMs === 0;
        this.resetIntervalMs = resetIntervalMs;

        this.quotaFile = path.join(this.dataDir, 'quota.json');
        this.resetsFile = path.join(this.dataDir, 'resets.json');
        this.manualResetsFile = path.join(this.dataDir, 'manual-resets.json');
        this.uiStateFile = path.join(this.dataDir, 'ui-state.json');

        this._registry = registry ?? createDefaultRegistry();
        this._customCollectors = collectors;
        this._collectResets = resetCollector ?? collectResets;
        this._now = now ?? (() => Math.floor(Date.now() / 1000));

        this._history = new HistoryStore(this.dataDir);
        this._diagnostics = new DiagnosticLog();
        this._enableActivityWatcher = Boolean(enableActivityWatcher);
        this._enableSessionWatch = Boolean(enableSessionWatch);
        this._activityWatcherOptions = activityWatcherOptions ?? {};

        this._uiState = sanitizeUiState(DEFAULT_UI_STATE, null, this._validProviderIds());
        this._activityWatcher = new AgentActivityWatcher({
            port: this._uiState.hookPort,
            enableSessionWatch: this._enableSessionWatch,
            ...this._activityWatcherOptions,
        });
        this._activityWatcher.on('activity', event => {
            this._diagnostics.info('activity', `${event.agent}: ${event.state}`, {
                task: event.task,
                source: event.source,
            });
            this.emit('activity', event);
        });

        this._quotaMap = {};
        this._rawResets = {};
        for (const id of this.flavor.providers) {
            this._ensureProviderSlot(id);
            this._rawResets[id] = createEmptyResetState();
        }

        this._manualRecords = [];
        this._effectiveResets = computeEffectiveResets(
            this._rawResets,
            this._manualRecords,
            null,
            this._now(),
            this.getActiveProviderIds(),
        );

        this._running = false;
        this._quotaTimer = null;
        this._resetTimer = null;
        this._quotaInFlight = null;
        this._resetsInFlight = null;
    }

    _validProviderIds() {
        const ids = new Set(this._registry.ids());
        if (this._customCollectors && typeof this._customCollectors === 'object') {
            for (const id of Object.keys(this._customCollectors))
                ids.add(id);
        }
        return [...ids];
    }

    _providerLabel(id) {
        return this._registry.get(id)?.label ?? id;
    }

    _ensureProviderSlot(id) {
        if (!this._quotaMap[id]) {
            this._quotaMap[id] = makeProvider(
                id,
                this._providerLabel(id),
                'unavailable',
                'Waiting for quota data',
                { updatedAt: null },
            );
        }
        if (!this._rawResets[id]) {
            this._rawResets[id] = createEmptyResetState();
        }
    }

    getActiveProviderIds() {
        if (Array.isArray(this._uiState.enabledProviders) && this._uiState.enabledProviders.length > 0) {
            const valid = new Set(this._validProviderIds());
            const filtered = this._uiState.enabledProviders.filter(id => valid.has(id));
            if (filtered.length > 0)
                return filtered;
        }
        return [...this.flavor.providers];
    }

    async _collectSingle(id) {
        const customPath = this._uiState.cliPaths?.[id] ?? null;
        const collectOptions = customPath ? { customPath } : {};

        const startedAt = Date.now();
        let entry;
        if (this._customCollectors && Object.hasOwn(this._customCollectors, id)) {
            const fn = this._customCollectors[id];
            if (typeof fn !== 'function') {
                entry = makeProvider(id, this._providerLabel(id), 'unavailable', `No collector for ${id}`);
            } else {
                try {
                    entry = await fn(collectOptions);
                } catch (error) {
                    entry = makeProvider(id, this._providerLabel(id), 'error', error?.message ?? String(error));
                }
            }
        } else {
            entry = await this._registry.collect(id, collectOptions);
        }

        const latencyMs = Date.now() - startedAt;
        if (entry.status === 'ok') {
            this._diagnostics.info(id, `Collected ${entry.windows?.length ?? 0} windows (${latencyMs}ms)`, {
                latencyMs,
                status: entry.status,
            });
        } else if (entry.status === 'unavailable') {
            this._diagnostics.warn(id, entry.error || 'Provider unavailable', {
                latencyMs,
                status: entry.status,
            });
        } else {
            this._diagnostics.error(id, entry.error || 'Collection error', {
                latencyMs,
                status: entry.status,
            });
        }

        return { entry, latencyMs };
    }

    async _loadPersistedState() {
        const validIds = this._validProviderIds();

        try {
            const savedUi = await readJsonSafe(this.uiStateFile);
            if (savedUi && typeof savedUi === 'object') {
                this._uiState = sanitizeUiState(DEFAULT_UI_STATE, savedUi, validIds);
                if (!this._pollingDisabled && this._uiState.pollIntervalMs > 0) {
                    this.pollIntervalMs = this._uiState.pollIntervalMs;
                }
                this._activityWatcher.setRequestedPort(this._uiState.hookPort);
            }
        } catch (error) {
            this._diagnostics.error('storage', `Failed to load ui-state.json: ${error?.message ?? String(error)}`);
            console.error('[collector] Failed to load ui-state.json:', error);
        }

        const activeIds = this.getActiveProviderIds();
        for (const id of activeIds)
            this._ensureProviderSlot(id);

        try {
            const savedManual = await readJsonSafe(this.manualResetsFile);
            if (Array.isArray(savedManual)) {
                this._manualRecords = savedManual.filter(r => isValidManualRecord(r, validIds));
            }
        } catch (error) {
            this._diagnostics.error('storage', `Failed to load manual-resets.json: ${error?.message ?? String(error)}`);
            console.error('[collector] Failed to load manual-resets.json:', error);
        }

        try {
            const savedQuota = await readJsonSafe(this.quotaFile);
            if (savedQuota?.schemaVersion === 1 && savedQuota.providers && typeof savedQuota.providers === 'object') {
                for (const id of activeIds) {
                    const entry = savedQuota.providers[id];
                    if (isValidProviderEntry(entry, id))
                        this._quotaMap[id] = entry;
                }
            }
        } catch (error) {
            this._diagnostics.error('storage', `Failed to load quota.json: ${error?.message ?? String(error)}`);
            console.error('[collector] Failed to load quota.json:', error);
        }

        try {
            const savedResets = await readJsonSafe(this.resetsFile);
            if (savedResets?.schemaVersion === 1 && savedResets.providers && typeof savedResets.providers === 'object') {
                for (const id of activeIds) {
                    const entry = savedResets.providers[id];
                    if (isValidResetEntry(entry))
                        this._rawResets[id] = entry;
                }
            }
        } catch (error) {
            this._diagnostics.error('storage', `Failed to load resets.json: ${error?.message ?? String(error)}`);
            console.error('[collector] Failed to load resets.json:', error);
        }

        this._effectiveResets = computeEffectiveResets(
            this._rawResets,
            this._manualRecords,
            null,
            this._now(),
            activeIds,
        );
    }

    _scheduleQuotaTimer() {
        if (this._quotaTimer) {
            clearInterval(this._quotaTimer);
            this._quotaTimer = null;
        }
        if (this._running && !this._pollingDisabled && this.pollIntervalMs > 0) {
            this._quotaTimer = setInterval(() => {
                this.refreshNow().catch(error => {
                    this._diagnostics.error('collector', `Scheduled quota refresh failed: ${error?.message ?? String(error)}`);
                    console.error('[collector] Scheduled quota refresh failed:', error);
                });
            }, this.pollIntervalMs);
            this._quotaTimer.unref?.();
        }
    }

    async _syncActivityWatcher() {
        if (!this._running || !this._enableActivityWatcher)
            return;

        if (!this._uiState.activityWatcherEnabled) {
            await this._activityWatcher.stop();
            return;
        }

        this._activityWatcher.setRequestedPort(this._uiState.hookPort);
        try {
            const { port } = await this._activityWatcher.start();
            this._diagnostics.info('activity', `Activity hook server listening on 127.0.0.1:${port}`, { port });
        } catch (error) {
            this._diagnostics.error('activity', `Failed to start activity hook server: ${error?.message ?? String(error)}`);
        }
    }

    async start() {
        if (this._running)
            return;
        this._running = true;

        await this._loadPersistedState();

        if (!this._running)
            return;

        this._scheduleQuotaTimer();

        if (this.resetIntervalMs > 0) {
            this._resetTimer = setInterval(() => {
                this.refreshResets().catch(error => {
                    this._diagnostics.error('resets', `Scheduled reset refresh failed: ${error?.message ?? String(error)}`);
                    console.error('[collector] Scheduled reset refresh failed:', error);
                });
            }, this.resetIntervalMs);
            this._resetTimer.unref?.();
        }

        await this._syncActivityWatcher();

        // Kick off initial live polls asynchronously without blocking app startup.
        this.refreshNow().catch(error => {
            this._diagnostics.error('collector', `Initial quota refresh failed: ${error?.message ?? String(error)}`);
            console.error('[collector] Initial quota refresh failed:', error);
        });
        this.refreshResets().catch(error => {
            this._diagnostics.error('resets', `Initial reset refresh failed: ${error?.message ?? String(error)}`);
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
        void this._activityWatcher.stop().catch(() => {});
    }

    async refreshNow() {
        if (this._quotaInFlight)
            return this._quotaInFlight;

        const run = (async () => {
            const activeIds = this.getActiveProviderIds();
            const nowSec = this._now();

            const results = await Promise.all(
                activeIds.map(async id => {
                    const { entry } = await this._collectSingle(id);
                    return [id, entry];
                }),
            );

            const nextMap = {};
            for (const [id, entry] of results)
                nextMap[id] = entry;

            let historyEntries = [];
            try {
                await this._history.appendSnapshot(nextMap, nowSec);
                historyEntries = await this._history.readEntries({ nowSec });
            } catch (error) {
                this._diagnostics.warn('history', `History update skipped: ${error?.message ?? String(error)}`);
            }

            for (const [id, entry] of Object.entries(nextMap)) {
                entry.burnRate = computeBurnRateForProvider(historyEntries, id, entry, nowSec);
            }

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
            const activeIds = this.getActiveProviderIds();
            const nowSec = this._now();
            const updated = await this._collectResets(activeIds, this._rawResets, nowSec);
            const nextRaw = {};
            for (const id of activeIds)
                nextRaw[id] = updated?.[id] ?? createEmptyResetState();

            this._rawResets = nextRaw;
            await writeStateEnvelope(this.resetsFile, this._rawResets);

            this._effectiveResets = computeEffectiveResets(
                this._rawResets,
                this._manualRecords,
                null,
                nowSec,
                activeIds,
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

    async confirmReset(providerId, eventId) {
        const activeIds = this.getActiveProviderIds();
        if (!activeIds.includes(providerId))
            return this.getResetProviders();

        const nowSec = this._now();
        const event = visibleEvents(this._effectiveResets[providerId], nowSec * 1000)
            .find(e => e.id === eventId && e.phase === 'pending');
        if (!event)
            return this.getResetProviders();

        const record = {
            provider: providerId,
            eventId,
            confirmedAt: nowSec,
            posts: Array.isArray(event.posts) ? [...event.posts] : [],
            url: event.url,
            author: event.author ?? null,
        };
        const records = [...this._manualRecords.filter(r => nowSec - r.confirmedAt < 7 * DAY), record];
        await writeJsonAtomic(this.manualResetsFile, records);
        this._manualRecords = records;

        this._effectiveResets = computeEffectiveResets(
            this._rawResets,
            records,
            record,
            nowSec,
            activeIds,
        );
        const providers = this.getResetProviders();
        this.emit('resets', { providers, announce: true });
        return providers;
    }

    async testProvider(providerId) {
        const validIds = this._validProviderIds();
        if (!validIds.includes(providerId)) {
            const entry = makeProvider(providerId, providerId, 'unavailable', `Unknown provider: ${providerId}`);
            this._diagnostics.warn('test', `Requested test for unknown provider "${providerId}"`);
            return { providerId, latencyMs: 0, entry };
        }
        const { entry, latencyMs } = await this._collectSingle(providerId);
        return { providerId, latencyMs, entry };
    }

    detectClis() {
        return detectAllClis({ customPaths: this._uiState.cliPaths });
    }

    simulateActivity(agent, state, detail = '') {
        return this._activityWatcher.simulate(agent, state, detail);
    }

    getActivityStates() {
        return this._activityWatcher.getStates();
    }

    getHookSnippets() {
        return this._activityWatcher.getHookSnippets(this._activityWatcher.getPort() ?? this._uiState.hookPort);
    }

    getDiagnostics() {
        return {
            logs: this._diagnostics.getEntries(100),
            cliDetection: this.detectClis(),
            hookPort: this._activityWatcher.getPort(),
            activityStates: this.getActivityStates(),
            historyFile: this._history.filePath,
            dataDir: this.dataDir,
            pollIntervalMs: this.pollIntervalMs,
        };
    }

    clearDiagnostics() {
        this._diagnostics.clear();
    }

    getQuotaProviders() {
        return this.getActiveProviderIds().map(id => {
            this._ensureProviderSlot(id);
            return this._quotaMap[id];
        });
    }

    getResetProviders() {
        const result = {};
        for (const id of this.getActiveProviderIds())
            result[id] = this._effectiveResets[id] ?? createEmptyResetState();
        return result;
    }

    getUiState() {
        return sanitizeUiState(this._uiState, null, this._validProviderIds());
    }

    async saveUiState(patch) {
        const prev = this._uiState;
        const next = sanitizeUiState(prev, patch, this._validProviderIds());
        this._uiState = next;
        await writeJsonAtomic(this.uiStateFile, this._uiState);

        if (next.pollIntervalMs !== prev.pollIntervalMs) {
            if (!this._pollingDisabled) {
                this.pollIntervalMs = next.pollIntervalMs;
                this._scheduleQuotaTimer();
            }
        }

        const watcherChanged = next.activityWatcherEnabled !== prev.activityWatcherEnabled ||
            next.hookPort !== prev.hookPort;
        if (watcherChanged) {
            this._activityWatcher.setRequestedPort(next.hookPort);
            if (this._running && this._enableActivityWatcher) {
                await this._activityWatcher.stop();
                await this._syncActivityWatcher();
            }
        }

        const providersChanged = !arraysEqual(prev.enabledProviders, next.enabledProviders) ||
            !objectsEqual(prev.cliPaths, next.cliPaths);
        if (providersChanged) {
            for (const id of this.getActiveProviderIds())
                this._ensureProviderSlot(id);
            if (this._running) {
                void this.refreshNow().catch(error => {
                    this._diagnostics.error('collector', `Post-config refresh failed: ${error?.message ?? String(error)}`);
                });
            }
        }

        return this.getUiState();
    }
}
