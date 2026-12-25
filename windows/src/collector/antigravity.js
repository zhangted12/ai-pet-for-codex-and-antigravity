import { spawn as nodeSpawn } from 'node:child_process';
import { buildSpawnSpec, resolveBinary } from './codex.js';
import { makeProvider, makeWindow } from './storage.js';

export const ID = 'antigravity';
export const LABEL = 'Antigravity';
export const TIMEOUT_MS = 15_000;
export const DURATION_MINUTES = Object.freeze({ '5h': 300, weekly: 10080 });

const TZ_SUFFIX_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Port of collector/providers/antigravity.py:_normalize(payload).
 */
export function normalizePayload(payload) {
    if (!isPlainObject(payload))
        throw new Error('expected a JSON object');

    if (payload.status !== 'SUCCESS')
        throw new Error(payload.response || `status ${payload.status}`);

    const groups = payload.command?.data?.groups;
    if (!Array.isArray(groups))
        throw new Error('expected a list of model groups');

    const windows = [];
    for (const group of groups) {
        if (!isPlainObject(group) || typeof group.name !== 'string' || !Array.isArray(group.buckets))
            throw new Error('invalid model group name or buckets');

        const { name, buckets } = group;
        for (const bucket of buckets) {
            if (!isPlainObject(bucket) || typeof bucket.id !== 'string' ||
                typeof bucket.name !== 'string' || typeof bucket.window !== 'string') {
                throw new Error('invalid quota bucket id, name or window');
            }

            const { id, name: label, window: period } = bucket;

            // Count-based and unavailable quotas have no remaining_fraction.
            let remaining = null;
            let used = null;
            if (Object.hasOwn(bucket, 'remaining_fraction')) {
                const fraction = bucket.remaining_fraction;
                if (typeof fraction !== 'number' || !Number.isFinite(fraction) || fraction < 0 || fraction > 1)
                    throw new Error(`invalid ${id}.remaining_fraction`);
                remaining = Math.round(fraction * 100 * 10000) / 10000;
                used = Math.round((100 - remaining) * 10000) / 10000;
            }

            let resetsAt = null;
            if (bucket.reset_time !== undefined && bucket.reset_time !== null) {
                if (typeof bucket.reset_time !== 'string')
                    throw new Error(`invalid ${id}.reset_time`);
                if (!TZ_SUFFIX_RE.test(bucket.reset_time.trim()))
                    throw new Error(`${id}.reset_time has no timezone`);
                const parsedMs = Date.parse(bucket.reset_time);
                if (!Number.isFinite(parsedMs))
                    throw new Error(`invalid ${id}.reset_time`);
                resetsAt = Math.trunc(parsedMs / 1000);
            }

            const duration = Object.hasOwn(DURATION_MINUTES, period) ? DURATION_MINUTES[period] : null;
            windows.push(makeWindow(id, `${name} · ${label}`, used, remaining, duration, resetsAt));
        }
    }

    return windows;
}

function runCommand(spec, { env, timeoutMs, spawnFn, platform }) {
    return new Promise((resolve, reject) => {
        let settled = false;
        let stdout = '';
        let stderr = '';
        let timedOut = false;

        const child = spawnFn(spec.command, spec.args, {
            ...spec.options,
            env,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        const timer = setTimeout(() => {
            timedOut = true;
            try {
                child.kill();
            } catch {
                // Ignore if already exited.
            }
            if (platform !== 'win32') {
                const hardKill = setTimeout(() => {
                    try {
                        child.kill('SIGKILL');
                    } catch {
                        // Ignore.
                    }
                }, 500);
                hardKill.unref?.();
            }
        }, timeoutMs);
        timer.unref?.();

        const finish = (err, result) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            if (err)
                reject(err);
            else
                resolve(result);
        };

        child.stdout?.setEncoding('utf8');
        child.stdout?.on('data', chunk => {
            stdout += chunk;
        });

        child.stderr?.setEncoding('utf8');
        child.stderr?.on('data', chunk => {
            stderr += chunk;
        });

        child.on('error', err => {
            finish(err);
        });

        child.on('close', code => {
            if (timedOut) {
                const err = new Error(`timed out after ${Math.round(timeoutMs / 1000)}s`);
                err.code = 'ETIMEDOUT';
                finish(err);
                return;
            }
            finish(null, { code: code ?? 0, stdout, stderr });
        });
    });
}

/**
 * Collect Antigravity quota via `agy usage --json`.
 */
export async function collect(options = {}) {
    const env = options.env ?? process.env;
    const platform = options.platform ?? process.platform;
    const binary = options.binary ?? env.AGY_BIN ?? 'agy';
    const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
    const spawnFn = options.spawn ?? nodeSpawn;

    const notFoundMessage = binary === 'agy'
        ? 'agy CLI is not in PATH'
        : `agy CLI not found at AGY_BIN=${binary}`;

    try {
        let payload;
        if (typeof options.fetchPayload === 'function') {
            payload = await options.fetchPayload();
        } else {
            const resolved = resolveBinary(binary, { platform, env });
            if (!resolved)
                return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);

            const spec = buildSpawnSpec(resolved, ['usage', '--json'], { platform, env });
            const { code, stdout, stderr } = await runCommand(spec, { env, timeoutMs, spawnFn, platform });
            if (code !== 0) {
                const detail = stderr.trim() || stdout.trim();
                throw new Error(`exit ${code}${detail ? `: ${detail}` : ''}`);
            }
            payload = JSON.parse(stdout);
        }

        const windows = normalizePayload(payload);
        return makeProvider(ID, LABEL, 'ok', null, { windows });
    } catch (error) {
        if (error && error.code === 'ENOENT')
            return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
        if (error && error.code === 'ETIMEDOUT')
            return makeProvider(ID, LABEL, 'error', `agy usage --json timed out after ${Math.round(timeoutMs / 1000)}s`);
        return makeProvider(ID, LABEL, 'error', `agy usage --json: ${error?.message ?? String(error)}`);
    }
}
