import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { readJsonSafe, writeJsonAtomic } from '../collector/storage.js';

export const DEFAULT_WEB_LAUNCHERS = Object.freeze([
    Object.freeze({
        id: 'web-chatgpt',
        name: 'ChatGPT / Codex',
        icon: '🤖',
        category: 'web',
        kind: 'web',
        target: 'https://chatgpt.com',
        url: 'https://chatgpt.com',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-gemini',
        name: 'Gemini',
        icon: '✨',
        category: 'web',
        kind: 'web',
        target: 'https://gemini.google.com',
        url: 'https://gemini.google.com',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-aistudio',
        name: 'Google AI Studio',
        icon: '🧪',
        category: 'web',
        kind: 'web',
        target: 'https://aistudio.google.com',
        url: 'https://aistudio.google.com',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-claude',
        name: 'Claude',
        icon: '🦊',
        category: 'web',
        kind: 'web',
        target: 'https://claude.ai',
        url: 'https://claude.ai',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-github',
        name: 'GitHub',
        icon: '🐙',
        category: 'web',
        kind: 'web',
        target: 'https://github.com',
        url: 'https://github.com',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-deepseek',
        name: 'DeepSeek',
        icon: '🐋',
        category: 'web',
        kind: 'web',
        target: 'https://chat.deepseek.com',
        url: 'https://chat.deepseek.com',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-perplexity',
        name: 'Perplexity',
        icon: '🧭',
        category: 'web',
        kind: 'web',
        target: 'https://www.perplexity.ai',
        url: 'https://www.perplexity.ai',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-codexreset',
        name: 'Codex Reset Radar',
        icon: '📡',
        category: 'web',
        kind: 'web',
        target: 'https://codexreset.today',
        url: 'https://codexreset.today',
        builtin: true,
    }),
    Object.freeze({
        id: 'web-geminireset',
        name: 'Gemini Reset',
        icon: '🌙',
        category: 'web',
        kind: 'web',
        target: 'https://geminireset.app',
        url: 'https://geminireset.app',
        builtin: true,
    }),
]);

const SAFE_SYSTEM_EXECUTABLES = new Set([
    'wt.exe',
    'powershell.exe',
    'pwsh.exe',
    'calc.exe',
    'notepad.exe',
    'explorer.exe',
    'mspaint.exe',
]);

const VALID_KINDS = new Set(['web', 'app', 'folder']);

/**
 * Strictly validate that a launch URL uses https:// with a valid hostname.
 */
export function isSafeLaunchUrl(input) {
    if (typeof input !== 'string')
        return false;
    const trimmed = input.trim();
    if (!trimmed || /[\r\n\0]/.test(trimmed))
        return false;
    let parsed;
    try {
        parsed = new URL(trimmed);
    } catch {
        return false;
    }
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
}

function safeExists(filePath) {
    if (typeof filePath !== 'string' || !filePath)
        return false;
    try {
        return fs.existsSync(filePath);
    } catch {
        return false;
    }
}

function safeStat(filePath) {
    try {
        return fs.statSync(filePath);
    } catch {
        return null;
    }
}

function findInPath(exeName, env, platform) {
    const rawPath = env.PATH || env.Path || '';
    if (!rawPath)
        return null;
    const delim = platform === 'win32' ? ';' : ':';
    const joinFn = platform === 'win32' ? path.win32.join : path.posix.join;
    const segments = rawPath.split(delim);

    for (const seg of segments) {
        const dir = seg.trim().replace(/^"|"$/g, '');
        if (!dir)
            continue;
        const candidate = joinFn(dir, exeName);
        if (safeExists(candidate)) {
            const st = safeStat(candidate);
            if (st && st.isFile())
                return candidate;
        }
    }
    return null;
}

function firstExistingFile(candidates) {
    for (const candidate of candidates) {
        if (!candidate)
            continue;
        if (safeExists(candidate)) {
            const st = safeStat(candidate);
            if (st && st.isFile())
                return candidate;
        }
    }
    return null;
}

function scanPyCharm(env, platform) {
    const joinFn = platform === 'win32' ? path.win32.join : path.posix.join;
    const directCandidates = [
        'D:\\pycharm\\PyCharm 2026.2.3\\bin\\pycharm64.exe',
    ];
    const direct = firstExistingFile(directCandidates);
    if (direct)
        return direct;

    const roots = [
        'D:\\pycharm',
        'C:\\Program Files\\JetBrains',
    ];
    if (env.LOCALAPPDATA) {
        roots.push(joinFn(env.LOCALAPPDATA, 'Programs', 'PyCharm'));
    }

    for (const root of roots) {
        if (!safeExists(root))
            continue;
        // Direct bin/pycharm64.exe inside root
        const directBin = joinFn(root, 'bin', 'pycharm64.exe');
        if (safeExists(directBin))
            return directBin;

        try {
            const entries = fs.readdirSync(root, { withFileTypes: true });
            const pycharmDirs = entries
                .filter(entry => entry.isDirectory() && /pycharm/i.test(entry.name))
                .map(entry => entry.name)
                .sort()
                .reverse();
            for (const dirName of pycharmDirs) {
                const candidate = joinFn(root, dirName, 'bin', 'pycharm64.exe');
                if (safeExists(candidate))
                    return candidate;
            }
        } catch {
            // Ignore unreadable directories
        }
    }
    return null;
}

function detectDesktopApps(env = process.env, platform = process.platform) {
    const joinFn = platform === 'win32' ? path.win32.join : path.posix.join;
    const localAppData = typeof env.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()
        ? env.LOCALAPPDATA.trim()
        : '';
    const appData = typeof env.APPDATA === 'string' && env.APPDATA.trim()
        ? env.APPDATA.trim()
        : '';
    const systemRoot = typeof env.SystemRoot === 'string' && env.SystemRoot.trim()
        ? env.SystemRoot.trim()
        : (platform === 'win32' ? 'C:\\Windows' : '');
    const system32 = systemRoot ? joinFn(systemRoot, 'System32') : '';

    const antigravityPath = firstExistingFile([
        localAppData && joinFn(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe'),
        appData && joinFn(appData, '..', 'Local', 'Programs', 'Antigravity', 'Antigravity.exe'),
    ]) || findInPath('Antigravity.exe', env, platform);

    const cursorPath = firstExistingFile([
        localAppData && joinFn(localAppData, 'Programs', 'cursor', 'Cursor.exe'),
        'D:\\cursor\\cursor\\Cursor.exe',
        'C:\\Program Files\\cursor\\Cursor.exe',
    ]) || findInPath('Cursor.exe', env, platform);

    const vscodePath = firstExistingFile([
        localAppData && joinFn(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe'),
        'C:\\Program Files\\Microsoft VS Code\\Code.exe',
        'C:\\Program Files (x86)\\Microsoft VS Code\\Code.exe',
    ]) || findInPath('Code.exe', env, platform);

    const pycharmPath = scanPyCharm(env, platform) || findInPath('pycharm64.exe', env, platform);

    const wtPath = firstExistingFile([
        localAppData && joinFn(localAppData, 'Microsoft', 'WindowsApps', 'wt.exe'),
    ]) || findInPath('wt.exe', env, platform);

    const powershellPath = firstExistingFile([
        system32 && joinFn(system32, 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ]) || findInPath('powershell.exe', env, platform);

    const calcPath = firstExistingFile([
        system32 && joinFn(system32, 'calc.exe'),
    ]) || findInPath('calc.exe', env, platform);

    const notepadPath = firstExistingFile([
        system32 && joinFn(system32, 'notepad.exe'),
    ]) || findInPath('notepad.exe', env, platform);

    const dDriveExists = (() => {
        if (!safeExists('D:\\'))
            return false;
        const st = safeStat('D:\\');
        return Boolean(st && st.isDirectory());
    })();

    return [
        {
            id: 'app-antigravity',
            name: 'Antigravity IDE',
            icon: '🌌',
            category: 'desktop',
            kind: 'app',
            target: antigravityPath || '',
            installed: Boolean(antigravityPath),
            builtin: true,
        },
        {
            id: 'app-cursor',
            name: 'Cursor IDE',
            icon: '🦉',
            category: 'desktop',
            kind: 'app',
            target: cursorPath || '',
            installed: Boolean(cursorPath),
            builtin: true,
        },
        {
            id: 'app-vscode',
            name: 'VS Code',
            icon: '💙',
            category: 'desktop',
            kind: 'app',
            target: vscodePath || '',
            installed: Boolean(vscodePath),
            builtin: true,
        },
        {
            id: 'app-pycharm',
            name: 'PyCharm',
            icon: '🐍',
            category: 'desktop',
            kind: 'app',
            target: pycharmPath || '',
            installed: Boolean(pycharmPath),
            builtin: true,
        },
        {
            id: 'app-wt',
            name: 'Windows Terminal',
            icon: '⬛',
            category: 'desktop',
            kind: 'app',
            target: wtPath || 'wt.exe',
            installed: Boolean(wtPath),
            builtin: true,
        },
        {
            id: 'app-powershell',
            name: 'PowerShell',
            icon: '💠',
            category: 'desktop',
            kind: 'app',
            target: powershellPath || 'powershell.exe',
            installed: Boolean(powershellPath),
            builtin: true,
        },
        {
            id: 'folder-d',
            name: 'Explorer D:\\',
            icon: '📁',
            category: 'desktop',
            kind: 'folder',
            target: 'D:\\',
            installed: dDriveExists,
            builtin: true,
        },
        {
            id: 'app-calc',
            name: 'Calculator',
            icon: '🧮',
            category: 'desktop',
            kind: 'app',
            target: calcPath || 'calc.exe',
            installed: Boolean(calcPath),
            builtin: true,
        },
        {
            id: 'app-notepad',
            name: 'Notepad',
            icon: '📝',
            category: 'desktop',
            kind: 'app',
            target: notepadPath || 'notepad.exe',
            installed: Boolean(notepadPath),
            builtin: true,
        },
    ];
}

function normalizeCustomItem(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 60) : '';
    const icon = typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim().slice(0, 8) : '🚀';
    const kind = VALID_KINDS.has(raw.kind) ? raw.kind : 'web';
    const target = typeof raw.target === 'string' ? raw.target.trim() : '';

    if (!id || !name || !target || /[\r\n\0]/.test(target))
        return null;
    if (kind === 'web' && !isSafeLaunchUrl(target))
        return null;

    return {
        id,
        name,
        icon,
        category: 'custom',
        kind,
        target,
        builtin: false,
    };
}

export class LauncherService {
    constructor(dataDir, { openExternal, openPath, spawnFn, env, platform } = {}) {
        this.dataDir = dataDir;
        this.filePath = path.join(dataDir, 'launchers.json');
        this._openExternal = typeof openExternal === 'function' ? openExternal : null;
        this._openPath = typeof openPath === 'function' ? openPath : null;
        this._spawnFn = typeof spawnFn === 'function' ? spawnFn : spawn;
        this._env = env ?? process.env;
        this._platform = platform ?? process.platform;
        this._custom = [];
    }

    async load() {
        let raw = null;
        try {
            raw = await readJsonSafe(this.filePath);
        } catch {
            raw = null;
        }
        const items = Array.isArray(raw?.custom) ? raw.custom : [];
        this._custom = items
            .map(normalizeCustomItem)
            .filter(Boolean);
        return this.getCatalog();
    }

    getCatalog() {
        return {
            web: DEFAULT_WEB_LAUNCHERS.map(item => ({ ...item })),
            desktop: detectDesktopApps(this._env, this._platform),
            custom: this._custom.map(item => ({
                ...item,
                installed: item.kind === 'web' ? true : safeExists(item.target),
            })),
        };
    }

    async addCustom({ name, icon = '🚀', kind = 'web', target } = {}) {
        const cleanName = typeof name === 'string' ? name.trim().slice(0, 60) : '';
        const cleanIcon = typeof icon === 'string' && icon.trim() ? icon.trim().slice(0, 8) : '🚀';
        const cleanKind = typeof kind === 'string' ? kind.trim().toLowerCase() : 'web';
        const cleanTarget = typeof target === 'string' ? target.trim() : '';

        if (!cleanName) {
            return { ok: false, error: 'INVALID_NAME', message: 'Launcher name is required.' };
        }
        if (!VALID_KINDS.has(cleanKind)) {
            return { ok: false, error: 'INVALID_KIND', message: 'Kind must be web, app, or folder.' };
        }
        if (!cleanTarget || /[\r\n\0]/.test(cleanTarget)) {
            return { ok: false, error: 'INVALID_TARGET', message: 'Invalid launch target.' };
        }
        if (cleanKind === 'web' && !isSafeLaunchUrl(cleanTarget)) {
            return { ok: false, error: 'UNSAFE_URL', message: 'Web launchers must use a valid https:// URL.' };
        }

        const item = {
            id: `custom-${crypto.randomBytes(6).toString('hex')}`,
            name: cleanName,
            icon: cleanIcon,
            category: 'custom',
            kind: cleanKind,
            target: cleanTarget,
            builtin: false,
        };

        this._custom.push(item);
        await this._save();

        return {
            ok: true,
            item: { ...item },
            catalog: this.getCatalog(),
        };
    }

    async removeCustom(id) {
        const before = this._custom.length;
        this._custom = this._custom.filter(item => item.id !== id);
        const removed = this._custom.length !== before;
        if (removed) {
            await this._save();
        }
        return {
            ok: true,
            removed,
            catalog: this.getCatalog(),
        };
    }

    async launch(idOrItem) {
        const item = this._resolveItem(idOrItem);
        if (!item) {
            return { ok: false, error: 'NOT_FOUND', message: 'Launcher item not found.' };
        }

        const kind = item.kind || (item.category === 'web' ? 'web' : 'app');
        const target = typeof item.target === 'string' && item.target.trim()
            ? item.target.trim()
            : (typeof item.url === 'string' ? item.url.trim() : '');

        if (!target || /[\r\n\0]/.test(target)) {
            return { ok: false, error: 'INVALID_TARGET', message: 'Launcher target is missing or invalid.' };
        }

        if (kind === 'web') {
            if (!isSafeLaunchUrl(target)) {
                return { ok: false, error: 'UNSAFE_URL', message: 'Only https:// URLs are allowed.' };
            }
            if (this._openExternal) {
                await this._openExternal(target);
                return { ok: true, kind: 'web', target, name: item.name || target };
            }
            if (this._platform === 'win32') {
                const child = this._spawnFn('explorer.exe', [target], {
                    detached: true,
                    stdio: 'ignore',
                    shell: false,
                });
                child?.on?.('error', () => {});
                child?.unref?.();
                return { ok: true, kind: 'web', target, name: item.name || target };
            }
            return { ok: false, error: 'NO_EXTERNAL_OPENER', message: 'No external URL handler configured.' };
        }

        if (kind === 'folder') {
            if (!safeExists(target)) {
                return { ok: false, error: 'FOLDER_NOT_FOUND', message: `Folder does not exist: ${target}` };
            }
            const st = safeStat(target);
            if (!st || !st.isDirectory()) {
                return { ok: false, error: 'NOT_A_DIRECTORY', message: `Target is not a directory: ${target}` };
            }
            if (this._openPath) {
                const errStr = await this._openPath(target);
                if (typeof errStr === 'string' && errStr.trim()) {
                    return { ok: false, error: 'OPEN_PATH_FAILED', message: errStr };
                }
                return { ok: true, kind: 'folder', target, name: item.name || target };
            }
            const child = this._spawnFn('explorer.exe', [target], {
                detached: true,
                stdio: 'ignore',
                shell: false,
            });
            child?.on?.('error', () => {});
            child?.unref?.();
            return { ok: true, kind: 'folder', target, name: item.name || target };
        }

        if (kind === 'app') {
            const resolvedExe = this._resolveSafeExecutable(target);
            if (!resolvedExe) {
                return {
                    ok: false,
                    error: 'APP_NOT_AVAILABLE',
                    message: `Executable not found or not permitted: ${target}`,
                };
            }
            if (this._platform === 'win32' && resolvedExe.toLowerCase().endsWith('.lnk') && this._openPath) {
                const errStr = await this._openPath(resolvedExe);
                if (typeof errStr === 'string' && errStr.trim()) {
                    return { ok: false, error: 'OPEN_PATH_FAILED', message: errStr };
                }
                return { ok: true, kind: 'app', target: resolvedExe, name: item.name || resolvedExe };
            }
            const child = this._spawnFn(resolvedExe, [], {
                detached: true,
                stdio: 'ignore',
                windowsHide: false,
                shell: false,
            });
            child?.on?.('error', () => {});
            child?.unref?.();
            return { ok: true, kind: 'app', target: resolvedExe, name: item.name || resolvedExe };
        }

        return { ok: false, error: 'UNSUPPORTED_KIND', message: `Unsupported launcher kind: ${kind}` };
    }

    _resolveItem(idOrItem) {
        if (typeof idOrItem === 'string') {
            const catalog = this.getCatalog();
            const all = [...catalog.web, ...catalog.desktop, ...catalog.custom];
            return all.find(entry => entry.id === idOrItem) ?? null;
        }
        if (idOrItem && typeof idOrItem === 'object') {
            if (typeof idOrItem.id === 'string') {
                const found = this._resolveItem(idOrItem.id);
                if (found)
                    return found;
            }
            return idOrItem;
        }
        return null;
    }

    _resolveSafeExecutable(target) {
        if (/[\r\n\0;|&`<>]/.test(target))
            return null;

        const lower = target.toLowerCase();
        if (SAFE_SYSTEM_EXECUTABLES.has(lower)) {
            const foundInPath = findInPath(target, this._env, this._platform);
            if (foundInPath)
                return foundInPath;
            const systemRoot = this._env.SystemRoot || (this._platform === 'win32' ? 'C:\\Windows' : '');
            if (systemRoot) {
                const sysCandidate = (this._platform === 'win32' ? path.win32 : path.posix).join(systemRoot, 'System32', target);
                if (safeExists(sysCandidate))
                    return sysCandidate;
            }
            return target;
        }

        const isAbs = path.win32.isAbsolute(target) || path.posix.isAbsolute(target);
        if (!isAbs)
            return null;

        if (!safeExists(target))
            return null;

        const st = safeStat(target);
        if (!st || !st.isFile())
            return null;

        return target;
    }

    async _save() {
        await writeJsonAtomic(this.filePath, {
            schemaVersion: 1,
            custom: this._custom,
            updatedAt: new Date().toISOString(),
        });
    }
}
