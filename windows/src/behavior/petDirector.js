import {
    activeEvent,
    bursts,
    cardLine,
    daily,
    forecasts,
    formatLine,
    liveCards,
    pick,
    plannedDaily,
    skit,
    soloResetSkit,
    visibleEvents,
} from '../shared/resetLines.js';

const DRAGON = 'codex';
const CAT = 'antigravity';
const PARTNER = {[DRAGON]: CAT, [CAT]: DRAGON};
const AMBIENT = 1;
const QUOTA = 2;
const MANUAL = 3;
const GESTURE = 4;
const BUBBLE_MS = 2300;
const JEALOUS_MS = 8000;
const AUTO_COOLDOWN_MS = 180000;

const AFFECTION = {
    [DRAGON]: {
        jealous: '咳。那边已经摸三次了。我的头发也可以摸……就一下。',
        forgiven: '嗯，这次就原谅你。手可以再停一会儿。',
    },
    [CAT]: {
        jealous: '喵呜！摸摸的队伍排到我啦！耳朵都等竖起来了！',
        forgiven: '呼噜～这下扯平啦！再送你一声喵！',
    },
};

const COMFORT = {
    [DRAGON]: {
        offer: '省着点用。剩下的交给我，你歇一会儿。',
        whisper: '嘘……她睡了。接下来的事，我来处理。',
        reply: '好，那就拜托你了。我在这儿陪你。',
    },
    [CAT]: {
        offer: '前辈，先歇歇！接力棒交给我，喵！',
        whisper: '嘘，前辈睡着啦。接下来的悄悄交给我喵。',
        reply: '那我就缩在你旁边歇会儿啦，呼噜～',
    },
};

const SOLO_SKITS = {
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
};

const SOLO_LANDING = {
    [DRAGON]: '哼，着陆倒是挺稳。下次抓稳点。',
    [CAT]: '着陆成功！再来一次云霄飞猫！',
};

function defaultNow() {
    return performance.now();
}

export class PetDirector {
    constructor(sprites, {
        say,
        hideBubbles,
        autoSkit = true,
        quietSkit = false,
        onActivityChanged = () => {},
        cardReminders = new Set(),
        saveReminders = () => {},
        now = defaultNow,
        nowMs = () => Date.now(),
    }) {
        this._sprites = sprites;
        this._ids = Object.keys(sprites);
        this._solo = this._ids.length === 1;
        this._say = say;
        this._hideBubbles = hideBubbles;
        this._onActivityChanged = onActivityChanged;
        this._autoSkit = autoSkit;
        this._quietSkit = quietSkit;
        this._moods = Object.fromEntries(this._ids.map(id => [id, 'error']));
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
        this._landingAt = -Infinity;
        this._pendingQuota = null;
        this._pendingManual = false;
    }

    _has(id) {
        return Object.hasOwn(this._sprites, id);
    }

    _partner(id) {
        const other = PARTNER[id];
        return other && this._has(other) ? other : null;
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
        this._favorite = null;
        this._taps = [];
        this._jealous = null;
        this._dragging = false;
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
            const healthy = this._healthyPartner();
            if (healthy && (previous[healthy] !== 'idle' || previous[PARTNER[healthy]] !== this._moods[PARTNER[healthy]]) &&
                !this._pendingQuota?.renewed)
                this._pendingQuota = {healthy};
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
            this._speak(id, AFFECTION[id].forgiven);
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
        const event = activeEvent(this._resets[id], nowMs);
        const cards = id === DRAGON && liveCards(this._cards, nowMs / 1000);
        const special = (event || cards) && Math.random() < 0.5;
        const pool = event?.phase === 'upcoming_7d' ? plannedDaily : daily;
        let line = normal;
        if (special)
            line = cards && (!event || Math.random() < 0.5) ? cardLine(cards) : formatLine(pick(pool[id]), event, nowMs);
        this._speak(id, line, special ? 5200 : BUBBLE_MS);

        const partner = this._partner(id);
        if (partner && this._taps.length >= 3 && this._moods[partner] !== 'depleted') {
            this._taps = [];
            this._jealous = {id: partner, until: time + JEALOUS_MS};
            this._active.jealous = true;
            this._sprites[partner].setReaction('jealous', JEALOUS_MS);
            this._speak(partner, AFFECTION[partner].jealous);
            this._endAfter(JEALOUS_MS);
        } else {
            this._endAfter(special ? 5500 : 2500);
        }
    }

    beginDrag() {
        this._begin(GESTURE);
        this._dragging = true;
        for (const sprite of Object.values(this._sprites))
            sprite.setDragging(true);
    }

    dragTilt(degrees) {
        for (const sprite of Object.values(this._sprites))
            sprite.setDragTilt(degrees);
    }

    endDrag(distance, cancelled = false) {
        if (!this._dragging)
            return;
        this._dragging = false;
        for (const sprite of Object.values(this._sprites)) {
            sprite.setDragging(false);
            if (!cancelled)
                sprite.land();
        }
        if (cancelled) {
            this._finish();
        } else if (distance > 120 && this._now() - this._landingAt >= 30000) {
            this._landingAt = this._now();
            if (this._solo) {
                const id = this._ids[0];
                this._after(355, () => this._speak(id, SOLO_LANDING[id]));
                this._endAfter(2800);
            } else {
                this._after(355, () => this._speak(CAT, '着陆成功！再来一次云霄飞猫！'));
                this._after(1300, () => this._speak(DRAGON, '先站稳。刚才我可是在替你护着头。'));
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

    onMeet() {
        if (this._solo || !this._running || !this._autoSkit || this.busy)
            return;
        const sleeping = this._ids.find(id => this._moods[id] === 'depleted');
        this._ambientAt = this._now();
        if (sleeping)
            this._comfort(PARTNER[sleeping], AMBIENT);
        else
            this._playSkit(AMBIENT);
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

    _nearby() {
        if (this._solo)
            return true;
        const a = this._spritePosition(DRAGON);
        const b = this._spritePosition(CAT);
        const width = this._spriteSize(DRAGON);
        return Math.abs(a.x - b.x) <= width + 12 && Math.abs(a.y - b.y) <= 12;
    }

    _toward(id) {
        const partner = this._partner(id);
        if (!partner)
            return 0;
        const self = this._spritePosition(id);
        const other = this._spritePosition(partner);
        return Math.sign(other.x - self.x);
    }

    _healthyPartner() {
        if (this._solo)
            return undefined;
        return this._ids.find(id => this._moods[id] === 'idle' &&
            ['low', 'depleted'].includes(this._moods[PARTNER[id]]));
    }

    _playPending() {
        if (this._pendingManual && this._canStart(MANUAL)) {
            this._pendingManual = false;
            this._playSkit(MANUAL);
        }
        if (this._pendingQuota && this._canStart(QUOTA)) {
            const {renewed, healthy} = this._pendingQuota;
            this._pendingQuota = null;
            if (renewed) {
                const ready = renewed.find(id => this._moods[id] === 'idle');
                if (ready)
                    this._celebrate(ready);
            } else if (healthy && this._healthyPartner() === healthy) {
                this._comfort(healthy, QUOTA);
            }
        }
        const nowMs = this._nowMs();
        while (this._running && !this.busy && this._alerts.length) {
            const {id, event} = this._alerts.shift();
            if (!this._has(id))
                continue;
            const live = visibleEvents(this._resets[id], nowMs).find(e => e.id === event.id && e.phase === event.phase);
            if (!live || (this._quietSkit && !live.manual))
                continue;
            this._begin(QUOTA, !live.manual);
            const lines = id === DRAGON && live.author !== '@thsottiaux' ? bursts[id].slice(1) : bursts[id];
            const line = live.phase === 'upcoming_7d' ? forecasts[id] : pick(lines);
            this._speak(id, formatLine(line, live, nowMs), 6500);
            this._endAfter(6800);
        }
        if (!this._running || this.busy || this._quietSkit || !this._has(DRAGON) || !this._cards?.count)
            return;
        const nowSeconds = nowMs / 1000;
        const unseen = this._cards.expirations.filter(t => !this._cardReminders.has(t));
        const cards = liveCards({count: unseen.length, expirations: unseen}, nowSeconds);
        if (!cards?.soon.length)
            return;
        this._begin(QUOTA, true);
        this._speak(DRAGON, cardLine(cards), 6500);
        this._endAfter(6800);
        for (const t of this._cardReminders) {
            if (t <= nowSeconds)
                this._cardReminders.delete(t);
        }
        for (const t of cards.soon)
            this._cardReminders.add(t);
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
        if (!this._running || !this._autoSkit || this.busy || !this._nearby() ||
            Object.values(this._moods).every(m => m === 'depleted') || time - this._ambientAt < AUTO_COOLDOWN_MS)
            return;
        this._ambientAt = time;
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
            const lines = soloResetSkit(id, activeEvent(this._resets[id], nowMs), nowMs);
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

        const lines = skit(activeEvent(this._resets[DRAGON], nowMs), activeEvent(this._resets[CAT], nowMs), nowMs);
        if (lines && !this._quietSkit && (priority === MANUAL || Math.random() < 0.5)) {
            const [first, line, reply] = lines;
            const speak = (id, text) => {
                this._sprites[id].setReaction('happy', 1500);
                this._speak(id, text, 4200);
            };
            this._begin(priority, true);
            speak(first, line);
            this._after(4500, () => speak(PARTNER[first], reply));
            this._endAfter(9000);
            return;
        }
        const sleeping = this._ids.find(id => this._moods[id] === 'depleted');
        if (sleeping && this._moods[PARTNER[sleeping]] === 'depleted')
            return;
        const healthy = sleeping ? PARTNER[sleeping] : this._healthyPartner();
        if (healthy) {
            this._comfort(healthy, priority);
        } else if (!this._nearby() || this._quietSkit || this._moods[DRAGON] !== 'idle' || this._moods[CAT] !== 'idle' ||
            (priority === AMBIENT && Math.random() < 0.4)) {
            this._begin(priority, true);
            for (const sprite of Object.values(this._sprites))
                sprite.setReaction('nod', 850);
            this._endAfter(850);
        } else {
            this._nuzzle(priority);
        }
    }

    _soloSkit(id, priority) {
        this._begin(priority, true);
        const item = pick(SOLO_SKITS[id]);
        this._sprites[id].setReaction(item.reaction, 1450);
        this._speak(id, item.line, 3000);
        this._endAfter(3200);
    }

    _comfort(healthy, priority) {
        const tired = this._partner(healthy);
        if (!tired)
            return;
        this._begin(priority, true);
        const sleeping = this._moods[tired] === 'depleted';
        if (this._nearby())
            this._sprites[healthy].nudge(this._toward(healthy) * 8, 2200);
        this._sprites[healthy].setReaction('nod', 850, this._toward(healthy));
        const visiting = sleeping && priority === AMBIENT;
        const line = healthy === DRAGON ? '睡得真香……我在这儿陪你一会儿。' : '嘘，别吵醒前辈喵。';
        this._speak(healthy, visiting ? line : COMFORT[healthy][sleeping ? 'whisper' : 'offer']);
        if (!sleeping)
            this._after(1050, () => this._speak(tired, COMFORT[tired].reply));
        this._endAfter(visiting ? 4800 : sleeping ? 2500 : 3550);
    }

    _celebrate(first) {
        this._begin(QUOTA, true);
        const lines = {
            [DRAGON]: ['额度回来了。来吧，我们继续。', '慢点跳……回来就好。'],
            [CAT]: ['额度满格！尾巴的电也充满啦！', '好耶！重新开工，喵！'],
        };
        const partner = this._partner(first);
        if (!partner) {
            this._sprites[first].setReaction('celebrate', 1250);
            this._speak(first, lines[first][0]);
            this._endAfter(2500);
            return;
        }
        if (this._moods[partner] === 'depleted') {
            this._sprites[first].setReaction('celebrate', 1250);
            this._endAfter(1350);
            return;
        }
        this._sprites[DRAGON].nudge(5, 950);
        this._sprites[CAT].nudge(-5, 950);
        for (const sprite of Object.values(this._sprites))
            sprite.setReaction('celebrate', 1250);
        this._speak(first, lines[first][0]);
        this._after(850, () => this._speak(partner, lines[partner][1]));
        this._endAfter(3350);
    }

    _nuzzle(priority) {
        if (this._solo)
            return;
        this._begin(priority, true);
        this._sprites[CAT].nudge(this._toward(CAT) * 8, 1770);
        this._sprites[CAT].setReaction('happy', 1470);
        this._speak(CAT, '前辈的翅膀好暖……蹭一下，喵。');
        this._after(600, () => {
            this._sprites[DRAGON].setReaction('jealous', 1450);
            this._speak(DRAGON, '翅、翅膀很怕痒！下次先问一声。');
        });
        this._after(1550, () => this._sprites[CAT].setReaction('happy', 720));
        this._endAfter(3100);
    }
}
