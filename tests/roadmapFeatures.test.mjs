import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
    computeDisplayWorkArea,
    getAutoStartOptions,
    getPreviewPresets,
} from '../electron/utils.js';
import { PetDirector } from '../src/behavior/petDirector.js';
import { PetWalker } from '../src/behavior/petWalker.js';
import { AgentActivityWatcher } from '../src/collector/activityWatcher.js';
import { DiagnosticLog } from '../src/collector/diagnostics.js';
import { computeBurnRateForProvider, HistoryStore } from '../src/collector/history.js';
import {
    detectAllClis,
    getFallbackCliDirs,
    killProcessTree,
    resolveBinary,
} from '../src/collector/processUtils.js';
import { createDefaultRegistry } from '../src/collector/registry.js';
import { ALL_PROVIDER_IDS } from '../src/shared/constants.js';
import { formatCountdown, resolveLocale, resolveTimeZone, t } from '../src/shared/i18n.js';
import { buildPreviewProviders, computeBurnRate, petMood } from '../src/shared/quotaLogic.js';
import { liveCards } from '../src/shared/resetLines.js';
import {
    BUILTIN_SKINS,
    buildCompanionSvgDataUrl,
    COMPANION_MOODS,
    validateSkinManifest,
} from '../src/shared/skinCatalog.js';
import { loadSkinsFromDisk } from '../src/shared/skinLoaderNode.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('processUtils: killProcessTree invokes taskkill /PID /T /F on Windows', async () => {
    const calls = [];
    const fakeChild = new EventEmitter();
    fakeChild.pid = 4242;
    fakeChild.exitCode = null;
    fakeChild.signalCode = null;
    fakeChild.kill = () => {
        fakeChild.exitCode = 1;
        fakeChild.emit('exit', 1);
    };

    const fakeSpawn = (cmd, args, opts) => {
        calls.push({ cmd, args, opts });
        const killer = new EventEmitter();
        queueMicrotask(() => killer.emit('exit', 0));
        return killer;
    };

    await killProcessTree(fakeChild, { platform: 'win32', spawnFn: fakeSpawn });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].cmd, 'taskkill');
    assert.deepEqual(calls[0].args, ['/PID', '4242', '/T', '/F']);
    assert.equal(calls[0].opts.windowsHide, true);
});

test('processUtils: fallback CLI dirs and customPath discovery work cleanly on Windows', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-cli-'));
    try {
        const fakeAppData = path.join(tmp, 'AppData');
        const npmDir = path.join(fakeAppData, 'npm');
        fs.mkdirSync(npmDir, { recursive: true });
        const codexCmd = path.join(npmDir, 'codex.cmd');
        fs.writeFileSync(codexCmd, '@echo off\r\n');

        const env = { PATH: '', APPDATA: fakeAppData, PATHEXT: '.COM;.EXE;.BAT;.CMD' };
        const dirs = getFallbackCliDirs({ platform: 'win32', env });
        assert.ok(dirs.includes(npmDir));

        const resolved = resolveBinary('codex', { platform: 'win32', env });
        assert.equal(resolved, codexCmd);

        const detected = detectAllClis({
            platform: 'win32',
            env,
            customPaths: { codex: codexCmd },
        });
        const codexItem = detected.find(d => d.id === 'codex');
        assert.equal(codexItem.resolvedPath, codexCmd);
        assert.equal(codexItem.source, 'custom');
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('electron/utils: portable auto-start uses PORTABLE_EXECUTABLE_FILE and multi-monitor spans displays', () => {
    const portable = getAutoStartOptions({
        platform: 'win32',
        isPackaged: true,
        env: { PORTABLE_EXECUTABLE_FILE: 'D:\\Apps\\ai-pet-portable.exe' },
    });
    assert.deepEqual(portable, {
        supported: true,
        portable: true,
        path: 'D:\\Apps\\ai-pet-portable.exe',
    });

    const nsis = getAutoStartOptions({ platform: 'win32', isPackaged: true, env: {} });
    assert.deepEqual(nsis, { supported: true, portable: false, path: undefined });

    const dev = getAutoStartOptions({ platform: 'win32', isPackaged: false, env: {} });
    assert.equal(dev.supported, false);

    const displays = [
        { id: 101, workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
        { id: 202, workArea: { x: 1920, y: 0, width: 2560, height: 1400 } },
    ];
    assert.deepEqual(computeDisplayWorkArea(displays, 'primary', displays[0]), displays[0].workArea);
    assert.deepEqual(computeDisplayWorkArea(displays, 'span', displays[0]), {
        x: 0, y: 0, width: 4480, height: 1400,
    });
    assert.deepEqual(computeDisplayWorkArea(displays, 'all', displays[0]), {
        x: 0, y: 0, width: 4480, height: 1400,
    });
    assert.deepEqual(computeDisplayWorkArea(displays, 'display:202', displays[0]), displays[1].workArea);

    const zhPresets = getPreviewPresets({ providers: ['codex', 'antigravity'], hasMultiplePets: true }, 'zh-CN');
    const enPresets = getPreviewPresets({ providers: ['codex', 'antigravity'], hasMultiplePets: true }, 'en-US');
    assert.ok(zhPresets.length >= 6 && enPresets.length >= 6);
    assert.notEqual(zhPresets[0].label, enPresets[0].label);
});

test('i18n and local timezone formatting work for zh-CN and en-US', () => {
    assert.equal(resolveLocale('zh-CN'), 'zh-CN');
    assert.equal(resolveLocale('en-US'), 'en-US');
    assert.ok(resolveTimeZone('auto').length > 0);
    assert.equal(resolveTimeZone('UTC'), 'UTC');
    assert.equal(formatCountdown(90, 'zh-CN'), '1小时30分钟');
    assert.equal(formatCountdown(90, 'en-US'), '1h 30m');
    assert.notEqual(t('tray.quit', {}, 'zh-CN'), t('tray.quit', {}, 'en-US'));

    const now = 1_750_000_000;
    const cardsUtc = liveCards({ count: 1, expirations: [now + 7200] }, now, {
        locale: 'en-US',
        timeZone: 'UTC',
    });
    assert.equal(cardsUtc.timeZone, 'UTC');
    assert.equal(cardsUtc.count, 1);
    assert.ok(cardsUtc.date.length > 0);
});

test('ProviderRegistry registers all 5 built-in providers and custom plugins', async () => {
    const registry = createDefaultRegistry();
    for (const id of ALL_PROVIDER_IDS) {
        assert.equal(registry.has(id), true, `Missing provider ${id}`);
    }
    registry.register({
        id: 'custom-ai',
        label: 'Custom AI',
        collect: async () => ({ id: 'custom-ai', label: 'Custom AI', status: 'ok', error: null, windows: [] }),
    });
    const res = await registry.collect('custom-ai');
    assert.equal(res.status, 'ok');
    assert.equal(res.id, 'custom-ai');

    const preview = buildPreviewProviders(ALL_PROVIDER_IDS, 'low', 30);
    assert.equal(preview.length, 5);
    assert.equal(petMood(preview[0], 30), 'low');
});

test('HistoryStore and burn-rate forecast compute rate, ETA, and sparkline', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-hist-'));
    try {
        const store = new HistoryStore(tmp);
        const t0 = 1_750_000_000;
        await store.appendSnapshot([{
            id: 'codex',
            status: 'ok',
            windows: [{ id: 'primary', label: 'Primary', windowDurationMins: 300, remainingPercent: 80, resetsAt: t0 + 18000 }],
        }], t0);
        await store.appendSnapshot([{
            id: 'codex',
            status: 'ok',
            windows: [{ id: 'primary', label: 'Primary', windowDurationMins: 300, remainingPercent: 60, resetsAt: t0 + 18000 }],
        }], t0 + 3600);

        const entries = await store.readEntries({ nowSec: t0 + 3600 });
        assert.equal(entries.length, 2);

        const burn = computeBurnRateForProvider(entries, 'codex', {
            id: 'codex',
            status: 'ok',
            windows: [{ id: 'primary', label: 'Primary', windowDurationMins: 300, remainingPercent: 60, resetsAt: t0 + 18000 }],
        }, t0 + 3600);
        assert.ok(burn.ratePerHour > 19 && burn.ratePerHour < 21);
        assert.ok(burn.etaSeconds > 10000 && burn.etaSeconds < 11500);
        assert.equal(burn.willDepleteBeforeReset, true);
        assert.ok(burn.samples.length >= 2);

        const pureBurn = computeBurnRate([
            { ts: t0, remaining: 90 },
            { ts: t0 + 1800, remaining: 80 },
        ], t0 + 1800, t0 + 3600);
        assert.equal(pureBurn.ratePerHour, 20);
        assert.equal(pureBurn.willDepleteBeforeReset, false);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('AgentActivityWatcher HTTP hook server, simulation, snippets, and Diagnostics ring buffer', async () => {
    const diag = new DiagnosticLog({ maxEntries: 3 });
    diag.info('test', 'one');
    diag.warn('test', 'two');
    diag.error('test', 'three');
    diag.info('test', 'four');
    assert.equal(diag.getEntries().length, 3);
    assert.equal(diag.getEntries()[0].message, 'two');

    const watcher = new AgentActivityWatcher({ port: 0, watchSessions: false });
    const received = [];
    watcher.on('activity', ev => received.push(ev));

    try {
        await watcher.start();
        const port = watcher.getPort();
        assert.ok(port > 0);

        const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
        assert.equal(healthRes.status, 200);
        const health = await healthRes.json();
        assert.equal(health.ok, true);

        const postRes = await fetch(`http://127.0.0.1:${port}/event`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                agent: 'codex',
                state: 'waiting_approval',
                task: 'run-tests',
                detail: 'Approve npm test',
            }),
        });
        assert.equal(postRes.status, 200);
        assert.equal(received.length, 1);
        assert.equal(received[0].state, 'waiting_approval');

        const snippets = watcher.getHookSnippets(port);
        assert.ok(snippets.codex && snippets.claude && snippets.powershell);
    } finally {
        await watcher.stop();
    }
});

test('Skins catalog, disk loader, and SVG companions for claude/cursor/copilot', () => {
    assert.ok(BUILTIN_SKINS.length >= 3);
    for (const skin of BUILTIN_SKINS) {
        const check = validateSkinManifest(skin);
        assert.equal(Boolean(check.valid ?? check.ok), true);
    }
    const loaded = loadSkinsFromDisk({ appRoot: APP_ROOT });
    assert.ok(Array.isArray(loaded.skins) && loaded.skins.length >= 3);

    for (const petId of ['claude', 'cursor', 'copilot']) {
        for (const mood of COMPANION_MOODS) {
            const url = buildCompanionSvgDataUrl(petId, mood);
            assert.ok(url.startsWith('data:image/svg+xml;'), `${petId}/${mood} must return SVG data URL`);
        }
    }
});

test('PetWalker (rAF + 5 pets) and PetDirector (agent activity alerts)', () => {
    const makeStubSprite = (id) => ({
        id,
        mood: 'idle',
        visible: true,
        _x: 0,
        _y: 0,
        activities: [],
        reactions: [],
        getPosition() { return { x: this._x, y: this._y }; },
        setPosition(x, y) { this._x = x; this._y = y; },
        getSize() { return 104; },
        setWalking() {},
        setFacing() {},
        setTranslation() {},
        setPassing() {},
        setReaction(kind) { this.reactions.push(kind); },
        setActivity(state, detail) { this.activities.push({ state, detail }); },
        clearAction() {},
        nudge() {},
        headpat() { return 'hi'; },
    });

    const sprites = ALL_PROVIDER_IDS.map(makeStubSprite);
    const walker = new PetWalker(sprites, () => {}, { useRaf: false });
    walker.setArea({ x: 0, y: 0, width: 1600, height: 900 }, 200, 104);
    walker.sync(false);
    walker.destroy();

    const bubbles = [];
    const spriteMap = Object.fromEntries(sprites.map(s => [s.id, s]));
    const director = new PetDirector(spriteMap, {
        say: (id, line) => bubbles.push({ id, line }),
        hideBubbles: () => {},
        quietSkit: true,
        locale: 'en-US',
    });
    director.start();
    director.handleAgentActivity({ agent: 'claude', state: 'waiting_approval', detail: 'Edit main.js' });
    assert.equal(spriteMap.claude.activities.at(-1).state, 'waiting_approval');
    assert.ok(bubbles.some(b => b.id === 'claude' && /Edit main\.js/.test(b.line)));
    director.destroy();
});

test('Linux monorepo package is clean and Python/GNOME gates are broadened', () => {
    const linuxRoot = path.join(APP_ROOT, 'packages', 'linux-gnome');
    const installSh = fs.readFileSync(path.join(linuxRoot, 'scripts', 'install.sh'), 'utf8');
    assert.match(installSh, /\(3,\s*12\)/);
    assert.ok(fs.existsSync(path.join(linuxRoot, 'scripts', 'uninstall.sh')));

    const metadata = JSON.parse(
        fs.readFileSync(path.join(linuxRoot, 'extension', 'ai-pet@local', 'metadata.json'), 'utf8'),
    );
    assert.deepEqual(metadata['shell-version'], ['46', '47', '48', '49', '50']);
    assert.equal(fs.existsSync(path.join(linuxRoot, '资产')), false);
});
