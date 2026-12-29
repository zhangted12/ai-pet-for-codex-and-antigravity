import assert from 'node:assert/strict';
import test from 'node:test';

import {
    effectiveResets,
    FIVE_HOUR_MINUTES,
    fiveHourRemaining,
    lowRemaining,
    parseProviders,
    percentText,
    petMood,
    quotaCardProvider,
    resetDots,
    resetText,
    summary,
    unavailableProviders,
    WEEKLY_MINUTES,
} from '../src/shared/quotaLogic.js';
import {
    activeEvent,
    bursts,
    cardLine,
    cardLines,
    daily,
    forecasts,
    formatLine,
    liveCards,
    plannedDaily,
    skit,
    soloResetSkit,
    visibleEvents,
} from '../src/shared/resetLines.js';
import { MARGIN, PetWalker } from '../src/behavior/petWalker.js';
import { PetDirector } from '../src/behavior/petDirector.js';

function makeProvider(id, fiveHour, weekly, status = 'ok') {
    const isCodex = id === 'codex';
    const windows = [];
    if (fiveHour !== null && fiveHour !== undefined) {
        windows.push({
            id: isCodex ? 'primary' : 'g5h',
            label: isCodex ? 'Primary' : 'Gemini 2.5 Pro · 5h',
            usedPercent: 100 - fiveHour,
            remainingPercent: fiveHour,
            windowDurationMins: FIVE_HOUR_MINUTES,
            resetsAt: null,
        });
    }
    if (weekly !== null && weekly !== undefined) {
        windows.push({
            id: isCodex ? 'secondary' : 'gw',
            label: isCodex ? 'Secondary' : 'Gemini 2.5 Pro · Weekly',
            usedPercent: 100 - weekly,
            remainingPercent: weekly,
            windowDurationMins: WEEKLY_MINUTES,
            resetsAt: null,
        });
    }
    if (!isCodex) {
        // Non-Gemini bucket must be ignored by Antigravity 5h/weekly/card logic
        windows.push({
            id: 'claude-5h',
            label: 'Claude · 5h',
            usedPercent: 99,
            remainingPercent: 1,
            windowDurationMins: FIVE_HOUR_MINUTES,
            resetsAt: null,
        });
    }
    return {
        id,
        label: isCodex ? 'Codex' : 'Antigravity',
        status,
        error: status === 'ok' ? null : 'boom',
        planType: isCodex ? 'plus' : null,
        windows,
        updatedAt: '2026-12-25T12:00:00Z',
    };
}

function createMockSprite(id, { x = 100, y = 500, mood = 'idle', size = 104, visible = true } = {}) {
    const state = {
        id,
        x,
        y,
        tx: 0,
        ty: 0,
        mood,
        size,
        visible,
        facing: 1,
        walking: false,
        lowSpeed: false,
        passing: false,
        dragging: false,
        dragTilt: 0,
        landed: 0,
        reactions: [],
        nudges: [],
        cleared: 0,
        headpats: 0,
    };
    return {
        state,
        get id() { return state.id; },
        get mood() { return state.mood; },
        set mood(v) { state.mood = v; },
        get size() { return state.size; },
        get visible() { return state.visible; },
        getSize() { return state.size; },
        getPosition() { return { x: state.x, y: state.y }; },
        setPosition(nx, ny) { state.x = nx; state.y = ny; },
        setTranslation(tx, ty) { state.tx = tx; state.ty = ty; },
        setFacing(dir) { state.facing = dir; },
        setWalking(active, facing, lowSpeed) {
            state.walking = active;
            if (facing) state.facing = facing;
            state.lowSpeed = lowSpeed;
        },
        setPassing(active) { state.passing = active; },
        headpat(remaining) {
            state.headpats += 1;
            return `${id}:pat:${remaining ?? 'none'}`;
        },
        setReaction(kind, durationMs, inward) {
            state.reactions.push({ kind, durationMs, inward });
        },
        nudge(dx, durationMs) {
            state.nudges.push({ dx, durationMs });
        },
        clearAction() {
            state.cleared += 1;
        },
        setDragging(active) {
            state.dragging = active;
        },
        setDragTilt(deg) {
            state.dragTilt = deg;
        },
        land() {
            state.landed += 1;
        },
    };
}

test('quotaLogic: summary with red/yellow dots, mood, resetText, card filtering, effectiveResets for 1-pet and 2-pet flavors', () => {
    const codexOk = makeProvider('codex', 85, 70);
    const geminiOk = makeProvider('antigravity', 82, 90);
    const codexLow = makeProvider('codex', 24, 90);
    const codexWeeklyLow = makeProvider('codex', 80, 10);
    const codexDepleted = makeProvider('codex', 0, 50);
    const geminiErr = makeProvider('antigravity', 80, 80, 'error');

    assert.equal(summary([codexOk]), 'GPT 85%');
    assert.equal(summary([geminiOk]), 'Gemini 82%');
    assert.equal(summary([codexOk, geminiOk]), 'GPT 85%  ·  Gemini 82%');
    assert.equal(summary(unavailableProviders(['codex'])), 'GPT —');

    // Summary with announcements (red / yellow dots) for 1-pet and 2-pet flavors
    const now = 1_700_000_000;
    const pendingSig = {
        id: 'sig-1', posts: ['sig-1'], url: 'https://x.com/thsottiaux/status/1',
        at: now - 60, expires: now + 86340, stage: 'confirmed', phase: 'pending',
    };
    const upcomingSig = {
        id: 'plan-1', posts: ['plan-1'], url: 'https://x.com/_mohansolo/status/2',
        at: now + 3600, expires: now + 90000, stage: 'planned', phase: 'upcoming_7d',
    };
    const announcements = {
        codex: { events: [pendingSig], handled: [] },
        antigravity: { events: [upcomingSig], handled: [] },
    };

    assert.deepEqual(resetDots(announcements.codex, now * 1000), { red: true, yellow: false });
    assert.deepEqual(resetDots(announcements.antigravity, now * 1000), { red: false, yellow: true });
    assert.deepEqual(resetDots({ events: [pendingSig, upcomingSig], handled: [] }, now * 1000), { red: true, yellow: true });
    assert.deepEqual(resetDots({ events: [pendingSig], handled: ['sig-1'] }, now * 1000), { red: false, yellow: false });

    assert.equal(summary([codexOk], announcements, now * 1000), 'GPT 85% 🔴');
    assert.equal(summary([geminiOk], announcements, now * 1000), 'Gemini 82% 🟡');
    assert.equal(summary([codexOk, geminiOk], announcements, now * 1000), 'GPT 85% 🔴  ·  Gemini 82% 🟡');
    assert.equal(
        summary([codexOk], { codex: { events: [pendingSig, upcomingSig], handled: [] } }, now * 1000),
        'GPT 85% 🔴 🟡',
    );
    assert.equal(
        summary([codexOk], { codex: { events: [pendingSig], handled: ['sig-1'] } }, now * 1000),
        'GPT 85%',
    );

    assert.equal(fiveHourRemaining(geminiOk), 82);
    assert.equal(lowRemaining(codexWeeklyLow), 10);
    assert.equal(petMood(codexOk), 'idle');
    assert.equal(petMood(codexLow), 'low');
    assert.equal(petMood(codexWeeklyLow), 'low');
    assert.equal(petMood(codexDepleted), 'depleted');
    assert.equal(petMood(geminiErr), 'error');

    const geminiCard = quotaCardProvider(geminiOk);
    assert.equal(geminiCard.label, 'Gemini');
    assert.ok(geminiCard.windows.every(w => /^gemini\b/i.test(w.label)));

    assert.equal(percentText(null), '—');
    assert.equal(percentText(84.6), '85%');
    assert.equal(resetText(null, now), 'Reset time unavailable');
    assert.equal(resetText(now - 10, now), 'Reset due');
    assert.equal(resetText(now + 45 * 60, now), 'Resets in 45m');
    assert.equal(resetText(now + (2 * 60 + 15) * 60, now), 'Resets in 2h 15m');
    assert.equal(resetText(now + (2 * 1440 + 3 * 60) * 60, now), 'Resets in 2d 3h');

    // parseProviders validates single-flavor envelopes without requiring the other provider
    const parsed = parseProviders({
        schemaVersion: 1,
        updatedAt: '2026-12-25T12:00:00Z',
        providers: { codex: codexOk },
    }, ['codex']);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].id, 'codex');

    // effectiveResets (fd27d02): tracks handled IDs, filters public new_events to upcoming_7d, surfaces only latest manual record
    const pending = {
        id: '123', posts: ['123'], url: 'https://x.com/_mohansolo/status/123',
        author: '@_mohansolo', at: now, expires: now + 3600, stage: 'pending', phase: 'pending',
    };
    const record = {
        provider: 'antigravity', eventId: 'manual-uuid-1', confirmedAt: now,
        handledIds: ['123'],
    };
    const eff = effectiveResets({
        antigravity: { state: 'normal', events: [pending], new_events: [pending] },
    }, [record], record, now, ['antigravity']);
    assert.equal(eff.antigravity.state, 'just_reset_24h');
    assert.deepEqual(eff.antigravity.handled, ['123']);
    assert.equal(eff.antigravity.new_events.length, 1);
    assert.equal(eff.antigravity.events[0].manual, true);
    // Original pending event remains in raw events array, but visibleEvents suppresses it via handled
    assert.equal(visibleEvents(eff.antigravity, now * 1000).filter(e => e.phase === 'pending').length, 0);

    // Public non-upcoming_7d new_events are dropped when not clicked
    const effNoClick = effectiveResets({
        antigravity: { state: 'normal', events: [pending], new_events: [pending, upcomingSig] },
    }, [], null, now, ['antigravity']);
    assert.deepEqual(effNoClick.antigravity.new_events.map(e => e.id), ['plan-1']);

    // Manual confirmation expires at exact 24h boundary
    const expired = effectiveResets({
        antigravity: { state: 'normal', events: [], new_events: [] },
    }, [record], null, now + 86400, ['antigravity']);
    assert.equal(expired.antigravity.state, 'normal');
    assert.equal(expired.antigravity.events.length, 0);
});

test('resetLines parity with fd27d02 tests/resetLines.js and tests/resetCards.js plus solo skits', () => {
    const now = Math.floor(Date.now() / 1000);
    const done = { id: '1', manual: true, at: now, phase: 'just_reset_24h', expires: now + 86400, author: '@thsottiaux' };
    const publicJustReset = { id: 'pub-1', posts: ['pub-1'], at: now, phase: 'just_reset_24h', expires: now + 86400 };
    const plan = { id: '2', posts: [], at: now + 90000, phase: 'upcoming_7d', expires: now + 176400 };

    assert.equal(visibleEvents({ events: [done] }, done.expires * 1000).length, 0);
    assert.equal(visibleEvents({ events: [plan] }, plan.at * 1000)[0].phase, 'pending');
    // Older cache public just_reset_24h is demoted to pending, not activeEvent
    assert.equal(visibleEvents({ events: [publicJustReset] }, now * 1000)[0].phase, 'pending');
    assert.equal(activeEvent({ events: [publicJustReset] }, now * 1000), undefined);
    // Handled signal is hidden from visibleEvents
    assert.equal(visibleEvents({ events: [publicJustReset], handled: ['pub-1'] }, now * 1000).length, 0);
    assert.equal(activeEvent({ events: [{ ...plan, phase: 'pending' }] }), undefined);
    // Manual celebration takes priority over forecast
    assert.equal(activeEvent({ events: [done, plan] }), done);
    assert.equal(formatLine('{countdown}', plan, now * 1000), '1天1小时');
    assert.equal(skit(null, null), null);
    assert.equal(skit(done, plan)[0], 'antigravity');

    // Author-neutral bursts (fd27d02)
    assert.ok(!bursts.codex[0].includes('Tibo'), 'Codex burst must be author-neutral');
    for (const id of ['codex', 'antigravity']) {
        assert.equal(bursts[id].length, 2);
        assert.equal(daily[id].length, 2);
        assert.equal(plannedDaily[id].length, 2);
        assert.ok(formatLine(daily[id][0], done, (now + 7200) * 1000).includes('2小时前刚蹭到'));
        assert.match(formatLine(daily[id][1], done), /^\d+月\d+日那/);
        for (const line of [...bursts[id], ...daily[id], forecasts[id], ...plannedDaily[id]]) {
            assert.doesNotMatch(formatLine(line, line.includes('{countdown}') ? plan : done), /[{}]/);
        }
    }

    // Solo reset skits return only 1 speaker + 1 line with no unresolved placeholders
    for (const id of ['codex', 'antigravity']) {
        for (const ev of [done, plan]) {
            const s = soloResetSkit(id, ev, now * 1000);
            assert.equal(s.length, 2);
            assert.equal(s[0], id);
            assert.doesNotMatch(s[1], /[{}]/);
        }
    }
    assert.equal(skit(done, null, { solo: true, now: now * 1000 }).length, 2);
    assert.equal(skit(null, plan, { solo: true, now: now * 1000 }).length, 2);

    // Reset card formatting parity (tests/resetCards.js)
    const deadline = 1798258743;
    const cutoff = deadline - 72 * 3600;
    const cards = { count: 2, expirations: [deadline, deadline + 1] };
    const urgent = liveCards(cards, cutoff);
    const regular = liveCards(cards, cutoff - 1);
    assert.equal(liveCards(null), null);
    assert.equal(liveCards(cards, deadline + 1), null);
    assert.equal(liveCards(cards, deadline).count, 1);
    assert.equal(urgent.soon.length, 1);
    assert.equal(regular.soon.length, 0);
    assert.equal(urgent.date, '12月26日 12:19:03');
    assert.equal(urgent.countdown, '3天');
    for (const [pool, state] of [[cardLines.soon, urgent], [cardLines.regular, regular]]) {
        assert.equal(pool.length, 2);
        for (const template of pool) {
            const line = cardLine(state, [template]);
            assert.doesNotMatch(line, /[{}]/);
            assert.ok(state === regular ? line.includes('2张') : /3天|12月26日/.test(line));
        }
    }
});

test('PetWalker works in 1-pet mode (bottom roaming, upper home radius, clamping, sleeping, never meets)', () => {
    let clock = 1000;
    let met = 0;
    const area = { x: 0, y: 0, width: 1200, height: 800 };
    const size = 104;

    // 1. Bottom roaming
    const dragon = createMockSprite('codex', { x: 500, y: 800 - size - MARGIN });
    const walker = new PetWalker([dragon], () => { met += 1; }, { now: () => clock });
    walker.setArea(area, 500, size);
    assert.equal(walker.atBottom, true);
    walker.sync(false);

    // Advance past grace period and walk multiple frames
    clock += 6000;
    for (let i = 0; i < 40; i += 1) {
        clock += 50;
        walker._advance(clock, 50);
    }
    assert.ok(dragon.state.x >= MARGIN && dragon.state.x <= area.width - size - MARGIN);
    assert.equal(dragon.state.y, area.height - size - MARGIN);
    assert.equal(met, 0);

    // 2. Sleeping pet stays still
    dragon.mood = 'depleted';
    walker.sync(false);
    const frozenX = dragon.state.x;
    clock += 10000;
    walker._advance(clock, 50);
    assert.equal(dragon.state.x, frozenX);
    assert.equal(dragon.state.walking, false);

    // 3. Upper-screen home radius (<= 320px from home)
    const cat = createMockSprite('antigravity', { x: 600, y: 300 });
    const upperWalker = new PetWalker([cat], () => { met += 1; }, { now: () => clock });
    upperWalker.setArea(area, 600, size);
    assert.equal(upperWalker.atBottom, false);
    const home = { x: cat.state.x, y: cat.state.y };
    const targetDist = Math.hypot(upperWalker._pets[0].targetX - home.x, upperWalker._pets[0].targetY - home.y);
    assert.ok(targetDist <= 321, `Expected solo target within 320px of home, got ${targetDist}`);
    assert.equal(met, 0);

    walker.destroy();
    upperWalker.destroy();
});

test('PetWalker works in 2-pet mode (clamping, non-overlap, sleeping pass, meeting triggers onMeet)', () => {
    let clock = 1000;
    let met = 0;
    const area = { x: 0, y: 0, width: 1200, height: 800 };
    const size = 104;
    const bottomY = area.height - size - MARGIN;

    // Start overlapping -> _depart separates them
    const dragon = createMockSprite('codex', { x: 400, y: bottomY });
    const cat = createMockSprite('antigravity', { x: 420, y: bottomY });
    const walker = new PetWalker([dragon, cat], () => { met += 1; }, { now: () => clock });
    walker.setArea(area, 400, size);
    assert.equal(walker.atBottom, true);
    assert.ok(Math.abs(dragon.state.x - cat.state.x) >= size, 'Overlapping pets must be separated');

    // Walk until a meet occurs
    walker.sync(false);
    for (let i = 0; i < 600 && met === 0; i += 1) {
        clock += 100;
        walker._advance(clock, 100);
        // Bounds safety invariant
        assert.ok(dragon.state.x >= MARGIN && dragon.state.x <= area.width - size - MARGIN);
        assert.ok(cat.state.x >= MARGIN && cat.state.x <= area.width - size - MARGIN);
    }
    assert.ok(met >= 1, 'Expected dual pets to meet and trigger onMeet');

    // Sleeping partner: awake pet walks and meets sleeper without crashing
    dragon.mood = 'depleted';
    walker.sync(false);
    const sleeperX = dragon.state.x;
    for (let i = 0; i < 400; i += 1) {
        clock += 100;
        walker._advance(clock, 100);
    }
    assert.equal(dragon.state.x, sleeperX, 'Sleeping pet must not move');

    walker.destroy();
});

test('PetDirector works in 1-pet solo mode for both gpt and gemini (fd27d02 alert rules, no partner crashes)', () => {
    for (const id of ['codex', 'antigravity']) {
        let clock = 1000;
        const nowSec = Math.floor(Date.now() / 1000);
        const sprite = createMockSprite(id);
        const spoken = [];
        const director = new PetDirector({ [id]: sprite }, {
            autoSkit: false,
            quietSkit: false,
            hideBubbles() {},
            onActivityChanged() {},
            say: (speaker, line) => spoken.push([speaker, line]),
            now: () => clock,
            nowMs: () => nowSec * 1000,
        });
        director.start();
        director.updateMoods({ [id]: 'idle' }, null);

        // 4 rapid headpats: should NEVER trigger jealousy in solo mode
        for (let i = 0; i < 4; i += 1) {
            clock += 500;
            director.headpat(id, 85);
        }
        assert.ok(spoken.every(([speaker]) => speaker === id), 'Solo pet must only emit its own speaker ID');
        assert.ok(!sprite.state.reactions.some(r => r.kind === 'jealous'), 'Solo pet must never get jealous');
        director._finish();

        // Solo skit
        const beforeSkit = spoken.length;
        director.playSkit();
        assert.equal(spoken.length, beforeSkit + 1);
        assert.equal(spoken.at(-1)[0], id);
        director._finish();

        // Public non-manual just_reset_24h must NEVER queue an alert (fd27d02)
        const publicEvent = {
            id: 'pub-1', posts: ['pub-1'], at: nowSec, phase: 'just_reset_24h', expires: nowSec + 86400,
        };
        const beforePublic = spoken.length;
        director.updateResets({ [id]: { events: [publicEvent], new_events: [publicEvent] } }, true);
        assert.equal(spoken.length, beforePublic, 'Public non-manual signal must never burst');

        // Manual reset alert (queued behind active skit) fires and uses bursts pool
        const manualEvent = {
            id: 'man-1', manual: true, at: nowSec, phase: 'just_reset_24h', expires: nowSec + 86400,
        };
        director.playSkit();
        const beforeAlert = spoken.length;
        director.updateResets({ [id]: { events: [manualEvent], new_events: [manualEvent] } }, true);
        assert.equal(spoken.length, beforeAlert, 'Reset alert waits while busy');
        director._finish();
        assert.equal(spoken.length, beforeAlert + 1);
        assert.equal(spoken.at(-1)[0], id);
        assert.ok(bursts[id].includes(spoken.at(-1)[1]));
        director._finish();

        // Under quietSkit: manual still fires, upcoming_7d does NOT fire
        director.setQuietSkit(true);
        const upcomingEvent = {
            id: 'plan-1', posts: [], at: nowSec + 90000, phase: 'upcoming_7d', expires: nowSec + 176400,
        };
        const beforeQuiet = spoken.length;
        director.updateResets({ [id]: { events: [upcomingEvent], new_events: [upcomingEvent] } }, true);
        assert.equal(spoken.length, beforeQuiet, 'upcoming_7d must not speak under quietSkit');
        const manual2 = { id: 'man-2', manual: true, at: nowSec, phase: 'just_reset_24h', expires: nowSec + 86400 };
        director.updateResets({ [id]: { events: [manual2], new_events: [manual2] } }, true);
        assert.equal(spoken.length, beforeQuiet + 1, 'manual reset must speak even under quietSkit');
        director._finish();

        // With quietSkit off: upcoming_7d fires forecast
        director.setQuietSkit(false);
        const beforeForecast = spoken.length;
        director.updateResets({ [id]: { events: [upcomingEvent], new_events: [upcomingEvent] } }, true);
        assert.equal(spoken.length, beforeForecast + 1);
        assert.equal(spoken.at(-1)[1], formatLine(forecasts[id], upcomingEvent, nowSec * 1000));
        director._finish();

        // Solo quota renewal celebration
        director.updateMoods({ [id]: 'depleted' }, null);
        director.updateMoods({ [id]: 'idle' }, null);
        assert.ok(sprite.state.reactions.some(r => r.kind === 'celebrate'));
        director._finish();

        // Solo drag & landing
        director.beginDrag();
        assert.equal(sprite.state.dragging, true);
        director.dragTilt(6);
        assert.equal(sprite.state.dragTilt, 6);
        director.endDrag(200, false);
        assert.equal(sprite.state.dragging, false);
        assert.equal(sprite.state.landed, 1);

        // onMeet is a safe no-op in solo mode
        director._finish();
        director.onMeet();
        assert.equal(director.busy, false);

        // Codex card reminders should NOT fire for gemini-only flavor
        if (id === 'antigravity') {
            const beforeCard = spoken.length;
            director.updateMoods({ antigravity: 'idle' }, { count: 1, expirations: [nowSec + 600] });
            assert.equal(spoken.length, beforeCard);
        }

        director.destroy();
    }
});

test('PetDirector works in 2-pet mode: jealousy, forgiveness, sleeping comfort, dual skits, reset alerts, card reminders', () => {
    let clock = 1000;
    const nowSec = Math.floor(Date.now() / 1000);
    const dragon = createMockSprite('codex', { x: 200, y: 500 });
    const cat = createMockSprite('antigravity', { x: 304, y: 500 });
    const spoken = [];
    const reminders = new Set();
    let savedCount = 0;

    const director = new PetDirector({ codex: dragon, antigravity: cat }, {
        autoSkit: false,
        quietSkit: false,
        hideBubbles() {},
        onActivityChanged() {},
        cardReminders: reminders,
        saveReminders: () => { savedCount += 1; },
        say: (speaker, line) => spoken.push([speaker, line]),
        now: () => clock,
        nowMs: () => nowSec * 1000,
    });
    director.start();
    director.updateMoods({ codex: 'idle', antigravity: 'idle' }, null);

    // 3 taps on dragon -> cat gets jealous
    for (let i = 0; i < 3; i += 1) {
        clock += 300;
        director.headpat('codex', 85);
    }
    assert.ok(cat.state.reactions.some(r => r.kind === 'jealous'), 'Partner should become jealous after 3 taps');
    assert.equal(spoken.at(-1)[0], 'antigravity');

    // Patting jealous partner -> forgiven!
    clock += 300;
    director.headpat('antigravity', 82);
    assert.equal(spoken.at(-1)[0], 'antigravity');
    assert.ok(spoken.at(-1)[1].includes('扯平'));
    director._finish();

    // Sleeping partner comfort on mood transition
    director.updateMoods({ codex: 'idle', antigravity: 'depleted' }, null);
    assert.equal(spoken.at(-1)[0], 'codex');
    assert.ok(spoken.at(-1)[1].includes('睡'));
    director._finish();

    // Dual skit when both idle -> nuzzle
    director.updateMoods({ codex: 'idle', antigravity: 'idle' }, null);
    director._finish(); // clear renewal celebration
    director.playSkit();
    assert.equal(spoken.at(-1)[0], 'antigravity');
    assert.ok(spoken.at(-1)[1].includes('翅膀'));
    director._finish();

    // Reset card reminder queued while busy, coalesced & deduplicated
    director.playSkit();
    const beforeCard = spoken.length;
    director.updateMoods({ codex: 'idle', antigravity: 'idle' }, {
        count: 3,
        expirations: [nowSec + 600, nowSec + 600, nowSec + 900],
    });
    assert.equal(spoken.length, beforeCard);
    assert.equal(savedCount, 0);
    director._finish();
    assert.equal(spoken.length, beforeCard + 1);
    assert.equal(spoken.at(-1)[0], 'codex');
    assert.equal(savedCount, 1);
    assert.equal(reminders.size, 2);

    director.destroy();
});
