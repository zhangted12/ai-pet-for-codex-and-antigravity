import { execFileSync, spawn as nodeSpawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

let cachedWindowsStoreCodexDir = undefined;

function discoverWindowsStoreCodexDir() {
    if (cachedWindowsStoreCodexDir !== undefined)
        return cachedWindowsStoreCodexDir;
    cachedWindowsStoreCodexDir = null;
    try {
        const out = execFileSync(
            'powershell.exe',
            [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                "(Get-AppxPackage -Name 'OpenAI.Codex' -ErrorAction SilentlyContinue | Select-Object -First 1).InstallLocation",
            ],
            { windowsHide: true, timeout: 3000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
        ).trim();
        if (out) {
            const resourcesDir = path.win32.join(out, 'app', 'resources');
            if (isFile(path.win32.join(resourcesDir, 'codex.exe'))) {
                cachedWindowsStoreCodexDir = resourcesDir;
            }
        }
    } catch {
        // Ignore if Appx query is unavailable.
    }
    return cachedWindowsStoreCodexDir;
}

const WINDOWS_DEFAULT_EXTS = ['.exe', '.cmd', '.bat', '.com'];
const TASKKILL_TIMEOUT_MS = 2_000;
const POSIX_SIGTERM_WAIT_MS = 400;
const POSIX_SIGKILL_WAIT_MS = 400;

export const CLI_DEFINITIONS = Object.freeze([
    Object.freeze({ id: 'codex', cliName: 'codex', envVar: 'CODEX_BIN' }),
    Object.freeze({ id: 'antigravity', cliName: 'agy', envVar: 'AGY_BIN' }),
    Object.freeze({ id: 'claude', cliName: 'claude', envVar: 'CLAUDE_BIN' }),
    Object.freeze({ id: 'cursor', cliName: 'cursor', envVar: 'CURSOR_BIN' }),
    Object.freeze({ id: 'copilot', cliName: 'gh', envVar: 'COPILOT_BIN' }),
]);

function isFile(filePath) {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}

function hasExited(child) {
    if (!child)
        return true;
    return (child.exitCode !== null && child.exitCode !== undefined) ||
        (child.signalCode !== null && child.signalCode !== undefined);
}

function waitForChildExit(child, timeoutMs) {
    if (!child || hasExited(child))
        return Promise.resolve(true);
    if (typeof child.once !== 'function') {
        return new Promise(resolve => {
            const timer = setTimeout(() => resolve(false), timeoutMs);
            timer.unref?.();
        });
    }

    return new Promise(resolve => {
        const onExit = () => {
            clearTimeout(timer);
            resolve(true);
        };
        const timer = setTimeout(() => {
            child.removeListener?.('exit', onExit);
            child.removeListener?.('close', onExit);
            resolve(false);
        }, timeoutMs);
        timer.unref?.();
        child.once('exit', onExit);
        child.once('close', onExit);
    });
}

/**
 * Terminate a child process and its entire descendant tree safely.
 * - Windows: runs `taskkill /PID <pid> /T /F` (windowsHide: true) and calls `child.kill()`
 *   as a safety net, capped at 2 seconds so shutdown never hangs.
 * - POSIX: sends SIGTERM, waits up to 400ms, then escalates to SIGKILL.
 */
export async function killProcessTree(child, { platform = process.platform, spawnFn = nodeSpawn } = {}) {
    if (!child || hasExited(child))
        return;

    if (platform === 'win32') {
        const pid = child.pid;
        const waits = [];

        if (typeof pid === 'number' && Number.isSafeInteger(pid) && pid > 0) {
            waits.push(new Promise(resolve => {
                let done = false;
                const finish = () => {
                    if (done)
                        return;
                    done = true;
                    clearTimeout(timer);
                    resolve();
                };
                const timer = setTimeout(finish, TASKKILL_TIMEOUT_MS);
                timer.unref?.();

                try {
                    const killer = spawnFn('taskkill', ['/PID', String(pid), '/T', '/F'], {
                        windowsHide: true,
                        stdio: 'ignore',
                    });
                    if (killer && typeof killer.once === 'function') {
                        killer.once('error', finish);
                        killer.once('exit', finish);
                        killer.once('close', finish);
                    } else {
                        finish();
                    }
                } catch {
                    finish();
                }
            }));
        }

        try {
            child.kill?.();
        } catch {
            // Process may already have exited.
        }

        waits.push(waitForChildExit(child, TASKKILL_TIMEOUT_MS));
        await Promise.race([
            Promise.all(waits),
            new Promise(resolve => {
                const cap = setTimeout(resolve, TASKKILL_TIMEOUT_MS);
                cap.unref?.();
            }),
        ]);
        return;
    }

    try {
        child.kill?.('SIGTERM');
    } catch {
        return;
    }

    if (await waitForChildExit(child, POSIX_SIGTERM_WAIT_MS))
        return;

    try {
        child.kill?.('SIGKILL');
    } catch {
        // Process already exited.
    }
    await waitForChildExit(child, POSIX_SIGKILL_WAIT_MS);
}

function dedupeDirs(dirs, caseInsensitive) {
    const seen = new Set();
    const result = [];
    for (const dir of dirs) {
        if (typeof dir !== 'string')
            continue;
        const trimmed = dir.trim();
        if (!trimmed)
            continue;
        const key = caseInsensitive ? trimmed.toLowerCase() : trimmed;
        if (seen.has(key))
            continue;
        seen.add(key);
        result.push(trimmed);
    }
    return result;
}

function envString(env, ...keys) {
    if (!env || typeof env !== 'object')
        return '';
    for (const key of keys) {
        const val = env[key];
        if (typeof val === 'string' && val.trim())
            return val.trim();
    }
    return '';
}

/**
 * Return deduplicated candidate CLI directories outside PATH for packaged GUI apps
 * where shell login profiles may not be loaded.
 * When a synthetic/isolated env (e.g. `{ PATH: tmpDir }`) lacks home/AppData variables
 * on Windows, this returns `[]` so tests never accidentally resolve host binaries.
 */
function joinWinAware(base, ...rest) {
    if (typeof base === 'string' && base.startsWith('/') && !base.includes('\\'))
        return path.posix.join(base, ...rest);
    return path.win32.join(base, ...rest);
}

export function getFallbackCliDirs({ platform = process.platform, env = process.env } = {}) {
    if (platform === 'win32') {
        const appData = envString(env, 'APPDATA');
        const localAppData = envString(env, 'LOCALAPPDATA');
        const userProfile = envString(env, 'USERPROFILE');
        const programFiles = envString(env, 'ProgramFiles', 'PROGRAMFILES');

        const dirs = [];
        if (appData)
            dirs.push(joinWinAware(appData, 'npm'));
        if (userProfile)
            dirs.push(joinWinAware(userProfile, '.local', 'bin'));
        if (localAppData) {
            dirs.push(joinWinAware(localAppData, 'Programs'));
            dirs.push(joinWinAware(localAppData, 'Programs', 'cursor', 'resources', 'app', 'bin'));
            dirs.push(joinWinAware(localAppData, 'Programs', 'Antigravity', 'bin'));
        }
        if (appData)
            dirs.push(joinWinAware(appData, 'Antigravity', 'bin'));
        if (userProfile) {
            dirs.push(joinWinAware(userProfile, '.gemini', 'antigravity', 'bin'));
            dirs.push(joinWinAware(userProfile, '.cargo', 'bin'));
        }
        if (localAppData)
            dirs.push(joinWinAware(localAppData, 'Microsoft', 'WinGet', 'Links'));
        if (programFiles) {
            dirs.push(joinWinAware(programFiles, 'nodejs'));
            dirs.push(joinWinAware(programFiles, 'GitHub CLI'));
        }
        if (process.platform === 'win32' && (localAppData || userProfile)) {
            const storeCodexDir = discoverWindowsStoreCodexDir();
            if (storeCodexDir)
                dirs.push(storeCodexDir);
        }
        return dedupeDirs(dirs, true);
    }

    const home = envString(env, 'HOME');
    const dirs = [];
    if (home) {
        dirs.push(path.posix.join(home, '.local', 'bin'));
        dirs.push(path.posix.join(home, '.npm-global', 'bin'));
    }
    dirs.push('/opt/homebrew/bin', '/usr/local/bin');
    return dedupeDirs(dirs, false);
}

function getWindowsExts(env) {
    const rawPathext = (env?.PATHEXT || env?.pathext || '.COM;.EXE;.BAT;.CMD')
        .split(';')
        .map(ext => ext.trim().toLowerCase())
        .filter(Boolean);
    const exts = [];
    for (const ext of [...WINDOWS_DEFAULT_EXTS, ...rawPathext]) {
        if (!exts.includes(ext))
            exts.push(ext);
    }
    return exts;
}

function hasPathSeparator(candidate, platform) {
    if (platform === 'win32')
        return candidate.includes('\\') || candidate.includes('/') || /^[a-zA-Z]:/.test(candidate);
    return candidate.includes('/');
}

function resolveCandidateWindows(target, env, exts, includeFallbacks, fallbackDirs) {
    const parsedExt = path.win32.extname(target).toLowerCase();

    if (hasPathSeparator(target, 'win32')) {
        if (!parsedExt) {
            for (const ext of exts) {
                const candidate = target + ext;
                if (isFile(candidate))
                    return candidate;
            }
        }
        if (isFile(target))
            return target;
        return null;
    }

    const pathVar = env?.PATH || env?.Path || env?.path || '';
    const pathDirs = pathVar
        .split(';')
        .map(entry => entry.trim().replace(/^"(.*)"$/, '$1'))
        .filter(Boolean);

    const extraDirs = Array.isArray(fallbackDirs)
        ? fallbackDirs
        : (includeFallbacks ? getFallbackCliDirs({ platform: 'win32', env }) : []);

    const searchDirs = dedupeDirs([...pathDirs, ...extraDirs], true);

    for (const dir of searchDirs) {
        if (parsedExt) {
            const direct = joinWinAware(dir, target);
            if (isFile(direct))
                return direct;
        }
        for (const ext of exts) {
            const candidate = joinWinAware(dir, target + ext);
            if (isFile(candidate))
                return candidate;
        }
    }
    return null;
}

function resolveCandidatePosix(target, env, includeFallbacks, fallbackDirs) {
    if (hasPathSeparator(target, 'posix')) {
        return isFile(target) ? target : null;
    }

    const pathVar = env?.PATH || '';
    const pathDirs = pathVar
        .split(':')
        .map(entry => entry.trim())
        .filter(Boolean);

    const extraDirs = Array.isArray(fallbackDirs)
        ? fallbackDirs
        : (includeFallbacks ? getFallbackCliDirs({ platform: 'posix', env }) : []);

    const searchDirs = dedupeDirs([...pathDirs, ...extraDirs], false);

    for (const dir of searchDirs) {
        const candidate = path.posix.join(dir, target);
        if (isFile(candidate))
            return candidate;
    }
    return null;
}

/**
 * Resolve a CLI binary path safely across platforms.
 * Priority:
 * 1. `customPath` (when non-empty)
 * 2. Exact/path-separated `binary`
 * 3. `PATH` directories
 * 4. `getFallbackCliDirs()` (only when `includeFallbacks` is true and `binary` is a bare command name)
 * On Windows, always prefers `.exe`, `.cmd`, `.bat`, `.com` over extensionless POSIX shims.
 */
export function resolveBinary(
    binary,
    {
        platform = process.platform,
        env = process.env,
        customPath = null,
        includeFallbacks = true,
        fallbackDirs = null,
    } = {},
) {
    const isWin = platform === 'win32';
    const exts = isWin ? getWindowsExts(env) : null;

    if (typeof customPath === 'string' && customPath.trim()) {
        const custom = customPath.trim();
        const found = isWin
            ? resolveCandidateWindows(custom, env, exts, includeFallbacks, fallbackDirs)
            : resolveCandidatePosix(custom, env, includeFallbacks, fallbackDirs);
        if (found)
            return found;
    }

    if (typeof binary !== 'string' || !binary.trim())
        return null;

    const target = binary.trim();
    return isWin
        ? resolveCandidateWindows(target, env, exts, includeFallbacks, fallbackDirs)
        : resolveCandidatePosix(target, env, includeFallbacks, fallbackDirs);
}

function quoteCmdToken(token) {
    const str = String(token);
    if (str === '')
        return '""';
    return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Build a Windows-safe spawn specification (handles .cmd/.bat via cmd.exe /d /s /c
 * with windowsHide: true and windowsVerbatimArguments: true so no console window flashes).
 */
export function buildSpawnSpec(resolvedBinary, args = [], { platform = process.platform, env = process.env } = {}) {
    if (platform === 'win32' && /\.(?:cmd|bat)$/i.test(resolvedBinary)) {
        const comspec = env?.ComSpec || env?.COMSPEC || 'cmd.exe';
        const commandLine = `"${[resolvedBinary, ...args].map(quoteCmdToken).join(' ')}"`;
        return {
            command: comspec,
            args: ['/d', '/s', '/c', commandLine],
            options: {
                windowsHide: true,
                windowsVerbatimArguments: true,
            },
        };
    }

    return {
        command: resolvedBinary,
        args,
        options: {
            windowsHide: true,
        },
    };
}

/**
 * Probe all supported AI CLI binaries and report resolution path and source.
 */
export function detectAllClis({
    platform = process.platform,
    env = process.env,
    customPaths = {},
    fallbackDirs = null,
} = {}) {
    const checkedFallbackDirs = Array.isArray(fallbackDirs)
        ? [...fallbackDirs]
        : getFallbackCliDirs({ platform, env });

    return CLI_DEFINITIONS.map(({ id, cliName, envVar }) => {
        const customRaw = typeof customPaths?.[id] === 'string' ? customPaths[id].trim() : '';
        if (customRaw) {
            const resolved = resolveBinary(customRaw, { platform, env, includeFallbacks: false });
            if (resolved) {
                return { id, cliName, envVar, resolvedPath: resolved, source: 'custom', checkedFallbackDirs };
            }
        }

        const envRaw = typeof env?.[envVar] === 'string' ? env[envVar].trim() : '';
        if (envRaw) {
            const resolved = resolveBinary(envRaw, { platform, env, includeFallbacks: false });
            if (resolved) {
                return { id, cliName, envVar, resolvedPath: resolved, source: 'env', checkedFallbackDirs };
            }
        }

        const pathResolved = resolveBinary(cliName, { platform, env, includeFallbacks: false });
        if (pathResolved) {
            return { id, cliName, envVar, resolvedPath: pathResolved, source: 'path', checkedFallbackDirs };
        }

        if (checkedFallbackDirs.length > 0) {
            const fbResolved = resolveBinary(cliName, {
                platform,
                env,
                includeFallbacks: true,
                fallbackDirs: checkedFallbackDirs,
            });
            if (fbResolved) {
                return { id, cliName, envVar, resolvedPath: fbResolved, source: 'fallback', checkedFallbackDirs };
            }
        }

        return { id, cliName, envVar, resolvedPath: null, source: 'missing', checkedFallbackDirs };
    });
}
