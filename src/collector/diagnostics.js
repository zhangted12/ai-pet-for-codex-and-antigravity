const DEFAULT_MAX_ENTRIES = 200;

export class DiagnosticLog {
    constructor({ maxEntries = DEFAULT_MAX_ENTRIES } = {}) {
        this.maxEntries = Number.isSafeInteger(maxEntries) && maxEntries > 0
            ? maxEntries
            : DEFAULT_MAX_ENTRIES;
        this._entries = [];
    }

    log(level, source, message, meta = {}) {
        const entry = {
            ts: new Date().toISOString(),
            level: typeof level === 'string' && level.trim() ? level.trim().toLowerCase() : 'info',
            source: typeof source === 'string' && source.trim() ? source.trim() : 'collector',
            message: String(message ?? ''),
            meta: meta && typeof meta === 'object' && !Array.isArray(meta) ? { ...meta } : {},
        };
        this._entries.push(entry);
        if (this._entries.length > this.maxEntries) {
            this._entries.splice(0, this._entries.length - this.maxEntries);
        }
        return entry;
    }

    info(source, message, meta = {}) {
        return this.log('info', source, message, meta);
    }

    warn(source, message, meta = {}) {
        return this.log('warn', source, message, meta);
    }

    error(source, message, meta = {}) {
        return this.log('error', source, message, meta);
    }

    getEntries(limit = 100) {
        const count = Number.isSafeInteger(limit) && limit >= 0 ? limit : 100;
        if (count === 0)
            return [];
        return this._entries.slice(-count).map(entry => ({
            ...entry,
            meta: { ...entry.meta },
        }));
    }

    clear() {
        this._entries = [];
    }
}
