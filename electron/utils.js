import fs from 'node:fs';
import path from 'node:path';
import {
    PET_SIZE_MAX,
    PET_SIZE_MIN,
    PET_SIZE_STEP,
    PET_SIZES,
} from '../src/shared/constants.js';
import { resolveLocale, t } from '../src/shared/i18n.js';
import { buildPreviewProviders } from '../src/shared/quotaLogic.js';

export {
    buildPreviewProviders,
    PET_SIZE_MAX,
    PET_SIZE_MIN,
    PET_SIZE_STEP,
    PET_SIZES,
};

export const MIME_TYPES = Object.freeze({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.cjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.webp': 'image/webp',
});

const ALLOWED_PROTOCOL_ROOTS = new Set(['src', 'assets', 'skins']);

export function getMimeType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    return MIME_TYPES[ext] || 'application/octet-stream';
}

export function parseFlavorArg(argv = process.argv) {
    let found = null;
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (typeof arg !== 'string') {
            continue;
        }
        if (arg.startsWith('--flavor=')) {
            const value = arg.slice('--flavor='.length).trim();
            if (value) {
                found = value;
            }
        } else if (arg === '--flavor' && i + 1 < argv.length) {
            const value = String(argv[i + 1] ?? '').trim();
            if (value && !value.startsWith('-')) {
                found = value;
                i += 1;
            }
        }
    }
    return found;
}

function readJsonIfExists(filePath) {
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export function readEmbeddedFlavor(appRoot, extraDirs = []) {
    const searchDirs = [appRoot, ...extraDirs].filter(Boolean);
    for (const dir of searchDirs) {
        const flavorJson = readJsonIfExists(path.join(dir, 'flavor.json'));
        if (typeof flavorJson === 'string' && flavorJson.trim()) {
            return flavorJson.trim();
        }
        if (flavorJson && typeof flavorJson === 'object') {
            const candidate = flavorJson.flavor ?? flavorJson.id;
            if (typeof candidate === 'string' && candidate.trim()) {
                return candidate.trim();
            }
        }
    }

    const pkg = readJsonIfExists(path.join(appRoot, 'package.json'));
    if (pkg && typeof pkg === 'object') {
        const candidate = pkg.aiPetFlavor ?? pkg.extraMetadata?.flavor;
        if (typeof candidate === 'string' && candidate.trim()) {
            return candidate.trim();
        }
    }
    return null;
}

export function resolveRuntimeFlavor({
    argv = process.argv,
    env = process.env,
    appRoot,
    extraDirs = [],
    resolveFlavor,
}) {
    const fromArg = parseFlavorArg(argv);
    if (fromArg) {
        return resolveFlavor(fromArg);
    }

    const fromEnv = typeof env?.AI_PET_FLAVOR === 'string' ? env.AI_PET_FLAVOR.trim() : '';
    if (fromEnv) {
        return resolveFlavor(fromEnv);
    }

    const fromFile = readEmbeddedFlavor(appRoot, extraDirs);
    if (fromFile) {
        return resolveFlavor(fromFile);
    }

    return resolveFlavor(null);
}

/**
 * Determine auto-start registration target on Windows, handling electron-builder
 * portable executables (PORTABLE_EXECUTABLE_FILE) so startup entries never point
 * into transient %TEMP% extraction directories.
 */
export function getAutoStartOptions({
    platform = process.platform,
    isPackaged = false,
    env = process.env,
} = {}) {
    if (platform !== 'win32' || !isPackaged) {
        return { supported: false, portable: false, path: undefined };
    }
    const portablePath = typeof env?.PORTABLE_EXECUTABLE_FILE === 'string'
        ? env.PORTABLE_EXECUTABLE_FILE.trim()
        : '';
    if (portablePath) {
        return { supported: true, portable: true, path: portablePath };
    }
    return { supported: true, portable: false, path: undefined };
}

/**
 * Compute overlay window work area for single display, chosen display ID, or
 * multi-monitor virtual desktop spanning.
 */
export function computeDisplayWorkArea(displays, displayMode = 'primary', primaryDisplay = null) {
    const list = Array.isArray(displays) ? displays.filter(d => d?.workArea) : [];
    const primary = primaryDisplay?.workArea ? primaryDisplay : list[0];
    if (!primary) {
        return { x: 0, y: 0, width: 1280, height: 720 };
    }

    if ((displayMode === 'span' || displayMode === 'all') && list.length > 1) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const d of list) {
            const wa = d.workArea;
            minX = Math.min(minX, wa.x);
            minY = Math.min(minY, wa.y);
            maxX = Math.max(maxX, wa.x + wa.width);
            maxY = Math.max(maxY, wa.y + wa.height);
        }
        return {
            x: Math.round(minX),
            y: Math.round(minY),
            width: Math.max(1, Math.round(maxX - minX)),
            height: Math.max(1, Math.round(maxY - minY)),
        };
    }

    if (displayMode && displayMode !== 'primary' && displayMode !== 'span' && displayMode !== 'all') {
        const normalizedId = String(displayMode).replace(/^display:/, '');
        const matched = list.find(d => String(d.id) === normalizedId);
        if (matched) {
            const { x, y, width, height } = matched.workArea;
            return { x, y, width, height };
        }
    }

    const { x, y, width, height } = primary.workArea;
    return { x, y, width, height };
}

function isInsideRoot(rootDir, targetPath) {
    const resolvedRoot = path.resolve(rootDir);
    const resolvedTarget = path.resolve(targetPath);
    const rel = path.relative(resolvedRoot, resolvedTarget);
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function resolveAppProtocolPath(requestUrl, appRoot, devAssetsFallbackRoot = null) {
    let parsed;
    try {
        parsed = new URL(requestUrl);
    } catch {
        return { ok: false, status: 400, message: 'Invalid URL' };
    }

    if (parsed.protocol !== 'app:' || parsed.hostname !== 'local') {
        return { ok: false, status: 403, message: 'Forbidden origin' };
    }

    let decodedPath;
    try {
        decodedPath = decodeURIComponent(parsed.pathname);
    } catch {
        return { ok: false, status: 400, message: 'Malformed path encoding' };
    }

    if (decodedPath.includes('\0') || decodedPath.includes('\\')) {
        return { ok: false, status: 403, message: 'Invalid path characters' };
    }

    const segments = decodedPath.split('/').filter(Boolean);
    if (segments.length === 0 || segments.some((seg) => seg === '.' || seg === '..')) {
        return { ok: false, status: 403, message: 'Path traversal denied' };
    }

    if (!ALLOWED_PROTOCOL_ROOTS.has(segments[0])) {
        return { ok: false, status: 403, message: 'Access outside allowed roots' };
    }

    const resolvedRoot = path.resolve(appRoot);
    const candidate = path.resolve(resolvedRoot, ...segments);
    if (!isInsideRoot(resolvedRoot, candidate)) {
        return { ok: false, status: 403, message: 'Path traversal denied' };
    }

    let fallbackPath = null;
    if (devAssetsFallbackRoot && segments[0] === 'assets' && segments.length > 1) {
        const resolvedFallbackRoot = path.resolve(devAssetsFallbackRoot);
        const fallbackCandidate = path.resolve(resolvedFallbackRoot, ...segments.slice(1));
        if (isInsideRoot(resolvedFallbackRoot, fallbackCandidate)) {
            fallbackPath = fallbackCandidate;
        }
    }

    return { ok: true, filePath: candidate, fallbackPath };
}

export function isAllowedExternalUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        return false;
    }
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export function getPreviewPresets(flavor, locale = null, activeProviderIds = null, threshold = 25) {
    const ids = Array.isArray(activeProviderIds) && activeProviderIds.length
        ? activeProviderIds
        : (flavor?.providers ?? ['codex', 'antigravity']);
    const hasPair = ids.includes('codex') && ids.includes('antigravity');
    const isMulti = ids.length > 1 || Boolean(flavor?.hasMultiplePets);
    const safeThreshold = Number.isFinite(Number(threshold)) ? Math.round(Number(threshold)) : 25;

    if (!locale) {
        // Backward-compatible English default labels for existing tests
        if (isMulti) {
            return [
                { preset: 'live', label: 'Live Quota (Restore)', name: null },
                { preset: 'idle', label: 'Both Idle (Full)', name: 'Both Idle (Full)' },
                { preset: 'low', label: `Both Low (<${safeThreshold}%)`, name: `Both Low (<${safeThreshold}%)` },
                { preset: 'depleted', label: 'Both Depleted (Sleep)', name: 'Both Depleted (Sleep)' },
                { preset: 'error', label: 'Both Error', name: 'Both Error' },
                ...(hasPair ? [
                    { preset: 'dragon-idle-cat-low', label: 'Dragon Idle + Cat Low', name: 'Dragon Idle + Cat Low' },
                    { preset: 'dragon-low-cat-idle', label: 'Dragon Low + Cat Idle', name: 'Dragon Low + Cat Idle' },
                    { preset: 'dragon-sleep-cat-idle', label: 'Dragon Sleep + Cat Idle', name: 'Dragon Sleep + Cat Idle' },
                    { preset: 'dragon-idle-cat-sleep', label: 'Dragon Idle + Cat Sleep', name: 'Dragon Idle + Cat Sleep' },
                ] : []),
                { preset: 'test-reset', label: 'Test Reset Celebration', name: 'Test Reset Celebration' },
            ];
        }
        return [
            { preset: 'live', label: 'Live Quota (Restore)', name: null },
            { preset: 'idle', label: 'Idle (Full)', name: 'Idle (Full)' },
            { preset: 'low', label: `Low (<${safeThreshold}%)`, name: `Low (<${safeThreshold}%)` },
            { preset: 'depleted', label: 'Depleted (Sleep)', name: 'Depleted (Sleep)' },
            { preset: 'error', label: 'Error', name: 'Error' },
            { preset: 'test-reset', label: 'Test Reset Celebration', name: 'Test Reset Celebration' },
        ];
    }

    const loc = resolveLocale(locale);
    const L = (key, fallback) => {
        const val = t(key, { threshold: safeThreshold }, loc);
        return val === key ? fallback : val;
    };

    const items = [
        { preset: 'live', label: L('preview.live', 'Live Quota (Restore)'), name: null },
        { preset: 'idle', label: isMulti ? L('preview.bothIdle', 'All Idle (Full)') : L('preview.idle', 'Idle (Full)'), name: isMulti ? L('preview.bothIdle', 'All Idle (Full)') : L('preview.idle', 'Idle (Full)') },
        { preset: 'low', label: isMulti ? L('preview.bothLow', 'All Low') : L('preview.low', 'Low'), name: isMulti ? L('preview.bothLow', 'All Low') : L('preview.low', 'Low') },
        { preset: 'depleted', label: isMulti ? L('preview.bothDepleted', 'All Depleted') : L('preview.depleted', 'Depleted'), name: isMulti ? L('preview.bothDepleted', 'All Depleted') : L('preview.depleted', 'Depleted') },
        { preset: 'error', label: isMulti ? L('preview.bothError', 'All Error') : L('preview.error', 'Error'), name: isMulti ? L('preview.bothError', 'All Error') : L('preview.error', 'Error') },
    ];
    if (hasPair) {
        items.push(
            { preset: 'dragon-idle-cat-low', label: L('preview.dragonIdleCatLow', 'Dragon Idle + Cat Low'), name: L('preview.dragonIdleCatLow', 'Dragon Idle + Cat Low') },
            { preset: 'dragon-low-cat-idle', label: L('preview.dragonLowCatIdle', 'Dragon Low + Cat Idle'), name: L('preview.dragonLowCatIdle', 'Dragon Low + Cat Idle') },
            { preset: 'dragon-sleep-cat-idle', label: L('preview.dragonSleepCatIdle', 'Dragon Sleep + Cat Idle'), name: L('preview.dragonSleepCatIdle', 'Dragon Sleep + Cat Idle') },
            { preset: 'dragon-idle-cat-sleep', label: L('preview.dragonIdleCatSleep', 'Dragon Idle + Cat Sleep'), name: L('preview.dragonIdleCatSleep', 'Dragon Idle + Cat Sleep') },
        );
    }
    items.push({
        preset: 'test-reset',
        label: L('preview.testReset', 'Test Reset Celebration'),
        name: L('preview.testReset', 'Test Reset Celebration'),
    });
    return items;
}
