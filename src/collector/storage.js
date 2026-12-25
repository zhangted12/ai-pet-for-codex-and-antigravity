import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { resolveFlavor } from '../shared/flavors.js';

const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);
const RENAME_RETRY_DELAYS_MS = [15, 30, 60, 100, 150];

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * ISO 8601 UTC timestamp with second precision, matching collector/state.py.
 */
export function timestamp(date = new Date()) {
    return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Build a normalized provider entry matching collector/state.py.
 */
export function makeProvider(id, label, status, error = null, { planType = null, windows = [], updatedAt = timestamp() } = {}) {
    return {
        id,
        label,
        status,
        error,
        planType,
        windows: Array.from(windows),
        updatedAt,
    };
}

/**
 * Build a normalized quota window entry matching collector/state.py.
 */
export function makeWindow(id, label, usedPercent, remainingPercent, windowDurationMins, resetsAt) {
    return {
        id,
        label,
        usedPercent,
        remainingPercent,
        windowDurationMins,
        resetsAt,
    };
}

/**
 * Resolve the default cache/data directory for a given flavor.
 * - Windows: %LOCALAPPDATA%\<cacheDirName> (fallback: <homedir>\AppData\Local\<cacheDirName>)
 * - Linux/macOS: ~/.cache/<cacheDirName>
 */
export function defaultDataDir(flavor, options = {}) {
    const resolved = resolveFlavor(flavor);
    const platform = options.platform ?? process.platform;
    const env = options.env ?? process.env;
    const homedir = options.homedir ?? os.homedir();

    if (platform === 'win32') {
        const localAppData = typeof env.LOCALAPPDATA === 'string' && env.LOCALAPPDATA.trim()
            ? env.LOCALAPPDATA.trim()
            : path.win32.join(homedir, 'AppData', 'Local');
        return path.win32.join(localAppData, resolved.cacheDirName);
    }

    return path.posix.join(homedir, '.cache', resolved.cacheDirName);
}

/**
 * Read and parse a UTF-8 JSON file.
 * Returns null if the file does not exist (ENOENT).
 * Throws on invalid JSON or other filesystem errors.
 */
export async function readJsonSafe(filePath) {
    let raw;
    try {
        raw = await fs.readFile(filePath, 'utf8');
    } catch (error) {
        if (error && error.code === 'ENOENT')
            return null;
        throw error;
    }
    return JSON.parse(raw);
}

/**
 * Windows-safe atomic JSON write:
 * 1. Ensures parent directory exists.
 * 2. Writes JSON + newline to a unique temporary file in the same directory.
 * 3. Renames temporary file over the target with brief retries on Windows
 *    transient file-lock errors (EPERM / EBUSY / EACCES).
 * 4. Cleans up the temporary file if any step fails.
 */
export async function writeJsonAtomic(filePath, data, options = {}) {
    const dir = path.dirname(filePath);
    const base = path.basename(filePath);
    await fs.mkdir(dir, { recursive: true });

    const payload = JSON.stringify(data) + '\n';
    const token = crypto.randomBytes(6).toString('hex');
    const tempPath = path.join(dir, `.${base}.${process.pid}.${token}.tmp`);
    const renameFn = options.renameFn ?? fs.rename;
    const delays = options.retryDelaysMs ?? RENAME_RETRY_DELAYS_MS;

    try {
        await fs.writeFile(tempPath, payload, { encoding: 'utf8', mode: 0o600 });

        let attempt = 0;
        while (true) {
            try {
                await renameFn(tempPath, filePath);
                return;
            } catch (error) {
                if (error && RETRYABLE_RENAME_CODES.has(error.code) && attempt < delays.length) {
                    await sleep(delays[attempt]);
                    attempt += 1;
                    continue;
                }
                throw error;
            }
        }
    } catch (error) {
        await fs.unlink(tempPath).catch(() => {});
        throw error;
    }
}

/**
 * Write a schemaVersion 1 state envelope atomically, matching collector/state.py.
 */
export async function writeStateEnvelope(filePath, providers, options = {}) {
    const envelope = {
        schemaVersion: 1,
        updatedAt: options.updatedAt ?? timestamp(),
        providers,
    };
    await writeJsonAtomic(filePath, envelope, options);
    return envelope;
}
