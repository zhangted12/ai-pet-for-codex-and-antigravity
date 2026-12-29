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
import { activeEvent, bursts, skit, visibleEvents } from '../src/shared/resetLines.js';
import { PetDirector } from '../src/behavior/petDirector.js';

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

// --- Public resets parser & lifecycle tests (parity with fd27d02 tests/test_resets.py) ---

test('resets.js parity with fd27d02 tests/test_resets.py and flavor-filtered fetching', async () => {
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

    // NextReset confirmation note links back to original announcement X post without celebrating
    const note = 'https://nextreset.org/codex-reset-20261229.txt';
    const noteEvidence = [
        { role: 'announcement', sourceUrl: POST },
        { role: 'confirmation', sourceUrl: note },
    ];
    const noteRows = feed({ ...NEXT, sourceUrl: note, evidence: noteEvidence });
    const noteState = updateProduct(READY, noteRows, STATUS, NOW);
    assert.equal(noteState.events[0].url, POST);
    assert.equal(noteState.events[0].phase, 'pending');
    assert.equal(noteState.new_events.length, 0);
    assert.equal(noteState.state, 'normal');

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

    // Gemini rolling_out -> confirmed never auto-promotes to just_reset_24h or new_events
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
        const updated = updateProduct(rollingState, combined, STATUS, NOW);
        assert.equal(updated.state, 'normal');
        assert.deepEqual(updated.events.map(e => e.stage), ['confirmed']);
        assert.deepEqual(updated.events.map(e => e.phase), ['pending']);
        assert.equal(updated.new_events.length, 0);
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

    // Baseline expiry & outage: stays pending until DAY, never just_reset_24h
    const failed = [[], { sources: [], errors: ['unreachable'] }];
    let expSt = updateProduct(EMPTY, ...failed, NOW - 10);
    assert.equal(expSt.initialized, false);
    expSt = updateProduct(expSt, feed(NEXT), STATUS, NOW);
    assert.equal(expSt.new_events.length, 0);
    expSt = updateProduct(expSt, ...failed, NOW + DAY - 1);
    assert.equal(expSt.state, 'normal');
    assert.equal(expSt.events[0].phase, 'pending');
    expSt = updateProduct(expSt, ...failed, NOW + DAY);
    assert.equal(expSt.state, 'normal');
    assert.equal(expSt.events.length, 0);

    // Window transitions: normal -> upcoming_7d (new_events) -> pending -> confirmed stays pending/normal (no new_events)
    const planFeed = feed({ ...PLAN, announcementAt: '2026-12-01T00:00:00Z' });
    let st = updateProduct(READY, planFeed, STATUS, NOW - WEEK - 1);
    assert.equal(st.state, 'normal');
    st = updateProduct(st, planFeed, STATUS, NOW - WEEK);
    assert.equal(st.state, 'upcoming_7d');
    assert.equal(st.new_events[0].phase, 'upcoming_7d');
    st = updateProduct(st, planFeed, STATUS, NOW - 1);
    assert.equal(st.new_events.length, 0);
    st = updateProduct(st, [], STATUS, NOW);
    assert.equal(st.events[0].phase, 'pending');
    assert.equal(st.state, 'normal');
    const combined = [...feed(NEXT), ...parseCodex({ events: [CODEX] })];
    st = updateProduct(st, combined, STATUS, NOW + 60);
    assert.equal(st.new_events.length, 0);
    assert.equal(st.state, 'normal');
    assert.equal(st.events[0].stage, 'confirmed');
    assert.equal(st.events[0].phase, 'pending');
    assert.equal(updateProduct(st, combined, STATUS, NOW + 300).new_events.length, 0);

    // Future confirmation has phase 'normal' until published_at passes and fresh evidence arrives
    const futureSt = updateProduct(READY, feed(NEXT), STATUS, NOW - 60);
    assert.equal(futureSt.events[0].phase, 'normal');
    const offlineSt = updateProduct(futureSt, [], { sources: [], errors: ['timeout'] }, NOW);
    assert.equal(offlineSt.state, 'normal');
    assert.equal(offlineSt.new_events.length, 0);
    const refreshedSt = updateProduct(offlineSt, feed(NEXT), STATUS, NOW);
    assert.equal(refreshedSt.events[0].stage, 'confirmed');
    assert.equal(refreshedSt.events[0].phase, 'pending');
    assert.equal(refreshedSt.new_events.length, 0);

    // possibleSignals cap expires at min(until, at + DAY)
    const longUntil = '2026-12-25T22:21:11Z';
    const signalRows = parseArchive('codex', {
        events: [],
        possibleSignals: [{
            resetType: 'automatic_global',
            lastSupportingEvidenceAt: TIME,
            expiresAt: longUntil,
            evidence: NEXT.evidence,
            summary: NEXT.summary,
        }],
    });
    assert.equal(signalRows[0].expires, NOW + DAY);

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
        'C:\\Users\\Alice\\AppData\\Local\\ai-pet-gemini',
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

// --- CollectorService integration & fd27d02 manual reset parity tests ---

test('CollectorService filters by flavor, persists numeric cardReminders, and migrates legacy manual-resets.json', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-pet-svc-'));
    try {
        let nowSec = 1_798_000_000;
        const calledCollectors = [];
        const pending = {
            id: '123', posts: ['123'], url: 'https://x.com/_mohansolo/status/123',
            author: '@_mohansolo', at: nowSec, expires: nowSec + 3600, stage: 'pending', phase: 'pending',
        };

        // Seed legacy manual-resets.json format (posts/url instead of handledIds)
        await writeJsonAtomic(path.join(tmpDir, 'manual-resets.json'), [{
            provider: 'antigravity',
            eventId: '123',
            confirmedAt: nowSec - 60,
            posts: ['123', '456'],
            url: pending.url,
            author: pending.author,
        }]);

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
                        events: [pending],
                        seen: [],
                        new_events: [],
                        initialized: true,
                        source_status: { sources: ['test'], errors: [] },
                    },
                };
            },
        });

        await service._loadPersistedState();
        // Legacy manual record migrated handledIds cleanly even before resets.json exists
        assert.equal(activeEvent(service.getResetProviders().antigravity, nowSec * 1000)?.manual, true);
        assert.deepEqual(service.getResetProviders().antigravity.handled, ['123', '123', '456']);

        await service.refreshNow();
        assert.deepEqual(calledCollectors, ['antigravity']);
        assert.deepEqual(service.getQuotaProviders().map(p => p.id), ['antigravity']);

        // Pending signal '123' is suppressed by migrated legacy record
        await service.refreshResets();
        assert.equal(visibleEvents(service.getResetProviders().antigravity, nowSec * 1000).filter(e => e.phase === 'pending').length, 0);

        // Wrong-flavor provider confirmation is ignored cleanly
        const beforeCount = (await readJsonSafe(service.manualResetsFile)).length;
        await service.confirmReset('codex', false);
        assert.equal((await readJsonSafe(service.manualResetsFile)).length, beforeCount);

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
        assert.equal(activeEvent(reloaded.getResetProviders().antigravity, nowSec * 1000), undefined);

        service.stop();
        reloaded.stop();
    } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
    }
});

test('CollectorService + PetDirector full fd27d02 manual reset lifecycle parity (offline confirm, undo, suppress, alias, renew, no quota write)', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-pet-manual-'));
    try {
        let nowSec = 1_798_000_000;
        const pending = {
            id: '123', posts: ['123'], url: 'https://x.com/_mohansolo/status/123',
            author: '@_mohansolo', at: nowSec, expires: nowSec + 3600, stage: 'pending', phase: 'pending',
        };
        let upstream = { codex: [], antigravity: [] };
        let fresh = { codex: [], antigravity: [] };

        const spoken = [];
        const sprite = { clearAction() {}, setReaction() {} };
        const director = new PetDirector({ codex: sprite, antigravity: sprite }, {
            autoSkit: false,
            quietSkit: true,
            hideBubbles() {},
            onActivityChanged() {},
            say: (id, line) => spoken.push([id, line]),
            nowMs: () => nowSec * 1000,
        });
        director.start();

        const makeService = () => {
            const svc = new CollectorService({
                flavor: 'both',
                dataDir: tmpDir,
                pollIntervalMs: 0,
                resetIntervalMs: 0,
                now: () => nowSec,
                resetCollector: async () => ({
                    codex: {
                        state: 'normal',
                        events: upstream.codex,
                        seen: [],
                        new_events: fresh.codex,
                        initialized: true,
                        source_status: { sources: ['test'], errors: [] },
                    },
                    antigravity: {
                        state: 'normal',
                        events: upstream.antigravity,
                        seen: [],
                        new_events: fresh.antigravity,
                        initialized: true,
                        source_status: { sources: ['test'], errors: [] },
                    },
                }),
            });
            svc.on('resets', ({ providers, announce }) => {
                director.updateResets(providers, announce);
            });
            return svc;
        };

        const red = (state, ms = nowSec * 1000) => visibleEvents(state, ms).filter(e => e.phase === 'pending');

        let svc = makeService();
        await svc._loadPersistedState();

        // 1. Offline manual confirm with ZERO resets.json & quietSkit: true works immediately!
        const emitted = [];
        svc.on('resets', p => emitted.push(p));
        await svc.confirmReset('antigravity', false);
        assert.equal(activeEvent(svc.getResetProviders().antigravity, nowSec * 1000)?.manual, true);
        assert.equal(emitted.at(-1).announce, true);
        assert.equal(spoken.length, 1);
        assert.ok(bursts.antigravity.includes(spoken[0][1]));
        director._finish();

        // 2. Undo clears manual record and emits announce: false
        await svc.confirmReset('antigravity', true);
        assert.equal(activeEvent(svc.getResetProviders().antigravity, nowSec * 1000), undefined);
        assert.equal(emitted.at(-1).announce, false);
        assert.deepEqual(await readJsonSafe(svc.manualResetsFile), []);

        // 3. Public reports (including legacy phase: 'just_reset_24h') only mark red, never celebrate
        director.setQuietSkit(false);
        const confirmed = {
            ...pending, id: '456', posts: ['456'], stage: 'confirmed',
            phase: 'just_reset_24h', expires: nowSec + DAY,
        };
        upstream = { codex: [pending], antigravity: [pending, confirmed] };
        fresh = { codex: [], antigravity: [confirmed] };
        await svc.refreshResets();
        assert.equal(red(svc.getResetProviders().antigravity).length, 2);
        assert.equal(activeEvent(svc.getResetProviders().antigravity, nowSec * 1000), undefined);
        assert.equal(spoken.length, 1);
        // Automatic 24h red expiry
        assert.equal(red(svc.getResetProviders().antigravity, (nowSec + DAY) * 1000).length, 0);

        // 4. Confirming antigravity clears all red signals for antigravity only (codex remains red)
        await svc.confirmReset('antigravity', false);
        assert.equal(red(svc.getResetProviders().antigravity).length, 0);
        assert.equal(red(svc.getResetProviders().codex).length, 1);
        assert.equal(spoken.length, 2);
        director._finish();

        // 5. Restart preserves dismissed state without replaying burst
        svc.stop();
        svc = makeService();
        await svc._loadPersistedState();
        assert.equal(red(svc.getResetProviders().antigravity).length, 0);
        assert.equal(spoken.length, 2);

        // 6. Post alias suppressed, independent new signal ID re-triggers red
        const merged = { ...confirmed, id: 'ag-123', posts: ['123', '789'] };
        const other = { ...confirmed, id: '7890', posts: ['7890'] };
        upstream = { codex: [pending], antigravity: [merged, other] };
        fresh = { codex: [], antigravity: [merged, other] };
        await svc.refreshResets();
        assert.deepEqual(red(svc.getResetProviders().antigravity).map(e => e.id), ['7890']);
        assert.equal(spoken.length, 2);

        // 7. Re-confirming renews the 24h deadline, dismisses new red, and emits fresh burst
        nowSec += 600;
        await svc.confirmReset('antigravity', false);
        const [saved] = await readJsonSafe(svc.manualResetsFile);
        assert.equal(saved.confirmedAt, nowSec);
        assert.equal(red(svc.getResetProviders().antigravity).length, 0);
        assert.equal(spoken.length, 3);
        assert.equal(activeEvent(svc.getResetProviders().antigravity, (nowSec - 600 + DAY) * 1000)?.manual, true);
        assert.equal(activeEvent(svc.getResetProviders().antigravity, (saved.confirmedAt + DAY) * 1000), undefined);
        director._finish();

        // 8. Separate dragon alert + joint skit when both are manually active
        await svc.confirmReset('codex', false);
        assert.equal(spoken.length, 4);
        assert.equal(spoken[3][0], 'codex');
        assert.ok(skit(
            activeEvent(svc.getResetProviders().codex, nowSec * 1000),
            activeEvent(svc.getResetProviders().antigravity, nowSec * 1000),
        )[1].includes('联手'));

        // 9. Undo restores still-live red reminders for antigravity
        await svc.confirmReset('antigravity', true);
        assert.equal(activeEvent(svc.getResetProviders().antigravity, nowSec * 1000), undefined);
        assert.equal(red(svc.getResetProviders().antigravity).length, 2);

        // 10. Confirm/Undo NEVER touches quota.json
        assert.equal(await readJsonSafe(svc.quotaFile), null);

        // 11. Single-flavor offline confirm works for gpt as well
        const gptDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-pet-gpt-man-'));
        try {
            const gptSvc = new CollectorService({ flavor: 'gpt', dataDir: gptDir, pollIntervalMs: 0, resetIntervalMs: 0, now: () => nowSec });
            await gptSvc._loadPersistedState();
            await gptSvc.confirmReset('codex', false);
            assert.equal(activeEvent(gptSvc.getResetProviders().codex, nowSec * 1000)?.manual, true);
            await gptSvc.confirmReset('codex', true);
            assert.equal(activeEvent(gptSvc.getResetProviders().codex, nowSec * 1000), undefined);
            assert.equal(await readJsonSafe(gptSvc.quotaFile), null);
            gptSvc.stop();
        } finally {
            await fs.rm(gptDir, { recursive: true, force: true });
        }

        svc.stop();
        director.destroy();
    } finally {
        await fs.rm(tmpDir, { recursive: true, force: true });
    }
});
