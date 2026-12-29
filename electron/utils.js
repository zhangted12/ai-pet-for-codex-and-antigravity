import fs from 'node:fs';
import path from 'node:path';

export const PET_SIZE_MIN = 64;
export const PET_SIZE_MAX = 192;
export const PET_SIZE_STEP = 8;

export const PET_SIZES = Object.freeze(
    Array.from(
        { length: Math.floor((PET_SIZE_MAX - PET_SIZE_MIN) / PET_SIZE_STEP) + 1 },
        (_v, index) => PET_SIZE_MIN + index * PET_SIZE_STEP,
    ),
);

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

const ALLOWED_PROTOCOL_ROOTS = new Set(['src', 'assets']);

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

export function getPreviewPresets(flavor) {
    if (flavor.hasMultiplePets) {
        return [
            { preset: 'live', label: 'Live Quota (Restore)', name: null },
            { preset: 'idle', label: 'Both Idle (Full)', name: 'Both Idle (Full)' },
            { preset: 'low', label: 'Both Low (<25%)', name: 'Both Low (<25%)' },
            { preset: 'depleted', label: 'Both Depleted (Sleep)', name: 'Both Depleted (Sleep)' },
            { preset: 'error', label: 'Both Error', name: 'Both Error' },
            { preset: 'dragon-idle-cat-low', label: 'Dragon Idle + Cat Low', name: 'Dragon Idle + Cat Low' },
            { preset: 'dragon-low-cat-idle', label: 'Dragon Low + Cat Idle', name: 'Dragon Low + Cat Idle' },
            { preset: 'dragon-sleep-cat-idle', label: 'Dragon Sleep + Cat Idle', name: 'Dragon Sleep + Cat Idle' },
            { preset: 'dragon-idle-cat-sleep', label: 'Dragon Idle + Cat Sleep', name: 'Dragon Idle + Cat Sleep' },
            { preset: 'test-reset', label: 'Test Reset Celebration', name: 'Test Reset Celebration' },
        ];
    }

    return [
        { preset: 'live', label: 'Live Quota (Restore)', name: null },
        { preset: 'idle', label: 'Idle (Full)', name: 'Idle (Full)' },
        { preset: 'low', label: 'Low (<25%)', name: 'Low (<25%)' },
        { preset: 'depleted', label: 'Depleted (Sleep)', name: 'Depleted (Sleep)' },
        { preset: 'error', label: 'Error', name: 'Error' },
        { preset: 'test-reset', label: 'Test Reset Celebration', name: 'Test Reset Celebration' },
    ];
}

function makeQuotaWindow(label, windowDurationMins, remainingPercent) {
    return { label, windowDurationMins, remainingPercent, resetsAt: null };
}

function makeMockProvider(id, fiveHour, weekly) {
    const isCodex = id === 'codex';
    return {
        id,
        label: isCodex ? 'Codex' : 'Antigravity',
        status: 'ok',
        error: null,
        planType: null,
        windows: [
            makeQuotaWindow(isCodex ? 'Primary' : 'Gemini 5h', 300, fiveHour),
            makeQuotaWindow(isCodex ? 'Weekly' : 'Gemini Weekly', 10080, weekly),
        ],
    };
}

function makeErrorProvider(id) {
    return {
        id,
        label: id === 'codex' ? 'Codex' : 'Antigravity',
        status: 'error',
        error: 'Mock quota error',
        planType: null,
        windows: [],
    };
}

export function buildPreviewProviders(flavor, preset) {
    const ids = Array.isArray(flavor?.providers) ? flavor.providers : ['codex', 'antigravity'];
    const byPreset = {
        idle: { codex: [85, 80], antigravity: [82, 88] },
        low: { codex: [15, 60], antigravity: [18, 65] },
        depleted: { codex: [0, 0], antigravity: [0, 0] },
        'dragon-idle-cat-low': { codex: [85, 80], antigravity: [18, 65] },
        'dragon-low-cat-idle': { codex: [15, 60], antigravity: [82, 88] },
        'dragon-sleep-cat-idle': { codex: [0, 0], antigravity: [82, 88] },
        'dragon-idle-cat-sleep': { codex: [85, 80], antigravity: [0, 0] },
    };

    if (preset === 'error') {
        return ids.map((id) => makeErrorProvider(id));
    }

    const spec = byPreset[preset];
    if (!spec) {
        return null;
    }

    return ids.map((id) => {
        const [fiveHour, weekly] = spec[id] ?? [85, 80];
        return makeMockProvider(id, fiveHour, weekly);
    });
}

export function buildManualResetMenuItems(
    flavor,
    resetProviders,
    { visibleEvents, onConfirm, now = Date.now() } = {},
) {
    const ids = Array.isArray(flavor?.providers) ? flavor.providers : ['codex', 'antigravity'];
    const items = [];
    for (const id of ids) {
        const product = id === 'codex' ? 'Codex' : 'Gemini';
        const state = resetProviders?.[id];
        const rows = typeof visibleEvents === 'function' ? visibleEvents(state, now) : [];
        const active = rows.some((event) => Boolean(event?.manual));
        items.push({
            label: `${active ? '再次' : ''}确认 ${product} 官方非定期重置`,
            click: () => {
                onConfirm?.(id, false);
            },
        });
        if (active) {
            items.push({
                label: `撤销 ${product} 手动重置标记`,
                click: () => {
                    onConfirm?.(id, true);
                },
            });
        }
    }
    return items;
}
