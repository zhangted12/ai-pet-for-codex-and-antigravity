import path from 'node:path';
import { readJsonSafe, writeJsonAtomic } from '../collector/storage.js';

export const CHECKIN_REWARDS = Object.freeze([15, 20, 25, 35, 45, 60, 100]);

export const ACHIEVEMENT_CATALOG = Object.freeze([
    Object.freeze({
        id: 'first-pat',
        icon: '🐾',
        zh: '初次互动',
        en: 'First Headpat',
        descZh: '轻轻摸一摸你的桌面 AI 伙伴',
        descEn: 'Give your desktop AI pet its first headpat',
        rewardCoins: 15,
    }),
    Object.freeze({
        id: 'pat-lover',
        icon: '💕',
        zh: '摸头达人',
        en: 'Headpat Enthusiast',
        descZh: '累计摸头 25 次，亲密度拉满',
        descEn: 'Pat your pets 25 times in total',
        rewardCoins: 45,
    }),
    Object.freeze({
        id: 'first-feed',
        icon: '🍰',
        zh: '投喂新手',
        en: 'First Treat',
        descZh: '给宠物投喂第一份美味零食',
        descEn: 'Feed your pet its very first snack',
        rewardCoins: 15,
    }),
    Object.freeze({
        id: 'hard-worker',
        icon: '💼',
        zh: '初露锋芒',
        en: 'First Gig',
        descZh: '带领宠物完成首次打工任务',
        descEn: 'Complete your first pet work gig',
        rewardCoins: 20,
    }),
    Object.freeze({
        id: 'focus-starter',
        icon: '🍅',
        zh: '专注启航',
        en: 'Focus Starter',
        descZh: '与宠物一起完成 1 个专注番茄钟',
        descEn: 'Complete 1 Pomodoro focus session',
        rewardCoins: 20,
    }),
    Object.freeze({
        id: 'focus-master',
        icon: '🔥',
        zh: '心流大师',
        en: 'Flow Master',
        descZh: '累计完成 10 个专注番茄钟',
        descEn: 'Complete 10 Pomodoro focus sessions',
        rewardCoins: 70,
    }),
    Object.freeze({
        id: 'todo-crusher',
        icon: '✅',
        zh: '清单终结者',
        en: 'Todo Crusher',
        descZh: '累计勾选完成 10 条待办事项',
        descEn: 'Check off 10 completed todo items',
        rewardCoins: 40,
    }),
    Object.freeze({
        id: 'chatty-buddy',
        icon: '💬',
        zh: '灵魂伴侣',
        en: 'Chatty Buddy',
        descZh: '与桌面宠物畅聊 10 次以上',
        descEn: 'Chat with your desktop pet 10 times',
        rewardCoins: 35,
    }),
    Object.freeze({
        id: 'gamer-win',
        icon: '🎮',
        zh: '街机新星',
        en: 'Arcade Winner',
        descZh: '在宠物小游戏中累计获胜 3 次',
        descEn: 'Win 3 mini-game matches',
        rewardCoins: 45,
    }),
    Object.freeze({
        id: 'tile-2048',
        icon: '🧩',
        zh: '2048 高手',
        en: '2048 Prodigy',
        descZh: '在 2048 小游戏中单局达到 1024 分',
        descEn: 'Score at least 1024 points in 2048',
        rewardCoins: 60,
    }),
    Object.freeze({
        id: 'speed-typer',
        icon: '⌨️',
        zh: '极速打字机',
        en: 'Speed Typer',
        descZh: '打字练习达到 60 WPM 以上',
        descEn: 'Reach 60 WPM or higher in typing practice',
        rewardCoins: 55,
    }),
    Object.freeze({
        id: 'snap-artist',
        icon: '📸',
        zh: '定格瞬间',
        en: 'Snap Artist',
        descZh: '使用宠物快捷截图功能 1 次',
        descEn: 'Take your first quick screen capture',
        rewardCoins: 20,
    }),
    Object.freeze({
        id: 'full-squad',
        icon: '🤝',
        zh: '全员集结',
        en: 'Full Squad',
        descZh: '同时让 3 只及以上宠物在桌面活跃',
        descEn: 'Have 3 or more active pets on screen together',
        rewardCoins: 40,
    }),
    Object.freeze({
        id: 'fashionista',
        icon: '👑',
        zh: '时尚教主',
        en: 'Fashion Icon',
        descZh: '收集 4 件头饰或更换 3 次皮肤',
        descEn: 'Own 4 accessories or switch skins 3 times',
        rewardCoins: 50,
    }),
    Object.freeze({
        id: 'streak-7',
        icon: '📅',
        zh: '全勤达人',
        en: '7-Day Streak',
        descZh: '连续每日签到达到 7 天',
        descEn: 'Reach a 7-day daily check-in streak',
        rewardCoins: 80,
    }),
    Object.freeze({
        id: 'night-owl',
        icon: '🦉',
        zh: '深夜修仙党',
        en: 'Night Owl',
        descZh: '在凌晨 00:00 至 04:59 之间与宠物互动',
        descEn: 'Interact with your pet between 00:00 and 04:59 local time',
        rewardCoins: 35,
    }),
]);

export const ACCESSORY_CATALOG = Object.freeze([
    Object.freeze({
        id: 'crown',
        icon: '👑',
        zh: '黄金皇冠',
        en: 'Golden Crown',
        cost: 120,
        descZh: '尊贵闪耀的像素金冠，王者风范',
        descEn: 'A gleaming golden crown fit for desktop royalty',
    }),
    Object.freeze({
        id: 'headset',
        icon: '🎧',
        zh: '电竞耳机',
        en: 'Gaming Headset',
        cost: 60,
        descZh: '沉浸式编程与听歌必备降噪耳机',
        descEn: 'Pro headset for deep coding and focus beats',
    }),
    Object.freeze({
        id: 'shades',
        icon: '🕶️',
        zh: '赛博墨镜',
        en: 'Cyber Shades',
        cost: 55,
        descZh: '低调酷炫的霓虹赛博太阳镜',
        descEn: 'Sleek cybernetic sunglasses with neon attitude',
    }),
    Object.freeze({
        id: 'grad-cap',
        icon: '🎓',
        zh: '博士帽',
        en: 'Scholar Cap',
        cost: 80,
        descZh: '象征智慧与全栈实力的学士方帽',
        descEn: 'Academic cap celebrating full-stack mastery',
    }),
    Object.freeze({
        id: 'ribbon',
        icon: '🎀',
        zh: '蝴蝶结',
        en: 'Cute Ribbon',
        cost: 0,
        descZh: '软萌可爱的经典款蝴蝶结发饰',
        descEn: 'A charming classic starter ribbon bow',
    }),
    Object.freeze({
        id: 'wizard',
        icon: '🧙',
        zh: '巫师帽',
        en: 'Wizard Hat',
        cost: 95,
        descZh: '充满代码魔法的尖顶星月巫师帽',
        descEn: 'Pointed mystic hat infused with coding magic',
    }),
    Object.freeze({
        id: 'sakura',
        icon: '🌸',
        zh: '樱花发饰',
        en: 'Sakura Clip',
        cost: 45,
        descZh: '轻盈烂漫的春日樱花头饰',
        descEn: 'Delicate spring cherry blossom hair ornament',
    }),
    Object.freeze({
        id: 'halo',
        icon: '⚡',
        zh: '赛博光环',
        en: 'Cyber Halo',
        cost: 150,
        descZh: '悬浮在头顶的高能闪电全息光环',
        descEn: 'Floating high-voltage holographic cyber halo',
    }),
]);

const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENT_CATALOG.map(item => [item.id, item]));
const ACCESSORY_BY_ID = new Map(ACCESSORY_CATALOG.map(item => [item.id, item]));

const DEFAULT_COUNTERS = Object.freeze({
    pats: 0,
    feeds: 0,
    jobs: 0,
    pomodoros: 0,
    todos: 0,
    chats: 0,
    gamesWon: 0,
    best2048: 0,
    bestWpm: 0,
    captures: 0,
    skinsChanged: 0,
    activePetsMax: 0,
});

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function normalizePetId(petId) {
    if (typeof petId === 'string' && petId.trim())
        return petId.trim().toLowerCase();
    return 'codex';
}

function normalizeDateStr(value) {
    if (typeof value !== 'string')
        return null;
    const trimmed = value.trim();
    const match = DATE_RE.exec(trimmed);
    if (!match)
        return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
        probe.getUTCFullYear() !== year
        || probe.getUTCMonth() + 1 !== month
        || probe.getUTCDate() !== day
    ) {
        return null;
    }
    return trimmed;
}

function formatLocalDate(ms) {
    const d = new Date(ms);
    const y = String(d.getFullYear()).padStart(4, '0');
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function dateStrToUtcDayNumber(dateStr) {
    const match = DATE_RE.exec(dateStr);
    if (!match)
        return null;
    const utcMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Math.floor(utcMs / 86_400_000);
}

function isYesterday(prevDateStr, todayDateStr) {
    if (!prevDateStr || !todayDateStr)
        return false;
    const prevDay = dateStrToUtcDayNumber(prevDateStr);
    const todayDay = dateStrToUtcDayNumber(todayDateStr);
    if (prevDay === null || todayDay === null)
        return false;
    return todayDay - prevDay === 1;
}

function createDefaultState(now) {
    return {
        schemaVersion: 1,
        unlocked: {},
        ownedAccessories: ['ribbon'],
        equippedByPet: {},
        checkIn: {
            lastDate: null,
            streak: 0,
            totalDays: 0,
        },
        counters: { ...DEFAULT_COUNTERS },
        updatedAt: new Date(now).toISOString(),
    };
}

function normalizeState(raw, now) {
    if (!raw || typeof raw !== 'object')
        return createDefaultState(now);

    const unlocked = {};
    if (raw.unlocked && typeof raw.unlocked === 'object') {
        for (const [id, ts] of Object.entries(raw.unlocked)) {
            if (ACHIEVEMENT_BY_ID.has(id) && Number.isFinite(Number(ts))) {
                unlocked[id] = Number(ts);
            }
        }
    }

    const ownedSet = new Set(['ribbon']);
    if (Array.isArray(raw.ownedAccessories)) {
        for (const id of raw.ownedAccessories) {
            if (typeof id === 'string' && ACCESSORY_BY_ID.has(id)) {
                ownedSet.add(id);
            }
        }
    }

    const equippedByPet = {};
    if (raw.equippedByPet && typeof raw.equippedByPet === 'object') {
        for (const [petId, accId] of Object.entries(raw.equippedByPet)) {
            const key = normalizePetId(petId);
            if (accId === null) {
                equippedByPet[key] = null;
            } else if (typeof accId === 'string' && ownedSet.has(accId)) {
                equippedByPet[key] = accId;
            }
        }
    }

    const rawCheckIn = raw.checkIn && typeof raw.checkIn === 'object' ? raw.checkIn : {};
    const checkIn = {
        lastDate: normalizeDateStr(rawCheckIn.lastDate),
        streak: Math.max(0, Math.floor(Number(rawCheckIn.streak) || 0)),
        totalDays: Math.max(0, Math.floor(Number(rawCheckIn.totalDays) || 0)),
    };

    const rawCounters = raw.counters && typeof raw.counters === 'object' ? raw.counters : {};
    const counters = { ...DEFAULT_COUNTERS };
    for (const key of Object.keys(DEFAULT_COUNTERS)) {
        counters[key] = Math.max(0, Math.floor(Number(rawCounters[key]) || 0));
    }

    return {
        schemaVersion: 1,
        unlocked,
        ownedAccessories: Array.from(ownedSet),
        equippedByPet,
        checkIn,
        counters,
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(now).toISOString(),
    };
}

export class AchievementStore {
    constructor(dataDir, options = {}) {
        this.dataDir = dataDir;
        this.filePath = path.join(dataDir, 'achievements.json');
        this._now = typeof options.now === 'function' ? options.now : () => Date.now();
        this._getLocalHour = typeof options.getLocalHour === 'function'
            ? options.getLocalHour
            : (ms) => new Date(ms).getHours();
        this._state = createDefaultState(this._now());
    }

    async load() {
        const now = this._now();
        let raw = null;
        try {
            raw = await readJsonSafe(this.filePath);
        } catch {
            raw = null;
        }
        this._state = normalizeState(raw, now);
        return this.getState();
    }

    getState(todayStr) {
        const now = this._now();
        const today = normalizeDateStr(todayStr) ?? formatLocalDate(now);
        const { lastDate, streak, totalDays } = this._state.checkIn;
        const todayCheckedIn = lastDate === today;

        let nextStreak;
        if (todayCheckedIn) {
            nextStreak = streak + 1;
        } else if (isYesterday(lastDate, today)) {
            nextStreak = streak + 1;
        } else {
            nextStreak = 1;
        }

        const nextCheckInReward = CHECKIN_REWARDS[
            Math.min(Math.max(0, nextStreak - 1), CHECKIN_REWARDS.length - 1)
        ];

        return {
            schemaVersion: 1,
            unlocked: { ...this._state.unlocked },
            unlockedCount: Object.keys(this._state.unlocked).length,
            totalCount: ACHIEVEMENT_CATALOG.length,
            ownedAccessories: [...this._state.ownedAccessories],
            equippedByPet: { ...this._state.equippedByPet },
            checkIn: { lastDate, streak, totalDays },
            counters: { ...this._state.counters },
            todayCheckedIn,
            nextCheckInReward,
            achievements: ACHIEVEMENT_CATALOG,
            accessories: ACCESSORY_CATALOG,
            checkInRewards: CHECKIN_REWARDS,
            updatedAt: this._state.updatedAt,
        };
    }

    async checkIn(todayStr) {
        const now = this._now();
        const today = normalizeDateStr(todayStr) ?? formatLocalDate(now);

        if (this._state.checkIn.lastDate === today) {
            return {
                ok: false,
                alreadyCheckedIn: true,
                streak: this._state.checkIn.streak,
                rewardCoins: 0,
                newlyUnlocked: [],
                bonusCoins: 0,
                state: this.getState(today),
            };
        }

        const nextStreak = isYesterday(this._state.checkIn.lastDate, today)
            ? this._state.checkIn.streak + 1
            : 1;
        this._state.checkIn.lastDate = today;
        this._state.checkIn.streak = nextStreak;
        this._state.checkIn.totalDays += 1;

        const rewardCoins = CHECKIN_REWARDS[
            Math.min(nextStreak - 1, CHECKIN_REWARDS.length - 1)
        ];

        const { newlyUnlocked, bonusCoins } = this._evaluateAchievements(now);
        await this._save(now);

        return {
            ok: true,
            alreadyCheckedIn: false,
            streak: nextStreak,
            totalDays: this._state.checkIn.totalDays,
            rewardCoins,
            newlyUnlocked,
            bonusCoins,
            state: this.getState(today),
        };
    }

    async buyAccessory(accessoryId, currentCoins) {
        const now = this._now();
        const accessory = ACCESSORY_BY_ID.get(accessoryId);
        if (!accessory) {
            return {
                ok: false,
                error: 'UNKNOWN_ACCESSORY',
                cost: 0,
                accessory: null,
                newlyUnlocked: [],
                bonusCoins: 0,
                state: this.getState(),
            };
        }

        if (this._state.ownedAccessories.includes(accessory.id)) {
            return {
                ok: false,
                error: 'ALREADY_OWNED',
                cost: 0,
                accessory,
                newlyUnlocked: [],
                bonusCoins: 0,
                state: this.getState(),
            };
        }

        const coins = Number(currentCoins);
        if (!Number.isFinite(coins) || coins < accessory.cost) {
            return {
                ok: false,
                error: 'INSUFFICIENT_COINS',
                cost: accessory.cost,
                missing: accessory.cost - Math.max(0, Math.floor(Number.isFinite(coins) ? coins : 0)),
                accessory,
                newlyUnlocked: [],
                bonusCoins: 0,
                state: this.getState(),
            };
        }

        this._state.ownedAccessories.push(accessory.id);
        const { newlyUnlocked, bonusCoins } = this._evaluateAchievements(now);
        await this._save(now);

        return {
            ok: true,
            cost: accessory.cost,
            accessory,
            newlyUnlocked,
            bonusCoins,
            state: this.getState(),
        };
    }

    async equipAccessory(petId, accessoryId) {
        const now = this._now();
        const normalizedPet = normalizePetId(petId);

        if (accessoryId === null || accessoryId === undefined || accessoryId === '' || accessoryId === 'none') {
            this._state.equippedByPet[normalizedPet] = null;
            await this._save(now);
            return {
                ok: true,
                petId: normalizedPet,
                accessoryId: null,
                accessory: null,
                state: this.getState(),
            };
        }

        const accessory = ACCESSORY_BY_ID.get(accessoryId);
        if (!accessory) {
            return {
                ok: false,
                error: 'UNKNOWN_ACCESSORY',
                petId: normalizedPet,
                accessoryId: null,
                accessory: null,
                state: this.getState(),
            };
        }

        if (!this._state.ownedAccessories.includes(accessory.id)) {
            return {
                ok: false,
                error: 'NOT_OWNED',
                petId: normalizedPet,
                accessoryId: accessory.id,
                accessory,
                state: this.getState(),
            };
        }

        this._state.equippedByPet[normalizedPet] = accessory.id;
        await this._save(now);

        return {
            ok: true,
            petId: normalizedPet,
            accessoryId: accessory.id,
            accessory,
            state: this.getState(),
        };
    }

    async recordEvent(eventType, payload = {}) {
        const now = this._now();
        const data = payload && typeof payload === 'object' ? payload : {};
        const rawType = typeof eventType === 'string' ? eventType.trim().toLowerCase() : '';
        const inc = Number.isFinite(Number(data.count)) && Number(data.count) > 0
            ? Math.floor(Number(data.count))
            : 1;

        const c = this._state.counters;
        let mutated = false;

        switch (rawType) {
            case 'pat':
            case 'pats':
                c.pats += inc;
                mutated = true;
                break;
            case 'feed':
            case 'feeds':
                c.feeds += inc;
                mutated = true;
                break;
            case 'job':
            case 'jobs':
            case 'job-complete':
            case 'job-claim':
                c.jobs += inc;
                mutated = true;
                break;
            case 'pomodoro':
            case 'pomodoros':
                c.pomodoros += inc;
                mutated = true;
                break;
            case 'todo':
            case 'todos':
            case 'todo-complete':
                c.todos += inc;
                mutated = true;
                break;
            case 'chat':
            case 'chats':
                c.chats += inc;
                mutated = true;
                break;
            case 'game':
            case 'game-win':
            case 'minigame-win':
            case 'gameswon':
                c.gamesWon += inc;
                mutated = true;
                break;
            case 'capture':
            case 'captures':
            case 'screenshot':
                c.captures += inc;
                mutated = true;
                break;
            case 'skin':
            case 'skin-change':
            case 'skinschanged':
                c.skinsChanged += inc;
                mutated = true;
                break;
            case '2048':
            case 'score-2048': {
                const score = Math.floor(Number(data.score ?? data.best2048) || 0);
                if (score > c.best2048) {
                    c.best2048 = score;
                    mutated = true;
                }
                break;
            }
            case 'typing':
            case 'wpm': {
                const wpm = Math.round(Number(data.wpm ?? data.bestWpm) || 0);
                if (wpm > c.bestWpm) {
                    c.bestWpm = wpm;
                    mutated = true;
                }
                break;
            }
            case 'active-pets':
            case 'activepets': {
                const activeCount = Math.floor(Number(data.activePets ?? data.count) || 0);
                if (activeCount > c.activePetsMax) {
                    c.activePetsMax = activeCount;
                    mutated = true;
                }
                break;
            }
            default:
                break;
        }

        // Also allow auxiliary peak metrics to be passed alongside any event
        if (Number.isFinite(Number(data.best2048))) {
            const score = Math.floor(Number(data.best2048));
            if (score > c.best2048) {
                c.best2048 = score;
                mutated = true;
            }
        }
        if (Number.isFinite(Number(data.bestWpm))) {
            const wpm = Math.round(Number(data.bestWpm));
            if (wpm > c.bestWpm) {
                c.bestWpm = wpm;
                mutated = true;
            }
        }
        if (Number.isFinite(Number(data.activePets))) {
            const activeCount = Math.floor(Number(data.activePets));
            if (activeCount > c.activePetsMax) {
                c.activePetsMax = activeCount;
                mutated = true;
            }
        }

        const localHour = Number.isFinite(Number(data.localHour))
            ? Number(data.localHour)
            : this._getLocalHour(now);

        const { newlyUnlocked, bonusCoins } = this._evaluateAchievements(now, localHour);
        if (mutated || newlyUnlocked.length > 0) {
            await this._save(now);
        }

        return {
            newlyUnlocked,
            bonusCoins,
            state: this.getState(),
        };
    }

    _evaluateAchievements(now, localHourOverride = null) {
        const c = this._state.counters;
        const streak = this._state.checkIn.streak;
        const ownedCount = this._state.ownedAccessories.length;
        const localHour = localHourOverride !== null ? localHourOverride : this._getLocalHour(now);

        const conditions = {
            'first-pat': c.pats >= 1,
            'pat-lover': c.pats >= 25,
            'first-feed': c.feeds >= 1,
            'hard-worker': c.jobs >= 1,
            'focus-starter': c.pomodoros >= 1,
            'focus-master': c.pomodoros >= 10,
            'todo-crusher': c.todos >= 10,
            'chatty-buddy': c.chats >= 10,
            'gamer-win': c.gamesWon >= 3,
            'tile-2048': c.best2048 >= 1024,
            'speed-typer': c.bestWpm >= 60,
            'snap-artist': c.captures >= 1,
            'full-squad': c.activePetsMax >= 3,
            'fashionista': ownedCount >= 4 || c.skinsChanged >= 3,
            'streak-7': streak >= 7,
            'night-owl': localHour >= 0 && localHour < 5,
        };

        const newlyUnlocked = [];
        let bonusCoins = 0;

        for (const achievement of ACHIEVEMENT_CATALOG) {
            if (this._state.unlocked[achievement.id])
                continue;
            if (conditions[achievement.id]) {
                this._state.unlocked[achievement.id] = now;
                newlyUnlocked.push(achievement);
                bonusCoins += achievement.rewardCoins;
            }
        }

        return { newlyUnlocked, bonusCoins };
    }

    async _save(now = this._now()) {
        this._state.updatedAt = new Date(now).toISOString();
        await writeJsonAtomic(this.filePath, this._state);
    }
}

function mapWeatherIcon(weatherCode, desc = '') {
    const code = Number(weatherCode);
    if (code === 113)
        return '☀️';
    if (code === 116)
        return '⛅';
    if (code === 119 || code === 122)
        return '☁️';
    if (code === 143 || code === 248 || code === 260)
        return '🌫️';
    if ([200, 386, 389, 392, 395].includes(code))
        return '⛈️';
    if ([179, 182, 185, 227, 230, 323, 326, 329, 332, 335, 338, 350, 368, 371, 374, 377].includes(code))
        return '❄️';
    if ([176, 263, 266, 281, 284, 293, 296, 299, 302, 305, 308, 311, 314, 317, 320, 353, 356, 359, 362, 365].includes(code))
        return '🌧️';

    const lower = String(desc || '').toLowerCase();
    if (lower.includes('thunder') || lower.includes('storm'))
        return '⛈️';
    if (lower.includes('snow') || lower.includes('sleet') || lower.includes('blizzard'))
        return '❄️';
    if (lower.includes('rain') || lower.includes('drizzle') || lower.includes('shower'))
        return '🌧️';
    if (lower.includes('fog') || lower.includes('mist') || lower.includes('haze'))
        return '🌫️';
    if (lower.includes('cloud') || lower.includes('overcast'))
        return '☁️';
    if (lower.includes('sun') || lower.includes('clear'))
        return '☀️';
    return '🌤️';
}

/**
 * Lightweight local weather lookup using wttr.in JSON API with graceful timeout/offline fallback.
 */
export async function fetchLocalWeather({
    city = '',
    fetchImpl = globalThis.fetch,
    timeoutMs = 6000,
} = {}) {
    if (typeof fetchImpl !== 'function') {
        return { ok: false, error: 'FETCH_UNAVAILABLE' };
    }

    const safeCity = typeof city === 'string' ? city.trim() : '';
    const url = `https://wttr.in/${encodeURIComponent(safeCity)}?format=j1`;
    const safeTimeout = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
        ? Math.floor(Number(timeoutMs))
        : 6000;

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), safeTimeout) : null;

    try {
        const res = await fetchImpl(url, {
            method: 'GET',
            headers: {
                Accept: 'application/json',
                'User-Agent': 'ai-pet-desktop/1.0',
            },
            signal: controller ? controller.signal : undefined,
        });

        if (!res || !res.ok) {
            return {
                ok: false,
                error: `HTTP_${res ? res.status : 'ERROR'}`,
            };
        }

        const payload = await res.json();
        const current = Array.isArray(payload?.current_condition) ? payload.current_condition[0] : null;
        if (!current || typeof current !== 'object') {
            return { ok: false, error: 'INVALID_WEATHER_PAYLOAD' };
        }

        const nearest = Array.isArray(payload?.nearest_area) ? payload.nearest_area[0] : null;
        const areaName = nearest?.areaName?.[0]?.value || safeCity || 'Local';
        const country = nearest?.country?.[0]?.value || '';
        const location = country && areaName && !areaName.includes(country)
            ? `${areaName}, ${country}`
            : areaName;

        const desc = current?.weatherDesc?.[0]?.value || 'Clear';
        const tempC = Number(current.temp_C);
        const feelsLikeC = Number(current.FeelsLikeC);
        const humidity = Number(current.humidity);

        return {
            ok: true,
            location,
            tempC: Number.isFinite(tempC) ? tempC : null,
            feelsLikeC: Number.isFinite(feelsLikeC) ? feelsLikeC : null,
            desc,
            humidity: Number.isFinite(humidity) ? humidity : null,
            icon: mapWeatherIcon(current.weatherCode, desc),
        };
    } catch (error) {
        const isAbort = error && (error.name === 'AbortError' || error.code === 'ABORT_ERR');
        return {
            ok: false,
            error: isAbort ? 'TIMEOUT' : (error?.message || 'WEATHER_FETCH_FAILED'),
        };
    } finally {
        if (timer) {
            clearTimeout(timer);
        }
    }
}
