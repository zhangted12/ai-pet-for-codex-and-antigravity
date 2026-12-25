import { spawn as nodeSpawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { makeProvider, makeWindow } from './storage.js';

export const ID = 'codex';
export const LABEL = 'Codex';
export const RPC_TIMEOUT_MS = 12_000;

const MAX_RESET_EPOCH = 253402300799;
const SEVENTY_TWO_HOURS = 72 * 3600;
const WINDOWS_DEFAULT_EXTS = ['.exe', '.cmd', '.bat', '.com'];

export class RpcError extends Error {
    constructor(message) {
        super(message);
        this.name = 'RpcError';
    }
}

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isFile(filePath) {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}

function quoteCmdToken(token) {
    const str = String(token);
    if (str === '')
        return '""';
    return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Resolve a CLI binary path safely on Windows (searching .exe/.cmd/.bat in PATH)
 * or return the binary name as-is on POSIX platforms.
 */
export function resolveBinary(binary, { platform = process.platform, env = process.env } = {}) {
    if (platform !== 'win32')
        return binary;

    const rawPathext = (env.PATHEXT || env.pathext || '.COM;.EXE;.BAT;.CMD')
        .split(';')
        .map(ext => ext.trim().toLowerCase())
        .filter(Boolean);
    const exts = [];
    for (const ext of [...WINDOWS_DEFAULT_EXTS, ...rawPathext]) {
        if (!exts.includes(ext))
            exts.push(ext);
    }

    const hasPathSep = binary.includes('\\') || binary.includes('/') || /^[a-zA-Z]:/.test(binary);
    const parsedExt = path.win32.extname(binary).toLowerCase();

    if (hasPathSep) {
        if (!parsedExt) {
            for (const ext of exts) {
                const candidate = binary + ext;
                if (isFile(candidate))
                    return candidate;
            }
        }
        if (isFile(binary))
            return binary;
        return null;
    }

    const pathVar = env.PATH || env.Path || env.path || '';
    const dirs = pathVar
        .split(';')
        .map(entry => entry.trim().replace(/^"(.*)"$/, '$1'))
        .filter(Boolean);

    for (const dir of dirs) {
        if (parsedExt) {
            const direct = path.win32.join(dir, binary);
            if (isFile(direct))
                return direct;
        }
        for (const ext of exts) {
            const candidate = path.win32.join(dir, binary + ext);
            if (isFile(candidate))
                return candidate;
        }
    }
    return null;
}

/**
 * Build a Windows-safe spawn specification (handles .cmd/.bat via cmd.exe /d /s /c
 * with windowsHide: true so no console window flashes).
 */
export function buildSpawnSpec(resolvedBinary, args, { platform = process.platform, env = process.env } = {}) {
    if (platform === 'win32' && /\.(?:cmd|bat)$/i.test(resolvedBinary)) {
        const comspec = env.ComSpec || env.COMSPEC || 'cmd.exe';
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
 * Port of collector/providers/codex.py:_reset_cards(raw, now).
 */
export function parseResetCards(raw, now = Math.floor(Date.now() / 1000)) {
    const empty = { count: 0, nearestExpiresAt: null, expiringSoon: false, expirations: [] };
    if (!isPlainObject(raw) || typeof raw.availableCount !== 'number' ||
        !Number.isSafeInteger(raw.availableCount) || raw.availableCount <= 0) {
        return empty;
    }

    let count = raw.availableCount;
    const details = raw.credits; // The server may return only the count or cap the rows.
    let expirations = [];

    if (details !== undefined && details !== null) {
        if (!Array.isArray(details))
            return empty;
        let valid = 0;
        for (const card of details) {
            if (!isPlainObject(card) || typeof card.status !== 'string' || !Object.hasOwn(card, 'expiresAt'))
                return empty;
            if (card.status !== 'available')
                continue;
            const expiry = card.expiresAt;
            if (expiry !== null) {
                if (typeof expiry !== 'number' || !Number.isSafeInteger(expiry) ||
                    expiry < 0 || expiry > MAX_RESET_EPOCH) {
                    return empty;
                }
                if (expiry <= now)
                    continue;
                expirations.push(expiry);
            }
            valid += 1;
        }
        count = Math.min(count, valid + Math.max(0, count - details.length));
    }

    expirations = expirations.sort((a, b) => a - b).slice(0, count);
    const nearest = expirations.length > 0 ? expirations[0] : null;
    return {
        count,
        nearestExpiresAt: nearest,
        expirations,
        expiringSoon: nearest !== null && nearest - now <= SEVENTY_TWO_HOURS,
    };
}

/**
 * Port of collector/providers/codex.py:_normalize(snapshot).
 */
export function normalizeSnapshot(snapshot) {
    if (!isPlainObject(snapshot))
        throw new Error('expected an object for rateLimits');

    const plan = snapshot.planType ?? null;
    if (plan !== null && typeof plan !== 'string')
        throw new Error('invalid planType');

    const windows = [];
    for (const [id, label] of [['primary', 'Primary'], ['secondary', 'Secondary']]) {
        if (!Object.hasOwn(snapshot, id))
            throw new Error(`missing ${id} window`);
        const raw = snapshot[id];
        if (raw === null)
            continue;
        if (!isPlainObject(raw))
            throw new Error(`invalid ${id} window`);
        if (!Object.hasOwn(raw, 'usedPercent') || !Object.hasOwn(raw, 'windowDurationMins') ||
            !Object.hasOwn(raw, 'resetsAt')) {
            throw new Error(`incomplete ${id} window`);
        }

        const used = raw.usedPercent;
        const duration = raw.windowDurationMins;
        const resetsAt = raw.resetsAt;

        if (typeof used !== 'number' || !Number.isFinite(used) || used < 0 || used > 100)
            throw new Error(`invalid ${id}.usedPercent`);
        if (duration !== null && (typeof duration !== 'number' || !Number.isSafeInteger(duration) || duration <= 0))
            throw new Error(`invalid ${id}.windowDurationMins`);
        if (resetsAt !== null && (typeof resetsAt !== 'number' || !Number.isSafeInteger(resetsAt) || resetsAt < 0))
            throw new Error(`invalid ${id}.resetsAt`);

        const remaining = Math.round((100 - used) * 10000) / 10000;
        windows.push(makeWindow(id, label, used, remaining, duration, resetsAt));
    }

    return { planType: plan, windows };
}

function sendRpc(stdin, message) {
    return new Promise((resolve, reject) => {
        const line = JSON.stringify(message) + '\n';
        stdin.write(line, 'utf8', err => {
            if (err)
                reject(err);
            else
                resolve();
        });
    });
}

function createLineReader(child) {
    let buffer = '';
    const lines = [];
    let closed = false;
    let processError = null;
    let waiter = null;

    const wake = () => {
        if (waiter) {
            const fn = waiter;
            waiter = null;
            fn();
        }
    };

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
        buffer += chunk;
        while (true) {
            const newlineIdx = buffer.indexOf('\n');
            if (newlineIdx < 0)
                break;
            const line = buffer.slice(0, newlineIdx).replace(/\r$/, '');
            buffer = buffer.slice(newlineIdx + 1);
            lines.push(line);
        }
        wake();
    });

    child.stdout.on('end', () => {
        closed = true;
        wake();
    });

    child.stdout.on('close', () => {
        closed = true;
        wake();
    });

    child.on('error', err => {
        processError = err;
        closed = true;
        wake();
    });

    async function nextLine(deadlineMs, method, timeoutSec) {
        while (lines.length === 0) {
            if (processError)
                throw processError;
            if (closed)
                throw new RpcError(`${method}: app-server closed stdout`);
            const remaining = deadlineMs - Date.now();
            if (remaining <= 0)
                throw new RpcError(`${method}: timed out after ${timeoutSec}s`);

            await new Promise(resolve => {
                const timer = setTimeout(() => {
                    if (waiter === onWake)
                        waiter = null;
                    resolve();
                }, remaining);
                const onWake = () => {
                    clearTimeout(timer);
                    resolve();
                };
                waiter = onWake;
            });
        }
        return lines.shift();
    }

    async function readResult(requestId, method, timeoutMs) {
        const timeoutSec = Math.round(timeoutMs / 1000);
        const deadlineMs = Date.now() + timeoutMs;

        while (true) {
            const rawLine = await nextLine(deadlineMs, method, timeoutSec);
            let message;
            try {
                message = JSON.parse(rawLine);
            } catch (err) {
                throw new RpcError(`${method}: invalid JSON: ${err.message}`);
            }

            if (!isPlainObject(message))
                throw new RpcError(`${method}: expected a JSON-RPC object`);
            if (typeof message.method === 'string' && !Object.hasOwn(message, 'id'))
                continue; // Unsolicited server notification.

            const hasResult = Object.hasOwn(message, 'result');
            const hasError = Object.hasOwn(message, 'error');
            if (message.id !== requestId || hasResult === hasError)
                throw new RpcError(`${method}: unexpected JSON-RPC response`);
            if (hasError) {
                const rpcErr = message.error;
                throw new RpcError(`${method}: RPC ${rpcErr?.code}: ${rpcErr?.message}`);
            }
            if (!isPlainObject(message.result))
                throw new RpcError(`${method}: expected an object result`);
            return message.result;
        }
    }

    return { readResult };
}

function waitForExit(child, timeoutMs) {
    if (child.exitCode !== null || child.signalCode !== null)
        return Promise.resolve(true);

    return new Promise(resolve => {
        const onExit = () => {
            clearTimeout(timer);
            resolve(true);
        };
        const timer = setTimeout(() => {
            child.removeListener('exit', onExit);
            child.removeListener('close', onExit);
            resolve(false);
        }, timeoutMs);
        timer.unref?.();
        child.once('exit', onExit);
        child.once('close', onExit);
    });
}

function waitForSpawn(child) {
    if (typeof child.pid === 'number' && child.pid > 0)
        return Promise.resolve();

    return new Promise((resolve, reject) => {
        const cleanup = () => {
            child.removeListener('spawn', onSpawn);
            child.removeListener('error', onError);
        };
        const onSpawn = () => {
            cleanup();
            resolve();
        };
        const onError = err => {
            cleanup();
            reject(err);
        };
        child.once('spawn', onSpawn);
        child.once('error', onError);
    });
}

async function stopProcess(child, platform = process.platform) {
    if (!child || (child.pid === undefined && child.exitCode === null && child.signalCode === null))
        return;

    try {
        child.stdin?.end();
    } catch {
        // Ignore broken pipe when server already closed stdin.
    }

    if (await waitForExit(child, 500))
        return;

    try {
        child.kill();
    } catch {
        return;
    }

    if (await waitForExit(child, 1000))
        return;

    if (platform !== 'win32') {
        try {
            child.kill('SIGKILL');
        } catch {
            // Process already exited.
        }
        await waitForExit(child, 1000);
    }
}

async function queryRateLimits(child, timeoutMs) {
    await waitForSpawn(child);
    child.stdin?.on('error', () => {});
    const reader = createLineReader(child);

    // Codex uses JSON-RPC 2.0 envelopes without the jsonrpc member on the wire.
    await sendRpc(child.stdin, {
        id: 1,
        method: 'initialize',
        params: { clientInfo: { name: 'ai-pet', version: '0.1.0' } },
    });
    await reader.readResult(1, 'initialize', timeoutMs);

    await sendRpc(child.stdin, { method: 'initialized' });

    const method = 'account/rateLimits/read';
    await sendRpc(child.stdin, { id: 2, method });
    return await reader.readResult(2, method, timeoutMs);
}

/**
 * Collect current Codex rate limits and reset cards via `codex app-server --listen stdio://`.
 */
export async function collect(options = {}) {
    const env = options.env ?? process.env;
    const platform = options.platform ?? process.platform;
    const binary = options.binary ?? env.CODEX_BIN ?? 'codex';
    const timeoutMs = options.timeoutMs ?? RPC_TIMEOUT_MS;
    const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
    const spawnFn = options.spawn ?? nodeSpawn;

    const notFoundMessage = binary === 'codex'
        ? 'codex CLI is not in PATH'
        : `codex CLI not found at CODEX_BIN=${binary}`;

    let result;
    try {
        if (typeof options.rpcClient === 'function') {
            result = await options.rpcClient();
        } else {
            const resolved = resolveBinary(binary, { platform, env });
            if (!resolved)
                return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);

            const spec = buildSpawnSpec(resolved, ['app-server', '--listen', 'stdio://'], { platform, env });
            const child = spawnFn(spec.command, spec.args, {
                ...spec.options,
                env,
                stdio: ['pipe', 'pipe', 'pipe'],
            });
            child.stderr?.resume();

            try {
                result = await queryRateLimits(child, timeoutMs);
            } finally {
                await stopProcess(child, platform);
            }
        }

        if (!isPlainObject(result))
            throw new Error('expected an object result');
        const { planType, windows } = normalizeSnapshot(result.rateLimits);
        const entry = makeProvider(ID, LABEL, 'ok', null, { planType, windows });
        entry.resetCards = parseResetCards(result.rateLimitResetCredits, nowSec);
        return entry;
    } catch (error) {
        if (error && error.code === 'ENOENT')
            return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
        return makeProvider(ID, LABEL, 'error', `Codex app-server: ${error?.message ?? String(error)}`);
    }
}
