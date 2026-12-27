import { collect as collectAntigravity, ID as ANTIGRAVITY_ID, LABEL as ANTIGRAVITY_LABEL } from './antigravity.js';
import { collect as collectCodex, ID as CODEX_ID, LABEL as CODEX_LABEL } from './codex.js';
import { collect as collectClaude, ID as CLAUDE_ID, LABEL as CLAUDE_LABEL } from './providers/claude.js';
import { collect as collectCopilot, ID as COPILOT_ID, LABEL as COPILOT_LABEL } from './providers/copilot.js';
import { collect as collectCursor, ID as CURSOR_ID, LABEL as CURSOR_LABEL } from './providers/cursor.js';
import { makeProvider } from './storage.js';

export class ProviderRegistry {
    constructor() {
        this._plugins = new Map();
    }

    register(plugin) {
        if (!plugin || typeof plugin !== 'object')
            throw new TypeError('Provider plugin must be an object');
        if (typeof plugin.id !== 'string' || !plugin.id.trim())
            throw new TypeError('Provider plugin must define a non-empty string id');
        if (typeof plugin.collect !== 'function')
            throw new TypeError(`Provider plugin "${plugin.id}" must define a collect(options) function`);

        const id = plugin.id.trim();
        const label = typeof plugin.label === 'string' && plugin.label.trim() ? plugin.label.trim() : id;
        this._plugins.set(id, { ...plugin, id, label, collect: plugin.collect });
        return this;
    }

    unregister(id) {
        return this._plugins.delete(id);
    }

    get(id) {
        return this._plugins.get(id);
    }

    has(id) {
        return this._plugins.has(id);
    }

    list() {
        return [...this._plugins.values()];
    }

    ids() {
        return [...this._plugins.keys()];
    }

    async collect(id, options = {}) {
        const plugin = this._plugins.get(id);
        if (!plugin)
            return makeProvider(id, id, 'unavailable', `No collector for ${id}`);

        try {
            return await plugin.collect(options);
        } catch (error) {
            return makeProvider(id, plugin.label, 'error', error?.message ?? String(error));
        }
    }
}

export function createDefaultRegistry() {
    const registry = new ProviderRegistry();
    registry.register({ id: CODEX_ID, label: CODEX_LABEL, collect: collectCodex });
    registry.register({ id: ANTIGRAVITY_ID, label: ANTIGRAVITY_LABEL, collect: collectAntigravity });
    registry.register({ id: CLAUDE_ID, label: CLAUDE_LABEL, collect: collectClaude });
    registry.register({ id: CURSOR_ID, label: CURSOR_LABEL, collect: collectCursor });
    registry.register({ id: COPILOT_ID, label: COPILOT_LABEL, collect: collectCopilot });
    return registry;
}
