import path from 'node:path';
import { readJsonSafe, writeJsonAtomic } from '../collector/storage.js';

export const FOOD_CATALOG = Object.freeze([
    Object.freeze({
        id: 'matcha-cake',
        name: '抹茶蛋糕',
        nameEn: 'Matcha Cake',
        icon: '🍰',
        cost: 15,
        hunger: 25,
        mood: 15,
        energy: 0,
        affection: 0,
        exp: 0,
    }),
    Object.freeze({
        id: 'iced-latte',
        name: '冰美式',
        nameEn: 'Iced Latte',
        icon: '☕',
        cost: 12,
        hunger: 10,
        mood: 0,
        energy: 30,
        affection: 0,
        exp: 0,
    }),
    Object.freeze({
        id: 'dried-fish',
        name: '小鱼干',
        nameEn: 'Dried Fish',
        icon: '🐟',
        cost: 10,
        hunger: 20,
        mood: 0,
        energy: 0,
        affection: 6,
        exp: 0,
    }),
    Object.freeze({
        id: 'gpu-snack',
        name: '显卡能量棒',
        nameEn: 'GPU Bar',
        icon: '⚡',
        cost: 25,
        hunger: 0,
        mood: 20,
        energy: 40,
        affection: 0,
        exp: 15,
    }),
    Object.freeze({
        id: 'ramen',
        name: '深夜拉面',
        nameEn: 'Midnight Ramen',
        icon: '🍜',
        cost: 20,
        hunger: 45,
        mood: 12,
        energy: 0,
        affection: 0,
        exp: 0,
    }),
    Object.freeze({
        id: 'boba-tea',
        name: '珍珠奶茶',
        nameEn: 'Boba Tea',
        icon: '🧋',
        cost: 16,
        hunger: 0,
        mood: 28,
        energy: 0,
        affection: 5,
        exp: 0,
    }),
]);

export const JOB_CATALOG = Object.freeze([
    Object.freeze({
        id: 'code-review',
        name: '代码审查',
        nameEn: 'Code Review',
        icon: '🔍',
        durationSec: 60,
        rewardCoins: 22,
        rewardExp: 30,
        energyCost: 10,
    }),
    Object.freeze({
        id: 'bug-bounty',
        name: '修 Bug 赏金',
        nameEn: 'Bug Bounty',
        icon: '🐛',
        durationSec: 120,
        rewardCoins: 45,
        rewardExp: 55,
        energyCost: 18,
    }),
    Object.freeze({
        id: 'pixel-art',
        name: '画像素贴图',
        nameEn: 'Pixel Art',
        icon: '🎨',
        durationSec: 90,
        rewardCoins: 35,
        rewardExp: 40,
        energyCost: 12,
    }),
    Object.freeze({
        id: 'study-algo',
        name: '算法进修',
        nameEn: 'Study Algos',
        icon: '📘',
        durationSec: 90,
        rewardCoins: 15,
        rewardExp: 75,
        energyCost: 15,
    }),
    Object.freeze({
        id: 'train-model',
        name: '炼丹调参',
        nameEn: 'Train Model',
        icon: '🔥',
        durationSec: 180,
        rewardCoins: 70,
        rewardExp: 90,
        energyCost: 25,
    }),
    Object.freeze({
        id: 'quick-nap',
        name: '充电打盹',
        nameEn: 'Power Nap',
        icon: '💤',
        durationSec: 45,
        rewardCoins: 5,
        rewardExp: 15,
        energyCost: -45,
    }),
]);

export const DEFAULT_PET_STATS = Object.freeze({
    level: 1,
    exp: 0,
    expToNext: 100,
    hunger: 85,
    mood: 88,
    energy: 90,
    affection: 20,
    totalPats: 0,
    totalFeeds: 0,
    activeJob: null,
});

const DECAY_FLOOR = 15;
const HUNGER_DECAY_PER_HOUR = 3;
const ENERGY_DECAY_PER_HOUR = 2;
const MIN_DECAY_INTERVAL_MS = 60_000;
const PAT_COOLDOWN_MS = 5_000;
const LEVEL_UP_COIN_BONUS = 25;

function clamp(value, min, max) {
    const num = Number(value);
    if (!Number.isFinite(num))
        return min;
    return Math.min(max, Math.max(min, num));
}

function roundStat(value) {
    return Math.round(value * 100) / 100;
}

function expToNextForLevel(level) {
    const safeLevel = Math.max(1, Math.floor(Number(level) || 1));
    return 100 + (safeLevel - 1) * 40;
}

function normalizePetId(petId) {
    if (typeof petId === 'string' && petId.trim())
        return petId.trim().toLowerCase();
    return 'codex';
}

function createDefaultState(now) {
    return {
        schemaVersion: 1,
        coins: 100,
        best2048: 0,
        bestWpm: 0,
        totalPomodoros: 0,
        totalTodos: 0,
        gamesWon: 0,
        pets: {},
        updatedAt: new Date(now).toISOString(),
    };
}

function normalizeActiveJob(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    if (typeof raw.jobId !== 'string' || !raw.jobId)
        return null;
    const startedAt = Number(raw.startedAt);
    const endsAt = Number(raw.endsAt);
    const durationSec = Number(raw.durationSec);
    if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt))
        return null;
    return {
        jobId: raw.jobId,
        startedAt,
        endsAt,
        durationSec: Number.isFinite(durationSec) && durationSec > 0
            ? durationSec
            : Math.max(1, Math.round((endsAt - startedAt) / 1000)),
    };
}

function normalizePet(raw, now) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const level = Math.max(1, Math.floor(Number(src.level) || DEFAULT_PET_STATS.level));
    const expToNext = expToNextForLevel(level);
    const exp = Math.max(0, Math.floor(Number(src.exp) || 0));
    const lastTickAt = Number.isFinite(Number(src.lastTickAt)) ? Number(src.lastTickAt) : now;
    const lastPatAt = Number.isFinite(Number(src.lastPatAt)) ? Number(src.lastPatAt) : 0;

    return {
        level,
        exp,
        expToNext,
        hunger: roundStat(clamp(src.hunger ?? DEFAULT_PET_STATS.hunger, 0, 100)),
        mood: roundStat(clamp(src.mood ?? DEFAULT_PET_STATS.mood, 0, 100)),
        energy: roundStat(clamp(src.energy ?? DEFAULT_PET_STATS.energy, 0, 100)),
        affection: roundStat(clamp(src.affection ?? DEFAULT_PET_STATS.affection, 0, 100)),
        totalPats: Math.max(0, Math.floor(Number(src.totalPats) || 0)),
        totalFeeds: Math.max(0, Math.floor(Number(src.totalFeeds) || 0)),
        activeJob: normalizeActiveJob(src.activeJob),
        lastTickAt,
        lastPatAt,
    };
}

export class RpgStore {
    constructor(dataDir, options = {}) {
        this.dataDir = dataDir;
        this.filePath = path.join(dataDir, 'pet-rpg.json');
        this._now = typeof options.now === 'function' ? options.now : () => Date.now();
        this._state = createDefaultState(this._now());
        this._loaded = false;
    }

    async load() {
        const now = this._now();
        let raw = null;
        try {
            raw = await readJsonSafe(this.filePath);
        } catch {
            raw = null;
        }

        if (raw && typeof raw === 'object') {
            const pets = {};
            if (raw.pets && typeof raw.pets === 'object') {
                for (const [id, petData] of Object.entries(raw.pets)) {
                    const key = normalizePetId(id);
                    pets[key] = normalizePet(petData, now);
                }
            }
            this._state = {
                schemaVersion: 1,
                coins: Number.isFinite(Number(raw.coins)) ? Math.max(0, Math.floor(Number(raw.coins))) : 100,
                best2048: Math.max(0, Math.floor(Number(raw.best2048) || 0)),
                bestWpm: Math.max(0, Math.round(Number(raw.bestWpm) || 0)),
                totalPomodoros: Math.max(0, Math.floor(Number(raw.totalPomodoros) || 0)),
                totalTodos: Math.max(0, Math.floor(Number(raw.totalTodos) || 0)),
                gamesWon: Math.max(0, Math.floor(Number(raw.gamesWon) || 0)),
                pets,
                updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(now).toISOString(),
            };
        } else {
            this._state = createDefaultState(now);
        }

        this._loaded = true;
        this._applyDecayAll(now);
        return this.getState();
    }

    ensurePet(petId) {
        const id = normalizePetId(petId);
        const now = this._now();
        if (!this._state.pets[id]) {
            this._state.pets[id] = normalizePet(null, now);
        }
        this._applyDecayToPet(this._state.pets[id], now);
        return this._clonePet(this._state.pets[id], now);
    }

    getState() {
        const now = this._now();
        this._applyDecayAll(now);
        const clonedPets = {};
        for (const [id, pet] of Object.entries(this._state.pets)) {
            clonedPets[id] = this._clonePet(pet, now);
        }
        return {
            schemaVersion: 1,
            coins: this._state.coins,
            best2048: this._state.best2048,
            bestWpm: this._state.bestWpm,
            totalPomodoros: this._state.totalPomodoros,
            totalTodos: this._state.totalTodos,
            gamesWon: this._state.gamesWon,
            pets: clonedPets,
            updatedAt: this._state.updatedAt,
        };
    }

    async pat(petId) {
        const id = normalizePetId(petId);
        const now = this._now();
        const pet = this._getPetRef(id, now);

        const onCooldown = pet.lastPatAt > 0 && (now - pet.lastPatAt) < PAT_COOLDOWN_MS;
        const moodGain = onCooldown ? 1 : 4;
        const affectionGain = onCooldown ? 1 : 2;
        const expGain = onCooldown ? 1 : 5;
        const coinsGain = onCooldown ? 0 : 2;

        pet.mood = roundStat(clamp(pet.mood + moodGain, 0, 100));
        pet.affection = roundStat(clamp(pet.affection + affectionGain, 0, 100));
        pet.totalPats += 1;
        pet.lastPatAt = now;
        this._state.coins += coinsGain;

        const levelResult = this._applyExp(pet, expGain);
        await this._save(now);

        const totalCoinsDelta = coinsGain + levelResult.bonusCoins;
        const delta = {
            coins: totalCoinsDelta,
            exp: expGain,
            mood: moodGain,
            affection: affectionGain,
            hunger: 0,
            energy: 0,
            levelsGained: levelResult.levelsGained,
        };

        const message = levelResult.leveledUp
            ? `摸摸头好开心！升级到 Lv.${pet.level}，额外奖励 +${levelResult.bonusCoins} 金币！`
            : (onCooldown
                ? '蹭蹭～心情 +1，好感 +1'
                : `摸摸头好舒服！心情 +${moodGain}，好感 +${affectionGain}，金币 +${coinsGain}`);

        const messageEn = levelResult.leveledUp
            ? `Happy pats! Leveled up to Lv.${pet.level} (+${levelResult.bonusCoins} bonus coins)!`
            : (onCooldown
                ? 'Purr~ Mood +1, Affection +1'
                : `Comfy headpat! Mood +${moodGain}, Affection +${affectionGain}, Coins +${coinsGain}`);

        return {
            ok: true,
            state: this.getState(),
            pet: this._clonePet(pet, now),
            delta,
            leveledUp: levelResult.leveledUp,
            message,
            messageEn,
            reaction: levelResult.leveledUp ? 'celebrate' : 'happy',
            particles: levelResult.leveledUp ? ['star', 'confetti', 'heart'] : ['heart', 'sparkle'],
        };
    }

    async feed(petId, foodId) {
        const id = normalizePetId(petId);
        const now = this._now();
        const pet = this._getPetRef(id, now);
        const food = FOOD_CATALOG.find(item => item.id === foodId);

        if (!food) {
            return {
                ok: false,
                error: 'UNKNOWN_FOOD',
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: '找不到这款零食呢～',
                messageEn: 'Snack not found in catalog.',
                reaction: 'confused',
                particles: [],
            };
        }

        if (this._state.coins < food.cost) {
            const missing = food.cost - this._state.coins;
            return {
                ok: false,
                error: 'INSUFFICIENT_COINS',
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: `金币不足，买「${food.name}」还差 ${missing} 金币哦～`,
                messageEn: `Not enough coins for ${food.nameEn} (need ${missing} more).`,
                reaction: 'sad',
                particles: [],
            };
        }

        this._state.coins -= food.cost;
        pet.hunger = roundStat(clamp(pet.hunger + food.hunger, 0, 100));
        pet.mood = roundStat(clamp(pet.mood + food.mood, 0, 100));
        pet.energy = roundStat(clamp(pet.energy + food.energy, 0, 100));
        pet.affection = roundStat(clamp(pet.affection + food.affection, 0, 100));
        pet.totalFeeds += 1;

        const levelResult = this._applyExp(pet, food.exp);
        await this._save(now);

        const delta = {
            coins: -food.cost + levelResult.bonusCoins,
            exp: food.exp,
            hunger: food.hunger,
            mood: food.mood,
            energy: food.energy,
            affection: food.affection,
            levelsGained: levelResult.levelsGained,
        };

        const message = levelResult.leveledUp
            ? `吃掉了「${food.name}」，升级到 Lv.${pet.level}！奖励 +${levelResult.bonusCoins} 金币！`
            : `享用「${food.name}」真美味！`;
        const messageEn = levelResult.leveledUp
            ? `Enjoyed ${food.nameEn} and leveled up to Lv.${pet.level}! (+${levelResult.bonusCoins} coins)`
            : `Yum! Enjoyed ${food.nameEn}!`;

        return {
            ok: true,
            state: this.getState(),
            pet: this._clonePet(pet, now),
            food,
            delta,
            leveledUp: levelResult.leveledUp,
            message,
            messageEn,
            reaction: levelResult.leveledUp ? 'celebrate' : 'eat',
            particles: levelResult.leveledUp ? ['star', 'confetti'] : ['heart', 'sparkle'],
        };
    }

    async startJob(petId, jobId) {
        const id = normalizePetId(petId);
        const now = this._now();
        const pet = this._getPetRef(id, now);
        const job = JOB_CATALOG.find(item => item.id === jobId);

        if (!job) {
            return {
                ok: false,
                error: 'UNKNOWN_JOB',
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: '找不到这个打工任务哦～',
                messageEn: 'Unknown job task.',
                reaction: 'confused',
                particles: [],
            };
        }

        if (pet.activeJob) {
            return {
                ok: false,
                error: 'JOB_ALREADY_ACTIVE',
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: '已经在执行任务中啦，先完成或取消当前任务吧！',
                messageEn: 'Already working on a job. Claim or cancel it first.',
                reaction: 'busy',
                particles: [],
            };
        }

        if (job.energyCost > 0 && pet.energy < job.energyCost) {
            return {
                ok: false,
                error: 'LOW_ENERGY',
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: `体力不足（需要 ${job.energyCost}，当前 ${Math.floor(pet.energy)}），先去充电打盹或喝杯冰美式吧！`,
                messageEn: `Not enough energy (need ${job.energyCost}, have ${Math.floor(pet.energy)}). Take a Power Nap or grab coffee!`,
                reaction: 'tired',
                particles: [],
            };
        }

        const energyDelta = job.energyCost > 0 ? -job.energyCost : 0;
        if (energyDelta !== 0) {
            pet.energy = roundStat(clamp(pet.energy + energyDelta, 0, 100));
        }

        pet.activeJob = {
            jobId: job.id,
            startedAt: now,
            endsAt: now + job.durationSec * 1000,
            durationSec: job.durationSec,
        };

        await this._save(now);

        const isNap = job.energyCost < 0;
        return {
            ok: true,
            state: this.getState(),
            pet: this._clonePet(pet, now),
            job,
            delta: {
                coins: 0,
                exp: 0,
                hunger: 0,
                mood: 0,
                energy: energyDelta,
                affection: 0,
                levelsGained: 0,
            },
            leveledUp: false,
            message: isNap
                ? `开始「${job.name}」，预计 ${job.durationSec} 秒后满血复活！`
                : `出发执行「${job.name}」，预计 ${job.durationSec} 秒后完成！`,
            messageEn: isNap
                ? `Started ${job.nameEn}! Recharging for ${job.durationSec}s.`
                : `Started ${job.nameEn}! Ready to claim in ${job.durationSec}s.`,
            reaction: isNap ? 'sleep' : 'work',
            particles: isNap ? ['zzz'] : ['sparkle'],
        };
    }

    async claimJob(petId) {
        const id = normalizePetId(petId);
        const now = this._now();
        const pet = this._getPetRef(id, now);

        if (!pet.activeJob) {
            return {
                ok: false,
                error: 'NO_ACTIVE_JOB',
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: '当前没有可领取的任务哦～',
                messageEn: 'No active job to claim.',
                reaction: 'idle',
                particles: [],
            };
        }

        const remainingMs = pet.activeJob.endsAt - now;
        if (remainingMs > 0) {
            const remainingSec = Math.ceil(remainingMs / 1000);
            return {
                ok: false,
                error: 'JOB_NOT_READY',
                remainingSec,
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: `任务还在进行中，还剩 ${remainingSec} 秒～`,
                messageEn: `Job is still in progress (${remainingSec}s remaining).`,
                reaction: 'work',
                particles: [],
            };
        }

        const job = JOB_CATALOG.find(item => item.id === pet.activeJob.jobId) ?? {
            id: pet.activeJob.jobId,
            name: pet.activeJob.jobId,
            nameEn: pet.activeJob.jobId,
            rewardCoins: 10,
            rewardExp: 15,
            energyCost: 0,
        };

        pet.activeJob = null;
        this._state.coins += job.rewardCoins;

        const energyGain = job.energyCost < 0 ? -job.energyCost : 0;
        const moodGain = 4;
        const affectionGain = 2;

        if (energyGain > 0) {
            pet.energy = roundStat(clamp(pet.energy + energyGain, 0, 100));
        }
        pet.mood = roundStat(clamp(pet.mood + moodGain, 0, 100));
        pet.affection = roundStat(clamp(pet.affection + affectionGain, 0, 100));

        const levelResult = this._applyExp(pet, job.rewardExp);
        await this._save(now);

        const totalCoins = job.rewardCoins + levelResult.bonusCoins;
        const delta = {
            coins: totalCoins,
            exp: job.rewardExp,
            hunger: 0,
            mood: moodGain,
            energy: energyGain,
            affection: affectionGain,
            levelsGained: levelResult.levelsGained,
        };

        const message = levelResult.leveledUp
            ? `完成「${job.name}」！获得 +${totalCoins} 金币、+${job.rewardExp} 经验，升级到 Lv.${pet.level}！`
            : `完成「${job.name}」！获得 +${job.rewardCoins} 金币、+${job.rewardExp} 经验！`;
        const messageEn = levelResult.leveledUp
            ? `Completed ${job.nameEn}! +${totalCoins} coins, +${job.rewardExp} EXP, leveled up to Lv.${pet.level}!`
            : `Completed ${job.nameEn}! Earned +${job.rewardCoins} coins and +${job.rewardExp} EXP!`;

        return {
            ok: true,
            state: this.getState(),
            pet: this._clonePet(pet, now),
            job,
            delta,
            leveledUp: levelResult.leveledUp,
            message,
            messageEn,
            reaction: 'celebrate',
            particles: levelResult.leveledUp ? ['coin', 'star', 'confetti'] : ['coin', 'star'],
        };
    }

    async cancelJob(petId) {
        const id = normalizePetId(petId);
        const now = this._now();
        const pet = this._getPetRef(id, now);

        if (!pet.activeJob) {
            return {
                ok: false,
                error: 'NO_ACTIVE_JOB',
                state: this.getState(),
                pet: this._clonePet(pet, now),
                delta: null,
                leveledUp: false,
                message: '当前没有正在执行的任务哦～',
                messageEn: 'No active job to cancel.',
                reaction: 'idle',
                particles: [],
            };
        }

        const job = JOB_CATALOG.find(item => item.id === pet.activeJob.jobId);
        const refundEnergy = job && job.energyCost > 0 ? Math.ceil(job.energyCost / 2) : 0;
        if (refundEnergy > 0) {
            pet.energy = roundStat(clamp(pet.energy + refundEnergy, 0, 100));
        }
        pet.activeJob = null;

        await this._save(now);

        return {
            ok: true,
            state: this.getState(),
            pet: this._clonePet(pet, now),
            delta: {
                coins: 0,
                exp: 0,
                hunger: 0,
                mood: 0,
                energy: refundEnergy,
                affection: 0,
                levelsGained: 0,
            },
            leveledUp: false,
            message: refundEnergy > 0
                ? `已取消当前任务，返还 ${refundEnergy} 点体力。`
                : '已取消当前任务。',
            messageEn: refundEnergy > 0
                ? `Job cancelled. Refunded ${refundEnergy} energy.`
                : 'Job cancelled.',
            reaction: 'idle',
            particles: [],
        };
    }

    async rewardActivity(petId, payload = {}) {
        const id = normalizePetId(petId);
        const now = this._now();
        const pet = this._getPetRef(id, now);

        const {
            type = 'activity',
            coins = 0,
            exp = 0,
            mood = 0,
            affection = 0,
            energy = 0,
            hunger = 0,
            best2048,
            bestWpm,
        } = payload && typeof payload === 'object' ? payload : {};

        const safeCoins = Math.max(0, Math.floor(Number(coins) || 0));
        const safeExp = Math.max(0, Math.floor(Number(exp) || 0));
        const safeMood = Number.isFinite(Number(mood)) ? Number(mood) : 0;
        const safeAffection = Number.isFinite(Number(affection)) ? Number(affection) : 0;
        const safeEnergy = Number.isFinite(Number(energy)) ? Number(energy) : 0;
        const safeHunger = Number.isFinite(Number(hunger)) ? Number(hunger) : 0;

        this._state.coins += safeCoins;
        pet.mood = roundStat(clamp(pet.mood + safeMood, 0, 100));
        pet.affection = roundStat(clamp(pet.affection + safeAffection, 0, 100));
        pet.energy = roundStat(clamp(pet.energy + safeEnergy, 0, 100));
        pet.hunger = roundStat(clamp(pet.hunger + safeHunger, 0, 100));

        if (type === 'pomodoro') {
            this._state.totalPomodoros += 1;
        } else if (type === 'todo') {
            this._state.totalTodos += 1;
        } else if (
            type === 'rps'
            || type === 'game'
            || type === 'game-win'
            || type === 'minigame-win'
            || Boolean(payload?.won)
        ) {
            this._state.gamesWon += 1;
        }

        if (Number.isFinite(Number(best2048)) && Math.floor(Number(best2048)) > this._state.best2048) {
            this._state.best2048 = Math.floor(Number(best2048));
        }
        if (Number.isFinite(Number(bestWpm)) && Math.round(Number(bestWpm)) > this._state.bestWpm) {
            this._state.bestWpm = Math.round(Number(bestWpm));
        }

        const levelResult = this._applyExp(pet, safeExp);
        await this._save(now);

        const totalCoins = safeCoins + levelResult.bonusCoins;
        const delta = {
            coins: totalCoins,
            exp: safeExp,
            mood: safeMood,
            affection: safeAffection,
            energy: safeEnergy,
            hunger: safeHunger,
            levelsGained: levelResult.levelsGained,
        };

        const labelZh = type === 'pomodoro'
            ? '完成专注番茄钟'
            : type === 'todo'
                ? '完成待办事项'
                : '小游戏达成目标';
        const labelEn = type === 'pomodoro'
            ? 'Pomodoro completed'
            : type === 'todo'
                ? 'Todo completed'
                : 'Activity completed';

        const message = levelResult.leveledUp
            ? `${labelZh}！获得 +${totalCoins} 金币、+${safeExp} 经验，升级到 Lv.${pet.level}！`
            : `${labelZh}！获得 +${safeCoins} 金币、+${safeExp} 经验！`;
        const messageEn = levelResult.leveledUp
            ? `${labelEn}! +${totalCoins} coins, +${safeExp} EXP, leveled up to Lv.${pet.level}!`
            : `${labelEn}! +${safeCoins} coins, +${safeExp} EXP!`;

        return {
            ok: true,
            state: this.getState(),
            pet: this._clonePet(pet, now),
            delta,
            leveledUp: levelResult.leveledUp,
            message,
            messageEn,
            reaction: levelResult.leveledUp ? 'celebrate' : 'happy',
            particles: levelResult.leveledUp ? ['star', 'confetti', 'coin'] : ['coin', 'sparkle'],
        };
    }

    _getPetRef(id, now) {
        if (!this._state.pets[id]) {
            this._state.pets[id] = normalizePet(null, now);
        }
        const pet = this._state.pets[id];
        this._applyDecayToPet(pet, now);
        return pet;
    }

    _applyDecayAll(now) {
        for (const pet of Object.values(this._state.pets)) {
            this._applyDecayToPet(pet, now);
        }
    }

    _applyDecayToPet(pet, now) {
        if (!Number.isFinite(pet.lastTickAt)) {
            pet.lastTickAt = now;
            return;
        }
        const elapsedMs = now - pet.lastTickAt;
        if (elapsedMs < MIN_DECAY_INTERVAL_MS)
            return;

        const elapsedHours = elapsedMs / 3_600_000;
        const hungerDrop = elapsedHours * HUNGER_DECAY_PER_HOUR;
        const energyDrop = elapsedHours * ENERGY_DECAY_PER_HOUR;

        if (pet.hunger > DECAY_FLOOR) {
            pet.hunger = roundStat(Math.max(DECAY_FLOOR, pet.hunger - hungerDrop));
        }
        if (pet.energy > DECAY_FLOOR) {
            pet.energy = roundStat(Math.max(DECAY_FLOOR, pet.energy - energyDrop));
        }
        pet.lastTickAt = now;
    }

    _applyExp(pet, expGain) {
        const gain = Math.max(0, Math.floor(Number(expGain) || 0));
        if (gain <= 0) {
            return { leveledUp: false, levelsGained: 0, bonusCoins: 0 };
        }
        pet.exp += gain;
        let levelsGained = 0;
        let bonusCoins = 0;

        while (pet.exp >= pet.expToNext) {
            pet.exp -= pet.expToNext;
            pet.level += 1;
            pet.expToNext = expToNextForLevel(pet.level);
            this._state.coins += LEVEL_UP_COIN_BONUS;
            levelsGained += 1;
            bonusCoins += LEVEL_UP_COIN_BONUS;
        }

        return {
            leveledUp: levelsGained > 0,
            levelsGained,
            bonusCoins,
        };
    }

    _clonePet(pet, now) {
        let activeJob = null;
        if (pet.activeJob) {
            const remainingSec = Math.max(0, Math.ceil((pet.activeJob.endsAt - now) / 1000));
            activeJob = {
                ...pet.activeJob,
                remainingSec,
                ready: remainingSec === 0,
            };
        }
        return {
            level: pet.level,
            exp: pet.exp,
            expToNext: pet.expToNext,
            hunger: pet.hunger,
            mood: pet.mood,
            energy: pet.energy,
            affection: pet.affection,
            totalPats: pet.totalPats,
            totalFeeds: pet.totalFeeds,
            activeJob,
            lastTickAt: pet.lastTickAt,
        };
    }

    async spendCoins(amount) {
        const cost = Math.max(0, Math.floor(Number(amount) || 0));
        const now = this._now();
        if (cost <= 0) return { ok: true, coins: this._state.coins, state: this.getState() };
        if (this._state.coins < cost) {
            return { ok: false, error: 'INSUFFICIENT_COINS', coins: this._state.coins, state: this.getState() };
        }
        this._state.coins -= cost;
        await this._save(now);
        return { ok: true, coins: this._state.coins, state: this.getState() };
    }

    async _save(now) {
        this._state.updatedAt = new Date(now).toISOString();
        await writeJsonAtomic(this.filePath, this._state);
    }
}
