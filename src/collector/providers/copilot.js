import { spawn as nodeSpawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildSpawnSpec, killProcessTree, resolveBinary } from '../processUtils.js';
import { makeProvider, makeWindow } from '../storage.js';

export const ID = 'copilot';
export const LABEL = 'GitHub Copilot';
export const TIMEOUT_MS = 6_000;

const FIVE_HOUR_MINS = 300;
const AUTH_USER_RE = /Logged in to [^\s]+ account ([^\s(]+)/i;

function defaultHostsFile(options, env, platform) {
    if (options.hostsFile === null)
        return null;
    if (typeof options.hostsFile === 'string' && options.hostsFile.trim())
        return options.hostsFile.trim();
    if (platform === 'win32') {
        const appData = typeof env.APPDATA === 'string' && env.APPDATA.trim() ? env.APPDATA.trim() : null;
        return appData ? path.win32.join(appData, 'GitHub CLI', 'hosts.yml') : null;
    }
    const home = typeof env.HOME === 'string' && env.HOME.trim() ? env.HOME.trim() : null;
    return home ? path.posix.join(home, '.config', 'gh', 'hosts.yml') : null;
}

export async function readGhHostsLogin(hostsPath) {
    if (!hostsPath)
        return null;
    try {
        const raw = await fs.readFile(hostsPath, 'utf8');
        if (!/^github\.com\s*:/m.test(raw))
            return null;
        const userMatch = /^\s+user:\s*([^\s#]+)/m.exec(raw);
        const hasToken = /^\s+oauth_token:\s*\S+/m.test(raw);
        const user = userMatch ? userMatch[1].replace(/^['"]|['"]$/g, '') : null;
        if (!user && !hasToken)
            return null;
        return { authenticated: true, user };
    } catch {
        return null;
    }
}

function runGhAuthStatus(spec, { env, timeoutMs, spawnFn, platform }) {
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

        const timer = setTimeout(() => {
            timedOut = true;
            void killProcessTree(child, { platform }).finally(() => {
                const err = new Error(`gh auth status timed out after ${Math.round(timeoutMs / 1000)}s`);
                err.code = 'ETIMEDOUT';
                finish(err);
            });
        }, timeoutMs);
        timer.unref?.();

        child.stdout?.setEncoding('utf8');
        child.stdout?.on('data', chunk => {
            if (stdout.length < 4096)
                stdout += chunk;
        });

        child.stderr?.setEncoding('utf8');
        child.stderr?.on('data', chunk => {
            if (stderr.length < 4096)
                stderr += chunk;
        });

        child.on('error', err => finish(err));
        child.on('close', code => {
            if (timedOut) {
                const err = new Error(`gh auth status timed out after ${Math.round(timeoutMs / 1000)}s`);
                err.code = 'ETIMEDOUT';
                finish(err);
                return;
            }
            finish(null, { code: code ?? 0, stdout, stderr });
        });
    });
}

/**
 * Collect GitHub Copilot / GitHub CLI authentication readiness as a Schema v1 provider.
 */
export async function collect(options = {}) {
    const env = options.env ?? process.env;
    const platform = options.platform ?? process.platform;
    const customPath = typeof options.customPath === 'string' && options.customPath.trim()
        ? options.customPath.trim()
        : null;
    const binary = options.binary ?? env.COPILOT_BIN ?? 'gh';
    const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
    const spawnFn = options.spawn ?? nodeSpawn;

    const notFoundMessage = customPath
        ? `gh CLI not found at ${customPath}`
        : binary === 'gh'
            ? 'gh CLI is not in PATH'
            : `gh CLI not found at COPILOT_BIN=${binary}`;

    const hostsLogin = await readGhHostsLogin(defaultHostsFile(options, env, platform));

    try {
        if (typeof options.checkAuth === 'function') {
            const status = await options.checkAuth();
            if (status?.authenticated) {
                const planType = status.user ? `gh:${status.user}` : 'CLI';
                return makeProvider(ID, LABEL, 'ok', null, {
                    planType,
                    windows: [makeWindow('cli_ready', 'Copilot Ready', 0, 100, FIVE_HOUR_MINS, null)],
                });
            }
            return makeProvider(ID, LABEL, 'unavailable', status?.error || 'GitHub CLI not logged in (run gh auth login)');
        }

        const resolved = resolveBinary(binary, {
            platform,
            env,
            customPath,
            includeFallbacks: options.includeFallbacks ?? true,
            fallbackDirs: options.fallbackDirs ?? null,
        });

        if (!resolved) {
            if (hostsLogin?.authenticated) {
                return makeProvider(ID, LABEL, 'ok', null, {
                    planType: hostsLogin.user ? `gh:${hostsLogin.user}` : 'Auth Cached',
                    windows: [makeWindow('cli_ready', 'Copilot Ready', 0, 100, FIVE_HOUR_MINS, null)],
                });
            }
            return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
        }

        const spec = buildSpawnSpec(resolved, ['auth', 'status'], { platform, env });
        const { code, stdout, stderr } = await runGhAuthStatus(spec, { env, timeoutMs, spawnFn, platform });
        const combined = `${stdout}\n${stderr}`;

        if (code === 0) {
            const match = AUTH_USER_RE.exec(combined);
            const user = match?.[1] ?? hostsLogin?.user ?? null;
            return makeProvider(ID, LABEL, 'ok', null, {
                planType: user ? `gh:${user}` : 'CLI',
                windows: [makeWindow('cli_ready', 'Copilot Ready', 0, 100, FIVE_HOUR_MINS, null)],
            });
        }

        if (hostsLogin?.authenticated) {
            return makeProvider(ID, LABEL, 'ok', null, {
                planType: hostsLogin.user ? `gh:${hostsLogin.user}` : 'Auth Cached',
                windows: [makeWindow('cli_ready', 'Copilot Ready', 0, 100, FIVE_HOUR_MINS, null)],
            });
        }

        return makeProvider(ID, LABEL, 'unavailable', 'GitHub CLI not logged in (run gh auth login)');
    } catch (error) {
        if (hostsLogin?.authenticated) {
            return makeProvider(ID, LABEL, 'ok', null, {
                planType: hostsLogin.user ? `gh:${hostsLogin.user}` : 'Auth Cached',
                windows: [makeWindow('cli_ready', 'Copilot Ready', 0, 100, FIVE_HOUR_MINS, null)],
            });
        }
        if (error && error.code === 'ENOENT')
            return makeProvider(ID, LABEL, 'unavailable', notFoundMessage);
        return makeProvider(ID, LABEL, 'error', `gh auth status: ${error?.message ?? String(error)}`);
    }
}
