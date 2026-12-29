export const bursts = {
    codex: [
        '哼，Codex 额度重置了🔥 才、才不是特意帮你盯着的，要写代码就快点！',
        '喂，Codex 额度又回满了🐉 别磨蹭了，趁本龙现在心情好赶紧开干！',
    ],
    antigravity: [
        '喵呜～快醒醒！Antigravity 额度重置啦✨ 猫猫能量回满，快去试试看～',
        '主人主人，好消息掉下来啦🌟 Gemini Antigravity 刚重置配额，快来撸代码喵！',
    ],
};

export const daily = {
    codex: [
        '哼，{time_ago}刚蹭到一波 Codex 重置而已🔥 别误会，大重构只是勉强借你点龙火！',
        '{date}那波 Codex 重置还热乎着呢🐉 有难啃的代码就丢过来吧，才不会怕麻烦！',
    ],
    antigravity: [
        '咪～{time_ago}刚蹭到一波 Antigravity 重置，今天可以放心使唤猫猫啦🐾',
        '{date}那次重置超贴心喵✨ 猫爪充能完毕，主人快把难题交给我吧～',
    ],
};

function celebration(dragon, cat) {
    if (dragon && cat)
        return ['codex', '哼，居然连你也赶上重置了……算了，今天就勉强联手带主人起飞吧🐉🔥',
            '嘴硬心软的龙龙～主人今天太欧啦，双倍火力出发喵✨🐾'];
    if (dragon)
        return ['codex', '哼，也就刚刚 Codex 刚好重置了一次额度而已，本龙可没在炫耀🔥',
            '尾巴都翘上天了还说没炫耀喵！猫猫这边也会等来大回血的🐾'];
    if (cat)
        return ['antigravity', '嘻嘻，Antigravity 刚刚重置过额度，猫猫现在电量超足喵✨',
            '切……有什么好得意的，Tibo 很快就会给本龙加把大火的🔥'];
    return null;
}

export const forecasts = {
    codex: '哼，提前给你透个风——Codex 定在{date}重置额度🔥 剩下的额度赶紧清仓，别等重置了才后悔！',
    antigravity: '喵呜！刚打听到预告，Antigravity 预计{date}重置额度✨ 主人可以放心加速用起来啦～',
};

export const plannedDaily = {
    codex: [
        '哼，听说{countdown}后 Codex 就要重置额度了🔥 剩下的别省着，赶紧拿来使唤本龙！',
        '喂，{date}那波 Codex 重置已经在路上了🐉 才不是催你加班，只是剩着不用太浪费！',
    ],
    antigravity: [
        '喵～还有{countdown} Antigravity 就要重置啦✨ 现在的额度放心造，别客气喵！',
        '偷偷告诉你，{date}要迎来一波重置福利🐾 趁现在把剩下的额度先用个痛快吧～',
    ],
};

export function soloResetSkit(id, event, now = Date.now()) {
    if (!event)
        return null;
    if (event.phase === 'upcoming_7d') {
        if (id === 'codex')
            return ['codex', formatLine('哼，{countdown}后 Codex 就要重置了，本龙可算能彻底放开喷火了🔥', event, now)];
        if (id === 'antigravity')
            return ['antigravity', formatLine('嘻嘻，{countdown}后 Antigravity 就要重置啦，主人快把存货额度用光喵✨', event, now)];
        return null;
    }
    if (id === 'codex')
        return ['codex', '哼，也就刚刚 Codex 刚好重置了一次额度而已，本龙可没在炫耀🔥'];
    if (id === 'antigravity')
        return ['antigravity', '嘻嘻，Antigravity 刚刚重置过额度，猫猫现在电量超足喵✨'];
    return null;
}

export function skit(dragon, cat, options) {
    const now = typeof options === 'number' ? options : (options?.now ?? Date.now());
    const solo = Boolean(typeof options === 'object' && options?.solo) || arguments.length === 1;
    if (solo) {
        if (dragon && !cat)
            return soloResetSkit('codex', dragon, now);
        if (cat && !dragon)
            return soloResetSkit('antigravity', cat, now);
        if (!dragon && !cat)
            return null;
    }
    const d = dragon?.phase === 'upcoming_7d';
    const c = cat?.phase === 'upcoming_7d';
    if (d && c)
        return ['codex', '哼，居然咱俩都要迎重置了……主人这几天别客气，尽管往死里压榨算力吧🐉🔥',
            '双倍预告福利来啦！先把当前额度花光光，坐等一起回满喵✨🐾'];
    if (d)
        return ['codex', formatLine('哼，{countdown}后 Codex 就要重置了，本龙可算能彻底放开喷火了🔥', dragon, now),
            '哇，那主人这几天可以先把龙龙用冒烟啦喵🐾'];
    if (c)
        return ['antigravity', formatLine('嘻嘻，{countdown}后 Antigravity 就要重置啦，主人快把存货额度用光喵✨', cat, now),
            '切……有什么好得意的，Tibo 下次肯定也会给本龙发大预告的🔥'];
    return celebration(dragon, cat);
}

export function visibleEvents(state, now = Date.now()) {
    const rows = [];
    for (const event of state?.events ?? []) {
        if (now >= event.expires * 1000 || event.phase === 'normal')
            continue;
        if (event.manual || (event.phase === 'upcoming_7d' && now < event.at * 1000)) {
            rows.push(event);
            continue;
        }
        // Older collector caches may still call a public signal just_reset_24h.
        if (now >= event.at * 1000 && now < (event.at + 86400) * 1000 &&
            ![event.id, ...(event.posts ?? [])].some(id => state.handled?.includes(id)))
            rows.push({...event, phase: 'pending'});
    }
    return rows;
}

export function activeEvent(state, now = Date.now()) {
    const rows = visibleEvents(state, now);
    return rows.find(e => e.manual) ?? rows.find(e => e.phase === 'upcoming_7d');
}

function countdown(minutes) {
    const left = Math.max(1, minutes);
    return [Math.floor(left / 1440), Math.floor(left / 60) % 24, left % 60]
        .map((n, i) => n ? n + ['天', '小时', '分钟'][i] : '').join('');
}

export function formatLine(line, event, now = Date.now()) {
    const date = new Date(event.at * 1000);
    const minutes = Math.floor((now - date) / 60000);
    const ago = minutes < 1 ? '刚' : minutes < 60 ? `${minutes}分钟前` : `${Math.floor(minutes / 60)}小时前`;
    return line.replaceAll('{time_ago}', ago).replaceAll('{countdown}', countdown(-minutes))
        .replaceAll('{date}', `${date.getMonth() + 1}月${date.getDate()}日`);
}

export const cardLines = {
    soon: [
        '哼，你兜里那张 Codex 重置卡再过{countdown}就要过期了🔥 别攒到发霉，赶紧用光额度再拍卡！',
        '喂！本龙可提醒过你了，重置卡{date}就作废🐉 到时候浪费了可别来找我哭鼻子！',
    ],
    regular: [
        '哼，你手里还藏着{count}张 Codex 重置卡呢🔥 怕什么额度见底，放心大胆使唤本龙！',
        '有{count}张重置卡兜底还这么省？🐉 别墨迹了，大活尽管丢给本龙！',
    ],
};

const beijing = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export function liveCards(cards, now = Date.now() / 1000) {
    if (!cards?.count)
        return null;
    const expirations = cards.expirations.filter(t => t > now);
    const count = cards.count - cards.expirations.length + expirations.length;
    if (!count)
        return null;
    const nearest = expirations[0];
    return {
        count,
        soon: expirations.filter(t => t - now <= 72 * 3600),
        date: nearest ? beijing.format(nearest * 1000) : '',
        countdown: nearest ? countdown(Math.ceil((nearest - now) / 60)) : '',
    };
}

export function cardLine(cards, lines = cards.soon.length ? cardLines.soon : cardLines.regular) {
    return pick(lines).replaceAll('{count}', String(cards.count)).replaceAll('{date}', cards.date)
        .replaceAll('{countdown}', cards.countdown);
}

export function pick(lines) {
    return lines[Math.floor(Math.random() * lines.length)];
}
