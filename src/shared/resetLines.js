import {
    formatCountdown,
    formatDateTime,
    formatTimeZoneShort,
    resolveLocale,
    resolveTimeZone,
} from './i18n.js';

export const bursts = {
    codex: [
        '哼，Tibo 刚给 Codex 重置额度了🔥 才、才不是特意帮你盯着的，要写代码就快点！',
        '喂，Codex 刚刚官宣回血重置了🐉 别磨蹭了，趁本龙现在心情好赶紧开干！',
    ],
    antigravity: [
        '喵呜～快醒醒！Antigravity 刚宣布重置额度啦✨ 猫猫能量回满，快去试试看～',
        '主人主人，好消息掉下来啦🌟 Gemini Antigravity 刚重置配额，快来撸代码喵！',
    ],
};

export const burstsEn = {
    codex: [
        "Hmph, Tibo just reset Codex quota! I-I wasn't watching just for you—hurry up and code!",
        "Hey, Codex just announced a full quota refill! Don't stall while this dragon's in a good mood!",
    ],
    antigravity: [
        'Meow~ Wake up! Antigravity just announced a quota reset! Cat energy at 100%, let’s go~',
        'Good news dropped! Gemini Antigravity just refreshed quota—time to ship some code!',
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

export const dailyEn = {
    codex: [
        "Hmph, we only caught a Codex reset {time_ago}. Don't get the wrong idea—I'm just lending you dragon fire!",
        'That {date} Codex reset is still warm! Toss me the toughest refactors—I never back down!',
    ],
    antigravity: [
        'Meow~ We got an Antigravity reset {time_ago}, so put this cat to work today!',
        'That {date} reset was so sweet! Paws fully charged—hand over the hard problems~',
    ],
};

function celebration(dragon, cat, locale = 'zh-CN') {
    if (resolveLocale(locale) === 'en-US') {
        if (dragon && cat)
            return ['codex', "Hmph, you caught a reset too…? Fine, I'll team up with you just for today!",
                'Tough on the outside, soft inside~ Lucky day—double firepower, let’s fly!'];
        if (dragon)
            return ['codex', "Hmph, Codex just happened to get a quota reset—I'm definitely not bragging.",
                "Your tail's wagging to the ceiling and you're not bragging?! My turn for a refill soon!"];
        if (cat)
            return ['antigravity', 'Hehe, Antigravity just got a quota reset—cat battery is supercharged!',
                'Tch… nothing to brag about. Tibo will fire up my quota soon enough!'];
        return null;
    }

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

export const forecastsEn = {
    codex: "Hmph, heads up—Codex is set to reset on {date}! Burn through what's left before it refreshes!",
    antigravity: 'Meow! Word is Antigravity will reset around {date}—feel free to kick into high gear~',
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

export const plannedDailyEn = {
    codex: [
        "Hmph, Codex resets in {countdown}! Don't hoard your remaining quota—put me to work!",
        "Hey, that {date} Codex reset is right around the corner! Not telling you to crunch, just don't waste it!",
    ],
    antigravity: [
        'Meow~ Only {countdown} until Antigravity resets! Go ahead and spend your current quota freely!',
        "Psst—there's a reset bonus arriving {date}! Use up what's left while you can~",
    ],
};

export function getResetCopy(locale = 'zh-CN') {
    if (resolveLocale(locale) === 'en-US') {
        return {
            bursts: burstsEn,
            daily: dailyEn,
            forecasts: forecastsEn,
            plannedDaily: plannedDailyEn,
            cardLines: cardLinesEn,
        };
    }
    return { bursts, daily, forecasts, plannedDaily, cardLines };
}

export function soloResetSkit(id, event, now = Date.now(), locale = 'zh-CN') {
    if (!event)
        return null;
    const useEn = resolveLocale(locale) === 'en-US';
    if (event.phase === 'upcoming_7d') {
        if (id === 'codex') {
            const tpl = useEn
                ? 'Hmph, Codex resets in {countdown}—finally time to unleash full dragon fire!'
                : '哼，{countdown}后 Codex 就要重置了，本龙可算能彻底放开喷火了🔥';
            return ['codex', formatLine(tpl, event, now, locale)];
        }
        if (id === 'antigravity') {
            const tpl = useEn
                ? 'Hehe, Antigravity resets in {countdown}—spend your leftover quota freely!'
                : '嘻嘻，{countdown}后 Antigravity 就要重置啦，主人快把存货额度用光喵✨';
            return ['antigravity', formatLine(tpl, event, now, locale)];
        }
        return null;
    }
    if (id === 'codex') {
        return ['codex', useEn
            ? "Hmph, Codex just happened to get a quota reset—I'm definitely not bragging."
            : '哼，也就刚刚 Codex 刚好重置了一次额度而已，本龙可没在炫耀🔥'];
    }
    if (id === 'antigravity') {
        return ['antigravity', useEn
            ? 'Hehe, Antigravity just got a quota reset—cat battery is supercharged!'
            : '嘻嘻，Antigravity 刚刚重置过额度，猫猫现在电量超足喵✨'];
    }
    return null;
}

export function skit(dragon, cat, options) {
    const now = typeof options === 'number' ? options : (options?.now ?? Date.now());
    const locale = typeof options === 'object' && options?.locale ? options.locale : 'zh-CN';
    const solo = Boolean(typeof options === 'object' && options?.solo) || arguments.length === 1;
    if (solo) {
        if (dragon && !cat)
            return soloResetSkit('codex', dragon, now, locale);
        if (cat && !dragon)
            return soloResetSkit('antigravity', cat, now, locale);
        if (!dragon && !cat)
            return null;
    }
    const useEn = resolveLocale(locale) === 'en-US';
    const d = dragon?.phase === 'upcoming_7d';
    const c = cat?.phase === 'upcoming_7d';
    if (d && c) {
        return useEn
            ? ['codex', 'Hmph, both of us have resets incoming…? Go all out on compute these days!',
                'Double reset forecast! Spend every drop now and ride the full refresh together!']
            : ['codex', '哼，居然咱俩都要迎重置了……主人这几天别客气，尽管往死里压榨算力吧🐉🔥',
                '双倍预告福利来啦！先把当前额度花光光，坐等一起回满喵✨🐾'];
    }
    if (d) {
        return useEn
            ? ['codex', formatLine('Hmph, Codex resets in {countdown}—finally time to unleash full dragon fire!', dragon, now, locale),
                'Whoa, time to push the dragon into overdrive before the refresh!']
            : ['codex', formatLine('哼，{countdown}后 Codex 就要重置了，本龙可算能彻底放开喷火了🔥', dragon, now, locale),
                '哇，那主人这几天可以先把龙龙用冒烟啦喵🐾'];
    }
    if (c) {
        return useEn
            ? ['antigravity', formatLine('Hehe, Antigravity resets in {countdown}—spend your leftover quota freely!', cat, now, locale),
                'Tch… nothing to brag about. Tibo will drop an even bigger forecast for me next!']
            : ['antigravity', formatLine('嘻嘻，{countdown}后 Antigravity 就要重置啦，主人快把存货额度用光喵✨', cat, now, locale),
                '切……有什么好得意的，Tibo 下次肯定也会给本龙发大预告的🔥'];
    }
    return celebration(dragon, cat, locale);
}

export function visibleEvents(state, now = Date.now()) {
    const rows = [];
    for (const event of state?.events ?? []) {
        if (now >= event.expires * 1000 || event.phase === 'normal')
            continue;
        if (event.phase === 'upcoming_7d' && now >= event.at * 1000)
            rows.push({ ...event, phase: 'pending' });
        else
            rows.push(event);
    }
    return rows;
}

export function activeEvent(state, now = Date.now()) {
    const rows = visibleEvents(state, now);
    return rows.find(e => e.manual) ?? rows.find(e => e.phase === 'upcoming_7d') ??
        rows.find(e => e.phase === 'just_reset_24h');
}

export function formatLine(line, event, now = Date.now(), locale = 'zh-CN') {
    const resolved = resolveLocale(locale);
    const date = new Date(event.at * 1000);
    const minutes = Math.floor((now - date) / 60000);

    if (resolved === 'en-US') {
        const ago = minutes < 1 ? 'just now' : minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
        const dateText = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
        return line
            .replaceAll('{time_ago}', ago)
            .replaceAll('{countdown}', formatCountdown(-minutes, 'en-US'))
            .replaceAll('{date}', dateText);
    }

    const ago = minutes < 1 ? '刚' : minutes < 60 ? `${minutes}分钟前` : `${Math.floor(minutes / 60)}小时前`;
    return line
        .replaceAll('{time_ago}', ago)
        .replaceAll('{countdown}', formatCountdown(-minutes, 'zh-CN'))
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

export const cardLinesEn = {
    soon: [
        "Hmph, your Codex reset card expires in {countdown}! Don't let it collect dust—spend your quota and pop it!",
        "Hey! I warned you—that reset card expires on {date}! Don't come crying if you waste it!",
    ],
    regular: [
        'Hmph, you still have {count} Codex reset card(s) stashed away! Stop holding back and put me to work!',
        'Still conserving quota with {count} reset card(s) in reserve? Toss the heavy tasks my way!',
    ],
};

export function liveCards(cards, now = Date.now() / 1000, options = {}) {
    if (!cards?.count)
        return null;
    const expirations = cards.expirations.filter(t => t > now);
    const count = cards.count - cards.expirations.length + expirations.length;
    if (!count)
        return null;
    const locale = resolveLocale(options?.locale ?? 'zh-CN');
    const timeZone = resolveTimeZone(options?.timeZone ?? 'auto');
    const nearest = expirations[0];
    return {
        count,
        soon: expirations.filter(t => t - now <= 72 * 3600),
        date: nearest ? formatDateTime(nearest, { locale, timeZone }) : '',
        countdown: nearest ? formatCountdown(Math.ceil((nearest - now) / 60), locale) : '',
        timeZone,
        timeZoneShort: formatTimeZoneShort(timeZone, locale, (nearest ?? now) * 1000),
        locale,
    };
}

export function cardLine(cards, lines = null, locale = null) {
    const resolvedLocale = resolveLocale(locale ?? cards?.locale ?? 'zh-CN');
    const pool = resolvedLocale === 'en-US' ? cardLinesEn : cardLines;
    const chosen = lines ?? (cards.soon.length ? pool.soon : pool.regular);
    return pick(chosen)
        .replaceAll('{count}', String(cards.count))
        .replaceAll('{date}', cards.date)
        .replaceAll('{countdown}', cards.countdown);
}

export function pick(lines) {
    return lines[Math.floor(Math.random() * lines.length)];
}
