import { ALL_PROVIDER_IDS } from './constants.js';

/**
 * Flavor definitions for the 3 Windows desktop pet editions:
 * - gpt:    Codex (Dragon) only
 * - gemini: Antigravity (Cat) only
 * - both:   Codex (Dragon) + Antigravity (Cat)
 */

export const FLAVOR_IDS = Object.freeze(['gpt', 'gemini', 'both']);

export const FLAVORS = Object.freeze({
    gpt: Object.freeze({
        id: 'gpt',
        productName: 'AI Pet (GPT)',
        appId: 'local.aipet.gpt',
        executableName: 'ai-pet-gpt',
        cacheDirName: 'ai-pet-gpt',
        providers: Object.freeze(['codex']),
        pets: Object.freeze(['codex']),
        primaryPet: 'codex',
        title: 'GPT 桌宠',
        hasMultiplePets: false,
    }),
    gemini: Object.freeze({
        id: 'gemini',
        productName: 'AI Pet (Gemini)',
        appId: 'local.aipet.gemini',
        executableName: 'ai-pet-gemini',
        cacheDirName: 'ai-pet-gemini',
        providers: Object.freeze(['antigravity']),
        pets: Object.freeze(['antigravity']),
        primaryPet: 'antigravity',
        title: 'Gemini 桌宠',
        hasMultiplePets: false,
    }),
    both: Object.freeze({
        id: 'both',
        productName: 'AI Pet',
        appId: 'local.aipet.both',
        executableName: 'ai-pet',
        cacheDirName: 'ai-pet',
        providers: Object.freeze(['codex', 'antigravity']),
        pets: Object.freeze(['codex', 'antigravity']),
        primaryPet: 'codex',
        title: 'AI 桌宠',
        hasMultiplePets: true,
    }),
});

/**
 * Resolve a flavor identifier (or flavor object) into a frozen flavor config.
 * Defaults to FLAVORS.both when input is null, undefined, or empty string.
 * Throws an Error for unknown flavor identifiers.
 */
export function resolveFlavor(input) {
    if (input === null || input === undefined)
        return FLAVORS.both;

    if (typeof input === 'string') {
        const key = input.trim().toLowerCase();
        if (key === '')
            return FLAVORS.both;
        if (Object.hasOwn(FLAVORS, key))
            return FLAVORS[key];
        throw new Error(`Unknown flavor: "${input}". Expected one of: ${FLAVOR_IDS.join(', ')}`);
    }

    if (typeof input === 'object' && typeof input.id === 'string' && Object.hasOwn(FLAVORS, input.id))
        return FLAVORS[input.id];

    throw new Error(`Invalid flavor: ${String(input)}. Expected one of: ${FLAVOR_IDS.join(', ')}`);
}

/**
 * Determine active provider IDs from an edition flavor and optional user-enabled provider list.
 * If `enabledProviders` is a non-empty array with valid provider IDs, returns those deduplicated
 * valid IDs in order; otherwise returns `flavor.providers`.
 */
export function getActiveProviderIds(flavor, enabledProviders = null) {
    const resolved = (flavor && typeof flavor === 'object' && Array.isArray(flavor.providers))
        ? flavor
        : resolveFlavor(flavor);

    if (Array.isArray(enabledProviders) && enabledProviders.length > 0) {
        const seen = new Set();
        const filtered = [];
        for (const id of enabledProviders) {
            if (typeof id === 'string' && ALL_PROVIDER_IDS.includes(id) && !seen.has(id)) {
                seen.add(id);
                filtered.push(id);
            }
        }
        if (filtered.length > 0) {
            return filtered;
        }
    }

    return [...resolved.providers];
}
