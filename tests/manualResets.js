import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {QuotaStore, readJson} from '../extension/ai-pet@local/quotaStore.js';
import {PetDirector} from '../extension/ai-pet@local/petDirector.js';
import {activeEvent, bursts, skit} from '../extension/ai-pet@local/resetLines.js';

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
write([pending]);
let store = start();
try {
    store.confirmReset('codex', 'primary');
    store.confirmReset('antigravity', 'gemini-weekly');
    check(!manual.query_exists(null) && !spoken.length, 'personal quota windows cannot be confirmed');
    store.confirmReset('antigravity', '123');
    store.confirmReset('antigravity', '123');
    const [saved] = readJson(manual);
    check(saved.eventId === '123' && saved.provider === 'antigravity', 'record identity');
    check(view.antigravity.state === 'just_reset_24h' && view.codex.state === 'normal', 'provider isolation');
    check(spoken.length === 1 && bursts.antigravity.includes(spoken[0][1]), 'manual once');
    check(!dir.get_child('quota.json').query_exists(null), 'must not touch personal quota');
    director._finish();
    director.setQuietSkit(false);
    write([]);
    store._readResets(true);
    check(activeEvent(view.antigravity).manual, 'upstream disappearance');
    store.destroy();
    store = start();
    check(activeEvent(view.antigravity).manual && spoken.length === 1, 'restart');
    const confirmed = {...pending, id: 'ag-123', posts: ['123', '456'], stage: 'confirmed', phase: 'just_reset_24h'};
    write([confirmed], [confirmed]);
    store._readResets(true);
    check(view.antigravity.events.length === 1 && !view.antigravity.new_events.length && spoken.length === 1,
        'official confirmation did not duplicate alert');
    check(!activeEvent(view.antigravity, (saved.confirmedAt + 86400) * 1000), 'exact 24h boundary');
    store.confirmReset('codex', '123');
    check(spoken.length === 2 && spoken[1][0] === 'codex', 'separate dragon alert');
    check(skit(activeEvent(view.codex), activeEvent(view.antigravity))[1].includes('联手'), 'joint skit');
    store.destroy();
    manual.replace_contents(JSON.stringify([{...saved, confirmedAt: now - 86400}]), null, false,
        Gio.FileCreateFlags.PRIVATE, null);
    store = start();
    check(view.antigravity.state === 'normal' && !view.antigravity.events.length, 'expired after restart');
    check(spoken.length === 2, 'no replay');
} finally {
    director.destroy();
    store.destroy();
    for (const file of [manual, cache])
        if (file.query_exists(null))
            file.delete(null);
    dir.delete(null);
}
print('Manual reset persistence, expiry, dedup and skits passed');
