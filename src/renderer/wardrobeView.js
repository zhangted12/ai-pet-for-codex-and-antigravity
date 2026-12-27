/**
 * Wardrobe, Daily Check-In, Achievements Hall, Weather/Wellness, and Audio Studio View.
 * 3-in-1 sleek view designed to mount cleanly inside PetFeatureDrawer.
 *
 * Sub-tabs:
 * 1. `wardrobe`     — Daily 7-day Check-In, 8-item Accessory Wardrobe, Weather & Hourly Chime/Stretch toggles
 * 2. `achievements` — 16-achievement Hall of Fame with progress bar, reward badges, and unlock dates
 * 3. `sound`        — SFX/TTS toggles, Master & Ambient volume sliders, SFX preview buttons, 5 focus ambience tracks
 *
 * Pure browser ESM module with zero runtime dependencies.
 */

import { PROVIDER_META } from '../shared/constants.js';
import { resolveLocale } from '../shared/i18n.js';

const STYLE_ELEMENT_ID = 'ai-pet-wardrobe-studio-styles';
const STORAGE_HOURLY_CHIME = 'ai-pet:hourlyChime';
const STORAGE_STRETCH_NUDGE = 'ai-pet:stretchNudge';
const STORAGE_WEATHER_CITY = 'ai-pet:weatherCity';

const PET_AVATARS = Object.freeze({
    codex: '🐉',
    antigravity: '🐱',
    claude: '🦊',
    cursor: '🦉',
    copilot: '🐕',
});

export const DAILY_CHECKIN_REWARDS = Object.freeze([15, 20, 25, 35, 45, 60, 100]);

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

export const DEFAULT_ACHIEVEMENTS = Object.freeze([
    Object.freeze({ id: 'first-pat', icon: '🐾', zh: '初次互动', en: 'First Headpat', descZh: '轻轻摸一摸你的桌面 AI 伙伴', descEn: 'Give your desktop AI pet its first headpat', rewardCoins: 15 }),
    Object.freeze({ id: 'pat-lover', icon: '💕', zh: '摸头达人', en: 'Headpat Enthusiast', descZh: '累计摸头 25 次，亲密度拉满', descEn: 'Pat your pets 25 times in total', rewardCoins: 45 }),
    Object.freeze({ id: 'first-feed', icon: '🍰', zh: '投喂新手', en: 'First Treat', descZh: '给宠物投喂第一份美味零食', descEn: 'Feed your pet its very first snack', rewardCoins: 15 }),
    Object.freeze({ id: 'hard-worker', icon: '💼', zh: '初露锋芒', en: 'First Gig', descZh: '带领宠物完成首次打工任务', descEn: 'Complete your first pet work gig', rewardCoins: 20 }),
    Object.freeze({ id: 'focus-starter', icon: '🍅', zh: '专注启航', en: 'Focus Starter', descZh: '与宠物一起完成 1 个专注番茄钟', descEn: 'Complete 1 Pomodoro focus session', rewardCoins: 20 }),
    Object.freeze({ id: 'focus-master', icon: '🔥', zh: '心流大师', en: 'Flow Master', descZh: '累计完成 10 个专注番茄钟', descEn: 'Complete 10 Pomodoro focus sessions', rewardCoins: 70 }),
    Object.freeze({ id: 'todo-crusher', icon: '✅', zh: '清单终结者', en: 'Todo Crusher', descZh: '累计勾选完成 10 条待办事项', descEn: 'Check off 10 completed todo items', rewardCoins: 40 }),
    Object.freeze({ id: 'chatty-buddy', icon: '💬', zh: '灵魂伴侣', en: 'Chatty Buddy', descZh: '与桌面宠物畅聊 10 次以上', descEn: 'Chat with your desktop pet 10 times', rewardCoins: 35 }),
    Object.freeze({ id: 'gamer-win', icon: '🎮', zh: '街机新星', en: 'Arcade Winner', descZh: '在宠物小游戏中累计获胜 3 次', descEn: 'Win 3 mini-game matches', rewardCoins: 45 }),
    Object.freeze({ id: 'tile-2048', icon: '🧩', zh: '2048 高手', en: '2048 Prodigy', descZh: '在 2048 小游戏中单局达到 1024 分', descEn: 'Score at least 1024 points in 2048', rewardCoins: 60 }),
    Object.freeze({ id: 'speed-typer', icon: '⌨️', zh: '极速打字机', en: 'Speed Typer', descZh: '打字练习达到 60 WPM 以上', descEn: 'Reach 60 WPM or higher in typing practice', rewardCoins: 55 }),
    Object.freeze({ id: 'snap-artist', icon: '📸', zh: '定格瞬间', en: 'Snap Artist', descZh: '使用宠物快捷截图功能 1 次', descEn: 'Take your first quick screen capture', rewardCoins: 20 }),
    Object.freeze({ id: 'full-squad', icon: '🤝', zh: '全员集结', en: 'Full Squad', descZh: '同时让 3 只及以上宠物在桌面活跃', descEn: 'Have 3 or more active pets on screen together', rewardCoins: 40 }),
    Object.freeze({ id: 'fashionista', icon: '👑', zh: '时尚教主', en: 'Fashion Icon', descZh: '收集 4 件头饰或更换 3 次皮肤', descEn: 'Own 4 accessories or switch skins 3 times', rewardCoins: 50 }),
    Object.freeze({ id: 'streak-7', icon: '📅', zh: '全勤达人', en: '7-Day Streak', descZh: '连续每日签到达到 7 天', descEn: 'Reach a 7-day daily check-in streak', rewardCoins: 80 }),
    Object.freeze({ id: 'night-owl', icon: '🦉', zh: '深夜修仙党', en: 'Night Owl', descZh: '在凌晨 00:00 至 04:59 之间与宠物互动', descEn: 'Interact with your pet between 00:00 and 04:59 local time', rewardCoins: 35 }),
]);

export const AMBIENT_SOUNDS = Object.freeze([
    Object.freeze({ id: 'rain', icon: '🌧️', zh: '窗外细雨', en: 'Window Rain', subZh: '轻柔雨声粉红白噪', subEn: 'Soft rain pink noise' }),
    Object.freeze({ id: 'fireplace', icon: '🔥', zh: '温暖壁炉', en: 'Warm Fireplace', subZh: '噼啪炉火暖意陪伴', subEn: 'Cozy crackling embers' }),
    Object.freeze({ id: 'ocean', icon: '🌊', zh: '海浪白噪', en: 'Ocean Waves', subZh: '舒缓潮汐呼吸节拍', subEn: 'Calming tidal surf' }),
    Object.freeze({ id: 'cafe', icon: '☕', zh: '咖啡馆氛围', en: 'Coffee Shop', subZh: '街角轻声白噪氛围', subEn: 'Gentle cafe ambience' }),
    Object.freeze({ id: 'lofi', icon: '🎹', zh: '轻柔 Lo-Fi', en: 'Soft Lo-Fi', subZh: '黑胶底噪与温暖和弦', subEn: 'Vinyl warmth & Rhodes chords' }),
]);

const SUB_TABS = Object.freeze([
    Object.freeze({ id: 'wardrobe', icon: '👒', zh: '衣橱 & 签到', en: 'Wardrobe' }),
    Object.freeze({ id: 'achievements', icon: '🏆', zh: '成就殿堂', en: 'Achievements' }),
    Object.freeze({ id: 'sound', icon: '🎵', zh: '音效 & 白噪音', en: 'Audio' }),
]);

function isEnglish(locale) {
    return resolveLocale(locale) === 'en-US';
}

function pick(zh, en, locale) {
    return isEnglish(locale) ? en : zh;
}

function normalizePetId(petId) {
    if (typeof petId === 'string' && Object.hasOwn(PROVIDER_META, petId))
        return petId;
    return 'codex';
}

function petDisplayName(petId, locale) {
    const meta = PROVIDER_META[normalizePetId(petId)];
    return isEnglish(locale) ? (meta.petNameEn || meta.label) : (meta.petName || meta.label);
}

function clamp01(value, fallback = 0.5) {
    const num = Number(value);
    if (!Number.isFinite(num))
        return fallback;
    return Math.min(1, Math.max(0, num));
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined && text !== null)
        node.textContent = String(text);
    return node;
}

function safeStorageGet(key, fallback = null) {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            const val = window.localStorage.getItem(key);
            return val !== null ? val : fallback;
        }
    } catch {
        // Ignore storage errors
    }
    return fallback;
}

function safeStorageSet(key, value) {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(key, String(value));
        }
    } catch {
        // Ignore storage errors
    }
}

function formatUnlockDate(ts, locale) {
    const num = Number(ts);
    if (!Number.isFinite(num) || num <= 0)
        return '';
    try {
        return new Intl.DateTimeFormat(resolveLocale(locale), {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date(num));
    } catch {
        const d = new Date(num);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
}

const STUDIO_FALLBACK_CSS = `
:where(.ai-pet-studio-view) {
    --studio-pet-accent: var(--ai-pet-accent, #c3b9f5);
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    gap: 10px;
    color: #f6f5f4;
    font-size: 12.5px;
    overflow: hidden;
}
:where(.ai-pet-studio-view) :where(input) {
    user-select: text;
    -webkit-user-select: text;
}
:where(.ai-pet-studio-topbar) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-shrink: 0;
}
:where(.ai-pet-studio-subtabs) {
    display: flex;
    align-items: center;
    gap: 5px;
    flex: 1;
    min-width: 0;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 11px;
    padding: 3px;
}
:where(.ai-pet-studio-subtab) {
    appearance: none;
    flex: 1;
    border: 1px solid transparent;
    background: transparent;
    color: rgba(246, 245, 244, 0.72);
    border-radius: 8px;
    padding: 5px 6px;
    font-size: 11.5px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
:where(.ai-pet-studio-subtab:hover) {
    color: #ffffff;
    background: rgba(255, 255, 255, 0.06);
}
:where(.ai-pet-studio-subtab.is-active) {
    color: #ffffff;
    background: color-mix(in srgb, var(--studio-pet-accent) 26%, rgba(255, 255, 255, 0.08));
    border-color: color-mix(in srgb, var(--studio-pet-accent) 60%, rgba(255, 255, 255, 0.16));
}
:where(.ai-pet-studio-coins-pill) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 5px 10px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 800;
    color: #ffe39b;
    background: rgba(255, 198, 72, 0.14);
    border: 1px solid rgba(255, 206, 84, 0.4);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    flex-shrink: 0;
}
:where(.ai-pet-studio-toast) {
    padding: 6px 10px;
    border-radius: 9px;
    font-size: 11.5px;
    font-weight: 600;
    color: #e8f7ff;
    background: color-mix(in srgb, var(--studio-pet-accent) 20%, rgba(16, 20, 34, 0.88));
    border: 1px solid color-mix(in srgb, var(--studio-pet-accent) 52%, transparent);
    flex-shrink: 0;
}
:where(.ai-pet-studio-toast.is-warn) {
    color: #ffd89b;
    background: rgba(68, 44, 16, 0.84);
    border-color: rgba(255, 190, 92, 0.5);
}
:where(.ai-pet-studio-toast.is-hidden) {
    display: none;
}
:where(.ai-pet-studio-body) {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 11px;
    padding-right: 2px;
}
:where(.ai-pet-studio-card) {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 9px;
    padding: 11px 12px;
    border-radius: 13px;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(255, 255, 255, 0.11);
    overflow: hidden;
}
:where(.ai-pet-studio-card-head) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
}
:where(.ai-pet-studio-card-title) {
    font-size: 12.5px;
    font-weight: 800;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    gap: 6px;
}
:where(.ai-pet-studio-card-sub) {
    font-size: 11px;
    color: rgba(246, 245, 244, 0.65);
}
:where(.ai-pet-studio-streak-row) {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 5px;
}
:where(.ai-pet-studio-day-pill) {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 6px 2px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.1);
    text-align: center;
}
:where(.ai-pet-studio-day-pill.is-done) {
    background: rgba(102, 224, 152, 0.15);
    border-color: rgba(102, 224, 152, 0.48);
    color: #b7f9d1;
}
:where(.ai-pet-studio-day-pill.is-today) {
    background: color-mix(in srgb, var(--studio-pet-accent) 26%, rgba(255, 255, 255, 0.08));
    border-color: color-mix(in srgb, var(--studio-pet-accent) 82%, #ffffff);
    box-shadow: 0 0 12px color-mix(in srgb, var(--studio-pet-accent) 34%, transparent);
}
:where(.ai-pet-studio-day-num) {
    font-size: 9.5px;
    font-weight: 700;
    opacity: 0.78;
}
:where(.ai-pet-studio-day-reward) {
    font-size: 10.5px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: #ffe39b;
}
:where(.ai-pet-studio-checkin-row) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
:where(.ai-pet-studio-checkin-btn) {
    appearance: none;
    border: 1px solid color-mix(in srgb, var(--studio-pet-accent) 75%, #ffffff);
    background: linear-gradient(
        135deg,
        color-mix(in srgb, var(--studio-pet-accent) 62%, #6d5dfc),
        color-mix(in srgb, var(--studio-pet-accent) 40%, #ff7ec9)
    );
    color: #ffffff;
    border-radius: 10px;
    padding: 8px 14px;
    font-size: 12px;
    font-weight: 800;
    font-family: inherit;
    cursor: pointer;
    box-shadow: 0 6px 20px color-mix(in srgb, var(--studio-pet-accent) 36%, transparent);
    transition: transform 110ms ease, filter 120ms ease;
}
:where(.ai-pet-studio-checkin-btn:hover:not(:disabled)) {
    transform: translateY(-1px);
    filter: brightness(1.08);
}
:where(.ai-pet-studio-checkin-btn.is-done),
:where(.ai-pet-studio-checkin-btn:disabled) {
    background: rgba(102, 224, 152, 0.16);
    border-color: rgba(102, 224, 152, 0.48);
    color: #a4f5c6;
    box-shadow: none;
    cursor: default;
}
:where(.ai-pet-studio-sparkle-layer) {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
}
:where(.ai-pet-studio-sparkle) {
    position: absolute;
    font-size: 14px;
    animation: ai-pet-studio-pop 880ms ease-out forwards;
}
@keyframes ai-pet-studio-pop {
    0% {
        opacity: 1;
        transform: translate(0, 0) scale(0.7);
    }
    100% {
        opacity: 0;
        transform: translate(var(--dx, 0px), var(--dy, -48px)) scale(1.25) rotate(24deg);
    }
}
:where(.ai-pet-studio-small-btn) {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.07);
    color: #f4f3f8;
    border-radius: 8px;
    padding: 4px 9px;
    font-size: 11px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease;
}
:where(.ai-pet-studio-small-btn:hover) {
    background: rgba(255, 255, 255, 0.14);
    border-color: color-mix(in srgb, var(--studio-pet-accent) 60%, rgba(255, 255, 255, 0.25));
}
:where(.ai-pet-studio-acc-grid) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}
:where(.ai-pet-studio-acc-card) {
    appearance: none;
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 9px 10px;
    border-radius: 11px;
    border: 1px solid rgba(255, 255, 255, 0.11);
    background: rgba(255, 255, 255, 0.04);
    color: #f6f5f4;
    cursor: pointer;
    text-align: left;
    font-family: inherit;
    transition: transform 110ms ease, border-color 120ms ease, background-color 120ms ease;
}
:where(.ai-pet-studio-acc-card:hover) {
    transform: translateY(-1px);
    border-color: color-mix(in srgb, var(--studio-pet-accent) 56%, rgba(255, 255, 255, 0.2));
    background: rgba(255, 255, 255, 0.075);
}
:where(.ai-pet-studio-acc-card.is-equipped) {
    border-color: color-mix(in srgb, var(--studio-pet-accent) 85%, #ffffff);
    background: color-mix(in srgb, var(--studio-pet-accent) 22%, rgba(255, 255, 255, 0.06));
    box-shadow: 0 0 14px color-mix(in srgb, var(--studio-pet-accent) 24%, transparent);
}
:where(.ai-pet-studio-acc-icon) {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.07);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 19px;
    flex-shrink: 0;
}
:where(.ai-pet-studio-acc-info) {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
:where(.ai-pet-studio-acc-name) {
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
:where(.ai-pet-studio-acc-badge) {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    align-self: flex-start;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}
:where(.ai-pet-studio-acc-badge.is-price) {
    color: #ffe39b;
    background: rgba(255, 198, 72, 0.14);
    border: 1px solid rgba(255, 198, 72, 0.34);
}
:where(.ai-pet-studio-acc-badge.is-owned) {
    color: #d6ecff;
    background: rgba(123, 223, 242, 0.14);
    border: 1px solid rgba(123, 223, 242, 0.34);
}
:where(.ai-pet-studio-acc-badge.is-equipped) {
    color: #b7f9d1;
    background: rgba(102, 224, 152, 0.18);
    border: 1px solid rgba(102, 224, 152, 0.5);
}
:where(.ai-pet-studio-weather-row) {
    display: flex;
    align-items: center;
    gap: 7px;
}
:where(.ai-pet-studio-input) {
    flex: 1;
    min-width: 0;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(10, 10, 20, 0.55);
    color: #ffffff;
    border-radius: 8px;
    padding: 5px 9px;
    font-size: 11.5px;
    font-family: inherit;
    outline: none;
}
:where(.ai-pet-studio-input:focus) {
    border-color: var(--studio-pet-accent);
}
:where(.ai-pet-studio-weather-display) {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
}
:where(.ai-pet-studio-weather-icon) {
    font-size: 26px;
    line-height: 1;
    flex-shrink: 0;
}
:where(.ai-pet-studio-weather-temp) {
    font-size: 19px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: #ffffff;
}
:where(.ai-pet-studio-weather-meta) {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
}
:where(.ai-pet-studio-toggle-list) {
    display: flex;
    flex-direction: column;
    gap: 6px;
}
:where(.ai-pet-studio-toggle-row) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 6px 9px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.08);
    cursor: pointer;
}
:where(.ai-pet-studio-toggle-row input[type="checkbox"]) {
    accent-color: var(--studio-pet-accent);
    width: 15px;
    height: 15px;
    cursor: pointer;
    margin: 0;
}
:where(.ai-pet-studio-progress-track) {
    width: 100%;
    height: 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.1);
    overflow: hidden;
}
:where(.ai-pet-studio-progress-fill) {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, var(--studio-pet-accent), #98f5a1);
    transition: width 240ms ease;
}
:where(.ai-pet-studio-ach-list) {
    display: flex;
    flex-direction: column;
    gap: 7px;
}
:where(.ai-pet-studio-ach-card) {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.09);
}
:where(.ai-pet-studio-ach-card.is-locked) {
    opacity: 0.62;
}
:where(.ai-pet-studio-ach-card.is-unlocked) {
    background: color-mix(in srgb, var(--studio-pet-accent) 14%, rgba(255, 255, 255, 0.04));
    border-color: color-mix(in srgb, var(--studio-pet-accent) 52%, rgba(255, 255, 255, 0.15));
}
:where(.ai-pet-studio-ach-icon) {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.08);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    flex-shrink: 0;
}
:where(.ai-pet-studio-ach-card.is-locked .ai-pet-studio-ach-icon) {
    filter: grayscale(0.85);
}
:where(.ai-pet-studio-ach-body) {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
}
:where(.ai-pet-studio-ach-title-row) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
}
:where(.ai-pet-studio-ach-name) {
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
}
:where(.ai-pet-studio-ach-desc) {
    font-size: 11px;
    color: rgba(246, 245, 244, 0.68);
}
:where(.ai-pet-studio-ach-meta) {
    font-size: 10px;
    color: rgba(246, 245, 244, 0.54);
    display: flex;
    align-items: center;
    gap: 8px;
}
:where(.ai-pet-studio-slider-row) {
    display: flex;
    flex-direction: column;
    gap: 4px;
}
:where(.ai-pet-studio-slider-head) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.86);
}
:where(.ai-pet-studio-slider) {
    width: 100%;
    accent-color: var(--studio-pet-accent);
    cursor: pointer;
}
:where(.ai-pet-studio-sfx-row) {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}
:where(.ai-pet-studio-ambient-grid) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}
:where(.ai-pet-studio-ambient-card) {
    appearance: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 11px;
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.045);
    color: #f6f5f4;
    cursor: pointer;
    text-align: left;
    font-family: inherit;
    transition: transform 110ms ease, border-color 120ms ease, background-color 120ms ease, box-shadow 140ms ease;
}
:where(.ai-pet-studio-ambient-card:hover) {
    transform: translateY(-1px);
    border-color: color-mix(in srgb, var(--studio-pet-accent) 55%, rgba(255, 255, 255, 0.2));
}
:where(.ai-pet-studio-ambient-card.is-playing) {
    border-color: color-mix(in srgb, var(--studio-pet-accent) 85%, #ffffff);
    background: color-mix(in srgb, var(--studio-pet-accent) 22%, rgba(255, 255, 255, 0.06));
    box-shadow: 0 0 18px color-mix(in srgb, var(--studio-pet-accent) 28%, transparent);
}
:where(.ai-pet-studio-ambient-left) {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}
:where(.ai-pet-studio-ambient-icon) {
    font-size: 20px;
    flex-shrink: 0;
}
:where(.ai-pet-studio-ambient-text) {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
}
:where(.ai-pet-studio-ambient-name) {
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
:where(.ai-pet-studio-ambient-sub) {
    font-size: 10px;
    color: rgba(246, 245, 244, 0.62);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
:where(.ai-pet-studio-wave) {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 15px;
    width: 16px;
    flex-shrink: 0;
    opacity: 0.35;
}
:where(.ai-pet-studio-ambient-card.is-playing .ai-pet-studio-wave) {
    opacity: 1;
}
:where(.ai-pet-studio-wave-bar) {
    width: 3px;
    height: 4px;
    border-radius: 999px;
    background: var(--studio-pet-accent);
}
:where(.ai-pet-studio-ambient-card.is-playing .ai-pet-studio-wave-bar) {
    animation: ai-pet-studio-eq 780ms ease-in-out infinite alternate;
}
:where(.ai-pet-studio-ambient-card.is-playing .ai-pet-studio-wave-bar:nth-child(2)) {
    animation-delay: 140ms;
}
:where(.ai-pet-studio-ambient-card.is-playing .ai-pet-studio-wave-bar:nth-child(3)) {
    animation-delay: 280ms;
}
:where(.ai-pet-studio-ambient-card.is-playing .ai-pet-studio-wave-bar:nth-child(4)) {
    animation-delay: 90ms;
}
@keyframes ai-pet-studio-eq {
    0% { height: 4px; }
    100% { height: 15px; }
}
`;

function ensureStudioStyles() {
    if (typeof document === 'undefined' || !document.head)
        return;
    if (document.getElementById(STYLE_ELEMENT_ID))
        return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = STUDIO_FALLBACK_CSS;
    document.head.appendChild(style);
}

export class WardrobeStudioView {
    constructor({
        api = null,
        soundEngine = null,
        petId = 'codex',
        locale = 'zh-CN',
        onAccessoryChanged = () => {},
        onCoinsChanged = () => {},
        onEffect = () => {},
    } = {}) {
        this._api = api;
        this._soundEngine = soundEngine;
        this._petId = normalizePetId(petId);
        this._locale = resolveLocale(locale ?? 'auto');
        this._onAccessoryChanged = typeof onAccessoryChanged === 'function' ? onAccessoryChanged : () => {};
        this._onCoinsChanged = typeof onCoinsChanged === 'function' ? onCoinsChanged : () => {};
        this._onEffect = typeof onEffect === 'function' ? onEffect : () => {};

        this._activeTab = 'wardrobe';
        this._destroyed = false;
        this._timers = new Set();

        // Achievements, check-in, and wardrobe state
        this._coins = 0;
        this._checkInRewards = [...DAILY_CHECKIN_REWARDS];
        this._checkIn = { lastDate: null, streak: 0, totalDays: 0 };
        this._todayCheckedIn = false;
        this._nextCheckInReward = DAILY_CHECKIN_REWARDS[0];
        this._accessories = [...ACCESSORY_CATALOG];
        this._ownedAccessories = new Set(['ribbon']);
        this._equippedByPet = {};
        this._achievements = [...DEFAULT_ACHIEVEMENTS];
        this._unlocked = {};

        // Weather & wellness state
        this._weatherCity = safeStorageGet(STORAGE_WEATHER_CITY, '') || '';
        this._weather = null;
        this._weatherLoading = false;
        this._weatherError = '';
        this._hourlyChime = safeStorageGet(STORAGE_HOURLY_CHIME, 'true') !== 'false';
        this._stretchNudge = safeStorageGet(STORAGE_STRETCH_NUDGE, 'true') !== 'false';

        // Audio state (synced with injected soundEngine if available)
        this._audioState = this._readSoundEngineState();

        ensureStudioStyles();

        this.element = el('div', 'ai-pet-studio-view');
        this._buildShell();
        this._syncTheme();
        this._renderAll();

        void this.refresh();
    }

    _L(zh, en) {
        return pick(zh, en, this._locale);
    }

    _setTimer(fn, ms) {
        const id = setTimeout(() => {
            this._timers.delete(id);
            if (!this._destroyed)
                fn();
        }, ms);
        this._timers.add(id);
        return id;
    }

    _readSoundEngineState() {
        const raw = typeof this._soundEngine?.getState === 'function'
            ? this._soundEngine.getState()
            : null;
        return {
            sfxEnabled: raw?.sfxEnabled !== undefined ? Boolean(raw.sfxEnabled) : true,
            ttsEnabled: raw?.ttsEnabled !== undefined ? Boolean(raw.ttsEnabled) : false,
            volume: clamp01(raw?.volume ?? raw?.masterVolume, 0.55),
            ambientVolume: clamp01(raw?.ambientVolume, 0.35),
            ambientTrack: raw?.ambientPlaying ? (raw?.ambientTrack ?? null) : (raw?.ambientTrack ?? null),
        };
    }

    _playSfx(kind) {
        const eng = this._soundEngine;
        if (eng) {
            try {
                if (kind === 'pat' && typeof eng.playPat === 'function')
                    return eng.playPat();
                if (kind === 'coin' && typeof eng.playCoin === 'function')
                    return eng.playCoin();
                if (kind === 'levelup' && typeof eng.playLevelUp === 'function')
                    return eng.playLevelUp();
                if (kind === 'click' && typeof eng.playClick === 'function')
                    return eng.playClick();
                if (typeof eng.playSfx === 'function')
                    return eng.playSfx(kind);
                if (typeof eng.play === 'function')
                    return eng.play(kind);
            } catch {
                return false;
            }
        }
        return false;
    }

    _applyAudioConfig(patch) {
        this._audioState = { ...this._audioState, ...patch };
        if (this._soundEngine) {
            try {
                if (typeof this._soundEngine.setConfig === 'function') {
                    this._soundEngine.setConfig({
                        sfxEnabled: this._audioState.sfxEnabled,
                        ttsEnabled: this._audioState.ttsEnabled,
                        volume: this._audioState.volume,
                        ambientVolume: this._audioState.ambientVolume,
                    });
                } else {
                    if (patch.ambientVolume !== undefined && typeof this._soundEngine.setAmbientVolume === 'function') {
                        this._soundEngine.setAmbientVolume(patch.ambientVolume);
                    }
                }
            } catch {
                // Ignore audio config errors
            }
        }
        if (typeof this._api?.saveUiState === 'function') {
            void this._api.saveUiState({
                sfxEnabled: this._audioState.sfxEnabled,
                ttsEnabled: this._audioState.ttsEnabled,
                soundVolume: this._audioState.volume,
                ambientVolume: this._audioState.ambientVolume,
            }).catch(() => {});
        }
    }

    _toggleAmbientTrack(trackId) {
        const isSame = this._audioState.ambientTrack === trackId;
        if (isSame) {
            try {
                this._soundEngine?.stopAmbient?.();
            } catch {
                // Ignore
            }
            this._audioState.ambientTrack = null;
        } else {
            let started = true;
            if (this._soundEngine) {
                try {
                    if (typeof this._soundEngine.startAmbient === 'function') {
                        started = this._soundEngine.startAmbient(trackId) !== false;
                    } else if (typeof this._soundEngine.playAmbient === 'function') {
                        started = this._soundEngine.playAmbient(trackId) !== false;
                    }
                } catch {
                    started = false;
                }
            }
            this._audioState.ambientTrack = started ? trackId : null;
        }
        this._renderBody();
    }

    _buildShell() {
        const topbar = el('div', 'ai-pet-studio-topbar');
        this._subTabsEl = el('div', 'ai-pet-studio-subtabs');
        this._coinsPillEl = el('div', 'ai-pet-studio-coins-pill', '🪙 0');
        topbar.append(this._subTabsEl, this._coinsPillEl);

        this._toastEl = el('div', 'ai-pet-studio-toast is-hidden');
        this._bodyEl = el('div', 'ai-pet-studio-body');

        this.element.append(topbar, this._toastEl, this._bodyEl);
    }

    _syncTheme() {
        const meta = PROVIDER_META[normalizePetId(this._petId)];
        if (meta?.accent) {
            this.element.style.setProperty('--studio-pet-accent', meta.accent);
        }
    }

    _showToast(message, { warn = false, autoHideMs = 2600 } = {}) {
        if (this._destroyed)
            return;
        this._toastEl.textContent = String(message || '');
        this._toastEl.classList.remove('is-hidden');
        this._toastEl.classList.toggle('is-warn', Boolean(warn));
        if (autoHideMs > 0) {
            const stamp = message;
            this._setTimer(() => {
                if (this._toastEl.textContent === stamp) {
                    this._toastEl.textContent = '';
                    this._toastEl.classList.add('is-hidden');
                    this._toastEl.classList.remove('is-warn');
                }
            }, autoHideMs);
        }
    }

    _spawnCelebrationSparkles(cardEl) {
        if (!cardEl)
            return;
        const layer = el('div', 'ai-pet-studio-sparkle-layer');
        const icons = ['✨', '🪙', '🎉', '⭐', '💫', '🌸'];
        for (let i = 0; i < 10; i += 1) {
            const sp = el('span', 'ai-pet-studio-sparkle', icons[i % icons.length]);
            sp.style.left = `${14 + Math.random() * 72}%`;
            sp.style.top = `${40 + Math.random() * 40}%`;
            sp.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 90)}px`);
            sp.style.setProperty('--dy', `${-Math.round(35 + Math.random() * 55)}px`);
            layer.appendChild(sp);
        }
        cardEl.appendChild(layer);
        this._setTimer(() => layer.remove(), 950);
    }

    _ingestStatePayload(payload) {
        if (!payload || typeof payload !== 'object')
            return;

        const state = payload.state && typeof payload.state === 'object' ? payload.state : payload;

        if (Array.isArray(state.checkInRewards) && state.checkInRewards.length >= 7) {
            this._checkInRewards = state.checkInRewards.slice(0, 7).map(n => Number(n) || 15);
        }
        if (state.checkIn && typeof state.checkIn === 'object') {
            this._checkIn = {
                lastDate: state.checkIn.lastDate ?? null,
                streak: Math.max(0, Math.floor(Number(state.checkIn.streak) || 0)),
                totalDays: Math.max(0, Math.floor(Number(state.checkIn.totalDays) || 0)),
            };
        }
        if (typeof state.todayCheckedIn === 'boolean') {
            this._todayCheckedIn = state.todayCheckedIn;
        }
        if (Number.isFinite(Number(state.nextCheckInReward))) {
            this._nextCheckInReward = Number(state.nextCheckInReward);
        }

        if (Array.isArray(state.accessories) && state.accessories.length > 0) {
            this._accessories = state.accessories;
        }
        if (Array.isArray(state.ownedAccessories)) {
            this._ownedAccessories = new Set(state.ownedAccessories);
        }
        if (state.equippedByPet && typeof state.equippedByPet === 'object') {
            this._equippedByPet = { ...state.equippedByPet };
        }

        if (Array.isArray(state.achievements) && state.achievements.length > 0) {
            this._achievements = state.achievements;
        }
        if (state.unlocked && typeof state.unlocked === 'object') {
            this._unlocked = { ...state.unlocked };
        }

        const possibleCoins = payload.coins
            ?? payload.rpgState?.coins
            ?? payload.rpg?.coins
            ?? state.coins
            ?? state.rpgState?.coins
            ?? state.rpg?.coins;
        if (Number.isFinite(Number(possibleCoins))) {
            this._coins = Math.max(0, Math.floor(Number(possibleCoins)));
        }
    }

    _renderAll() {
        this._renderTopBar();
        this._renderBody();
    }

    _renderTopBar() {
        this._subTabsEl.replaceChildren();
        for (const tab of SUB_TABS) {
            const btn = el(
                'button',
                `ai-pet-studio-subtab${tab.id === this._activeTab ? ' is-active' : ''}`,
                `${tab.icon} ${this._L(tab.zh, tab.en)}`,
            );
            btn.type = 'button';
            btn.dataset.subTab = tab.id;
            btn.addEventListener('click', () => {
                if (this._activeTab !== tab.id) {
                    this._activeTab = tab.id;
                    this._playSfx('click');
                    this._renderAll();
                }
            });
            this._subTabsEl.appendChild(btn);
        }
        this._coinsPillEl.textContent = `🪙 ${this._coins}`;
    }

    _renderBody() {
        this._bodyEl.replaceChildren();
        if (this._activeTab === 'wardrobe') {
            this._renderWardrobeTab();
        } else if (this._activeTab === 'achievements') {
            this._renderAchievementsTab();
        } else {
            this._renderSoundTab();
        }
    }

    _renderWardrobeTab() {
        // 1. Daily Check-In Card
        const checkInCard = el('section', 'ai-pet-studio-card');
        const ciHead = el('div', 'ai-pet-studio-card-head');
        ciHead.append(
            el('div', 'ai-pet-studio-card-title', this._L('📅 每日签到领金币', '📅 Daily Check-In')),
            el('div', 'ai-pet-studio-card-sub', this._L(
                `已连续签到 ${this._checkIn.streak} 天`,
                `${this._checkIn.streak}-day streak`,
            )),
        );

        const streakRow = el('div', 'ai-pet-studio-streak-row');
        const activeDayIndex = this._todayCheckedIn
            ? Math.min(6, Math.max(0, (this._checkIn.streak || 1) - 1))
            : Math.min(6, Math.max(0, this._checkIn.streak || 0));

        for (let i = 0; i < 7; i += 1) {
            const reward = this._checkInRewards[i] ?? DAILY_CHECKIN_REWARDS[i] ?? 15;
            const isDone = this._todayCheckedIn
                ? i <= activeDayIndex
                : i < activeDayIndex;
            const isToday = !this._todayCheckedIn && i === activeDayIndex;

            const pill = el(
                'div',
                `ai-pet-studio-day-pill${isDone ? ' is-done' : ''}${isToday ? ' is-today' : ''}`,
            );
            pill.append(
                el('span', 'ai-pet-studio-day-num', `Day ${i + 1}`),
                el('span', 'ai-pet-studio-day-reward', isDone ? '✓' : `+${reward}`),
            );
            streakRow.appendChild(pill);
        }

        const todayReward = this._todayCheckedIn
            ? (this._checkInRewards[activeDayIndex] ?? this._nextCheckInReward)
            : (this._checkInRewards[activeDayIndex] ?? this._nextCheckInReward ?? 15);

        const ciFooter = el('div', 'ai-pet-studio-checkin-row');
        const rewardHint = el('span', 'ai-pet-studio-card-sub', this._todayCheckedIn
            ? this._L(`明天继续签到可得 +${this._nextCheckInReward} 🪙`, `Tomorrow's reward: +${this._nextCheckInReward} 🪙`)
            : this._L(`今日签到奖励：+${todayReward} 🪙`, `Today's reward: +${todayReward} 🪙`));

        const checkInBtn = el(
            'button',
            `ai-pet-studio-checkin-btn${this._todayCheckedIn ? ' is-done' : ''}`,
            this._todayCheckedIn
                ? this._L('今日已签 ✓', 'Checked In ✓')
                : this._L('✨ 立即签到', '✨ Check In'),
        );
        checkInBtn.type = 'button';
        checkInBtn.disabled = this._todayCheckedIn;
        checkInBtn.addEventListener('click', () => {
            void this._handleDailyCheckIn(checkInCard);
        });

        ciFooter.append(rewardHint, checkInBtn);
        checkInCard.append(ciHead, streakRow, ciFooter);
        this._bodyEl.appendChild(checkInCard);

        // 2. Accessory Wardrobe Grid
        const accCard = el('section', 'ai-pet-studio-card');
        const petAvatar = PET_AVATARS[this._petId] || '✨';
        const equippedId = this._equippedByPet[this._petId] ?? null;

        const accHead = el('div', 'ai-pet-studio-card-head');
        accHead.append(
            el('div', 'ai-pet-studio-card-title', this._L(
                `👒 配饰衣橱 · ${petAvatar} ${petDisplayName(this._petId, this._locale)}`,
                `👒 Wardrobe · ${petAvatar} ${petDisplayName(this._petId, this._locale)}`,
            )),
        );

        const unequipBtn = el('button', 'ai-pet-studio-small-btn', this._L('卸下配饰', 'Unequip'));
        unequipBtn.type = 'button';
        unequipBtn.disabled = !equippedId;
        unequipBtn.style.opacity = equippedId ? '1' : '0.45';
        unequipBtn.addEventListener('click', () => {
            void this._handleEquipAccessory(null);
        });
        accHead.appendChild(unequipBtn);

        const accGrid = el('div', 'ai-pet-studio-acc-grid');
        for (const acc of this._accessories) {
            const owned = this._ownedAccessories.has(acc.id) || Number(acc.cost) === 0;
            const equipped = equippedId === acc.id;

            const cardBtn = el('button', `ai-pet-studio-acc-card${equipped ? ' is-equipped' : ''}`);
            cardBtn.type = 'button';
            cardBtn.dataset.accessoryId = acc.id;
            cardBtn.title = this._L(acc.descZh || acc.zh, acc.descEn || acc.en);

            const iconBox = el('span', 'ai-pet-studio-acc-icon', acc.icon || '🎀');
            const infoBox = el('div', 'ai-pet-studio-acc-info');
            infoBox.appendChild(el('span', 'ai-pet-studio-acc-name', this._L(acc.zh || acc.name, acc.en || acc.name)));

            let badgeClass = 'is-price';
            let badgeText = `🪙 ${acc.cost}`;
            if (equipped) {
                badgeClass = 'is-equipped';
                badgeText = this._L('✨ 已佩戴', '✨ Equipped');
            } else if (owned) {
                badgeClass = 'is-owned';
                badgeText = this._L('已拥有 · 点击佩戴', 'Owned · Equip');
            }
            infoBox.appendChild(el('span', `ai-pet-studio-acc-badge ${badgeClass}`, badgeText));

            cardBtn.append(iconBox, infoBox);
            cardBtn.addEventListener('click', () => {
                if (equipped) {
                    void this._handleEquipAccessory(null);
                } else if (owned) {
                    void this._handleEquipAccessory(acc.id);
                } else {
                    void this._handleBuyAccessory(acc);
                }
            });
            accGrid.appendChild(cardBtn);
        }

        accCard.append(accHead, accGrid);
        this._bodyEl.appendChild(accCard);

        // 3. Live Weather & Hourly Chime / Stretch Nudge Card
        const weatherCard = el('section', 'ai-pet-studio-card');
        const wHead = el('div', 'ai-pet-studio-card-head');
        wHead.append(
            el('div', 'ai-pet-studio-card-title', this._L('🌤️ 实时天气与贴心提醒', '🌤️ Weather & Wellness')),
        );

        const wInputRow = el('div', 'ai-pet-studio-weather-row');
        const cityInput = el('input', 'ai-pet-studio-input');
        cityInput.type = 'text';
        cityInput.value = this._weatherCity;
        cityInput.placeholder = this._L('输入城市（留空自动定位）', 'City (leave blank for auto)');
        cityInput.addEventListener('input', () => {
            this._weatherCity = cityInput.value;
            safeStorageSet(STORAGE_WEATHER_CITY, this._weatherCity);
        });
        cityInput.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') {
                ev.preventDefault();
                void this._handleFetchWeather();
            }
        });

        const refreshWeatherBtn = el(
            'button',
            'ai-pet-studio-small-btn',
            this._weatherLoading
                ? this._L('查询中…', 'Loading…')
                : this._L('🔄 刷新天气', '🔄 Refresh'),
        );
        refreshWeatherBtn.type = 'button';
        refreshWeatherBtn.disabled = this._weatherLoading;
        refreshWeatherBtn.addEventListener('click', () => {
            void this._handleFetchWeather();
        });
        wInputRow.append(cityInput, refreshWeatherBtn);

        const wDisplay = el('div', 'ai-pet-studio-weather-display');
        if (this._weather && this._weather.ok !== false) {
            const tempVal = this._weather.tempC ?? this._weather.temp ?? this._weather.temperature;
            const iconText = this._weather.icon || this._weather.emoji || '🌤️';
            const locText = this._weather.location || this._weather.city || this._L('本地', 'Local');
            const descText = this._weather.desc || this._weather.description || this._weather.condition || '';
            const humText = Number.isFinite(Number(this._weather.humidity))
                ? ` · ${this._L('湿度', 'Humidity')} ${this._weather.humidity}%`
                : '';

            wDisplay.append(
                el('span', 'ai-pet-studio-weather-icon', iconText),
                el('span', 'ai-pet-studio-weather-temp', Number.isFinite(Number(tempVal)) ? `${tempVal}°C` : '--°C'),
            );
            const metaCol = el('div', 'ai-pet-studio-weather-meta');
            metaCol.append(
                el('span', 'ai-pet-studio-acc-name', locText),
                el('span', 'ai-pet-studio-card-sub', `${descText}${humText}`),
            );
            wDisplay.appendChild(metaCol);
        } else {
            wDisplay.append(
                el('span', 'ai-pet-studio-weather-icon', '🌤️'),
                el('span', 'ai-pet-studio-card-sub', this._weatherError
                    ? this._L(`获取天气失败：${this._weatherError}`, `Weather unavailable: ${this._weatherError}`)
                    : this._L('点击「刷新天气」获取当前温度与天气状况', 'Click Refresh to check current local weather')),
            );
        }

        const toggleList = el('div', 'ai-pet-studio-toggle-list');
        toggleList.append(
            this._createToggleRow(
                this._L('🔔 整点报时', '🔔 Hourly Chime'),
                this._hourlyChime,
                (checked) => {
                    this._hourlyChime = checked;
                    safeStorageSet(STORAGE_HOURLY_CHIME, checked);
                    this._api?.saveUiState?.({ hourlyChimeEnabled: checked })?.catch?.(() => {});
                    this._onEffect(this._petId, 'wellness-toggle', {
                        hourlyChime: this._hourlyChime,
                        stretchNudge: this._stretchNudge,
                    });
                },
            ),
            this._createToggleRow(
                this._L('🧘 久坐拉伸提醒', '🧘 Stretch Nudge'),
                this._stretchNudge,
                (checked) => {
                    this._stretchNudge = checked;
                    safeStorageSet(STORAGE_STRETCH_NUDGE, checked);
                    this._api?.saveUiState?.({ stretchNudgeEnabled: checked })?.catch?.(() => {});
                    this._onEffect(this._petId, 'wellness-toggle', {
                        hourlyChime: this._hourlyChime,
                        stretchNudge: this._stretchNudge,
                    });
                },
            ),
        );

        weatherCard.append(wHead, wInputRow, wDisplay, toggleList);
        this._bodyEl.appendChild(weatherCard);
    }

    _renderAchievementsTab() {
        const total = this._achievements.length || 16;
        const unlockedCount = this._achievements.filter(a => Boolean(this._unlocked[a.id])).length;
        const pct = total > 0 ? Math.round((unlockedCount / total) * 100) : 0;

        // Progress header card
        const headerCard = el('section', 'ai-pet-studio-card');
        const headRow = el('div', 'ai-pet-studio-card-head');
        headRow.append(
            el('div', 'ai-pet-studio-card-title', this._L(
                `🏆 已解锁 ${unlockedCount} / ${total} 项成就`,
                `🏆 Unlocked ${unlockedCount} / ${total} Achievements`,
            )),
            el('div', 'ai-pet-studio-card-sub', `${pct}%`),
        );

        const track = el('div', 'ai-pet-studio-progress-track');
        const fill = el('div', 'ai-pet-studio-progress-fill');
        fill.style.width = `${pct}%`;
        track.appendChild(fill);

        headerCard.append(headRow, track);
        this._bodyEl.appendChild(headerCard);

        // Achievement cards list (unlocked first or catalog order — keep catalog order with crisp unlocked highlight)
        const list = el('div', 'ai-pet-studio-ach-list');
        for (const ach of this._achievements) {
            const unlockTs = this._unlocked[ach.id];
            const isUnlocked = Boolean(unlockTs);

            const card = el('div', `ai-pet-studio-ach-card ${isUnlocked ? 'is-unlocked' : 'is-locked'}`);
            card.dataset.achievementId = ach.id;

            const iconEl = el('span', 'ai-pet-studio-ach-icon', ach.icon || '🏆');
            const body = el('div', 'ai-pet-studio-ach-body');

            const titleRow = el('div', 'ai-pet-studio-ach-title-row');
            titleRow.append(
                el('span', 'ai-pet-studio-ach-name', this._L(ach.zh || ach.name, ach.en || ach.name)),
                el('span', 'ai-pet-studio-acc-badge is-price', `+${ach.rewardCoins ?? 0} 🪙`),
            );

            const desc = el('div', 'ai-pet-studio-ach-desc', this._L(ach.descZh || ach.description || '', ach.descEn || ach.description || ''));

            const meta = el('div', 'ai-pet-studio-ach-meta');
            if (isUnlocked) {
                const dateText = formatUnlockDate(unlockTs, this._locale);
                meta.appendChild(el('span', '', this._L(
                    `✓ 已解锁${dateText ? ` · ${dateText}` : ''}`,
                    `✓ Unlocked${dateText ? ` · ${dateText}` : ''}`,
                )));
            } else {
                meta.appendChild(el('span', '', this._L('🔒 尚未解锁', '🔒 Locked')));
            }

            body.append(titleRow, desc, meta);
            card.append(iconEl, body);
            list.appendChild(card);
        }

        this._bodyEl.appendChild(list);
    }

    _renderSoundTab() {
        // Sync latest state if engine is present
        if (this._soundEngine && typeof this._soundEngine.getState === 'function') {
            const engState = this._soundEngine.getState();
            this._audioState = {
                ...this._audioState,
                sfxEnabled: Boolean(engState.sfxEnabled),
                ttsEnabled: Boolean(engState.ttsEnabled),
                volume: clamp01(engState.volume, this._audioState.volume),
                ambientVolume: clamp01(engState.ambientVolume, this._audioState.ambientVolume),
                ambientTrack: engState.ambientPlaying ? (engState.ambientTrack ?? null) : null,
            };
        }

        // 1. Toggles, Volumes, and SFX Tests Card
        const ctrlCard = el('section', 'ai-pet-studio-card');
        ctrlCard.appendChild(el('div', 'ai-pet-studio-card-title', this._L('🔊 音效与语音控制', '🔊 Audio & Voice Controls')));

        const toggleList = el('div', 'ai-pet-studio-toggle-list');
        toggleList.append(
            this._createToggleRow(
                this._L('✨ 交互音效 (SFX)', '✨ Interactive SFX'),
                this._audioState.sfxEnabled,
                (checked) => {
                    this._applyAudioConfig({ sfxEnabled: checked });
                    if (checked)
                        this._playSfx('click');
                },
            ),
            this._createToggleRow(
                this._L('🗣️ 桌宠语音朗读 (TTS)', '🗣️ Pet Voice Read-Aloud (TTS)'),
                this._audioState.ttsEnabled,
                (checked) => {
                    this._applyAudioConfig({ ttsEnabled: checked });
                    if (checked && typeof this._soundEngine?.speak === 'function') {
                        this._soundEngine.speak(
                            this._L('语音朗读已开启，很高兴陪你一起写代码！', 'Voice read-aloud enabled! Happy coding!'),
                            { petId: this._petId, locale: this._locale },
                        );
                    }
                },
            ),
        );

        // Master Volume slider
        const masterRow = el('div', 'ai-pet-studio-slider-row');
        const masterValLabel = el('span', '', `${Math.round(this._audioState.volume * 100)}%`);
        const masterHead = el('div', 'ai-pet-studio-slider-head');
        masterHead.append(el('span', '', this._L('主音量', 'Master Volume')), masterValLabel);
        const masterSlider = el('input', 'ai-pet-studio-slider');
        masterSlider.type = 'range';
        masterSlider.min = '0';
        masterSlider.max = '100';
        masterSlider.value = String(Math.round(this._audioState.volume * 100));
        masterSlider.addEventListener('input', () => {
            const v = clamp01(Number(masterSlider.value) / 100, 0.55);
            masterValLabel.textContent = `${Math.round(v * 100)}%`;
            this._applyAudioConfig({ volume: v });
        });
        masterRow.append(masterHead, masterSlider);

        // Ambient Volume slider
        const ambRow = el('div', 'ai-pet-studio-slider-row');
        const ambValLabel = el('span', '', `${Math.round(this._audioState.ambientVolume * 100)}%`);
        const ambHead = el('div', 'ai-pet-studio-slider-head');
        ambHead.append(el('span', '', this._L('白噪音音量', 'Ambient Volume')), ambValLabel);
        const ambSlider = el('input', 'ai-pet-studio-slider');
        ambSlider.type = 'range';
        ambSlider.min = '0';
        ambSlider.max = '100';
        ambSlider.value = String(Math.round(this._audioState.ambientVolume * 100));
        ambSlider.addEventListener('input', () => {
            const v = clamp01(Number(ambSlider.value) / 100, 0.35);
            ambValLabel.textContent = `${Math.round(v * 100)}%`;
            this._applyAudioConfig({ ambientVolume: v });
        });
        ambRow.append(ambHead, ambSlider);

        // Quick SFX test buttons
        const sfxRow = el('div', 'ai-pet-studio-sfx-row');
        const sfxTests = [
            { id: 'pat', zh: '✋ 摸头音效', en: '✋ Pat SFX' },
            { id: 'coin', zh: '🪙 金币音效', en: '🪙 Coin SFX' },
            { id: 'levelup', zh: '⬆️ 升级音效', en: '⬆️ Level-Up SFX' },
        ];
        for (const item of sfxTests) {
            const btn = el('button', 'ai-pet-studio-small-btn', this._L(item.zh, item.en));
            btn.type = 'button';
            btn.dataset.sfxTest = item.id;
            btn.addEventListener('click', () => {
                if (!this._audioState.sfxEnabled) {
                    this._showToast(
                        this._L('请先开启「交互音效 (SFX)」哦', 'Enable Interactive SFX first'),
                        { warn: true },
                    );
                    return;
                }
                this._playSfx(item.id);
            });
            sfxRow.appendChild(btn);
        }

        ctrlCard.append(toggleList, masterRow, ambRow, sfxRow);
        this._bodyEl.appendChild(ctrlCard);

        // 2. 5 Local Focus Ambience Cards
        const ambCard = el('section', 'ai-pet-studio-card');
        const ambCardHead = el('div', 'ai-pet-studio-card-head');
        ambCardHead.append(
            el('div', 'ai-pet-studio-card-title', this._L('🎧 纯本地专注白噪音', '🎧 Local Focus Ambience')),
            el('div', 'ai-pet-studio-card-sub', this._audioState.ambientTrack
                ? this._L('播放中 · 再点停止', 'Playing · Click to stop')
                : this._L('零联网 Web Audio 实时合成', 'Offline Web Audio synth')),
        );

        const grid = el('div', 'ai-pet-studio-ambient-grid');
        for (const track of AMBIENT_SOUNDS) {
            const playing = this._audioState.ambientTrack === track.id;
            const cardBtn = el('button', `ai-pet-studio-ambient-card${playing ? ' is-playing' : ''}`);
            cardBtn.type = 'button';
            cardBtn.dataset.ambientId = track.id;

            const left = el('div', 'ai-pet-studio-ambient-left');
            left.appendChild(el('span', 'ai-pet-studio-ambient-icon', track.icon));
            const textWrap = el('div', 'ai-pet-studio-ambient-text');
            textWrap.append(
                el('span', 'ai-pet-studio-ambient-name', this._L(track.zh, track.en)),
                el('span', 'ai-pet-studio-ambient-sub', this._L(track.subZh, track.subEn)),
            );
            left.appendChild(textWrap);

            const wave = el('span', 'ai-pet-studio-wave');
            for (let b = 0; b < 4; b += 1) {
                wave.appendChild(el('span', 'ai-pet-studio-wave-bar'));
            }

            cardBtn.append(left, wave);
            cardBtn.addEventListener('click', () => {
                this._toggleAmbientTrack(track.id);
            });
            grid.appendChild(cardBtn);
        }

        ambCard.append(ambCardHead, grid);
        this._bodyEl.appendChild(ambCard);
    }

    _createToggleRow(labelText, checked, onChange) {
        const label = el('label', 'ai-pet-studio-toggle-row');
        const text = el('span', '', labelText);
        const input = el('input');
        input.type = 'checkbox';
        input.checked = Boolean(checked);
        input.addEventListener('change', () => {
            onChange(Boolean(input.checked));
        });
        label.append(text, input);
        return label;
    }

    async _handleDailyCheckIn(cardEl) {
        if (this._destroyed || this._todayCheckedIn)
            return;
        try {
            let res = null;
            if (typeof this._api?.dailyCheckIn === 'function') {
                res = await this._api.dailyCheckIn();
            } else {
                const nextStreak = (this._checkIn.streak || 0) + 1;
                const rewardCoins = this._checkInRewards[Math.min(nextStreak - 1, this._checkInRewards.length - 1)] ?? 15;
                res = {
                    ok: true,
                    alreadyCheckedIn: false,
                    streak: nextStreak,
                    rewardCoins,
                    bonusCoins: 0,
                    coins: this._coins + rewardCoins,
                    state: {
                        todayCheckedIn: true,
                        checkIn: { streak: nextStreak, totalDays: (this._checkIn.totalDays || 0) + 1 },
                    },
                };
            }

            if (this._destroyed)
                return;

            this._ingestStatePayload(res);

            if (res?.alreadyCheckedIn || res?.ok === false) {
                this._todayCheckedIn = true;
                this._renderAll();
                this._showToast(this._L('今天已经签到过啦 ✓', 'Already checked in today ✓'));
                return;
            }

            const reward = Number(res?.rewardCoins ?? res?.reward ?? 15);
            const bonus = Number(res?.bonusCoins ?? 0);
            const delta = reward + bonus;
            if (res?.coins === undefined && res?.rpgState?.coins === undefined && res?.rpg?.coins === undefined && res?.state?.coins === undefined && res?.state?.rpgState?.coins === undefined) {
                this._coins += delta;
            }
            this._todayCheckedIn = true;

            this._playSfx('coin');
            this._spawnCelebrationSparkles(cardEl);
            this._renderAll();

            this._showToast(this._L(
                `✨ 签到成功！获得 +${delta} 🪙（连续 ${this._checkIn.streak || 1} 天）`,
                `✨ Checked in! +${delta} 🪙 (${this._checkIn.streak || 1}-day streak)`,
            ));

            try {
                this._onCoinsChanged(this._coins, delta);
            } catch {
                // Ignore callback error
            }
            try {
                this._onEffect(this._petId, 'checkin', {
                    coins: delta,
                    streak: this._checkIn.streak,
                    newlyUnlocked: res?.newlyUnlocked || [],
                });
            } catch {
                // Ignore callback error
            }
        } catch (err) {
            this._showToast(
                this._L(`签到失败：${err?.message || String(err)}`, `Check-in failed: ${err?.message || String(err)}`),
                { warn: true },
            );
        }
    }

    async _handleBuyAccessory(acc) {
        if (this._destroyed || !acc)
            return;
        try {
            let res = null;
            if (typeof this._api?.buyAccessory === 'function') {
                res = await this._api.buyAccessory(acc.id);
            } else if (this._coins >= Number(acc.cost || 0)) {
                this._coins -= Number(acc.cost || 0);
                this._ownedAccessories.add(acc.id);
                res = { ok: true, cost: acc.cost, accessory: acc, coins: this._coins };
            } else {
                res = { ok: false, error: 'INSUFFICIENT_COINS', missing: Number(acc.cost || 0) - this._coins };
            }

            if (this._destroyed)
                return;

            this._ingestStatePayload(res);

            if (!res || res.ok === false) {
                if (res?.error === 'INSUFFICIENT_COINS') {
                    const missing = Number(res?.missing ?? Math.max(1, (acc.cost || 0) - this._coins));
                    this._showToast(
                        this._L(`金币不足，还差 ${missing} 🪙`, `Not enough coins (need ${missing} more 🪙)`),
                        { warn: true },
                    );
                } else {
                    this._showToast(
                        this._L(`购买失败：${res?.error || '未知错误'}`, `Purchase failed: ${res?.error || 'error'}`),
                        { warn: true },
                    );
                }
                return;
            }

            this._ownedAccessories.add(acc.id);
            const spent = Number(res.cost ?? acc.cost ?? 0);
            const bonus = Number(res.bonusCoins ?? 0);
            if (res.coins === undefined && res.rpgState?.coins === undefined && res.rpg?.coins === undefined && res.state?.coins === undefined && res.state?.rpgState?.coins === undefined) {
                this._coins = Math.max(0, this._coins - spent + bonus);
            }

            this._playSfx('coin');
            try {
                this._onCoinsChanged(this._coins, bonus - spent);
            } catch {
                // Ignore
            }

            // Immediately equip the newly purchased accessory onto the live pet
            await this._handleEquipAccessory(acc.id, { silentToast: true });

            this._showToast(this._L(
                `✨ 已购买并佩戴「${acc.zh || acc.name}」！`,
                `✨ Purchased & equipped ${acc.en || acc.name}!`,
            ));
        } catch (err) {
            this._showToast(
                this._L(`购买出错：${err?.message || String(err)}`, `Buy error: ${err?.message || String(err)}`),
                { warn: true },
            );
        }
    }

    async _handleEquipAccessory(accessoryId, { silentToast = false } = {}) {
        if (this._destroyed)
            return;
        const targetPet = this._petId;
        try {
            let res = null;
            if (typeof this._api?.equipAccessory === 'function') {
                res = await this._api.equipAccessory(targetPet, accessoryId);
            } else {
                res = { ok: true, petId: targetPet, accessoryId };
            }

            if (this._destroyed)
                return;

            this._ingestStatePayload(res);

            if (res && res.ok === false) {
                this._showToast(
                    this._L(`佩戴失败：${res.error || '未知错误'}`, `Equip failed: ${res.error || 'error'}`),
                    { warn: true },
                );
                return;
            }

            const finalAccId = res?.accessoryId !== undefined ? res.accessoryId : accessoryId;
            this._equippedByPet[targetPet] = finalAccId || null;

            this._playSfx(finalAccId ? 'levelup' : 'click');
            this._renderAll();

            if (!silentToast) {
                if (finalAccId) {
                    const acc = this._accessories.find(a => a.id === finalAccId);
                    this._showToast(this._L(
                        `👒 已为 ${petDisplayName(targetPet, this._locale)} 戴上「${acc?.zh || finalAccId}」`,
                        `👒 Equipped ${acc?.en || finalAccId} on ${petDisplayName(targetPet, this._locale)}`,
                    ));
                } else {
                    this._showToast(this._L('已卸下当前配饰', 'Accessory removed'));
                }
            }

            try {
                this._onAccessoryChanged(targetPet, finalAccId || null);
            } catch {
                // Ignore
            }
            try {
                this._onEffect(targetPet, 'equip', { accessoryId: finalAccId || null });
            } catch {
                // Ignore
            }
        } catch (err) {
            this._showToast(
                this._L(`切换配饰失败：${err?.message || String(err)}`, `Equip error: ${err?.message || String(err)}`),
                { warn: true },
            );
        }
    }

    async _handleFetchWeather() {
        if (this._destroyed || this._weatherLoading)
            return;
        if (typeof this._api?.getWeather !== 'function') {
            this._weatherError = this._L('天气接口未就绪', 'Weather API unavailable');
            this._renderBody();
            return;
        }

        this._weatherLoading = true;
        this._weatherError = '';
        this._renderBody();

        try {
            const res = await this._api.getWeather(this._weatherCity.trim());
            if (this._destroyed)
                return;
            if (res && res.ok !== false) {
                this._weather = res;
                this._weatherError = '';
            } else {
                this._weather = null;
                this._weatherError = res?.error || this._L('网络超时', 'Network timeout');
            }
        } catch (err) {
            if (!this._destroyed) {
                this._weather = null;
                this._weatherError = err?.message || String(err);
            }
        } finally {
            if (!this._destroyed) {
                this._weatherLoading = false;
                this._renderBody();
            }
        }
    }

    setPet(petId) {
        const next = normalizePetId(petId);
        if (next === this._petId)
            return;
        this._petId = next;
        this._syncTheme();
        this._renderAll();
    }

    setLocale(locale) {
        const next = resolveLocale(locale ?? 'auto');
        if (next === this._locale)
            return;
        this._locale = next;
        this._renderAll();
    }

    async refresh() {
        if (this._destroyed)
            return;
        try {
            const [achRes, rpgRes] = await Promise.all([
                typeof this._api?.getAchievements === 'function'
                    ? this._api.getAchievements().catch(() => null)
                    : null,
                typeof this._api?.getRpgState === 'function'
                    ? this._api.getRpgState().catch(() => null)
                    : null,
            ]);

            if (this._destroyed)
                return;

            if (rpgRes && typeof rpgRes === 'object') {
                const coins = rpgRes.coins ?? rpgRes.rpgState?.coins ?? rpgRes.state?.coins;
                if (Number.isFinite(Number(coins))) {
                    this._coins = Math.max(0, Math.floor(Number(coins)));
                }
            }
            if (achRes) {
                this._ingestStatePayload(achRes);
            }
            this._audioState = this._readSoundEngineState();
            this._renderAll();
        } catch (err) {
            console.error('[wardrobeView] refresh failed:', err);
        }
    }

    destroy() {
        this._destroyed = true;
        for (const id of this._timers)
            clearTimeout(id);
        this._timers.clear();
        this.element.replaceChildren();
    }
}
