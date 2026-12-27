import {PROVIDER_META} from '../shared/constants.js';
import {resolveLocale, t} from '../shared/i18n.js';
import {formatQuotaSpeech} from '../shared/quotaLogic.js';
import {
    activeEvent,
    cardLine,
    formatLine,
    getResetCopy,
    liveCards,
    pick,
    skit,
    soloResetSkit,
    visibleEvents,
} from '../shared/resetLines.js';
import {mergeSkinCharacter} from '../shared/skinCatalog.js';

const DRAGON = 'codex';
const CAT = 'antigravity';
const CLASSIC_PARTNER = {[DRAGON]: CAT, [CAT]: DRAGON};
const AMBIENT = 1;
const QUOTA = 2;
const MANUAL = 3;
const GESTURE = 4;
const BUBBLE_MS = 2300;
const JEALOUS_MS = 8000;
const AUTO_COOLDOWN_MS = 180000;
const ACTIVITY_BUBBLE_THROTTLE_MS = 20000;

const AFFECTION = {
    'zh-CN': {
        [DRAGON]: {
            jealous: '咳。那边已经摸三次了。我的头发也可以摸……就一下。',
            forgiven: '嗯，这次就原谅你。手可以再停一会儿。',
        },
        [CAT]: {
            jealous: '喵呜！摸摸的队伍排到我啦！耳朵都等竖起来了！',
            forgiven: '呼噜～这下扯平啦！再送你一声喵！',
        },
        claude: {
            jealous: '唔……光摸那边的话，我的狐尾也要蓬起来抗议了哦。',
            forgiven: '呵呵，顺毛成功～原谅你啦。',
        },
        cursor: {
            jealous: '咕咕……我也在认真盯代码呢，顺手也挠挠我嘛。',
            forgiven: '咕～这下心里平衡了，继续为你护航。',
        },
        copilot: {
            jealous: '汪呜！我也要摸头！尾巴都等得转圈啦！',
            forgiven: '汪！好耶，扯平啦～继续一起写代码！',
        },
        _default: {
            jealous: '喂，我也在这儿等着摸摸呢！',
            forgiven: '哼，这下就原谅你啦～',
        },
    },
    'en-US': {
        [DRAGON]: {
            jealous: "Ahem. That's three headpats over there. You can pat my hair too… just once.",
            forgiven: "Fine, you're forgiven. You can keep your hand there a moment longer.",
        },
        [CAT]: {
            jealous: "Meow! It's my turn in the headpat queue! My ears are perked and waiting!",
            forgiven: "Purrrr~ Now we're even! Here's a bonus meow!",
        },
        claude: {
            jealous: "Ahem… if you only pet them, my fluffy fox tail's going to puff up in protest.",
            forgiven: 'Hehe, nice gentle brush~ All forgiven.',
        },
        cursor: {
            jealous: "Hoot… I've been indexing your codebase too. Don't forget my chin scratch!",
            forgiven: 'Hoot~ Balanced again. Back on watch for you.',
        },
        copilot: {
            jealous: "Woof! My turn for headpats! My tail's been spinning nonstop!",
            forgiven: "Woof! All even now—let's ship great code!",
        },
        _default: {
            jealous: 'Hey, I want headpats too!',
            forgiven: "Okay, we're even now~",
        },
    },
};

const COMFORT = {
    'zh-CN': {
        [DRAGON]: {
            offer: '省着点用。剩下的交给我，你歇一会儿。',
            whisper: '嘘……她睡了。接下来的事，我来处理。',
            visiting: '睡得真香……我在这儿陪你一会儿。',
            reply: '好，那就拜托你了。我在这儿陪你。',
        },
        [CAT]: {
            offer: '前辈，先歇歇！接力棒交给我，喵！',
            whisper: '嘘，前辈睡着啦。接下来的悄悄交给我喵。',
            visiting: '嘘，别吵醒前辈喵。',
            reply: '那我就缩在你旁边歇会儿啦，呼噜～',
        },
        claude: {
            offer: '额度紧张的话先歇歇吧，剩下的思路交给我来理顺。',
            whisper: '嘘……伙伴睡着了，这里交给我安静接手吧。',
            visiting: '睡得很安稳呢，我就在旁边轻声陪着。',
            reply: '谢谢你，那我就先泡杯茶休息一下。',
        },
        cursor: {
            offer: '先休整一下吧，剩下的代码索引和补全由我顶上。',
            whisper: '咕……别惊动休息的伙伴，我来接着值班。',
            visiting: '咕咕……安心睡吧，夜班交给我守着。',
            reply: '好，那我在栖木上歇一会儿。',
        },
        copilot: {
            offer: '别担心汪！先歇一会儿，副驾驶帮你顶上！',
            whisper: '嘘，伙伴睡着啦，我轻手轻脚接力干活汪！',
            visiting: '乖乖趴旁边守着，睡个好觉汪～',
            reply: '那我先趴窝充会儿电，拜托啦汪！',
        },
        _default: {
            offer: '额度不太够了，先歇会儿，剩下的交给我吧！',
            whisper: '嘘……伙伴睡着了，剩下的我来照看。',
            visiting: '睡得好香……我在这儿守一会儿。',
            reply: '好呀，那我就先歇一会儿啦。',
        },
    },
    'en-US': {
        [DRAGON]: {
            offer: "Save your energy. I'll handle the rest—take a breather.",
            whisper: "Shh… she's asleep. I'll take over from here.",
            visiting: "Sleeping soundly… I'll keep watch here for a bit.",
            reply: "Alright, I'll leave it to you. I'll stay right here.",
        },
        [CAT]: {
            offer: 'Take a break, senpai! Pass the baton to me, meow!',
            whisper: "Shh, senpai fell asleep. I'll quietly handle the rest!",
            visiting: "Shh, don't wake senpai, meow.",
            reply: "Then I'll curl up beside you for a bit, purrrr~",
        },
        claude: {
            offer: "Quota's getting tight—rest up while I take over the next steps.",
            whisper: "Shh… our teammate's napping. I'll take the quiet shift.",
            visiting: "Sleeping peacefully… I'll stay close by.",
            reply: "Thank you—I'll sip some tea and recharge.",
        },
        cursor: {
            offer: "Take five—I'll cover the codebase edits from here.",
            whisper: "Hoot… let them sleep. I'll take the night watch.",
            visiting: 'Hoot… rest easy, I have the watch.',
            reply: "Sounds good—I'll rest on my perch for a moment.",
        },
        copilot: {
            offer: "No worries, woof! Take a rest, your copilot's got this!",
            whisper: "Shh, teammate's asleep—I'll tip-toe in and cover!",
            visiting: 'Standing guard quietly right beside you~',
            reply: "I'll curl up and recharge—thanks, partner!",
        },
        _default: {
            offer: "Take a breather—I'll cover the rest for you!",
            whisper: "Shh… they're asleep. I'll handle things here.",
            visiting: "Sleeping soundly… I'll keep watch.",
            reply: "Thanks! I'll rest for a bit.",
        },
    },
};

const SOLO_SKITS = {
    'zh-CN': {
        [DRAGON]: [
            {reaction: 'happy', line: '哼，今天额度状态不错。有硬骨头代码就丢过来吧。'},
            {reaction: 'nod', line: '龙火随时待命。别发呆了，下一行代码写什么？'},
            {reaction: 'happy', line: '只是活动一下翅膀而已……才不是在等你夸我。'},
        ],
        [CAT]: [
            {reaction: 'happy', line: '咪呜～猫爪热身完毕！今天也要元气满满地写代码喵！'},
            {reaction: 'happy', line: '尾巴摇摇～主人有没有新点子要一起试试看喵？'},
            {reaction: 'nod', line: '伸个大懒腰～随时都可以开工呼噜～'},
        ],
        claude: [
            {reaction: 'happy', line: '思路清晰、茶香正好，今天要一起攻克什么难题呢？'},
            {reaction: 'nod', line: '狐尾轻轻一摆～架构梳理或深度重构都可以交给我。'},
            {reaction: 'happy', line: '一步步稳扎稳打，写出让人赏心悦目的代码吧～'},
        ],
        cursor: [
            {reaction: 'nod', line: '咕咕～全项目上下文已同步，随时准备精准下刀。'},
            {reaction: 'happy', line: '夜视雷达状态满格，今天也要优雅地消灭 Bug！'},
            {reaction: 'nod', line: 'Tab 补全节奏正顺手，接下来改哪个文件？'},
        ],
        copilot: [
            {reaction: 'happy', line: '汪！副驾驶柴犬满电就位，今天一起冲刺主分支！'},
            {reaction: 'happy', line: '摇摇尾巴～写完这段代码记得跑个测试汪！'},
            {reaction: 'nod', line: '耳朵竖起来啦，随时听候下一条指令！'},
        ],
        _default: [
            {reaction: 'happy', line: '状态满格！今天一起写点厉害的代码吧！'},
            {reaction: 'nod', line: '随时待命中，下一个任务交给我！'},
        ],
    },
    'en-US': {
        [DRAGON]: [
            {reaction: 'happy', line: "Hmph, quota looks healthy today. Toss the tough code my way."},
            {reaction: 'nod', line: "Dragon fire standing by. Don't zone out—what's our next commit?"},
            {reaction: 'happy', line: "Just stretching my wings… definitely not waiting for praise."},
        ],
        [CAT]: [
            {reaction: 'happy', line: "Meow~ Paws warmed up! Let's write awesome code today!"},
            {reaction: 'happy', line: 'Tail wagging~ Got a cool new idea to try together?'},
            {reaction: 'nod', line: 'Big stretch~ Ready to jump in anytime, purrrr~'},
        ],
        claude: [
            {reaction: 'happy', line: "Mind clear and tea warm—what tricky problem shall we solve today?"},
            {reaction: 'nod', line: 'Fox tail swish~ Bring on architecture reviews or deep refactors.'},
            {reaction: 'happy', line: "Steady and thoughtful—let's craft clean code together~"},
        ],
        cursor: [
            {reaction: 'nod', line: 'Hoot~ Full workspace context synced and ready for surgical edits.'},
            {reaction: 'happy', line: 'Night-vision radar at 100%! Ready to hunt down bugs.'},
            {reaction: 'nod', line: 'Tab rhythm feels crisp—which file are we tackling next?'},
        ],
        copilot: [
            {reaction: 'happy', line: "Woof! Copilot Shiba fully charged—let's ship today's features!"},
            {reaction: 'happy', line: "Tail wagging~ Don't forget to run the tests after this edit!"},
            {reaction: 'nod', line: 'Ears up and ready for your next command!'},
        ],
        _default: [
            {reaction: 'happy', line: "All charged up! Let's build something great today!"},
            {reaction: 'nod', line: 'Standing by for the next task!'},
        ],
    },
};

const SOLO_LANDING = {
    'zh-CN': {
        [DRAGON]: '哼，着陆倒是挺稳。下次抓稳点。',
        [CAT]: '着陆成功！再来一次云霄飞猫！',
        claude: '轻盈落地～下次飞行提前打声招呼哦。',
        cursor: '咕！平稳降落，羽翼完好无损。',
        copilot: '汪！安全着陆，副驾驶稳得很！',
        _default: '安全着陆！继续开工吧～',
    },
    'en-US': {
        [DRAGON]: 'Hmph, clean landing at least. Hold steadier next time.',
        [CAT]: 'Touchdown! One more sky-cat flight!',
        claude: 'Graceful landing~ Give me a heads-up before takeoff next time.',
        cursor: 'Hoot! Smooth touchdown, feathers unruffled.',
        copilot: 'Woof! Safe landing—copilot steady as ever!',
        _default: 'Safe landing! Back to work~',
    },
};

const CELEBRATE = {
    'zh-CN': {
        [DRAGON]: ['额度回来了。来吧，我们继续。', '慢点跳……回来就好。'],
        [CAT]: ['额度满格！尾巴的电也充满啦！', '好耶！重新开工，喵！'],
        claude: ['额度恢复啦！泡杯新茶，继续大展身手吧～', '太好了，又能并肩思考啦！'],
        cursor: ['咕咕！额度满血复活，夜视仪重新上线！', '欢迎归队，一起继续冲刺！'],
        copilot: ['汪！电量满格，副驾驶满血归来！', '太棒啦，一起把任务全清掉汪！'],
        _default: ['额度恢复满血啦！继续加油！', '太好了，重新开工！'],
    },
    'en-US': {
        [DRAGON]: ["Quota's back. Come on, let's keep going.", "Easy on the jumping… glad it's back."],
        [CAT]: ["Quota at 100%! My tail battery is topped off!", "Yay! Back in action, meow!"],
        claude: ["Quota refreshed! Fresh tea brewed—let's dive back in~", 'Wonderful—glad to have you back!'],
        cursor: ['Hoot! Quota restored, night-vision back online!', 'Welcome back to the watch!'],
        copilot: ['Woof! Full battery—copilot back on deck!', "Awesome! Let's clear the backlog together!"],
        _default: ['Quota is back to 100%! Let’s go!', 'Awesome, back in action!'],
    },
};

function defaultNow() {
    return performance.now();
}

function petLabel(id, locale) {
    const meta = PROVIDER_META[id];
    if (!meta)
        return id;
    return resolveLocale(locale) === 'en-US' ? meta.petNameEn : meta.petName;
}

export class PetDirector {
    constructor(sprites, {
        say,
        hideBubbles,
        autoSkit = true,
        quietSkit = false,
        locale = 'zh-CN',
        skin = null,
        timeZone = 'auto',
        onActivityChanged = () => {},
        cardReminders = new Set(),
        saveReminders = () => {},
        now = defaultNow,
        nowMs = () => Date.now(),
    }) {
        this._sprites = sprites ?? {};
        this._ids = Object.keys(this._sprites);
        this._solo = this._ids.length === 1;
        this._say = say;
        this._hideBubbles = hideBubbles;
        this._onActivityChanged = onActivityChanged;
        this._autoSkit = autoSkit;
        this._quietSkit = quietSkit;
        this._locale = resolveLocale(locale);
        this._skin = skin ?? null;
        this._timeZone = timeZone;
        this._moods = Object.fromEntries(this._ids.map(id => [id, 'error']));
        this._quotaProviders = {};
        this._lowQuotaThreshold = 25;
        this._resets = {};
        this._alerts = [];
        this._cardReminders = cardReminders;
        this._saveReminders = saveReminders;
        this._now = now;
        this._nowMs = nowMs;
        this._cards = null;
        this._running = false;
        this._active = null;
        this._steps = new Set();
        this._autoId = null;
        this._ambientAt = -Infinity;
        this._taps = [];
        this._favorite = null;
        this._jealous = null;
        this._dragging = false;
        this._draggingId = null;
        this._landingAt = -Infinity;
        this._pendingQuota = null;
        this._pendingManual = false;
        this._pendingActivity = null;
        this._agentActivities = new Map();
        this._lastActivityBubbleAt = new Map();
    }

    setSprites(sprites) {
        this._interrupt();
        const prevMoods = this._moods;
        this._sprites = sprites ?? {};
        this._ids = Object.keys(this._sprites);
        this._solo = this._ids.length === 1;
        this._moods = Object.fromEntries(this._ids.map(id => [id, prevMoods[id] ?? this._sprites[id]?.mood ?? 'error']));
        if (this._jealous && !this._has(this._jealous.id))
            this._jealous = null;
        if (this._favorite && !this._has(this._favorite)) {
            this._favorite = null;
            this._taps = [];
        }
        this._onActivityChanged();
    }

    setLocale(locale) {
        this._locale = resolveLocale(locale);
    }

    setTimeZone(timeZone) {
        this._timeZone = timeZone ?? 'auto';
    }

    setSkin(skinManifest) {
        this._skin = skinManifest ?? null;
    }

    setPetSkin(petId, skinManifest) {
        if (!this._skinByPet)
            this._skinByPet = new Map();
        if (skinManifest)
            this._skinByPet.set(petId, skinManifest);
        else
            this._skinByPet.delete(petId);
    }

    _skinFor(id) {
        return this._skinByPet?.get(id) ?? this._skin;
    }

    _has(id) {
        return Object.hasOwn(this._sprites, id);
    }

    _isClassicPair() {
        return this._ids.length === 2 && this._has(DRAGON) && this._has(CAT);
    }

    _peers(id) {
        return this._ids.filter(other => other !== id);
    }

    _partner(id, {preferAwake = true} = {}) {
        if (this._solo)
            return null;
        if (this._isClassicPair())
            return CLASSIC_PARTNER[id] ?? null;

        const peers = this._peers(id);
        if (!peers.length)
            return null;

        const pool = preferAwake
            ? peers.filter(other => this._moods[other] !== 'depleted')
            : peers;
        const candidates = pool.length ? pool : peers;
        if (candidates.length === 1)
            return candidates[0];

        const pos = this._spritePosition(id);
        let best = candidates[0];
        let bestDist = Infinity;
        for (const other of candidates) {
            const opos = this._spritePosition(other);
            const dist = Math.hypot(opos.x - pos.x, opos.y - pos.y);
            if (dist < bestDist) {
                bestDist = dist;
                best = other;
            }
        }
        return best;
    }

    _affectionLine(id, key) {
        const table = AFFECTION[this._locale] ?? AFFECTION['zh-CN'];
        return (table[id] ?? table._default)[key];
    }

    _comfortLine(id, key) {
        const table = COMFORT[this._locale] ?? COMFORT['zh-CN'];
        return (table[id] ?? table._default)[key];
    }

    _soloLandingLine(id) {
        const table = SOLO_LANDING[this._locale] ?? SOLO_LANDING['zh-CN'];
        return table[id] ?? table._default;
    }

    _celebrateLines(id) {
        const table = CELEBRATE[this._locale] ?? CELEBRATE['zh-CN'];
        return table[id] ?? table._default;
    }

    _soloSkitItem(id) {
        const table = SOLO_SKITS[this._locale] ?? SOLO_SKITS['zh-CN'];
        if (table[id]?.length)
            return pick(table[id]);
        const skinChar = mergeSkinCharacter(id, this._skinFor(id), this._locale);
        if (skinChar.lines?.length)
            return {reaction: 'happy', line: pick(skinChar.lines)};
        return pick(table._default);
    }

    start() {
        if (this._running)
            return;
        this._running = true;
        this._scheduleAuto();
    }

    stop() {
        this._running = false;
        this._alerts.length = 0;
        this._cancelAuto();
        this._interrupt();
        this._pendingQuota = null;
        this._pendingManual = false;
        this._pendingActivity = null;
        this._favorite = null;
        this._taps = [];
        this._jealous = null;
        this._dragging = false;
        this._draggingId = null;
        this._lastActivityBubbleAt.clear();
    }

    destroy() {
        this.stop();
    }

    setAutoSkit(enabled) {
        this._autoSkit = enabled;
        this._cancelAuto();
        this._scheduleAuto();
        if (!enabled && this._active?.priority === AMBIENT)
            this._finish();
    }

    setQuietSkit(enabled) {
        this._quietSkit = enabled;
        if (enabled && this._active?.quietable)
            this._hideBubbles();
    }

    dismiss() {
        if (this._active)
            this._active.muted = true;
        this._hideBubbles();
    }

    updateQuotaData(providers, lowThreshold = null) {
        if (Array.isArray(providers)) {
            const map = {};
            for (const p of providers) {
                if (p?.id) map[p.id] = p;
            }
            this._quotaProviders = map;
        } else if (providers && typeof providers === 'object') {
            this._quotaProviders = { ...providers };
        }
        if (Number.isFinite(lowThreshold)) {
            this._lowQuotaThreshold = lowThreshold;
        }
    }

    updateMoods(moods, cards) {
        this._cards = cards;
        const previous = this._moods;
        this._moods = Object.fromEntries(this._ids.map(id => [id, moods?.[id] ?? previous[id] ?? 'error']));
        if (!this._running)
            return;

        const renewed = this._ids.filter(id => previous[id] === 'depleted' && this._moods[id] === 'idle');
        if (renewed.length) {
            this._pendingQuota = {renewed};
        } else if (!this._solo) {
            const pair = this._findHealthyPair();
            if (pair && (previous[pair.healthy] !== 'idle' || previous[pair.tired] !== this._moods[pair.tired]) &&
                !this._pendingQuota?.renewed)
                this._pendingQuota = {healthy: pair.healthy, tired: pair.tired};
        }
        this._playPending();
    }

    updateResets(providers, announce) {
        this._resets = providers ?? {};
        if (!announce || !this._running)
            return;
        for (const id of this._ids) {
            const events = providers?.[id]?.new_events ?? [];
            for (const event of events) {
                if (event.manual || !this._quietSkit)
                    this._alerts.push({id, event});
            }
        }
        this._playPending();
    }

    handleAgentActivity(event) {
        if (!event || typeof event !== 'object')
            return;
        const rawAgent = typeof event.agent === 'string' ? event.agent.trim().toLowerCase() : '';
        if (!rawAgent || !this._has(rawAgent))
            return;

        const sprite = this._sprites[rawAgent];
        const state = typeof event.state === 'string' && event.state.trim()
            ? event.state.trim().toLowerCase()
            : 'idle';
        const detailText = typeof event.detail === 'string' && event.detail.trim()
            ? event.detail.trim()
            : (typeof event.task === 'string' ? event.task.trim() : '');
        const time = this._now();

        // Always update persistent live aura/badge on the sprite itself.
        sprite.setActivity?.(state, detailText);
        this._agentActivities.set(rawAgent, {
            state,
            task: typeof event.task === 'string' ? event.task : '',
            detail: detailText,
            updatedAt: time,
        });

        if (state === 'idle')
            return;

        if (!this._running)
            return;

        if (state === 'waiting_approval') {
            const payload = {agent: rawAgent, state, detail: detailText};
            if (this._canStart(QUOTA))
                this._playActivityReaction(payload);
            else
                this._pendingActivity = payload;
            return;
        }

        if (state === 'completed') {
            const payload = {agent: rawAgent, state, detail: detailText};
            if (this._canStart(QUOTA))
                this._playActivityReaction(payload);
            else if (!this._pendingActivity || this._pendingActivity.state !== 'waiting_approval')
                this._pendingActivity = payload;
            return;
        }

        if (state === 'error') {
            if (!this._quietSkit && this._canStart(QUOTA))
                this._playActivityReaction({agent: rawAgent, state, detail: detailText});
            return;
        }

        if (state === 'thinking' || state === 'coding' || state === 'testing') {
            if (this._quietSkit || this.busy)
                return;
            const lastAt = this._lastActivityBubbleAt.get(rawAgent) ?? -Infinity;
            if (time - lastAt < ACTIVITY_BUBBLE_THROTTLE_MS)
                return;
            this._lastActivityBubbleAt.set(rawAgent, time);
            const line = this._formatActivityLine(rawAgent, state, detailText);
            this._begin(AMBIENT, true);
            this._speak(rawAgent, line, 2600);
            this._endAfter(2800);
        }
    }

    _formatActivityLine(id, state, detail) {
        const useEn = this._locale === 'en-US';
        const skinChar = mergeSkinCharacter(id, this._skinFor(id), this._locale);
        const skinLine = skinChar.activityLines?.[state];

        if (state === 'waiting_approval') {
            if (detail)
                return useEn ? `Approval needed: ${detail}` : `需要你的权限确认：${detail}`;
            return skinLine ?? (useEn ? 'Approval needed!' : '需要你的权限确认！');
        }

        if (state === 'completed') {
            if (detail)
                return useEn ? `Task finished! ${detail}` : `任务完成啦！${detail}`;
            return skinLine ?? (useEn ? 'Task finished!' : '任务完成啦！');
        }

        if (state === 'error') {
            if (detail)
                return useEn ? `Hit an error: ${detail}` : `遇到错误：${detail}`;
            return skinLine ?? t('activity.error', {}, this._locale);
        }

        if (skinLine)
            return detail && detail.length <= 42 ? `${skinLine} (${detail})` : skinLine;

        const base = t(`activity.${state}`, {}, this._locale);
        return detail ? `${base} ${detail}` : base;
    }

    _playActivityReaction({agent, state, detail}) {
        const sprite = this._sprites[agent];
        if (!sprite)
            return;
        const line = this._formatActivityLine(agent, state, detail);

        if (state === 'waiting_approval') {
            // Bypass quietSkit: user approval requires immediate attention.
            this._begin(QUOTA, false);
            sprite.setReaction('nod', 2000);
            this._speak(agent, line, 6000);
            this._endAfter(6200);
            return;
        }

        if (state === 'completed') {
            this._begin(QUOTA, true);
            sprite.setReaction('happy', 2400);
            this._speak(agent, line, 4000);
            this._endAfter(4200);
            return;
        }

        if (state === 'error') {
            this._begin(QUOTA, true);
            sprite.setReaction('jealous', 1800);
            this._speak(agent, line, 4500);
            this._endAfter(4700);
        }
    }

    headpat(id, remaining) {
        const sprite = this._sprites[id];
        if (!sprite)
            return;
        const time = this._now();
        if (this._jealous && time >= this._jealous.until)
            this._jealous = null;
        if (this._jealous?.id === id) {
            this._jealous = null;
            this._favorite = null;
            this._taps = [];
            this._begin(GESTURE);
            sprite.setReaction('happy', 2400);
            this._speak(id, this._affectionLine(id, 'forgiven'));
            this._endAfter(2500);
            return;
        }

        if (id !== this._favorite) {
            this._favorite = id;
            this._taps = [];
        }
        this._taps = this._taps.filter(tap => time - tap <= 15000);
        this._taps.push(time);
        if (this._jealous && this._active?.jealous) {
            this._speak(id, sprite.headpat(remaining));
            return;
        }

        this._begin(GESTURE);
        const normal = sprite.headpat(remaining);
        const nowMs = this._nowMs();
        const resetCopy = getResetCopy(this._locale);
        const event = activeEvent(this._resets[id], nowMs);
        const cards = id === DRAGON && liveCards(this._cards, nowMs / 1000, {
            locale: this._locale,
            timeZone: this._timeZone,
        });
        const pool = event?.phase === 'upcoming_7d' ? resetCopy.plannedDaily : resetCopy.daily;
        const hasEventPool = Boolean(event && pool[id]?.length);
        const special = (hasEventPool || cards) && Math.random() < 0.5;
        const provider = this._quotaProviders[id];
        let line = normal;
        if (special) {
            line = cards && (!hasEventPool || Math.random() < 0.5)
                ? cardLine(cards, null, this._locale)
                : formatLine(pick(pool[id]), event, nowMs, this._locale);
        } else if (provider?.status === 'ok' && (sprite._line === 1 || Math.random() < 0.35)) {
            const quotaLine = formatQuotaSpeech(provider, {
                locale: this._locale,
                lowThreshold: this._lowQuotaThreshold,
            });
            if (quotaLine) line = quotaLine;
        }
        this._speak(id, line, special ? 5200 : 3400);

        const partner = this._partner(id, {preferAwake: true});
        if (partner && this._taps.length >= 3 && this._moods[partner] !== 'depleted') {
            this._taps = [];
            this._jealous = {id: partner, until: time + JEALOUS_MS};
            this._active.jealous = true;
            this._sprites[partner].setReaction('jealous', JEALOUS_MS);
            this._speak(partner, this._affectionLine(partner, 'jealous'));
            this._endAfter(JEALOUS_MS);
        } else {
            this._endAfter(special ? 5500 : 2500);
        }
    }

    beginDrag(petId = null) {
        this._begin(GESTURE);
        this._dragging = true;
        this._draggingId = petId && this._has(petId) ? petId : null;
        if (this._draggingId) {
            this._sprites[this._draggingId].setDragging(true);
        } else {
            for (const sprite of Object.values(this._sprites))
                sprite.setDragging(true);
        }
    }

    dragTilt(degrees, petId = null) {
        const targetId = petId && this._has(petId) ? petId : this._draggingId;
        if (targetId && this._sprites[targetId]) {
            this._sprites[targetId].setDragTilt(degrees);
        } else {
            for (const sprite of Object.values(this._sprites))
                sprite.setDragTilt(degrees);
        }
    }

    endDrag(distance, cancelled = false, petId = null) {
        if (!this._dragging)
            return;
        const targetId = petId && this._has(petId) ? petId : this._draggingId;
        this._dragging = false;
        this._draggingId = null;
        if (targetId && this._sprites[targetId]) {
            this._sprites[targetId].setDragging(false);
            if (!cancelled)
                this._sprites[targetId].land();
        } else {
            for (const sprite of Object.values(this._sprites)) {
                sprite.setDragging(false);
                if (!cancelled)
                    sprite.land();
            }
        }
        if (cancelled) {
            this._finish();
        } else if (distance > 120 && this._now() - this._landingAt >= 30000) {
            this._landingAt = this._now();
            if (targetId && this._sprites[targetId]) {
                this._after(355, () => this._speak(targetId, this._soloLandingLine(targetId)));
                this._endAfter(2800);
            } else if (this._solo) {
                const id = this._ids[0];
                this._after(355, () => this._speak(id, this._soloLandingLine(id)));
                this._endAfter(2800);
            } else if (this._isClassicPair()) {
                const useEn = this._locale === 'en-US';
                this._after(355, () => this._speak(
                    CAT,
                    useEn ? 'Touchdown! One more sky-cat flight!' : '着陆成功！再来一次云霄飞猫！',
                ));
                this._after(1300, () => this._speak(
                    DRAGON,
                    useEn
                        ? 'Find your footing first. I was shielding your head up there.'
                        : '先站稳。刚才我可是在替你护着头。',
                ));
                this._endAfter(3800);
            } else {
                const first = this._has(CAT) ? CAT : this._ids[0];
                const second = this._has(DRAGON) && first !== DRAGON
                    ? DRAGON
                    : this._ids.find(id => id !== first);
                this._after(355, () => this._speak(first, this._soloLandingLine(first)));
                if (second)
                    this._after(1300, () => this._speak(second, this._soloLandingLine(second)));
                this._endAfter(3800);
            }
        } else {
            this._endAfter(355);
        }
    }

    playSkit() {
        if (this._running) {
            this._pendingManual = true;
            this._playPending();
        }
    }

    get busy() {
        return this._active !== null;
    }

    onMeet(aId = null, bId = null) {
        if (this._solo || !this._running || !this._autoSkit || this.busy)
            return;

        if (this._isClassicPair()) {
            const sleeping = this._ids.find(id => this._moods[id] === 'depleted');
            this._ambientAt = this._now();
            if (sleeping)
                this._comfort(CLASSIC_PARTNER[sleeping], AMBIENT, sleeping);
            else
                this._playSkit(AMBIENT);
            return;
        }

        this._ambientAt = this._now();
        const first = aId && this._has(aId) ? aId : this._ids[0];
        const second = bId && this._has(bId) && bId !== first ? bId : this._partner(first, {preferAwake: false});
        if (!second)
            return;

        const firstSleep = this._moods[first] === 'depleted';
        const secondSleep = this._moods[second] === 'depleted';
        if (firstSleep && secondSleep)
            return;
        if (firstSleep) {
            this._comfort(second, AMBIENT, first);
            return;
        }
        if (secondSleep) {
            this._comfort(first, AMBIENT, second);
            return;
        }

        if ((first === DRAGON && second === CAT) || (first === CAT && second === DRAGON)) {
            this._nuzzle(AMBIENT);
            return;
        }

        this._pairBanter(first, second, AMBIENT);
    }

    _spritePosition(id) {
        const sprite = this._sprites[id];
        if (typeof sprite?.getPosition === 'function')
            return sprite.getPosition();
        if (sprite?.actor)
            return {x: sprite.actor.x ?? 0, y: sprite.actor.y ?? 0};
        return {x: 0, y: 0};
    }

    _spriteSize(id) {
        const sprite = this._sprites[id];
        if (typeof sprite?.getSize === 'function')
            return sprite.getSize();
        return sprite?.size ?? sprite?.actor?.width ?? 104;
    }

    _pairNearby(aId, bId) {
        const a = this._spritePosition(aId);
        const b = this._spritePosition(bId);
        const width = this._spriteSize(aId);
        return Math.abs(a.x - b.x) <= width + 12 && Math.abs(a.y - b.y) <= 12;
    }

    _nearby(aId = null, bId = null) {
        if (this._solo)
            return true;
        if (aId && bId)
            return this._pairNearby(aId, bId);
        if (this._isClassicPair())
            return this._pairNearby(DRAGON, CAT);
        for (let i = 0; i < this._ids.length; i += 1) {
            for (let j = i + 1; j < this._ids.length; j += 1) {
                if (this._pairNearby(this._ids[i], this._ids[j]))
                    return true;
            }
        }
        return false;
    }

    _toward(id, targetId = null) {
        const partner = targetId ?? this._partner(id);
        if (!partner || !this._has(partner))
            return 0;
        const self = this._spritePosition(id);
        const other = this._spritePosition(partner);
        return Math.sign(other.x - self.x);
    }

    _findHealthyPair() {
        if (this._solo)
            return null;
        if (this._isClassicPair()) {
            const healthy = this._ids.find(id => this._moods[id] === 'idle' &&
                ['low', 'depleted'].includes(this._moods[CLASSIC_PARTNER[id]]));
            return healthy ? {healthy, tired: CLASSIC_PARTNER[healthy]} : null;
        }
        const healthy = this._ids.find(id => this._moods[id] === 'idle');
        const tired = this._ids.find(id => ['low', 'depleted'].includes(this._moods[id]));
        return healthy && tired ? {healthy, tired} : null;
    }

    _healthyPartner() {
        return this._findHealthyPair()?.healthy;
    }

    _playPending() {
        if (this._pendingManual && this._canStart(MANUAL)) {
            this._pendingManual = false;
            this._playSkit(MANUAL);
        }
        if (this._pendingActivity && this._canStart(QUOTA)) {
            const activity = this._pendingActivity;
            this._pendingActivity = null;
            this._playActivityReaction(activity);
        }
        if (this._pendingQuota && this._canStart(QUOTA)) {
            const {renewed, healthy, tired} = this._pendingQuota;
            this._pendingQuota = null;
            if (renewed) {
                const ready = renewed.find(id => this._moods[id] === 'idle');
                if (ready)
                    this._celebrate(ready);
            } else if (healthy && this._moods[healthy] === 'idle') {
                const target = tired && ['low', 'depleted'].includes(this._moods[tired])
                    ? tired
                    : this._findHealthyPair()?.tired;
                if (target)
                    this._comfort(healthy, QUOTA, target);
            }
        }
        const nowMs = this._nowMs();
        const resetCopy = getResetCopy(this._locale);
        while (this._running && !this.busy && this._alerts.length) {
            const {id, event} = this._alerts.shift();
            if (!this._has(id))
                continue;
            const live = visibleEvents(this._resets[id], nowMs).find(e => e.id === event.id && e.phase === event.phase);
            if (!live || (this._quietSkit && !live.manual))
                continue;
            const idBursts = resetCopy.bursts[id];
            const idForecast = resetCopy.forecasts[id];
            if (!idBursts && !idForecast)
                continue;
            this._begin(QUOTA, !live.manual);
            const lines = id === DRAGON && live.author !== '@thsottiaux' ? idBursts.slice(1) : idBursts;
            const line = live.phase === 'upcoming_7d' ? idForecast : pick(lines);
            this._speak(id, formatLine(line, live, nowMs, this._locale), 6500);
            this._endAfter(6800);
        }
        if (!this._running || this.busy || this._quietSkit || !this._has(DRAGON) || !this._cards?.count)
            return;
        const nowSeconds = nowMs / 1000;
        const unseen = this._cards.expirations.filter(ts => !this._cardReminders.has(ts));
        const cards = liveCards({count: unseen.length, expirations: unseen}, nowSeconds, {
            locale: this._locale,
            timeZone: this._timeZone,
        });
        if (!cards?.soon.length)
            return;
        this._begin(QUOTA, true);
        this._speak(DRAGON, cardLine(cards, null, this._locale), 6500);
        this._endAfter(6800);
        for (const ts of this._cardReminders) {
            if (ts <= nowSeconds)
                this._cardReminders.delete(ts);
        }
        for (const ts of cards.soon)
            this._cardReminders.add(ts);
        this._saveReminders();
    }

    _canStart(priority) {
        return this._running && (!this._active || this._active.priority <= priority);
    }

    _begin(priority, quietable = false) {
        this._interrupt();
        this._active = {priority, quietable, muted: false, jealous: false};
        this._onActivityChanged();
    }

    _interrupt() {
        for (const id of this._steps)
            clearTimeout(id);
        this._steps.clear();
        this._active = null;
        this._hideBubbles();
        for (const sprite of Object.values(this._sprites))
            sprite.clearAction();
    }

    _finish() {
        this._interrupt();
        this._playPending();
        this._onActivityChanged();
    }

    _after(delay, callback) {
        const id = setTimeout(() => {
            this._steps.delete(id);
            callback();
        }, delay);
        this._steps.add(id);
    }

    _endAfter(delay) {
        this._after(delay, () => this._finish());
    }

    _speak(id, line, duration = BUBBLE_MS) {
        if (!this._has(id) || !this._active)
            return;
        if (!this._active.muted && (!this._active.quietable || !this._quietSkit))
            this._say(id, line, duration);
    }

    _scheduleAuto() {
        if (!this._running || !this._autoSkit)
            return;
        const seconds = 180 + Math.floor(Math.random() * 121);
        this._autoId = setTimeout(() => {
            this._autoId = null;
            this._playAmbient();
            this._scheduleAuto();
        }, seconds * 1000);
    }

    _playAmbient() {
        const time = this._now();
        if (!this._running || !this._autoSkit || this.busy ||
            Object.values(this._moods).every(m => m === 'depleted') || time - this._ambientAt < AUTO_COOLDOWN_MS)
            return;
        this._ambientAt = time;

        // Periodically weave live 5-hour & weekly quota chatter into ambient speech
        const loggedInIds = this._ids.filter(id => this._quotaProviders[id]?.status === 'ok');
        const shouldSpeakQuota = !this._quietSkit && loggedInIds.length > 0 && (!this._nearby() || Math.random() < 0.4);
        if (shouldSpeakQuota) {
            const speaker = pick(loggedInIds);
            const line = formatQuotaSpeech(this._quotaProviders[speaker], {
                locale: this._locale,
                lowThreshold: this._lowQuotaThreshold,
            });
            if (line) {
                this._begin(AMBIENT, true);
                this._sprites[speaker]?.setReaction?.('nod', 1100);
                this._speak(speaker, line, 4800);
                this._endAfter(5000);
                return;
            }
        }

        if (!this._nearby())
            return;
        this._playSkit(AMBIENT);
    }

    _cancelAuto() {
        if (this._autoId !== null) {
            clearTimeout(this._autoId);
            this._autoId = null;
        }
    }

    _playSkit(priority) {
        const nowMs = this._nowMs();
        if (this._solo) {
            const id = this._ids[0];
            const lines = soloResetSkit(id, activeEvent(this._resets[id], nowMs), nowMs, this._locale);
            if (lines && !this._quietSkit && (priority === MANUAL || Math.random() < 0.5)) {
                const [speaker, line] = lines;
                this._begin(priority, true);
                this._sprites[speaker].setReaction('happy', 1500);
                this._speak(speaker, line, 4200);
                this._endAfter(4500);
                return;
            }
            if (this._moods[id] === 'depleted')
                return;
            if (this._quietSkit || this._moods[id] !== 'idle' || (priority === AMBIENT && Math.random() < 0.4)) {
                this._begin(priority, true);
                this._sprites[id].setReaction('nod', 850);
                this._endAfter(850);
                return;
            }
            this._soloSkit(id, priority);
            return;
        }

        if (this._has(DRAGON) && this._has(CAT)) {
            const lines = skit(
                activeEvent(this._resets[DRAGON], nowMs),
                activeEvent(this._resets[CAT], nowMs),
                {now: nowMs, locale: this._locale},
            );
            if (lines && !this._quietSkit && (priority === MANUAL || Math.random() < 0.5)) {
                const [first, line, reply] = lines;
                const speak = (speakerId, text) => {
                    this._sprites[speakerId].setReaction('happy', 1500);
                    this._speak(speakerId, text, 4200);
                };
                this._begin(priority, true);
                speak(first, line);
                this._after(4500, () => speak(CLASSIC_PARTNER[first], reply));
                this._endAfter(9000);
                return;
            }
        } else {
            // Check solo reset skit for any enabled reset-capable pet in non-classic multi-pet mode.
            for (const id of this._ids) {
                const lines = soloResetSkit(id, activeEvent(this._resets[id], nowMs), nowMs, this._locale);
                if (lines && !this._quietSkit && (priority === MANUAL || Math.random() < 0.5)) {
                    const [speaker, line] = lines;
                    this._begin(priority, true);
                    this._sprites[speaker].setReaction('happy', 1500);
                    this._speak(speaker, line, 4200);
                    this._endAfter(4500);
                    return;
                }
            }
        }

        const awakeIds = this._ids.filter(id => this._moods[id] !== 'depleted');
        if (!awakeIds.length)
            return;

        if (this._isClassicPair()) {
            const sleeping = this._ids.find(id => this._moods[id] === 'depleted');
            const healthy = sleeping ? CLASSIC_PARTNER[sleeping] : this._healthyPartner();
            if (healthy) {
                this._comfort(healthy, priority, sleeping ?? CLASSIC_PARTNER[healthy]);
            } else if (!this._nearby() || this._quietSkit || this._moods[DRAGON] !== 'idle' || this._moods[CAT] !== 'idle' ||
                (priority === AMBIENT && Math.random() < 0.4)) {
                this._begin(priority, true);
                for (const sprite of Object.values(this._sprites))
                    sprite.setReaction('nod', 850);
                this._endAfter(850);
            } else {
                this._nuzzle(priority);
            }
            return;
        }

        const healthyPair = this._findHealthyPair();
        if (healthyPair) {
            this._comfort(healthyPair.healthy, priority, healthyPair.tired);
            return;
        }

        const idleIds = this._ids.filter(id => this._moods[id] === 'idle');
        if (this._quietSkit || idleIds.length === 0 || (priority === AMBIENT && Math.random() < 0.4)) {
            this._begin(priority, true);
            for (const id of awakeIds)
                this._sprites[id].setReaction('nod', 850);
            this._endAfter(850);
            return;
        }

        if (idleIds.length === 1) {
            this._soloSkit(idleIds[0], priority);
            return;
        }

        if (this._has(DRAGON) && this._has(CAT) &&
            this._moods[DRAGON] === 'idle' && this._moods[CAT] === 'idle' &&
            this._pairNearby(DRAGON, CAT) && Math.random() < 0.5) {
            this._nuzzle(priority);
            return;
        }

        const first = pick(idleIds);
        const second = this._partner(first, {preferAwake: true});
        if (second && this._moods[second] === 'idle')
            this._pairBanter(first, second, priority);
        else
            this._soloSkit(first, priority);
    }

    _soloSkit(id, priority) {
        this._begin(priority, true);
        const item = this._soloSkitItem(id);
        this._sprites[id].setReaction(item.reaction, 1450);
        this._speak(id, item.line, 3000);
        this._endAfter(3200);
    }

    _pairBanter(first, second, priority) {
        this._begin(priority, true);
        const useEn = this._locale === 'en-US';
        const firstItem = this._soloSkitItem(first);
        const firstName = petLabel(first, this._locale);
        const replyLine = useEn
            ? `Count me in too, ${firstName}! Let's team up!`
            : `算我一个，${firstName}！咱们一起加油！`;

        if (this._pairNearby(first, second))
            this._sprites[first].nudge(this._toward(first, second) * 6, 1600);
        this._sprites[first].setReaction(firstItem.reaction, 1450);
        this._speak(first, firstItem.line, 2800);
        this._after(1400, () => {
            this._sprites[second].setReaction('happy', 1350);
            this._speak(second, replyLine, 2600);
        });
        this._endAfter(4200);
    }

    _comfort(healthy, priority, explicitTired = null) {
        const tired = explicitTired ?? this._partner(healthy, {preferAwake: false});
        if (!tired || !this._has(healthy) || !this._has(tired))
            return;
        this._begin(priority, true);
        const sleeping = this._moods[tired] === 'depleted';
        if (this._pairNearby(healthy, tired))
            this._sprites[healthy].nudge(this._toward(healthy, tired) * 8, 2200);
        this._sprites[healthy].setReaction('nod', 850, this._toward(healthy, tired));
        const visiting = sleeping && priority === AMBIENT;
        const line = visiting
            ? this._comfortLine(healthy, 'visiting')
            : this._comfortLine(healthy, sleeping ? 'whisper' : 'offer');
        this._speak(healthy, line);
        if (!sleeping)
            this._after(1050, () => this._speak(tired, this._comfortLine(tired, 'reply')));
        this._endAfter(visiting ? 4800 : sleeping ? 2500 : 3550);
    }

    _celebrate(first) {
        if (!this._has(first))
            return;
        this._begin(QUOTA, true);
        const firstLines = this._celebrateLines(first);
        const partner = this._partner(first, {preferAwake: true});

        if (!partner) {
            this._sprites[first].setReaction('celebrate', 1250);
            this._speak(first, firstLines[0]);
            this._endAfter(2500);
            return;
        }
        if (this._moods[partner] === 'depleted') {
            this._sprites[first].setReaction('celebrate', 1250);
            this._endAfter(1350);
            return;
        }

        if (this._isClassicPair()) {
            this._sprites[DRAGON].nudge(5, 950);
            this._sprites[CAT].nudge(-5, 950);
            for (const sprite of Object.values(this._sprites))
                sprite.setReaction('celebrate', 1250);
        } else {
            this._sprites[first].nudge(this._toward(first, partner) * 5, 950);
            this._sprites[partner].nudge(this._toward(partner, first) * 5, 950);
            for (const id of this._ids) {
                if (this._moods[id] !== 'depleted')
                    this._sprites[id].setReaction('celebrate', 1250);
            }
        }

        const partnerLines = this._celebrateLines(partner);
        this._speak(first, firstLines[0]);
        this._after(850, () => this._speak(partner, partnerLines[1] ?? partnerLines[0]));
        this._endAfter(3350);
    }

    _nuzzle(priority) {
        if (!this._has(DRAGON) || !this._has(CAT))
            return;
        const useEn = this._locale === 'en-US';
        this._begin(priority, true);
        this._sprites[CAT].nudge(this._toward(CAT, DRAGON) * 8, 1770);
        this._sprites[CAT].setReaction('happy', 1470);
        this._speak(
            CAT,
            useEn ? "Senpai's wings are so warm… nuzzle, meow." : '前辈的翅膀好暖……蹭一下，喵。',
        );
        this._after(600, () => {
            this._sprites[DRAGON].setReaction('jealous', 1450);
            this._speak(
                DRAGON,
                useEn ? "M-my wings are ticklish! Ask first next time." : '翅、翅膀很怕痒！下次先问一声。',
            );
        });
        this._after(1550, () => this._sprites[CAT].setReaction('happy', 720));
        this._endAfter(3100);
    }
}
