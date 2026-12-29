import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {activeEvent, visibleEvents} from './resetLines.js';

const LABELS = {codex: 'Codex', antigravity: 'Antigravity'};
const DAY = 86400;

export function readJson(file) {
    const [, contents] = file.load_contents(null);
    return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(contents));
}

function unavailable(message, status) {
    return Object.entries(LABELS).map(([id, label]) => ({
        id, label, status, error: message, planType: null, windows: [], updatedAt: null,
    }));
}

function isPercent(value) {
    return Number.isFinite(value) && value >= 0 && value <= 100;
}

function parseProviders(state) {
    if (state?.schemaVersion !== 1 || typeof state.updatedAt !== 'string')
        throw new Error('Expected quota schema version 1 with updatedAt');

    return Object.keys(LABELS).map(id => {
        const entry = state.providers?.[id];
        if (entry?.id !== id || typeof entry.label !== 'string' ||
            !['ok', 'unavailable', 'error'].includes(entry.status) ||
            (entry.error !== null && typeof entry.error !== 'string') ||
            (entry.planType != null && typeof entry.planType !== 'string') ||
            typeof entry.updatedAt !== 'string' || !Array.isArray(entry.windows))
            throw new Error(`Invalid ${id} provider entry`);
        for (const window of entry.windows) {
            if (!window || typeof window.id !== 'string' || typeof window.label !== 'string' ||
                (window.usedPercent !== null && !isPercent(window.usedPercent)) ||
                (window.remainingPercent !== null && !isPercent(window.remainingPercent)) ||
                (window.windowDurationMins !== null && !Number.isFinite(window.windowDurationMins)) ||
                (window.resetsAt !== null && !Number.isFinite(window.resetsAt)))
                throw new Error(`Invalid ${id} quota window`);
        }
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

// Only the extension writes manual confirmations. The collector owns resets.json.
function effectiveResets(raw, records, clicked, now) {
    const result = {};
    for (const [id, state] of Object.entries(raw)) {
        const local = records.filter(r => r.provider === id);
        const handled = local.flatMap(r => r.handledIds);
        const events = [...state.events];
        const fresh = clicked ? [] : state.new_events.filter(e => e.phase === 'upcoming_7d');
        const last = local.at(-1);
        if (last && now < last.confirmedAt + DAY) {
            const event = {id: last.eventId, at: last.confirmedAt, expires: last.confirmedAt + DAY,
                phase: 'just_reset_24h', manual: true};
            events.unshift(event);
            if (last === clicked)
                fresh.push(event);
        }
        const current = activeEvent({events, handled}, now * 1000);
        result[id] = {...state, handled, state: current?.phase ?? 'normal', events, new_events: fresh};
    }
    return result;
}

export class QuotaStore {
    constructor(onChange, onTick, onResets, directory = GLib.build_filenamev([GLib.get_home_dir(), '.cache', 'ai-pet'])) {
        this.path = GLib.build_filenamev([directory, 'quota.json']);
        this._file = Gio.File.new_for_path(this.path);
        this._resetFile = this._file.get_parent().get_child('resets.json');
        this._manualFile = this._file.get_parent().get_child('manual-resets.json');
        this._records = [];
        this._onResets = onResets;
        this._lastResetWrite = null;
        this._onChange = onChange;
        this._onTick = onTick;
        this._monitor = null;
        this._tick = 0;
    }

    start() {
        const parent = this._file.get_parent();
        if (GLib.mkdir_with_parents(parent.get_path(), 0o700) !== 0)
            throw new Error(`Cannot create ${parent.get_path()}`);

        // Watch the directory: each collector write replaces the file's inode.
        this._monitor = parent.monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
        this._monitorSignal = this._monitor.connect('changed', (_monitor, file, otherFile, event) => {
            if (event !== Gio.FileMonitorEvent.CHANGED &&
                (file.equal(this._file) || otherFile?.equal(this._file)))
                this._reload();
            if (file.equal(this._resetFile) || otherFile?.equal(this._resetFile))
                this._readResets(true);
        });

        this._tick = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30, () => {
            this._onTick();
            return GLib.SOURCE_CONTINUE;
        });
        this._reload();
        if (this._manualFile.query_exists(null)) {
            const records = readJson(this._manualFile);
            if (!Array.isArray(records) || !records.every(r => Object.hasOwn(LABELS, r.provider) &&
                typeof r.eventId === 'string' && Number.isSafeInteger(r.confirmedAt) &&
                Array.isArray(r.handledIds ?? r.posts) &&
                (r.handledIds ?? r.posts).every(post => typeof post === 'string')))
                throw new Error('Invalid manual-resets.json');
            // Legacy confirmations were tied to a single source event.
            this._records = records.map(r => ({...r, handledIds: r.handledIds ?? [r.eventId, ...r.posts]}));
        }
        this._readResets(false);
        if (!this._raw) {
            this._raw = Object.fromEntries(Object.keys(LABELS).map(id =>
                [id, {events: [], new_events: [], source_status: {sources: [], errors: []}}]));
            this._effective = effectiveResets(this._raw, this._records, null, Date.now() / 1000);
            this._onResets(this._effective, false);
        }
    }

    confirmReset(provider, undo = false) {
        const now = Math.floor(Date.now() / 1000);
        const records = this._records.filter(r => r.provider !== provider);
        let record = null;
        if (!undo) {
            const state = this._effective[provider];
            const signals = visibleEvents(state, now * 1000).filter(e => e.phase === 'pending');
            const ids = signals.flatMap(e => [e.id, ...e.posts]);
            record = {provider, eventId: GLib.uuid_string_random(), confirmedAt: now,
                handledIds: [...new Set([...state.handled, ...ids])]};
            records.push(record);
        }
        this._manualFile.replace_contents(JSON.stringify(records) + '\n', null, false, Gio.FileCreateFlags.PRIVATE, null);
        this._records = records;
        this._effective = effectiveResets(this._raw, records, record, now);
        this._onResets(this._effective, !undo);
    }

    _readResets(announce) {
        let data;
        try {
            data = readJson(this._resetFile);
            if (data.schemaVersion !== 1 || !Number.isFinite(Date.parse(data.updatedAt)))
                throw new Error('Invalid resets.json');
            for (const id of Object.keys(LABELS)) {
                const state = data.providers[id];
                if (!Array.isArray(state.events) || !Array.isArray(state.new_events) ||
                    !Array.isArray(state.source_status?.errors) || !Array.isArray(state.source_status.sources))
                    throw new Error(`Invalid reset data for ${id}`);
            }
        } catch (error) {
            if (!(error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)))
                console.error(error);
            return;
        }
        if (data.updatedAt === this._lastResetWrite)
            return;
        this._lastResetWrite = data.updatedAt;
        this._raw = data.providers;
        this._effective = effectiveResets(this._raw, this._records, null, Date.now() / 1000);
        this._onResets(this._effective, announce);
    }

    _reload() {
        let providers;
        try {
            providers = parseProviders(readJson(this._file));
        } catch (error) {
            if (error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                providers = unavailable('Waiting for quota data', 'unavailable');
            else
                providers = unavailable(`Cannot read quota state: ${error.message}`, 'error');
        }
        this._onChange(providers);
    }

    destroy() {
        if (this._tick)
            GLib.Source.remove(this._tick);
        if (this._monitor) {
            this._monitor.disconnect(this._monitorSignal);
            this._monitor.cancel();
        }
    }
}
