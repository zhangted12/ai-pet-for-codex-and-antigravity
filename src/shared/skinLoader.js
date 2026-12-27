/**
 * Browser- and Node-safe skin resolution and theme application helpers.
 * Re-exports the pure catalog API without any node:fs dependency.
 */

import {
    BUILTIN_SKINS,
    COMPANION_MOODS,
    DEFAULT_SKIN_ID,
    SKIN_THEME_KEYS,
    buildCompanionSvgDataUrl,
    getSkinById,
    mergeSkinCharacter,
    validateSkinManifest,
} from './skinCatalog.js';

export {
    BUILTIN_SKINS,
    COMPANION_MOODS,
    DEFAULT_SKIN_ID,
    SKIN_THEME_KEYS,
    buildCompanionSvgDataUrl,
    getSkinById,
    mergeSkinCharacter,
    validateSkinManifest,
};

const CSS_VAR_MAP = Object.freeze({
    cardBg: '--skin-card-bg',
    cardBorder: '--skin-card-border',
    accentColor: '--skin-accent-color',
    glowFilter: '--skin-glow-filter',
    bubbleBg: '--skin-bubble-bg',
    spriteFilter: '--skin-sprite-filter',
    auraColor: '--skin-aura-color',
});

/**
 * Merge built-in skins with an array of custom manifests, validating and deduplicating by ID.
 * Custom skins with the same ID as a built-in skin can override it while preserving order.
 */
export function buildSkinCatalog(customManifests = [], builtinSkins = BUILTIN_SKINS) {
    const byId = new Map();

    for (const skin of builtinSkins) {
        const res = validateSkinManifest({ ...skin, builtin: true });
        if (res.valid && res.normalized) {
            byId.set(res.normalized.id, res.normalized);
        }
    }

    if (Array.isArray(customManifests)) {
        for (const raw of customManifests) {
            const res = validateSkinManifest(raw);
            if (!res.valid || !res.normalized) {
                continue;
            }
            const existing = byId.get(res.normalized.id);
            byId.set(res.normalized.id, {
                ...res.normalized,
                builtin: existing ? existing.builtin && Boolean(raw?.builtin) : Boolean(raw?.builtin),
            });
        }
    }

    return Array.from(byId.values());
}

/**
 * Resolve a skin ID against a catalog (falling back to classic).
 */
export function resolveSkin(skinId, catalog = BUILTIN_SKINS) {
    return getSkinById(skinId, catalog);
}

/**
 * Convert a skin manifest's theme object into a map of CSS custom property entries.
 */
export function getSkinCssVariables(manifest) {
    const fallback = getSkinById(DEFAULT_SKIN_ID).theme;
    const theme = manifest?.theme ?? fallback;
    const vars = {};
    for (const [key, cssVar] of Object.entries(CSS_VAR_MAP)) {
        vars[cssVar] = theme[key] ?? fallback[key];
    }
    return vars;
}

/**
 * Apply a skin manifest's CSS custom properties to a DOM element (e.g. document.documentElement).
 * Safe no-op in Node.js environments without a DOM element.
 */
export function applySkinTheme(manifest, targetElement = null) {
    const el = targetElement ?? (typeof document !== 'undefined' ? document.documentElement : null);
    if (!el?.style || typeof el.style.setProperty !== 'function') {
        return getSkinCssVariables(manifest);
    }
    const vars = getSkinCssVariables(manifest);
    for (const [prop, value] of Object.entries(vars)) {
        el.style.setProperty(prop, value);
    }
    if (el.dataset && manifest?.id) {
        el.dataset.skin = manifest.id;
    }
    return vars;
}
