import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_HOOK_PORT = 17823;
export const MAX_BODY_BYTES = 32 * 1024;
export const VALID_ACTIVITY_STATES = Object.freeze([
    'thinking',
    'coding',
    'testing',
    'waiting_approval',
    'completed',
    'error',
    'idle',
]);

const VALID_STATE_SET = new Set(VALID_ACTIVITY_STATES);
const STALE_ACTIVE_STATES = new Set(['thinking', 'coding', 'testing']);
const DEFAULT_COMPLETED_DECAY_MS = 12_000;
const DEFAULT_ACTIVE_STALE_MS = 90_000;
const DEFAULT_SESSION_POLL_MS = 5_000;

function sanitizeText(value, maxLen) {
    if (typeof value !== 'string')
        return '';
    return value.trim().slice(0, maxLen);
}

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        'Cache-Control': 'no-store',
    });
    res.end(body);
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        let done = false;

        const fail = (statusCode, message) => {
            if (done)
                return;
            done = true;
            const err = new Error(message);
            err.statusCode = statusCode;
            reject(err);
        };

        req.on('data', chunk => {
            if (done)
                return;
            total += chunk.length;
            if (total > maxBytes) {
                fail(413, `Payload exceeds ${maxBytes} bytes limit`);
                req.resume();
                return;
            }
            chunks.push(chunk);
        });

        req.on('end', () => {
            if (done)
                return;
            done = true;
            const raw = Buffer.concat(chunks).toString('utf8').trim();
            if (!raw) {
                const err = new Error('Empty request body');
                err.statusCode = 400;
                reject(err);
                return;
            }
            try {
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                    const err = new Error('Expected a JSON object');
                    err.statusCode = 400;
                    reject(err);
                    return;
                }
                resolve(parsed);
            } catch {
                const err = new Error('Invalid JSON payload');
                err.statusCode = 400;
                reject(err);
            }
        });

        req.on('error', err => fail(400, err?.message || 'Request stream error'));
    });
}

async function scanDirLatestMtime(dirPath, maxDepth = 2) {
    let latest = 0;
    try {
        const stat = await fs.stat(dirPath);
        if (!stat.isDirectory())
            return stat.mtimeMs;
        latest = stat.mtimeMs;
    } catch {
        return 0;
    }

    if (maxDepth <= 0)
        return latest;

    let entries;
    try {
        entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
        return latest;
    }

    // Cap entries inspected per directory to stay lightweight.
    const limited = entries.slice(0, 64);
    for (const entry of limited) {
        const full = path.join(dirPath, entry.name);
        try {
            const st = await fs.stat(full);
            if (st.mtimeMs > latest)
                latest = st.mtimeMs;
            if (entry.isDirectory() && maxDepth > 1) {
                const subMtime = await scanDirLatestMtime(full, maxDepth - 1);
                if (subMtime > latest)
                    latest = subMtime;
            }
        } catch {
            // Ignore transient or inaccessible files.
        }
    }
    return latest;
}

export class AgentActivityWatcher extends EventEmitter {
    constructor({
        port = DEFAULT_HOOK_PORT,
        host = '127.0.0.1',
        enableSessionWatch = false,
        sessionPollMs = DEFAULT_SESSION_POLL_MS,
        completedDecayMs = DEFAULT_COMPLETED_DECAY_MS,
        activeStaleMs = DEFAULT_ACTIVE_STALE_MS,
        watchDirs = null,
        homedir = os.homedir(),
    } = {}) {
        super();
        this._requestedPort = Number.isSafeInteger(port) && port >= 0 && port <= 65535
            ? port
            : DEFAULT_HOOK_PORT;
        this._host = host || '127.0.0.1';
        this._enableSessionWatch = Boolean(enableSessionWatch);
        this._sessionPollMs = sessionPollMs;
        this._completedDecayMs = completedDecayMs;
        this._activeStaleMs = activeStaleMs;
        this._homedir = homedir;

        this._watchDirs = watchDirs ?? {
            codex: path.join(this._homedir, '.codex'),
            claude: path.join(this._homedir, '.claude', 'projects'),
            antigravity: path.join(this._homedir, '.gemini', 'antigravity', 'brain'),
        };

        this._server = null;
        this._boundPort = null;
        this._states = new Map();
        this._decayTimers = new Map();
        this._sessionTimer = null;
        this._sessionMtimes = new Map();
        this._sessionInitialized = false;
        this._sessionScanning = false;
    }

    setRequestedPort(port) {
        if (Number.isSafeInteger(port) && port >= 0 && port <= 65535) {
            this._requestedPort = port;
        }
    }

    getPort() {
        return this._boundPort;
    }

    getStates() {
        const result = {};
        for (const [agent, entry] of this._states.entries()) {
            result[agent] = { ...entry };
        }
        return result;
    }

    _clearDecayTimer(agent) {
        const existing = this._decayTimers.get(agent);
        if (existing) {
            clearTimeout(existing);
            this._decayTimers.delete(agent);
        }
    }

    _scheduleDecay(agent, state) {
        this._clearDecayTimer(agent);

        let delayMs = 0;
        if (state === 'completed' && this._completedDecayMs > 0) {
            delayMs = this._completedDecayMs;
        } else if (STALE_ACTIVE_STATES.has(state) && this._activeStaleMs > 0) {
            delayMs = this._activeStaleMs;
        }

        if (delayMs <= 0)
            return;

        const timer = setTimeout(() => {
            this._decayTimers.delete(agent);
            const current = this._states.get(agent);
            if (!current || current.state !== state)
                return;
            this._recordActivity(agent, 'idle', '', '', 'decay');
        }, delayMs);
        timer.unref?.();
        this._decayTimers.set(agent, timer);
    }

    _recordActivity(agent, state, task = '', detail = '', source = 'hook') {
        const normalizedAgent = sanitizeText(agent, 64).toLowerCase();
        if (!normalizedAgent)
            throw new Error('Missing or invalid "agent" field');
        if (typeof state !== 'string' || !VALID_STATE_SET.has(state)) {
            throw new Error(`Invalid "state" field; expected one of: ${VALID_ACTIVITY_STATES.join(', ')}`);
        }

        const event = {
            agent: normalizedAgent,
            state,
            task: sanitizeText(task, 200),
            detail: sanitizeText(detail, 300),
            source,
            ts: Date.now(),
        };

        this._states.set(normalizedAgent, event);
        this._scheduleDecay(normalizedAgent, state);
        this.emit('activity', event);
        return event;
    }

    simulate(agent, state, detail = '', task = 'simulated') {
        return this._recordActivity(agent, state, task, detail, 'simulate');
    }

    async _pollSessionDirs() {
        if (this._sessionScanning)
            return;
        this._sessionScanning = true;
        try {
            for (const [agent, dirPath] of Object.entries(this._watchDirs)) {
                if (typeof dirPath !== 'string' || !dirPath)
                    continue;
                const latest = await scanDirLatestMtime(dirPath, 2);
                const prev = this._sessionMtimes.get(agent) ?? 0;
                if (latest > 0) {
                    this._sessionMtimes.set(agent, latest);
                }
                if (this._sessionInitialized && latest > prev && prev > 0) {
                    this._recordActivity(
                        agent,
                        'coding',
                        'session-activity',
                        'Active local session file updated',
                        'session-watch',
                    );
                }
            }
            this._sessionInitialized = true;
        } finally {
            this._sessionScanning = false;
        }
    }

    async _handleRequest(req, res) {
        const url = new URL(req.url || '/', `http://${this._host}`);
        const method = (req.method || 'GET').toUpperCase();

        if (method === 'GET' && url.pathname === '/health') {
            sendJson(res, 200, {
                ok: true,
                port: this._boundPort,
                states: this.getStates(),
            });
            return;
        }

        if (method === 'POST' && url.pathname === '/event') {
            try {
                const payload = await readJsonBody(req, MAX_BODY_BYTES);
                const event = this._recordActivity(
                    payload.agent,
                    payload.state,
                    payload.task ?? '',
                    payload.detail ?? '',
                    'hook',
                );
                sendJson(res, 200, { ok: true, event });
            } catch (error) {
                const statusCode = Number.isSafeInteger(error?.statusCode) ? error.statusCode : 400;
                sendJson(res, statusCode, { ok: false, error: error?.message || 'Bad request' });
            }
            return;
        }

        sendJson(res, 404, { ok: false, error: 'Not found' });
    }

    _listenOn(server, port) {
        return new Promise((resolve, reject) => {
            const onError = err => {
                server.removeListener('listening', onListening);
                reject(err);
            };
            const onListening = () => {
                server.removeListener('error', onError);
                const addr = server.address();
                resolve(typeof addr === 'object' && addr ? addr.port : port);
            };
            server.once('error', onError);
            server.once('listening', onListening);
            server.listen(port, this._host);
        });
    }

    async start() {
        if (this._server)
            return { port: this._boundPort };

        const server = http.createServer((req, res) => {
            this._handleRequest(req, res).catch(err => {
                if (!res.headersSent) {
                    sendJson(res, 500, { ok: false, error: err?.message || 'Internal error' });
                }
            });
        });

        try {
            this._boundPort = await this._listenOn(server, this._requestedPort);
        } catch (error) {
            if (error && error.code === 'EADDRINUSE' && this._requestedPort !== 0) {
                this._boundPort = await this._listenOn(server, 0);
            } else {
                server.close();
                throw error;
            }
        }

        this._server = server;

        if (this._enableSessionWatch && this._sessionPollMs > 0) {
            this._sessionInitialized = false;
            void this._pollSessionDirs().catch(() => {});
            this._sessionTimer = setInterval(() => {
                void this._pollSessionDirs().catch(() => {});
            }, this._sessionPollMs);
            this._sessionTimer.unref?.();
        }

        return { port: this._boundPort };
    }

    async stop() {
        for (const timer of this._decayTimers.values()) {
            clearTimeout(timer);
        }
        this._decayTimers.clear();

        if (this._sessionTimer) {
            clearInterval(this._sessionTimer);
            this._sessionTimer = null;
        }

        const server = this._server;
        this._server = null;
        this._boundPort = null;

        if (!server)
            return;

        await new Promise(resolve => {
            server.close(() => resolve());
            server.closeAllConnections?.();
        });
    }

    getHookSnippets(port = this._boundPort ?? this._requestedPort) {
        const p = Number.isSafeInteger(port) && port > 0 ? port : DEFAULT_HOOK_PORT;
        const endpoint = `http://127.0.0.1:${p}/event`;
        const healthUrl = `http://127.0.0.1:${p}/health`;

        const powershell = `Invoke-RestMethod -Uri '${endpoint}' -Method Post -ContentType 'application/json' -Body '{"agent":"codex","state":"coding","task":"refactor","detail":"Editing collector"}'`;
        const curl = `curl -sS -X POST '${endpoint}' -H 'Content-Type: application/json' -d '{"agent":"codex","state":"coding","task":"refactor","detail":"Editing collector"}'`;

        const claude = JSON.stringify({
            hooks: {
                PreToolUse: [
                    {
                        hooks: [
                            {
                                type: 'command',
                                command: `curl -sS -X POST ${endpoint} -H "Content-Type: application/json" -d '{"agent":"claude","state":"coding","task":"tool","detail":"Running tool"}' || true`,
                            },
                        ],
                    },
                ],
                Stop: [
                    {
                        hooks: [
                            {
                                type: 'command',
                                command: `curl -sS -X POST ${endpoint} -H "Content-Type: application/json" -d '{"agent":"claude","state":"completed","task":"turn","detail":"Turn completed"}' || true`,
                            },
                        ],
                    },
                ],
            },
        }, null, 2);

        const codex = `# Add to Codex notify command or wrapper script:\n${powershell}`;
        const antigravity = `# Notify AI Pet when Antigravity agent starts or finishes a task:\ncurl -sS -X POST '${endpoint}' -H 'Content-Type: application/json' -d '{"agent":"antigravity","state":"thinking","task":"agent-turn","detail":"Planning edits"}'`;

        return {
            port: p,
            endpoint,
            healthUrl,
            powershell,
            curl,
            claude,
            codex,
            antigravity,
        };
    }
}
