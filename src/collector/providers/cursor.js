import fs from 'node:fs/promises';
import path from 'node:path';
import { getFallbackCliDirs, resolveBinary } from '../processUtils.js';
import { makeProvider, makeWindow } from '../storage.js';

export const ID = 'cursor';
export const LABEL = 'Cursor';

const FIVE_HOUR_MINS = 300;
const EXTRA_WINDOWS_CURSOR_DIRS = Object.freeze([
    'D:\\cursor\\cursor\\resources\\app\\bin',
]);

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasWindowsEnvRoots(env) {
    if (!env || typeof env !== 'object')
        return false;
    return Boolean(
        (typeof env.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()) ||
        (typeof env.APPDATA === 'string' && env.APPDATA.trim()) ||
        (typeof env.USERPROFILE === 'string' && env.USERPROFILE.trim()) ||
        (typeof env.ProgramFiles === 'string' && env.ProgramFiles.trim()) ||
        (typeof env.PROGRAMFILES === 'string' && env.PROGRAMFILES.trim()),
    );
}

function buildCursorFallbackDirs({ platform, env, includeFallbacks, fallbackDirs }) {
    if (Array.isArray(fallbackDirs))
        return fallbackDirs;
    if (!includeFallbacks)
        return [];
    const base = getFallbackCliDirs({ platform, env });
    if (platform === 'win32' && hasWindowsEnvRoots(env)) {
        for (const extra of EXTRA_WINDOWS_CURSOR_DIRS) {
            if (!base.some(d => d.toLowerCase() === extra.toLowerCase()))
                base.push(extra);
        }
    }
    return base;
}

function defaultStateFile(options, env, platform) {
    if (options.stateFile === null)
        return null;
    if (typeof options.stateFile === 'string' && options.stateFile.trim())
        return options.stateFile.trim();
    if (platform === 'win32') {
        const appData = typeof env.APPDATA === 'string' && env.APPDATA.trim() ? env.APPDATA.trim() : null;
        return appData ? path.win32.join(appData, 'Cursor', 'User', 'globalStorage', 'storage.json') : null;
    }
    const home = typeof env.HOME === 'string' && env.HOME.trim() ? env.HOME.trim() : null;
    return home ? path.posix.join(home, '.config', 'Cursor', 'User', 'globalStorage', 'storage.json') : null;
}

async function probeLocalState(statePath) {
    if (!statePath)
        return null;
    try {
        const raw = await fs.readFile(statePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (!isPlainObject(parsed))
            return null;
        const plan = typeof parsed.planType === 'string' && parsed.planType.trim()
            ? parsed.planType.trim()
            : typeof parsed['cursorAuth/stripeMembershipType'] === 'string' && parsed['cursorAuth/stripeMembershipType'].trim()
                ? parsed['cursorAuth/stripeMembershipType'].trim()
                : null;
        return { detected: true, planType: plan };
    } catch {
        return null;
    }
}

/**
 * Collect Cursor CLI / local IDE readiness as a Schema v1 provider entry.
 */
export async function collect(options = {}) {
    const env = options.env ?? process.env;
    const platform = options.platform ?? process.platform;
    const customPath = typeof options.customPath === 'string' && options.customPath.trim()
        ? options.customPath.trim()
        : null;
    const binary = options.binary ?? env.CURSOR_BIN ?? 'cursor';
    const includeFallbacks = options.includeFallbacks ?? true;

    const notFoundMessage = customPath
        ? `cursor CLI not found at ${customPath}`
        : binary === 'cursor'
            ? 'cursor CLI is not in PATH'
            : `cursor CLI not found at CURSOR_BIN=${binary}`;

    const cursorFallbacks = buildCursorFallbackDirs({
        platform,
        env,
        includeFallbacks,
        fallbackDirs: options.fallbackDirs ?? null,
    });

    const resolved = resolveBinary(binary, {
        platform,
        env,
        customPath,
        includeFallbacks,
        fallbackDirs: cursorFallbacks,
    });

    const localState = await probeLocalState(defaultStateFile(options, env, platform));

    if (resolved || localState?.detected) {
        const planType = localState?.planType ?? (resolved ? 'CLI' : 'IDE');
        const label = resolved ? 'CLI Ready' : 'IDE Detected';
        return makeProvider(ID, LABEL, 'ok', null, {
            planType,
            windows: [makeWindow('cli_ready', label, 0, 100, FIVE_HOUR_MINS, null)],
        });
    }

    return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
}
