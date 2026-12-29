import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {QuotaStore, readJson} from '../extension/ai-pet@local/quotaStore.js';
import {PetDirector} from '../extension/ai-pet@local/petDirector.js';
import {activeEvent, visibleEvents, bursts, skit} from '../extension/ai-pet@local/resetLines.js';

function check(condition, message) {
    if (!condition)
        throw new Error(message);
}

const folder = GLib.dir_make_tmp('ai-pet-reset-XXXXXX');
const dir = Gio.File.new_for_path(folder);
const cache = dir.get_child('resets.json');
const manual = dir.get_child('manual-resets.json');
const now = Math.floor(Date.now() / 1000);
const pending = {id: '123', posts: ['123'], url: 'https://x.com/_mohansolo/status/123',
    author: '@_mohansolo', at: now, expires: now + 3600, stage: 'pending', phase: 'pending'};
const normal = {state: 'normal', events: [], new_events: [], source_status: {sources: ['test'], errors: []}};
let tick = 0;
function write(events, fresh = []) {
    const data = {schemaVersion: 1, updatedAt: new Date((now + tick++) * 1000).toISOString(),
        providers: {codex: {...normal, events: [pending]}, antigravity: {...normal, events, new_events: fresh}}};
    cache.replace_contents(JSON.stringify(data), null, false, Gio.FileCreateFlags.PRIVATE, null);
}

const spoken = [];
const sprite = {clearAction() {}, setReaction() {}};
const director = new PetDirector({codex: sprite, antigravity: sprite}, {
    autoSkit: false, quietSkit: true, hideBubbles() {}, onActivityChanged() {},
    say: (id, line) => spoken.push([id, line]),
});
let view;
function start() {
    const store = new QuotaStore(() => {}, () => {}, (providers, announce) => {
        view = providers;
        director.updateResets(providers, announce);
    }, folder);
    store.start();
    return store;
}

director.start();
let store = start();
const red = (state, time = Date.now()) => visibleEvents(state, time).filter(e => e.phase === 'pending');
const clock = Date.now;
try {
    store.confirmReset('antigravity');
    check(activeEvent(view.antigravity).manual && spoken.length === 1, 'offline manual despite quiet');
    director._finish();
    store.confirmReset('antigravity', true);
    check(!activeEvent(view.antigravity) && !readJson(manual).length, 'undo');
    director.setQuietSkit(false);
    const confirmed = {...pending, id: '456', posts: ['456'], stage: 'confirmed', phase: 'just_reset_24h',
        expires: now + 86400};
    write([pending, confirmed], [confirmed]);
    store._readResets(true);
    check(red(view.antigravity).length === 2 && spoken.length === 1 && !activeEvent(view.antigravity),
        'reports only mark red, including older caches');
    check(!red(view.antigravity, (now + 86400) * 1000).length, 'automatic red expiry');
    store.confirmReset('antigravity');
    check(!red(view.antigravity).length && red(view.codex).length === 1, 'clear all for one product');
    check(spoken.length === 2 && bursts.antigravity.includes(spoken[1][1]), 'manual burst');
    director._finish();
    store.destroy();
    store = start();
    check(!red(view.antigravity).length && spoken.length === 2, 'restart');
    const merged = {...confirmed, id: 'ag-123', posts: ['123', '789']};
    const other = {...confirmed, id: '7890', posts: ['7890']};
    write([merged, other], [merged, other]);
    store._readResets(true);
    check(red(view.antigravity).length === 1 && red(view.antigravity)[0].id === other.id &&
        spoken.length === 2, 'post alias suppressed, independent report red');
    Date.now = () => (now + 600) * 1000;
    store.confirmReset('antigravity');
    const [saved] = readJson(manual);
    check(saved.confirmedAt === now + 600 && !red(view.antigravity).length && spoken.length === 3, 'renew');
    check(activeEvent(view.antigravity, (now + 86400) * 1000).manual &&
        !activeEvent(view.antigravity, (saved.confirmedAt + 86400) * 1000), 'renewed deadline');
    director._finish();
    store.confirmReset('codex');
    check(spoken.length === 4 && spoken[3][0] === 'codex', 'separate dragon alert');
    check(skit(activeEvent(view.codex), activeEvent(view.antigravity))[1].includes('联手'), 'joint skit');
    store.confirmReset('antigravity', true);
    check(!activeEvent(view.antigravity) && red(view.antigravity).length === 2, 'undo restores live reminders');
    check(!dir.get_child('quota.json').query_exists(null), 'never write personal quota');
} finally {
    Date.now = clock;
    director.destroy();
    store.destroy();
    for (const file of [manual, cache])
        if (file.query_exists(null))
            file.delete(null);
    dir.delete(null);
}
print('Manual reset persistence, expiry, dedup and skits passed');
