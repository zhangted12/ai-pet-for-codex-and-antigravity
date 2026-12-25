import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
    buildSpawnSpec,
    collect as collectCodex,
    normalizeSnapshot,
    parseResetCards,
    resolveBinary,
} from '../src/collector/codex.js';
import {
    collect as collectAntigravity,
    normalizePayload,
} from '../src/collector/antigravity.js';
import {
    CODEX_URL,
    collectResets,
    DAY,
    EMPTY,
    HISTORY_URL,
    NEXT_URL,
    parseArchive,
    parseCodex,
    parseGemini,
    parseNextReset,
    parseRank,
    RANK_URL,
    updateProduct,
    WEEK,
} from '../src/collector/resets.js';
import {
    defaultDataDir,
    readJsonSafe,
    writeJsonAtomic,
    writeStateEnvelope,
} from '../src/collector/storage.js';
import { CollectorService } from '../src/collector/index.js';
import { activeEvent } from '../src/shared/resetLines.js';

// --- Codex resetCards & snapshot tests (parity with tests/test_codex_cards.py) ---

test('codex parseResetCards parity with tests/test_codex_cards.py', () => {
    const NOW = 1798076661;
    const LIMIT = NOW + 72 * 3600;
    const card = expiry => ({ status: 'available', expiresAt: expiry, id: 'not-for-cache' });

    const rows = [
        card(LIMIT + 1),
        card(NOW),
        card(LIMIT),
        card(NOW - 1),
        { ...card(NOW + 1), status: 'consumed' },
    ];
    assert.deepEqual(
        parseResetCards({ availableCount: 5, credits: rows }, NOW),
        { count: 2, nearestExpiresAt: LIMIT, expiringSoon: true, expirations: [LIMIT, LIMIT + 1] },
    );

    const beyond72h = parseResetCards({ availableCount: 1, credits: [card(LIMIT + 1)] }, NOW);
    assert.equal(beyond72h.expiringSoon, false);
    assert.equal(beyond72h.count, 1);

    const empty = { count: 0, nearestExpiresAt: null, expiringSoon: false, expirations: [] };
    for (const raw of [
        null,
        {},
        { availableCount: true },
        { availableCount: '1' },
        { availableCount: 1, credits: 'bad' },
        { availableCount: 1, credits: [{}] },
        { availableCount: 1, credits: [card('tomorrow')] },
        { availableCount: 1, credits: [card(NOW)] },
    ]) {
        assert.deepEqual(parseResetCards(raw, NOW), empty);
    }

    for (const details of [null, [card(null)]]) {
        const res = parseResetCards({ availableCount: 2, credits: details }, NOW);
        assert.equal(res.count, 2);
        assert.equal(res.nearestExpiresAt, null);
        assert.equal(res.expiringSoon, false);
    }

    const partial = parseResetCards({ availableCount: 3, credits: [card(LIMIT)] }, NOW);
    assert.equal(partial.count, 3);
    assert.equal(partial.nearestExpiresAt, LIMIT);
});

test('codex normalizeSnapshot and collect keep both windows and handle malformed resetCards', async () => {
    const LIMIT = 1798076661 + 72 * 3600;
    const win = { usedPercent: 20, windowDurationMins: 300, resetsAt: LIMIT };
    const snapshot = {
        planType: 'plus',
        primary: win,
        secondary: { ...win, windowDurationMins: 10080 },
    };

    const norm = normalizeSnapshot(snapshot);
    assert.equal(norm.planType, 'plus');
    assert.deepEqual(norm.windows.map(w => w.remainingPercent), [80, 80]);

    for (const extra of [{}, { rateLimitResetCredits: { availableCount: 1, credits: [null] } }]) {
        const res = await collectCodex({
            rpcClient: async () => ({ rateLimits: snapshot, ...extra }),
        });
        assert.equal(res.status, 'ok');
        assert.equal(res.resetCards.count, 0);
        assert.deepEqual(res.windows.map(w => w.remainingPercent), [80, 80]);
    }
});

test('codex Windows binary resolution and spawn spec safety (windowsHide + .cmd shim preference)', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-pet-winbin-'));
    try {
        // Simulate npm global bin directory having both extensionless bash shim `codex` and `codex.cmd`
        const shim = path.join(tmpDir, 'codex');
        const cmd = path.join(tmpDir, 'codex.cmd');
        await fs.writeFile(shim, '#!/bin/sh\n');
        await fs.writeFile(cmd, '@echo off\r\n');

        // Explicit path without extension must prefer .cmd over extensionless bash shim on win32
        const resolvedDirect = resolveBinary(shim, { platform: 'win32', env: { PATHEXT: '.EXE;.CMD;.BAT' } });
        assert.equal(resolvedDirect, cmd);

        // Explicit .cmd path resolves directly; unknown binary in PATH returns null
        assert.equal(resolveBinary(cmd, { platform: 'win32', env: { PATHEXT: '.EXE;.CMD;.BAT' } }), cmd);
        assert.equal(resolveBinary('nonexistent-codex-bin', { platform: 'win32', env: { PATH: tmpDir } }), null);

        // Spawn spec for .cmd wraps in cmd.exe /d /s /c with windowsHide: true
        const cmdSpec = buildSpawnSpec('C:\\Program Files\\npm\\codex.cmd', ['app-server', '--listen', 'stdio://'], {
            platform: 'win32',
            env: { ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
        });
        assert.equal(cmdSpec.command, 'C:\\Windows\\System32\\cmd.exe');
        assert.deepEqual(cmdSpec.args.slice(0, 3), ['/d', '/s', '/c']);
        assert.equal(cmdSpec.options.windowsHide, true);
        assert.equal(cmdSpec.options.windowsVerbatimArguments, true);

        // Spawn spec for .exe uses direct execution with windowsHide: true
        const exeSpec = buildSpawnSpec('C:\\Tools\\codex.exe', ['app-server'], { platform: 'win32' });
        assert.equal(exeSpec.command, 'C:\\Tools\\codex.exe');
        assert.equal(exeSpec.options.windowsHide, true);
    } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
    }
});

// --- Antigravity tests ---

test('antigravity normalizePayload and collect normalize groups/buckets and validate inputs', async () => {
    const payload = {
        status: 'SUCCESS',
        command: {
            data: {
                groups: [
                    {
                        name: 'Gemini 2.5 Pro',
                        buckets: [
                            {
                                id: 'g5h',
                                name: '5h',
                                window: '5h',
                                remaining_fraction: 0.825,
                                reset_time: '2026-12-25T18:00:00Z',
                            },
                            {
                                id: 'gcount',
                                name: 'Count',
                                window: 'daily',
                                reset_time: null,
                            },
                        ],
                    },
                ],
            },
        },
    };

    const windows = normalizePayload(payload);
    assert.equal(windows.length, 2);
    assert.equal(windows[0].label, 'Gemini 2.5 Pro · 5h');
    assert.equal(windows[0].remainingPercent, 82.5);
    assert.equal(windows[0].usedPercent, 17.5);
    assert.equal(windows[0].windowDurationMins, 300);
    assert.equal(windows[0].resetsAt, Math.trunc(Date.parse('2026-12-25T18:00:00Z') / 1000));
    assert.equal(windows[1].remainingPercent, null);
    assert.equal(windows[1].usedPercent, null);
    assert.equal(windows[1].windowDurationMins, null);

    // Reject missing timezone
    assert.throws(() => normalizePayload({
        status: 'SUCCESS',
        command: {
            data: {
                groups: [{
                    name: 'Gemini',
                    buckets: [{ id: 'b', name: '5h', window: '5h', reset_time: '2026-12-25T18:00:00' }],
                }],
            },
        },
    }), /no timezone/);

    // Reject failed status
    assert.throws(() => normalizePayload({ status: 'ERROR', response: 'Not signed in' }), /Not signed in/);

    const okEntry = await collectAntigravity({ fetchPayload: async () => payload });
    assert.equal(okEntry.status, 'ok');
    assert.equal(okEntry.windows.length, 2);
});

// --- Public resets parser & lifecycle tests (parity with tests/test_resets.py) ---

test('resets.js parity with tests/test_resets.py and flavor-filtered fetching', async () => {
    const POST = 'https://x.com/thsottiaux/status/123';
    const TIME = '2026-12-19T22:21:11Z';
    const NOW = 1797718871;
    const CODEX = {
        published_at: TIME, source_url: POST, summary: 'Back to 100%', confidence: 'high',
        type: 'public-social-confirmed', confirmation_track: 'official', credit_kind: 'cycle',
    };
    const GEMINI = {
        announcedAt: TIME, source: 'https://x.com/_mohansolo/status/124',
        scope: 'antigravity', kind: 'quota_reset', title: { zh: '重置' }, planScope: 'paid',
        author: '@_mohansolo', quote: 'Resetting Gemini quota',
    };
    const NEXT = {
        lifecycle: 'confirmed', resetType: 'automatic_global', eventId: 'global-1',
        confirmedAt: TIME, sourceUrl: POST, summary: { zh: '已确认' },
        verificationStatus: 'primary_verified', evidence: [{ sourceUrl: POST }],
    };
    const PLAN = {
        ...NEXT, lifecycle: 'announced', announcementAt: '2026-12-18T22:21:11Z',
        confirmedAt: null, expectedAt: TIME,
    };
    const STATUS = { sources: [CODEX_URL], errors: [] };
    const READY = { ...EMPTY, initialized: true };
    const feed = (...events) => parseArchive('codex', { events, possibleSignals: [] });

    // Codex filters & untrusted URL rejection
    const codexEvents = parseCodex({
        events: [
            CODEX,
            { ...CODEX, credit_kind: 'banked' },
            { ...CODEX, published_at: null },
            { ...CODEX, confirmation_track: 'community_unconfirmed' },
        ],
    });
    assert.equal(codexEvents.length, 1);
    assert.equal(codexEvents[0].author, '@thsottiaux');
    assert.equal(codexEvents[0].published_at, NOW);
    assert.throws(() => parseCodex({ events: [{ ...CODEX, source_url: 'file:///tmp/untrusted' }] }));

    // Gemini rolling_out without planScope -> confirmed
    const current = { ...GEMINI, quote: 'Santa is in town with gifts, resetting Gemini quota on Antigravity' };
    delete current.planScope;
    const ag = {
        eventType: 'extra_public_reset', eventId: 'antigravity-124', modelScope: { gemini: true },
        affectedUsers: 'unknown', lifecycle: 'rolling_out', expectedAt: null, announcementAt: TIME,
        confirmedAt: null, evidence: [{ sourceUrl: current.source, author: '_mohansolo', text: current.quote }],
    };
    const agRows = parseArchive('antigravity', { events: [ag] });
    assert.equal(parseGemini([current])[0].scope, 'unknown');
    const rollingState = updateProduct(READY, [...agRows, ...parseGemini([current])], STATUS, NOW);
    assert.deepEqual(rollingState.events.map(e => e.phase), ['pending']);
    assert.equal(rollingState.events[0].rollingOut, true);
    assert.equal(rollingState.new_events.length, 0);

    const agConfirmed = parseArchive('antigravity', {
        events: [{ ...ag, lifecycle: 'confirmed', confirmedAt: TIME }],
    });
    for (const combined of [[...agConfirmed, ...parseGemini([current])], [...parseGemini([current]), ...agConfirmed]]) {
        assert.equal(updateProduct(rollingState, combined, STATUS, NOW).state, 'just_reset_24h');
    }

    // Rank fallback + deduplication when primary returns
    const rankEvents = parseRank('<p>Latest recorded reset: <strong>Sat, Dec 19, 2026, 22:21 UTC</strong></p>');
    assert.equal(rankEvents[0].stage, 'pending');
    const rankState = updateProduct(READY, rankEvents, { sources: [RANK_URL], errors: [] }, NOW);
    assert.equal(rankState.new_events.length, 0);
    const restored = updateProduct(rankState, parseGemini([GEMINI]), STATUS, NOW + 300);
    assert.equal(restored.events.length, 1);
    assert.equal(restored.events[0].id, '124');
    assert.throws(() => parseRank('Access denied'));

    // Window transitions: normal -> upcoming_7d -> pending -> just_reset_24h -> dedup
    const planFeed = feed({ ...PLAN, announcementAt: '2026-12-01T00:00:00Z' });
    let st = updateProduct(READY, planFeed, STATUS, NOW - WEEK - 1);
    assert.equal(st.state, 'normal');
    st = updateProduct(st, planFeed, STATUS, NOW - WEEK);
    assert.equal(st.new_events[0].phase, 'upcoming_7d');
    st = updateProduct(st, planFeed, STATUS, NOW - 1);
    assert.equal(st.new_events.length, 0);
    st = updateProduct(st, [], STATUS, NOW);
    assert.equal(st.events[0].phase, 'pending');
    const combined = [...feed(NEXT), ...parseCodex({ events: [CODEX] })];
    st = updateProduct(st, combined, STATUS, NOW + 60);
    assert.equal(st.new_events.length, 1);
    assert.equal(st.state, 'just_reset_24h');
    assert.equal(updateProduct(st, combined, STATUS, NOW + 300).new_events.length, 0);

    // Future confirmation requires fresh evidence
    let futureSt = updateProduct(READY, feed(NEXT), STATUS, NOW - 60);
    assert.equal(futureSt.events[0].phase, 'pending');
    const offlineSt = updateProduct(futureSt, [], { sources: [], errors: ['timeout'] }, NOW);
    assert.equal(offlineSt.state, 'normal');
    assert.equal(updateProduct(offlineSt, feed(NEXT), STATUS, NOW).state, 'just_reset_24h');

    // Flavor-filtered collectResets: gpt only fetches codex URLs, gemini only fetches antigravity URLs
    const codexFetched = [];
    const gptResets = await collectResets(['codex'], {}, NOW, {
        fetchSource: async url => {
            codexFetched.push(url);
            if (url === NEXT_URL) return { latestConfirmedGlobal: NEXT };
            throw new Error('skip');
        },
    });
    assert.deepEqual(Object.keys(gptResets), ['codex']);
    assert.ok(codexFetched.every(u => !u.includes('gemini') && !u.includes('antigravity') && !u.includes('opentherank')));

    const geminiFetched = [];
    const geminiResets = await collectResets(['antigravity'], {}, NOW, {
        fetchSource: async url => {
            geminiFetched.push(url);
            if (url === HISTORY_URL) return { events: [GEMINI] };
            throw new Error('skip');
        },
    });
    assert.deepEqual(Object.keys(geminiResets), ['antigravity']);
    assert.ok(geminiFetched.every(u => !u.includes('codexreset')));
});

// --- Windows-safe atomic storage tests ---

test('storage.js handles %LOCALAPPDATA%, atomic rename retries on Windows locks, and temp cleanup', async () => {
    assert.equal(
        defaultDataDir('gpt', { platform: 'win32', env: { LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local' } }),
        'C:\\Users\\Alice\\AppData\\Local\\ai-pet-gpt',
    );
    assert.equal(
        defaultDataDir('gemini', { platform: 'win32', env: {}, homedir: 'C:\\Users\\Alice' }),
        'C:\\Users\\Alice\\AppData\\Local\\AppData\\Local\\ai-pet-gemini'.replace('AppData\\Local\\AppData\\Local', 'AppData\\Local'),
    );
    assert.equal(
        defaultDataDir('both', { platform: 'linux', homedir: '/home/alice' }),
        '/home/alice/.cache/ai-pet',
    );

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-pet-storage-'));
    try {
        const target = path.join(tmpDir, 'state.json');
        assert.equal(await readJsonSafe(target), null);

        // Retry rename on transient EPERM / EBUSY
        let attempts = 0;
        await writeJsonAtomic(target, { ok: true }, {
            retryDelaysMs: [1, 1, 1],
            renameFn: async (src, dst) => {
                attempts += 1;
                if (attempts <= 2) {
                    const err = new Error('locked');
                    err.code = attempts === 1 ? 'EPERM' : 'EBUSY';
                    throw err;
                }
                return fs.rename(src, dst);
            },
        });
        assert.equal(attempts, 3);
        assert.deepEqual(await readJsonSafe(target), { ok: true });

        // Failed rename cleans up temp file
        await assert.rejects(
            writeJsonAtomic(target, { fail: true }, {
                retryDelaysMs: [1],
                renameFn: async () => {
                    const err = new Error('still locked');
                    err.code = 'EACCES';
                    throw err;
                },
            }),
            /still locked/,
        );
        const remainingFiles = await fs.readdir(tmpDir);
        assert.deepEqual(remainingFiles, ['state.json']);

        // writeStateEnvelope produces schemaVersion 1
        const envPath = path.join(tmpDir, 'quota.json');
        const env = await writeStateEnvelope(envPath, { codex: { id: 'codex' } });
        assert.equal(env.schemaVersion, 1);
        assert.match(env.updatedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
        assert.deepEqual((await readJsonSafe(envPath)).providers, { codex: { id: 'codex' } });
    } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
    }
});

// --- CollectorService integration tests ---

test('CollectorService filters by flavor, persists numeric cardReminders, and handles manual reset confirmation', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-pet-svc-'));
    try {
        let nowSec = 1_798_000_000;
        const calledCollectors = [];
        const pending = {
            id: '123', posts: ['123'], url: 'https://x.com/_mohansolo/status/123',
            author: '@_mohansolo', at: nowSec, expires: nowSec + 3600, stage: 'pending', phase: 'pending',
        };
        let upstreamEvents = [pending];

        const service = new CollectorService({
            flavor: 'gemini',
            dataDir: tmpDir,
            pollIntervalMs: 0,
            resetIntervalMs: 0,
            now: () => nowSec,
            collectors: {
                codex: async () => { calledCollectors.push('codex'); return { id: 'codex', label: 'Codex', status: 'ok', error: null, planType: null, windows: [], updatedAt: '2026-12-25T00:00:00Z' }; },
                antigravity: async () => { calledCollectors.push('antigravity'); return { id: 'antigravity', label: 'Antigravity', status: 'ok', error: null, planType: null, windows: [], updatedAt: '2026-12-25T00:00:00Z' }; },
            },
            resetCollector: async (providerIds) => {
                assert.deepEqual(providerIds, ['antigravity']);
                return {
                    antigravity: {
                        state: 'normal',
                        events: upstreamEvents,
                        seen: [],
                        new_events: [],
                        initialized: true,
                        source_status: { sources: ['test'], errors: [] },
                    },
                };
            },
        });

        await service.refreshNow();
        assert.deepEqual(calledCollectors, ['antigravity']);
        assert.deepEqual(service.getQuotaProviders().map(p => p.id), ['antigravity']);

        await service.refreshResets();

        // Non-pending / wrong-provider / personal window IDs cannot be confirmed
        await service.confirmReset('codex', '123');
        await service.confirmReset('antigravity', 'gemini-weekly');
        assert.equal(await readJsonSafe(service.manualResetsFile), null);

        // Confirm valid pending event
        const emitted = [];
        service.on('resets', payload => emitted.push(payload));
        await service.confirmReset('antigravity', '123');
        // Second click is a no-op (already confirmed)
        await service.confirmReset('antigravity', '123');
        assert.equal(emitted.length, 1);
        assert.equal(emitted[0].providers.antigravity.state, 'just_reset_24h');
        assert.equal(emitted[0].providers.antigravity.events[0].manual, true);

        // Upstream disappearance preserves manual confirmation for 24h
        upstreamEvents = [];
        await service.refreshResets();
        assert.equal(activeEvent(service.getResetProviders().antigravity, nowSec * 1000)?.manual, true);

        // UI state persists numeric cardReminders across reload
        await service.saveUiState({
            size: 120,
            wanderMode: false,
            position: { x: 100, y: 200 },
            cardReminders: [1798258743, 1798258743, 1798259000, 'bad', -5],
        });
        assert.deepEqual(service.getUiState().cardReminders, [1798258743, 1798259000]);

        const reloaded = new CollectorService({
            flavor: 'gemini',
            dataDir: tmpDir,
            pollIntervalMs: 0,
            resetIntervalMs: 0,
            now: () => nowSec,
            collectors: { antigravity: async () => service.getQuotaProviders()[0] },
            resetCollector: async () => ({ antigravity: service.getResetProviders().antigravity }),
        });
        await reloaded._loadPersistedState();
        assert.equal(reloaded.getUiState().size, 120);
        assert.equal(reloaded.getUiState().wanderMode, false);
        assert.deepEqual(reloaded.getUiState().cardReminders, [1798258743, 1798259000]);
        assert.equal(activeEvent(reloaded.getResetProviders().antigravity, nowSec * 1000)?.manual, true);

        // Exact 24h boundary expires manual confirmation
        nowSec += DAY;
        await reloaded._loadPersistedState();
        assert.equal(reloaded.getResetProviders().antigravity.state, 'normal');
        assert.equal(reloaded.getResetProviders().antigravity.events.length, 0);

        service.stop();
        reloaded.stop();
    } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
    }
});
