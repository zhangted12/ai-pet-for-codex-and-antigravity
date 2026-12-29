import {activeEvent, bursts, daily, forecasts, formatLine, plannedDaily, skit, visibleEvents}
    from '../extension/ai-pet@local/resetLines.js';
import {PetDirector} from '../extension/ai-pet@local/petDirector.js';

function check(condition, message) {
    if (!condition)
        throw new Error(message);
}

const now = Math.floor(Date.now() / 1000);
const done = {id: '1', manual: true, at: now, phase: 'just_reset_24h', expires: now + 86400, author: '@thsottiaux'};
const plan = {id: '2', posts: [], at: now + 90000, phase: 'upcoming_7d', expires: now + 176400};
const inactive = {events: [], new_events: []};
check(!visibleEvents({events: [done]}, done.expires * 1000).length, '24h expiry');
check(visibleEvents({events: [plan]}, plan.at * 1000)[0].phase === 'pending', 'deadline');
check(!activeEvent({events: [{...plan, phase: 'pending'}]}), 'pending cannot trigger');
check(activeEvent({events: [done, plan]}) === done, 'manual priority');
check(formatLine('{countdown}', plan, now * 1000) === '1天1小时', 'countdown');
check(!skit(null, null), 'no reset');
for (const id of ['codex', 'antigravity']) {
    check(bursts[id].length === 2 && daily[id].length === 2 && plannedDaily[id].length === 2, 'line pool');
    check(formatLine(daily[id][0], done, (now + 7200) * 1000).includes('2小时前刚蹭到'), 'daily time');
    check(/^\d+月\d+日那/.test(formatLine(daily[id][1], done)), 'daily date');
    for (const line of [...bursts[id], ...daily[id], forecasts[id], ...plannedDaily[id]])
        check(!/[{}]/.test(formatLine(line, line.includes('{countdown}') ? plan : done)), 'unresolved placeholder');
}

function verifySkit(dragon, cat) {
    const sprite = {clearAction() {}, setReaction() {}};
    const spoken = [];
    const director = new PetDirector({codex: sprite, antigravity: sprite}, {
        autoSkit: false, quietSkit: false, hideBubbles() {}, onActivityChanged() {},
        say: (id, line) => spoken.push([id, line]),
    });
    const state = event => event ? {events: [event], new_events: [event]} : inactive;
    const providers = {codex: state(dragon), antigravity: state(cat)};
    director.start();
    director.updateResets(providers, false);
    check(!spoken.length, 'silent baseline');
    director.playSkit();
    const [first, ...lines] = skit(dragon, cat);
    check(lines.length === 2 && lines.every(text => !/[{}]/.test(text)), 'two skit lines');
    check(spoken[0][0] === first && spoken[0][1] === lines[0], 'skit selection');
    director.updateResets(providers, true);
    check(spoken.length === 1, 'alert must wait');
    director._finish();
    const expected = (dragon ?? cat) === plan ? [formatLine(forecasts[first], plan)] : bursts[first];
    check(spoken.length === 2 && expected.includes(spoken[1][1]), 'queued burst');
    director.destroy();
}
for (const e of [plan, done]) {
    verifySkit(e, null);
    verifySkit(null, e);
    verifySkit(e, e);
}
check(skit(done, plan)[0] === 'antigravity', 'mixed skit');
print('Reset lines, timing, six skits and burst queue passed');
