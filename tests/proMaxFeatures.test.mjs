import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
    ACCESSORY_CATALOG,
    ACHIEVEMENT_CATALOG,
    AchievementStore,
    CHECKIN_REWARDS,
    fetchLocalWeather,
} from '../src/features/achievementStore.js';
import { ChatService } from '../src/features/chatService.js';
import { RpgStore } from '../src/features/rpgStore.js';
import { capturePrimaryScreen } from '../src/features/screenCapture.js';
import { ACCESSORY_IDS, buildAccessorySvgDataUrl, PetSprite } from '../src/renderer/petSprite.js';
import { AMBIENT_TRACKS, SoundEngine } from '../src/renderer/soundEngine.js';
import { evaluateQuickMath } from '../src/renderer/spotlightBar.js';

test('AchievementStore: check-in streak, accessory purchase/equip, event unlocks, and weather fetcher', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-ach-'));
    try {
        assert.equal(ACHIEVEMENT_CATALOG.length, 16);
        assert.equal(ACCESSORY_CATALOG.length, 8);
        assert.equal(CHECKIN_REWARDS.length, 7);

        const store = new AchievementStore(tmp);
        await store.load();

        const ci1 = await store.checkIn('2026-12-26');
        assert.equal(ci1.ok, true);
        assert.equal(ci1.alreadyCheckedIn, false);
        assert.equal(ci1.streak, 1);
        assert.equal(ci1.rewardCoins, CHECKIN_REWARDS[0]);

        const ciDup = await store.checkIn('2026-12-26');
        assert.equal(ciDup.alreadyCheckedIn, true);

        const patEv = await store.recordEvent('pat');
        assert.ok(patEv.newlyUnlocked.some(a => a.id === 'first-pat'));

        const buyRes = await store.buyAccessory('crown', 500);
        assert.equal(buyRes.ok, true);
        assert.ok(buyRes.cost > 0);

        const equipRes = await store.equipAccessory('codex', 'crown');
        assert.equal(equipRes.ok, true);
        assert.equal(equipRes.state.equippedByPet.codex, 'crown');

        const rpg = new RpgStore(tmp);
        await rpg.load();
        const spent = await rpg.spendCoins(40);
        assert.equal(spent.ok, true);
        assert.equal(spent.coins, 60);

        const weather = await fetchLocalWeather({
            city: 'Shanghai',
            fetchImpl: async () => ({
                ok: true,
                status: 200,
                json: async () => ({
                    current_condition: [{ temp_C: '12', FeelsLikeC: '10', humidity: '55', weatherDesc: [{ value: 'Clear' }] }],
                    nearest_area: [{ areaName: [{ value: 'Shanghai' }] }],
                }),
            }),
        });
        assert.equal(weather.ok, true);
        assert.equal(weather.tempC, 12);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('capturePrimaryScreen saves PNG, prunes history, and returns dataUrl', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-cap-'));
    try {
        const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
        let copied = false;
        const res = await capturePrimaryScreen({
            dataDir: tmp,
            copyImageToClipboard: () => { copied = true; },
            desktopCapturer: {
                getSources: async () => [{
                    name: 'Entire Screen',
                    thumbnail: {
                        isEmpty: () => false,
                        toPNG: () => fakePng,
                        toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=',
                        getSize: () => ({ width: 1024, height: 640 }),
                    },
                }],
            },
        });
        assert.equal(res.ok, true);
        assert.equal(copied, true);
        assert.ok(fs.existsSync(res.filePath));
        assert.ok(res.dataUrl.startsWith('data:image/png;base64,'));
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('Spotlight evaluateQuickMath handles arithmetic safely without eval', () => {
    assert.equal(evaluateQuickMath('= 2^10 + 24'), 1048);
    assert.equal(evaluateQuickMath('(10 + 5) * 3 / 5'), 9);
    assert.equal(evaluateQuickMath('100 % 7'), 2);
    assert.equal(evaluateQuickMath('process.exit(1)'), null);
    assert.equal(evaluateQuickMath('1 / 0'), null);
});

test('SoundEngine headless safety & PetSprite SVG accessories + ChatService multimodal Vision', async () => {
    assert.equal(AMBIENT_TRACKS.length, 5);
    const sfx = new SoundEngine();
    sfx.playPat();
    sfx.playFeed();
    sfx.playCoin();
    sfx.playLevelUp();
    sfx.playKeyBeat();
    sfx.startAmbient('rain');
    sfx.stopAmbient();
    sfx.destroy();

    assert.equal(ACCESSORY_IDS.length, 8);
    for (const acc of ACCESSORY_IDS) {
        const url = buildAccessorySvgDataUrl(acc);
        assert.ok(url && url.startsWith('data:image/svg+xml;'), `Accessory ${acc} must generate SVG`);
    }

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-vision-'));
    try {
        const chat = new ChatService(tmp);
        await chat.load();
        await chat.updateConfig({
            mode: 'openai-compatible',
            baseUrl: 'http://localhost:11434/v1',
            model: 'qwen2.5vl:7b',
        });

        let capturedBody = null;
        const res = await chat.sendMessage({
            petId: 'codex',
            text: '看这张图',
            imageDataUrl: 'data:image/png;base64,AAAA',
            fetchImpl: async (_url, init) => {
                capturedBody = JSON.parse(init.body);
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({ choices: [{ message: { content: 'I see your code!' } }] }),
                };
            },
        });
        assert.equal(res.ok, true);
        const lastMsg = capturedBody.messages.at(-1);
        assert.ok(Array.isArray(lastMsg.content));
        assert.equal(lastMsg.content[1].type, 'image_url');

        const rawSaved = fs.readFileSync(path.join(tmp, 'chat-state.json'), 'utf8');
        assert.equal(rawSaved.includes('data:image/png;base64,AAAA'), false, 'Must not bloat disk with base64');
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});


test('Independent per-pet drag & 5-hour + weekly quota speech formatting', async () => {
    const { formatQuotaSpeech, weeklyRemaining } = await import('../src/shared/quotaLogic.js');
    const { PetDirector } = await import('../src/behavior/petDirector.js');
    const { sanitizeUiState, DEFAULT_UI_STATE } = await import('../src/collector/index.js');

    // 1. positions persistence per pet
    const ui = sanitizeUiState(DEFAULT_UI_STATE, {
        positions: { codex: { x: 120.4, y: 200.6 }, antigravity: { x: 900, y: 150 } },
    });
    assert.deepEqual(ui.positions, {
        codex: { x: 120, y: 201 },
        antigravity: { x: 900, y: 150 },
    });

    // 2. 5h + weekly quota speech
    const provider = {
        id: 'codex',
        label: 'Codex',
        status: 'ok',
        windows: [
            { id: 'primary', label: 'Primary', windowDurationMins: 300, remainingPercent: 84, resetsAt: null },
            { id: 'secondary', label: 'Secondary', windowDurationMins: 10080, remainingPercent: 71, resetsAt: null },
        ],
    };
    assert.equal(weeklyRemaining(provider), 71);
    const zhLine = formatQuotaSpeech(provider, { locale: 'zh-CN' });
    assert.match(zhLine, /84%/);
    assert.match(zhLine, /71%/);
    const enLine = formatQuotaSpeech(provider, { locale: 'en-US' });
    assert.match(enLine, /5h 84%/);
    assert.match(enLine, /Weekly 71%/);

    // 3. Single-pet drag only moves/drags that one pet
    const draggingStates = { codex: false, antigravity: false };
    const makePet = id => ({
        id,
        mood: 'idle',
        visible: true,
        _line: 0,
        getPosition: () => ({ x: id === 'codex' ? 100 : 800, y: 200 }),
        getSize: () => 104,
        setDragging: v => { draggingStates[id] = v; },
        setDragTilt: () => {},
        land: () => {},
        setReaction: () => {},
        clearAction: () => {},
        headpat: () => 'pat',
    });
    const director = new PetDirector(
        { codex: makePet('codex'), antigravity: makePet('antigravity') },
        { say: () => {}, hideBubbles: () => {} },
    );
    director.beginDrag('antigravity');
    assert.equal(draggingStates.antigravity, true);
    assert.equal(draggingStates.codex, false);
    director.endDrag(50, false, 'antigravity');
    assert.equal(draggingStates.antigravity, false);
    director.destroy();
});

test('Antigravity Tools 4-pool quota normalization & quotaCardProvider extraWindows preservation', async () => {
    const { normalizeAntigravityToolsQuota } = await import('../src/collector/antigravity.js');
    const { quotaCardProvider } = await import('../src/shared/quotaLogic.js');

    const nowSec = Math.floor(Date.now() / 1000);
    const normalized = normalizeAntigravityToolsQuota({
        subscription_tier: 'PRO',
        last_updated: nowSec - 30,
        quota_groups: [
            {
                display_name: 'Gemini',
                buckets: [
                    {
                        bucket_id: 'g_weekly',
                        window: 'weekly',
                        remaining_fraction: 0.101,
                        reset_time: '2026-12-27T05:00:00Z',
                    },
                    {
                        bucket_id: 'g_5h',
                        window: '5h',
                        remaining_fraction: 0.5514,
                        reset_time: '2026-12-26T21:00:00Z',
                    },
                ],
            },
            {
                display_name: 'Claude / GPT',
                buckets: [
                    {
                        bucket_id: 'c_5h',
                        window: '5h',
                        remaining_fraction: 1,
                        reset_time: '',
                    },
                    {
                        bucket_id: 'c_weekly',
                        window: 'weekly',
                        remaining_fraction: 1,
                        reset_time: '2026-12-30T17:00:00Z',
                    },
                ],
            },
        ],
    });

    assert.ok(normalized);
    assert.equal(normalized.planType, 'PRO');
    assert.equal(normalized.windows.length, 4);
    assert.equal(normalized.windows[0].label, 'Gemini 5H');
    assert.equal(normalized.windows[0].remainingPercent, 55.14);
    assert.equal(normalized.windows[1].label, 'Gemini 周配额');
    assert.equal(normalized.windows[1].remainingPercent, 10.1);
    assert.equal(normalized.windows[2].label, 'Claude 5H');
    assert.equal(normalized.windows[2].remainingPercent, 100);
    assert.equal(normalized.windows[3].label, 'Claude 周配额');
    assert.equal(normalized.windows[3].remainingPercent, 100);

    const card = quotaCardProvider({
        id: 'antigravity',
        label: 'Antigravity',
        status: 'ok',
        planType: normalized.planType,
        windows: normalized.windows,
    });
    assert.equal(card.windows.length, 2, 'Primary Gemini windows preserved for compatibility');
    assert.equal(card.extraWindows.length, 2, 'Claude extraWindows preserved for 4-pool card display');
    assert.equal(card.extraWindows[0].label, 'Claude 5H');
    assert.equal(card.extraWindows[1].label, 'Claude 周配额');
});

test('Activity zone bounds keep pets strictly within bottom-bar / corners / bottom-half and persist via sanitizeUiState', async () => {
    const { computeActivityZoneBounds, PetWalker } = await import('../src/behavior/petWalker.js');
    const { DEFAULT_UI_STATE, sanitizeUiState } = await import('../src/collector/index.js');

    assert.equal(DEFAULT_UI_STATE.activityZone, 'bottom-bar');
    assert.equal(sanitizeUiState(DEFAULT_UI_STATE, { activityZone: 'bottom-right' }).activityZone, 'bottom-right');
    assert.equal(sanitizeUiState(DEFAULT_UI_STATE, { activityZone: 'invalid-zone' }).activityZone, 'bottom-bar');

    const workArea = { x: 0, y: 0, width: 1920, height: 1032 };
    const size = 104;
    const expectedBottom = 1032 - 104 - 10;

    const bar = computeActivityZoneBounds(workArea, size, 'bottom-bar', 2);
    assert.equal(bar.top, expectedBottom);
    assert.equal(bar.bottom, expectedBottom);
    assert.equal(bar.lockBottom, true);

    const br = computeActivityZoneBounds(workArea, size, 'bottom-right', 2);
    assert.ok(br.left >= 1200);
    assert.equal(br.top, expectedBottom);
    assert.equal(br.lockBottom, true);

    const bl = computeActivityZoneBounds(workArea, size, 'bottom-left', 2);
    assert.ok(bl.right <= 700);
    assert.equal(bl.top, expectedBottom);
    assert.equal(bl.lockBottom, true);

    const half = computeActivityZoneBounds(workArea, size, 'bottom-half', 2);
    assert.ok(half.top > 500 && half.top < expectedBottom);
    assert.equal(half.lockBottom, false);

    // PetWalker with bottom-bar locks both pets to the bottom taskbar strip even if placed high up
    const makePet = (id, x, y) => ({
        id,
        mood: 'idle',
        visible: true,
        _x: x,
        _y: y,
        getPosition() { return { x: this._x, y: this._y }; },
        setPosition(nx, ny) { this._x = nx; this._y = ny; },
        setWalking() {},
        setFacing() {},
        setTranslation() {},
        setPassing() {},
    });
    const p1 = makePet('codex', 300, 120);
    const p2 = makePet('antigravity', 600, 180);
    const walker = new PetWalker([p1, p2], () => {}, { useRaf: false, zone: 'bottom-bar' });
    walker.setArea(workArea, 300, size, { zone: 'bottom-bar' });
    assert.equal(walker.atBottom, true);
    assert.equal(p1._y, expectedBottom);
    assert.equal(p2._y, expectedBottom);
    walker.destroy();
});
