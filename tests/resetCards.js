import {cardLine, cardLines, liveCards} from '../extension/ai-pet@local/resetLines.js';
import {PetDirector} from '../extension/ai-pet@local/petDirector.js';

function check(condition, message) {
    if (!condition)
        throw new Error(message);
}

const deadline = 1798258743;
const cutoff = deadline - 72 * 3600;
const cards = {count: 2, expirations: [deadline, deadline + 1]};
const urgent = liveCards(cards, cutoff);
const regular = liveCards(cards, cutoff - 1);
check(!liveCards(null) && !liveCards(cards, deadline + 1), 'no expired cards');
check(liveCards(cards, deadline).count === 1, 'roll over earliest');
check(urgent.soon.length === 1 && !regular.soon.length, '72h boundary');
check(urgent.date === '12月26日 12:19:03' && urgent.countdown === '3天', 'Beijing deadline');
for (const [pool, state] of [[cardLines.soon, urgent], [cardLines.regular, regular]]) {
    check(pool.length === 2, 'two lines');
    for (const template of pool) {
        const line = cardLine(state, [template]);
        check(!/[{}]/.test(line), 'unresolved placeholder');
        check(state === regular ? line.includes('2张') : /3天|12月26日/.test(line), 'value');
    }
}

const now = Math.floor(Date.now() / 1000);
const expirations = [now + 600, now + 600, now + 900];
const moods = {codex: 'idle', antigravity: 'idle'};
const sprite = {clearAction() {}, setReaction() {}, actor: {x: 0, y: 0, width: 40}, nudge() {}};
const spoken = [];
let saves = 0;
const reminders = new Set();
function start(seen) {
    const director = new PetDirector({codex: sprite, antigravity: sprite}, {
        autoSkit: false, quietSkit: false, hideBubbles() {}, onActivityChanged() {},
        cardReminders: seen, saveReminders: () => saves++,
        say: (id, line) => spoken.push([id, line]),
    });
    director.start();
    return director;
}
const director = start(reminders);
director.playSkit();
const before = spoken.length;
director.updateMoods(moods, {count: 3, expirations});
check(spoken.length === before && saves === 0, 'wait for skit');
director._finish();
check(spoken.length === before + 1 && spoken.at(-1)[0] === 'codex', 'dragon alert');
check(saves === 1 && reminders.size === 2, 'coalesce and deduplicate timestamps');
director._finish();
director.updateMoods(moods, {count: 3, expirations});
check(!director.busy && spoken.length === before + 1, 'no repeated alerts');
director.destroy();
const restored = start(new Set([...reminders]));
restored.updateMoods(moods, {count: 3, expirations});
check(!restored.busy && saves === 1, 'reload deduplication');
restored.updateMoods(moods, {count: 1, expirations: [now + 1200]});
check(restored.busy && saves === 2, 'new expiration');
restored.destroy();
print('Reset card timing, lines, alert queue and deduplication passed');
