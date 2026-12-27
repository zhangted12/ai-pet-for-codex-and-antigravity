/**
 * Pet Feature Drawer — 7-tab desktop companion hub hosting:
 * 1. Care & RPG (stats, quick actions, 6-snack shop, 6 work/study jobs)
 * 2. AI Chat (mounts injected chatViewFactory)
 * 3. Launcher (AI web portals, auto-detected Windows desktop apps, custom shortcuts)
 * 4. Pomodoro & Eye-Care Wellness (SVG countdown ring, background ticker, RPG rewards)
 * 5. Notes & Todo (interactive checklist with RPG rewards + debounced auto-save sticky note)
 * 6. Mini Games (mounts injected gamesViewFactory)
 * 7. Dev Tools & Quick Controls (live CPU/RAM monitor, clipboard history, timestamp/JSON/UUID/password tools)
 *
 * Pure browser ESM module with zero runtime dependencies.
 */

import { ALL_PROVIDER_IDS, PROVIDER_META } from '../shared/constants.js';
import { resolveLocale } from '../shared/i18n.js';

export const DRAWER_TABS = Object.freeze([
    Object.freeze({ id: 'care', icon: '💕', zh: '养成', en: 'Care', titleZh: '互动养成', titleEn: 'Care & RPG' }),
    Object.freeze({ id: 'chat', icon: '💬', zh: '聊天', en: 'Chat', titleZh: '对话聊天', titleEn: 'AI Chat' }),
    Object.freeze({ id: 'launcher', icon: '🚀', zh: '跳转', en: 'Apps', titleZh: '网页 & 桌面端', titleEn: 'Web & Desktop' }),
    Object.freeze({ id: 'pomodoro', icon: '🍅', zh: '专注', en: 'Focus', titleZh: '番茄专注 & 提醒', titleEn: 'Pomodoro & Care' }),
    Object.freeze({ id: 'notes', icon: '📝', zh: '便签', en: 'Notes', titleZh: '便签待办', titleEn: 'Notes & Todo' }),
    Object.freeze({ id: 'games', icon: '🎮', zh: '游戏', en: 'Games', titleZh: '摸鱼游戏厅', titleEn: 'Mini Games' }),
    Object.freeze({ id: 'studio', icon: '👒', zh: '衣橱', en: 'Studio', titleZh: '衣橱 · 成就 · 白噪音', titleEn: 'Wardrobe · Achievements · SFX' }),
    Object.freeze({ id: 'tools', icon: '🛠️', zh: '工具', en: 'Tools', titleZh: '效率工具 & 控制', titleEn: 'Dev Tools & More' }),
]);

export const FOOD_CATALOG = Object.freeze([
    Object.freeze({ id: 'matcha-cake', name: '抹茶蛋糕', nameEn: 'Matcha Cake', icon: '🍰', cost: 15, hunger: 25, mood: 15, energy: 0, affection: 0, exp: 0 }),
    Object.freeze({ id: 'iced-latte', name: '冰美式', nameEn: 'Iced Latte', icon: '☕', cost: 12, hunger: 10, mood: 0, energy: 30, affection: 0, exp: 0 }),
    Object.freeze({ id: 'dried-fish', name: '小鱼干', nameEn: 'Dried Fish', icon: '🐟', cost: 10, hunger: 20, mood: 0, energy: 0, affection: 6, exp: 0 }),
    Object.freeze({ id: 'gpu-snack', name: '显卡能量棒', nameEn: 'GPU Bar', icon: '⚡', cost: 25, hunger: 0, mood: 20, energy: 40, affection: 0, exp: 15 }),
    Object.freeze({ id: 'ramen', name: '深夜拉面', nameEn: 'Midnight Ramen', icon: '🍜', cost: 20, hunger: 45, mood: 12, energy: 0, affection: 0, exp: 0 }),
    Object.freeze({ id: 'boba-tea', name: '珍珠奶茶', nameEn: 'Boba Tea', icon: '🧋', cost: 16, hunger: 0, mood: 28, energy: 0, affection: 5, exp: 0 }),
]);

export const JOB_CATALOG = Object.freeze([
    Object.freeze({ id: 'code-review', name: '代码审查', nameEn: 'Code Review', icon: '🔍', durationSec: 60, rewardCoins: 22, rewardExp: 30, energyCost: 10 }),
    Object.freeze({ id: 'bug-bounty', name: '修 Bug 赏金', nameEn: 'Bug Bounty', icon: '🐛', durationSec: 120, rewardCoins: 45, rewardExp: 55, energyCost: 18 }),
    Object.freeze({ id: 'pixel-art', name: '画像素贴图', nameEn: 'Pixel Art', icon: '🎨', durationSec: 90, rewardCoins: 35, rewardExp: 40, energyCost: 12 }),
    Object.freeze({ id: 'study-algo', name: '算法进修', nameEn: 'Study Algos', icon: '📘', durationSec: 90, rewardCoins: 15, rewardExp: 75, energyCost: 15 }),
    Object.freeze({ id: 'train-model', name: '炼丹调参', nameEn: 'Train Model', icon: '🔥', durationSec: 180, rewardCoins: 70, rewardExp: 90, energyCost: 25 }),
    Object.freeze({ id: 'quick-nap', name: '充电打盹', nameEn: 'Power Nap', icon: '💤', durationSec: 45, rewardCoins: 5, rewardExp: 15, energyCost: -45 }),
]);

const POMODORO_PRESETS = Object.freeze([
    Object.freeze({ id: 'classic', focusMin: 25, breakMin: 5, zh: '25/5 经典', en: '25/5 Classic' }),
    Object.freeze({ id: 'deep', focusMin: 50, breakMin: 10, zh: '50/10 深度', en: '50/10 Deep' }),
    Object.freeze({ id: 'quick', focusMin: 15, breakMin: 3, zh: '15/3 快速', en: '15/3 Quick' }),
    Object.freeze({ id: 'test', focusMin: 1, breakMin: 1, zh: '1/1 测试', en: '1/1 Test' }),
]);

const HEALTH_INTERVALS = Object.freeze([30, 45, 60]);

const DEFAULT_WEB_FALLBACK = Object.freeze([
    { id: 'web-chatgpt', name: 'ChatGPT / Codex', icon: '🤖', kind: 'web', target: 'https://chatgpt.com', url: 'https://chatgpt.com' },
    { id: 'web-gemini', name: 'Gemini', icon: '✨', kind: 'web', target: 'https://gemini.google.com', url: 'https://gemini.google.com' },
    { id: 'web-claude', name: 'Claude', icon: '🦊', kind: 'web', target: 'https://claude.ai', url: 'https://claude.ai' },
    { id: 'web-github', name: 'GitHub', icon: '🐙', kind: 'web', target: 'https://github.com', url: 'https://github.com' },
    { id: 'web-deepseek', name: 'DeepSeek', icon: '🐋', kind: 'web', target: 'https://chat.deepseek.com', url: 'https://chat.deepseek.com' },
    { id: 'web-perplexity', name: 'Perplexity', icon: '🧭', kind: 'web', target: 'https://www.perplexity.ai', url: 'https://www.perplexity.ai' },
]);

const PET_AVATARS = Object.freeze({
    codex: '🐉',
    antigravity: '🐱',
    claude: '🦊',
    cursor: '🦉',
    copilot: '🐕',
});

const TAB_ID_SET = new Set(DRAWER_TABS.map(tab => tab.id));
const STYLE_ELEMENT_ID = 'ai-pet-drawer-fallback-styles';
const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_RADIUS = 62;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function isEnglish(locale) {
    return resolveLocale(locale) === 'en-US';
}

function pick(zh, en, locale) {
    return isEnglish(locale) ? en : zh;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined && text !== null)
        node.textContent = String(text);
    return node;
}

function petDisplayName(petId, locale) {
    const meta = PROVIDER_META[petId];
    if (!meta)
        return String(petId || 'Pet');
    return isEnglish(locale) ? (meta.petNameEn || meta.label) : (meta.petName || meta.label);
}

function formatMmSs(totalSec) {
    const safe = Math.max(0, Math.floor(Number(totalSec) || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationShort(sec, locale) {
    const safe = Math.max(0, Math.round(Number(sec) || 0));
    if (safe < 60)
        return isEnglish(locale) ? `${safe}s` : `${safe}秒`;
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    if (rem === 0)
        return isEnglish(locale) ? `${mins}m` : `${mins}分钟`;
    return isEnglish(locale) ? `${mins}m ${rem}s` : `${mins}分${rem}秒`;
}

function formatUptime(sec, locale) {
    const safe = Math.max(0, Math.floor(Number(sec) || 0));
    const days = Math.floor(safe / 86400);
    const hours = Math.floor((safe % 86400) / 3600);
    const mins = Math.floor((safe % 3600) / 60);
    if (isEnglish(locale)) {
        const parts = [];
        if (days) parts.push(`${days}d`);
        if (hours || days) parts.push(`${hours}h`);
        parts.push(`${mins}m`);
        return parts.join(' ');
    }
    const parts = [];
    if (days) parts.push(`${days}天`);
    if (hours || days) parts.push(`${hours}小时`);
    parts.push(`${mins}分钟`);
    return parts.join(' ');
}

function generateUuidV4() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < 16; i += 1)
            bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function generateStrongPassword(length = 16) {
    const len = clamp(Math.floor(Number(length) || 16), 8, 64);
    const groups = [
        'ABCDEFGHJKLMNPQRSTUVWXYZ',
        'abcdefghijkmnopqrstuvwxyz',
        '23456789',
        '!@#$%^&*-_+=?',
    ];
    const all = groups.join('');
    const randIndex = max => {
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            const arr = new Uint32Array(1);
            crypto.getRandomValues(arr);
            return arr[0] % max;
        }
        return Math.floor(Math.random() * max);
    };
    const chars = groups.map(g => g[randIndex(g.length)]);
    while (chars.length < len)
        chars.push(all[randIndex(all.length)]);
    for (let i = chars.length - 1; i > 0; i -= 1) {
        const j = randIndex(i + 1);
        const tmp = chars[i];
        chars[i] = chars[j];
        chars[j] = tmp;
    }
    return chars.join('');
}

async function copyTextFallback(api, text) {
    if (!text)
        return false;
    if (typeof api?.copyToClipboard === 'function') {
        try {
            await api.copyToClipboard(text);
            return true;
        } catch {
            // Fall through to browser clipboard
        }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to textarea copy
        }
    }
    if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } catch {
            ok = false;
        }
        ta.remove();
        return ok;
    }
    return false;
}

function ensureDrawerFallbackStyles() {
    if (typeof document === 'undefined' || !document.head)
        return;
    if (document.getElementById(STYLE_ELEMENT_ID))
        return;

    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = `
.ai-pet-drawer {
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 38;
    width: 440px;
    max-width: calc(100vw - 24px);
    max-height: min(640px, calc(100vh - 32px));
    height: min(620px, calc(100vh - 32px));
    display: flex;
    flex-direction: column;
    pointer-events: auto;
    background: var(--ai-pet-card-bg, rgba(22, 20, 34, 0.95));
    color: #f6f5f4;
    border: 1px solid var(--ai-pet-card-border, rgba(195, 185, 245, 0.3));
    border-radius: 16px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
    backdrop-filter: blur(20px);
    overflow: hidden;
    animation: ai-pet-drawer-in 170ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ai-pet-drawer.is-hidden {
    display: none;
}
.ai-pet-drawer input,
.ai-pet-drawer textarea,
.ai-pet-drawer pre,
.ai-pet-drawer code,
.ai-pet-drawer .ai-pet-drawer-selectable {
    user-select: text;
    -webkit-user-select: text;
}
@keyframes ai-pet-drawer-in {
    from { opacity: 0; transform: translateY(10px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
}
.ai-pet-drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.03);
    flex-shrink: 0;
}
.ai-pet-drawer-header-left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
}
.ai-pet-drawer-title {
    font-size: 13.5px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.ai-pet-drawer-pet-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    font-family: inherit;
    color: #ffffff;
    background: color-mix(in srgb, var(--drawer-pet-accent, #c3b9f5) 22%, rgba(255, 255, 255, 0.06));
    border: 1px solid color-mix(in srgb, var(--drawer-pet-accent, #c3b9f5) 55%, transparent);
    cursor: pointer;
    white-space: nowrap;
}
.ai-pet-drawer-pet-pill:hover {
    background: color-mix(in srgb, var(--drawer-pet-accent, #c3b9f5) 34%, rgba(255, 255, 255, 0.08));
}
.ai-pet-drawer-header-right {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
}
.ai-pet-drawer-coins-pill {
    font-size: 11.5px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(255, 200, 87, 0.14);
    border: 1px solid rgba(255, 200, 87, 0.42);
    color: #ffe08a;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
.ai-pet-drawer-tabs {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 3px;
    padding: 6px 10px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(0, 0, 0, 0.18);
    flex-shrink: 0;
}
.ai-pet-drawer-tab {
    position: relative;
    appearance: none;
    border: 1px solid transparent;
    background: transparent;
    color: rgba(246, 245, 244, 0.72);
    border-radius: 9px;
    padding: 5px 2px;
    font-family: inherit;
    font-size: 10.5px;
    font-weight: 600;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.ai-pet-drawer-tab:hover {
    color: #ffffff;
    background: rgba(255, 255, 255, 0.08);
}
.ai-pet-drawer-tab.is-active {
    color: #ffffff;
    background: color-mix(in srgb, var(--drawer-pet-accent, var(--ai-pet-accent, #62a0ea)) 24%, rgba(255, 255, 255, 0.06));
    border-color: color-mix(in srgb, var(--drawer-pet-accent, var(--ai-pet-accent, #62a0ea)) 58%, transparent);
}
.ai-pet-drawer-tab-icon {
    font-size: 14px;
    line-height: 1;
}
.ai-pet-drawer-tab-dot {
    position: absolute;
    top: 3px;
    right: 6px;
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: #ff6b6b;
    box-shadow: 0 0 6px #ff6b6b;
    display: none;
}
.ai-pet-drawer-tab.has-indicator .ai-pet-drawer-tab-dot {
    display: block;
}
.ai-pet-drawer-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 11px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.24) transparent;
}
.ai-pet-drawer-body.is-host-mode {
    overflow: hidden;
    padding: 10px 12px;
}
.ai-pet-drawer-body::-webkit-scrollbar {
    width: 6px;
}
.ai-pet-drawer-body::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.24);
    border-radius: 99px;
}
.ai-pet-drawer-host-pane {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
}
.ai-pet-drawer-host-pane.is-hidden {
    display: none;
}
.ai-pet-drawer-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 11px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.035);
    border: 1px solid rgba(255, 255, 255, 0.09);
}
.ai-pet-drawer-section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.ai-pet-drawer-section-title {
    font-size: 12px;
    font-weight: 700;
    color: var(--drawer-pet-accent, var(--ai-pet-accent, #c3b9f5));
}
.ai-pet-drawer-toast {
    padding: 6px 10px;
    border-radius: 9px;
    font-size: 11.5px;
    background: color-mix(in srgb, var(--drawer-pet-accent, #62a0ea) 18%, rgba(255, 255, 255, 0.06));
    border: 1px solid color-mix(in srgb, var(--drawer-pet-accent, #62a0ea) 48%, transparent);
    color: #ffffff;
}
.ai-pet-drawer-toast.is-error {
    background: rgba(246, 97, 81, 0.16);
    border-color: rgba(246, 97, 81, 0.5);
    color: #ffbbb3;
}
.ai-pet-drawer-stats-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.ai-pet-drawer-pet-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 700;
    font-size: 13px;
}
.ai-pet-drawer-lv-badge {
    font-size: 11px;
    font-weight: 700;
    padding: 1px 7px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--drawer-pet-accent, #c3b9f5) 26%, transparent);
    border: 1px solid color-mix(in srgb, var(--drawer-pet-accent, #c3b9f5) 55%, transparent);
}
.ai-pet-drawer-bar-row {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
.ai-pet-drawer-bar-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    color: rgba(246, 245, 244, 0.84);
    font-variant-numeric: tabular-nums;
}
.ai-pet-drawer-bar-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
    overflow: hidden;
}
.ai-pet-drawer-bar-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--bar-color, var(--ai-pet-accent, #62a0ea));
    transition: width 220ms ease;
}
.ai-pet-drawer-stat-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 10px;
}
.ai-pet-drawer-action-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
}
.ai-pet-drawer-mini-btn {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: #f6f5f4;
    border-radius: 9px;
    padding: 6px 5px;
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: background-color 120ms ease, border-color 120ms ease, transform 100ms ease;
}
.ai-pet-drawer-mini-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.14);
    border-color: rgba(255, 255, 255, 0.3);
}
.ai-pet-drawer-mini-btn.is-active {
    background: color-mix(in srgb, var(--drawer-pet-accent, #62a0ea) 28%, rgba(255, 255, 255, 0.06));
    border-color: var(--drawer-pet-accent, #62a0ea);
    color: #ffffff;
}
.ai-pet-drawer-mini-btn:disabled {
    opacity: 0.45;
    cursor: default;
}
.ai-pet-drawer-grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
}
.ai-pet-drawer-grid-3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 7px;
}
.ai-pet-drawer-card {
    appearance: none;
    text-align: left;
    font-family: inherit;
    color: #f6f5f4;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 9px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.045);
    border: 1px solid rgba(255, 255, 255, 0.11);
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease, transform 110ms ease;
}
.ai-pet-drawer-card:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
    border-color: color-mix(in srgb, var(--drawer-pet-accent, #c3b9f5) 55%, rgba(255, 255, 255, 0.25));
    transform: translateY(-1px);
}
.ai-pet-drawer-card:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}
.ai-pet-drawer-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
}
.ai-pet-drawer-card-name {
    font-size: 12px;
    font-weight: 700;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.ai-pet-drawer-card-sub {
    font-size: 10.5px;
    color: rgba(246, 245, 244, 0.7);
    line-height: 1.35;
}
.ai-pet-drawer-price {
    font-size: 11px;
    font-weight: 700;
    color: #ffe08a;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}
.ai-pet-drawer-launcher-card {
    position: relative;
    align-items: center;
    text-align: center;
    padding: 9px 6px;
}
.ai-pet-drawer-launcher-icon {
    font-size: 18px;
    line-height: 1.1;
}
.ai-pet-drawer-status-dot {
    position: absolute;
    top: 6px;
    right: 6px;
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.24);
}
.ai-pet-drawer-status-dot.is-installed {
    background: #66e098;
    box-shadow: 0 0 6px rgba(102, 224, 152, 0.8);
}
.ai-pet-drawer-custom-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.09);
}
.ai-pet-drawer-custom-launch {
    flex: 1 1 auto;
    min-width: 0;
    appearance: none;
    border: none;
    background: transparent;
    color: #f6f5f4;
    text-align: left;
    font-family: inherit;
    display: flex;
    align-items: center;
    gap: 7px;
    cursor: pointer;
    padding: 0;
}
.ai-pet-drawer-custom-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
}
.ai-pet-drawer-custom-target {
    font-size: 10.5px;
    color: rgba(246, 245, 244, 0.56);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.ai-pet-drawer-pomo-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 4px 0;
}
.ai-pet-drawer-pomo-ring {
    position: relative;
    width: 152px;
    height: 152px;
    display: flex;
    align-items: center;
    justify-content: center;
}
.ai-pet-drawer-pomo-svg {
    width: 152px;
    height: 152px;
    transform: rotate(-90deg);
}
.ai-pet-drawer-pomo-track {
    fill: none;
    stroke: rgba(255, 255, 255, 0.12);
    stroke-width: 8;
}
.ai-pet-drawer-pomo-progress {
    fill: none;
    stroke: var(--pomo-color, #ff7b89);
    stroke-width: 8;
    stroke-linecap: round;
    transition: stroke-dashoffset 280ms linear, stroke 200ms ease;
    filter: drop-shadow(0 0 6px color-mix(in srgb, var(--pomo-color, #ff7b89) 55%, transparent));
}
.ai-pet-drawer-pomo-center {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
}
.ai-pet-drawer-pomo-time {
    font-size: 26px;
    font-weight: 800;
    letter-spacing: 0.03em;
    font-variant-numeric: tabular-nums;
}
.ai-pet-drawer-pomo-mode {
    font-size: 11px;
    font-weight: 700;
    padding: 1px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.1);
}
.ai-pet-drawer-todo-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
}
.ai-pet-drawer-todo-text {
    flex: 1 1 auto;
    font-size: 12px;
    word-break: break-word;
}
.ai-pet-drawer-todo-item.is-done .ai-pet-drawer-todo-text {
    text-decoration: line-through;
    color: rgba(246, 245, 244, 0.45);
}
.ai-pet-drawer-textarea {
    width: 100%;
    min-height: 110px;
    resize: vertical;
    background: rgba(10, 11, 18, 0.72);
    color: #f6f5f4;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 9px;
    padding: 8px 10px;
    font-family: inherit;
    font-size: 12px;
    line-height: 1.5;
    outline: none;
}
.ai-pet-drawer-textarea:focus {
    border-color: var(--drawer-pet-accent, var(--ai-pet-accent, #62a0ea));
}
.ai-pet-drawer-clip-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-height: 135px;
    overflow-y: auto;
}
.ai-pet-drawer-clip-item {
    appearance: none;
    width: 100%;
    text-align: left;
    font-family: inherit;
    color: #ecebf0;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 8px;
    padding: 6px 8px;
    font-size: 11.5px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
.ai-pet-drawer-clip-item:hover {
    background: rgba(255, 255, 255, 0.1);
    border-color: var(--drawer-pet-accent, #62a0ea);
}
.ai-pet-drawer-clip-text {
    flex: 1 1 auto;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.ai-pet-drawer-muted {
    font-size: 11px;
    color: rgba(246, 245, 244, 0.62);
}
.ai-pet-drawer-form-row {
    display: flex;
    gap: 6px;
    align-items: center;
}
.ai-pet-drawer-mono {
    font-family: "Cascadia Code", Consolas, "Courier New", monospace;
    font-size: 11.5px;
}
`;
    document.head.insertBefore(style, document.head.firstChild);
}

export class PetFeatureDrawer {
    constructor({
        api = {},
        onClose = () => {},
        onPetEffect = () => {},
        onReward = () => {},
        onOpenSettings = () => {},
        onOpenQuota = () => {},
        onQuickAction = () => {},
        chatViewFactory = null,
        gamesViewFactory = null,
        studioViewFactory = null,
        locale = 'zh-CN',
    } = {}) {
        this._api = api ?? {};
        this._onClose = typeof onClose === 'function' ? onClose : () => {};
        this._onPetEffect = typeof onPetEffect === 'function' ? onPetEffect : () => {};
        this._onReward = typeof onReward === 'function' ? onReward : () => {};
        this._onOpenSettings = typeof onOpenSettings === 'function' ? onOpenSettings : () => {};
        this._onOpenQuota = typeof onOpenQuota === 'function' ? onOpenQuota : () => {};
        this._onQuickAction = typeof onQuickAction === 'function' ? onQuickAction : () => {};
        this._chatViewFactory = typeof chatViewFactory === 'function' ? chatViewFactory : null;
        this._gamesViewFactory = typeof gamesViewFactory === 'function' ? gamesViewFactory : null;
        this._studioViewFactory = typeof studioViewFactory === 'function' ? studioViewFactory : null;

        this._locale = resolveLocale(locale);
        this._open = false;
        this._activeTab = 'care';
        this._petIds = [...ALL_PROVIDER_IDS];
        this._petId = 'codex';
        this._quotaProviders = [];

        // RPG state
        this._rpgState = { coins: 100, pets: {} };
        this._dancingPets = new Set();
        this._nappingPets = new Set();
        this._careToast = null;
        this._careJobTimer = null;

        // Launcher state
        this._launchers = { web: [...DEFAULT_WEB_FALLBACK], desktop: [], custom: [] };
        this._launcherQuery = '';
        this._launcherFormOpen = false;
        this._launcherToast = null;

        // Pomodoro & Health Reminder state (ticks in background even when closed)
        this._pomoPreset = POMODORO_PRESETS[0];
        this._pomoMode = 'idle'; // 'idle' | 'focus' | 'break'
        this._pomoRunning = false;
        this._pomoRemainingSec = this._pomoPreset.focusMin * 60;
        this._pomoTotalSec = this._pomoPreset.focusMin * 60;
        this._pomoSessions = 0;
        this._pomoTimer = null;

        this._healthEnabled = false;
        this._healthIntervalMin = 45;
        this._healthTimer = null;
        this._healthNextAt = null;

        // Notes & Todo state
        this._notesText = '';
        this._todos = [];
        this._noteSaveTimer = null;
        this._noteStatus = '';

        // Tools state
        this._systemStats = null;
        this._systemTimer = null;
        this._clipboardHistory = [];
        this._toolsSubTab = 'timestamp';
        this._jsonDraft = '';
        this._jsonError = '';
        this._generatedUuid = generateUuidV4();
        this._generatedPassword = generateStrongPassword(16);
        this._passwordLength = 16;
        this._toolsToast = null;

        // Mounted subviews (kept alive across tab switches)
        this._chatView = null;
        this._chatMounted = false;
        this._gamesView = null;
        this._gamesMounted = false;
        this._studioView = null;
        this._studioMounted = false;

        this._tabButtons = new Map();
        this._destroyed = false;

        ensureDrawerFallbackStyles();
        this.element = this._buildShell();
        this._syncChrome();

        this._handleKeyDown = event => {
            if (this._open && event.key === 'Escape') {
                event.preventDefault();
                this.close();
            }
        };
        if (typeof window !== 'undefined') {
            window.addEventListener('keydown', this._handleKeyDown);
        }
    }

    get isOpen() {
        return this._open;
    }

    get activeTab() {
        return this._activeTab;
    }

    _L(zh, en) {
        return pick(zh, en, this._locale);
    }

    _buildShell() {
        const root = el('div', 'ai-pet-drawer is-hidden');
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'false');

        // Header
        const header = el('div', 'ai-pet-drawer-header');
        const left = el('div', 'ai-pet-drawer-header-left');
        this._titleEl = el('span', 'ai-pet-drawer-title');

        this._petPillBtn = el('button', 'ai-pet-drawer-pet-pill');
        this._petPillBtn.type = 'button';
        this._petPillBtn.addEventListener('click', () => this._cyclePet());

        left.append(this._titleEl, this._petPillBtn);

        const right = el('div', 'ai-pet-drawer-header-right');
        this._coinsBadgeEl = el('span', 'ai-pet-drawer-coins-pill', '🪙 0');

        this._closeBtn = el('button', 'ai-pet-panel-btn ai-pet-panel-close', '×');
        this._closeBtn.type = 'button';
        this._closeBtn.addEventListener('click', () => this.close());

        right.append(this._coinsBadgeEl, this._closeBtn);
        header.append(left, right);

        // 7-tab icon bar
        const tabsBar = el('div', 'ai-pet-drawer-tabs');
        tabsBar.setAttribute('role', 'tablist');

        for (const tab of DRAWER_TABS) {
            const btn = el('button', 'ai-pet-drawer-tab');
            btn.type = 'button';
            btn.dataset.tab = tab.id;
            btn.setAttribute('role', 'tab');

            const iconSpan = el('span', 'ai-pet-drawer-tab-icon', tab.icon);
            const labelSpan = el('span', 'ai-pet-drawer-tab-label');
            const dot = el('span', 'ai-pet-drawer-tab-dot');
            btn.append(iconSpan, labelSpan, dot);

            btn.addEventListener('click', () => this._switchTab(tab.id));
            this._tabButtons.set(tab.id, { btn, labelSpan, tab });
            tabsBar.appendChild(btn);
        }

        // Body
        const body = el('div', 'ai-pet-drawer-body');
        this._bodyEl = body;

        // Dynamic content wrapper + persistent host panes for Chat & Games
        this._contentPane = el('div', 'ai-pet-drawer-content-pane');
        this._contentPane.style.display = 'flex';
        this._contentPane.style.flexDirection = 'column';
        this._contentPane.style.gap = '10px';

        this._chatHostPane = el('div', 'ai-pet-drawer-host-pane is-hidden');
        this._gamesHostPane = el('div', 'ai-pet-drawer-host-pane is-hidden');
        this._studioHostPane = el('div', 'ai-pet-drawer-host-pane is-hidden');

        body.append(this._contentPane, this._chatHostPane, this._gamesHostPane, this._studioHostPane);
        root.append(header, tabsBar, body);

        return root;
    }

    _syncChrome() {
        const meta = PROVIDER_META[this._petId];
        const accent = meta?.accent || '#c3b9f5';
        this.element?.style.setProperty('--drawer-pet-accent', accent);

        const activeMeta = DRAWER_TABS.find(item => item.id === this._activeTab) ?? DRAWER_TABS[0];
        this._titleEl.textContent = `${activeMeta.icon} ${this._L(activeMeta.titleZh, activeMeta.titleEn)}`;

        const avatar = PET_AVATARS[this._petId] || '✨';
        const name = petDisplayName(this._petId, this._locale);
        const multi = this._petIds.length > 1;
        this._petPillBtn.textContent = multi ? `${avatar} ${name} ▾` : `${avatar} ${name}`;
        this._petPillBtn.title = multi
            ? this._L('点击切换桌宠', 'Click to switch pet')
            : name;

        const coins = Math.max(0, Math.floor(Number(this._rpgState?.coins) || 0));
        this._coinsBadgeEl.textContent = `🪙 ${coins}`;
        this._closeBtn.title = this._L('关闭 (Esc)', 'Close (Esc)');

        for (const [id, { btn, labelSpan, tab }] of this._tabButtons) {
            labelSpan.textContent = this._L(tab.zh, tab.en);
            const active = id === this._activeTab;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
            if (id === 'pomodoro') {
                btn.classList.toggle('has-indicator', this._pomoRunning);
            }
        }
    }

    _cyclePet() {
        if (!this._petIds.length)
            return;
        const idx = this._petIds.indexOf(this._petId);
        const nextId = this._petIds[(idx + 1) % this._petIds.length];
        this._petId = nextId;
        this._syncSubViewsPet();
        this._syncChrome();
        if (this._open && this._activeTab !== 'chat' && this._activeTab !== 'games') {
            this._renderActiveTab();
        }
    }

    _syncSubViewsPet() {
        this._chatView?.setPet?.(this._petId);
        this._chatView?.setPetId?.(this._petId);
        this._gamesView?.setPet?.(this._petId);
        this._gamesView?.setPetId?.(this._petId);
        this._studioView?.setPet?.(this._petId);
    }

    _syncSubViewsLocale() {
        this._chatView?.setLocale?.(this._locale);
        this._gamesView?.setLocale?.(this._locale);
        this._studioView?.setLocale?.(this._locale);
    }

    _ensureChatMounted() {
        if (this._chatMounted)
            return;
        this._chatMounted = true;
        this._chatHostPane.replaceChildren();
        if (this._chatViewFactory) {
            try {
                const view = this._chatViewFactory({
                    api: this._api,
                    petId: this._petId,
                    locale: this._locale,
                    onPetEffect: this._onPetEffect,
                    onReward: this._onReward,
                });
                this._chatView = view ?? null;
                const node = view?.element ?? (view instanceof HTMLElement ? view : null);
                if (node) {
                    this._chatHostPane.appendChild(node);
                    this._syncSubViewsPet();
                    this._syncSubViewsLocale();
                    return;
                }
            } catch (err) {
                console.error('[hubPanels] Failed to mount chatViewFactory:', err);
            }
        }
        const placeholder = el('div', 'ai-pet-drawer-section');
        placeholder.append(
            el('div', 'ai-pet-drawer-section-title', this._L('💬 AI 桌宠对话', '💬 AI Pet Chat')),
            el('div', 'ai-pet-drawer-muted', this._L('聊天模块未挂载或正在初始化…', 'Chat module is not mounted yet…')),
        );
        this._chatHostPane.appendChild(placeholder);
    }

    _ensureGamesMounted() {
        if (this._gamesMounted)
            return;
        this._gamesMounted = true;
        this._gamesHostPane.replaceChildren();
        if (this._gamesViewFactory) {
            try {
                const view = this._gamesViewFactory({
                    api: this._api,
                    petId: this._petId,
                    locale: this._locale,
                    onPetEffect: this._onPetEffect,
                    onReward: this._onReward,
                });
                this._gamesView = view ?? null;
                const node = view?.element ?? (view instanceof HTMLElement ? view : null);
                if (node) {
                    this._gamesHostPane.appendChild(node);
                    this._syncSubViewsPet();
                    this._syncSubViewsLocale();
                    return;
                }
            } catch (err) {
                console.error('[hubPanels] Failed to mount gamesViewFactory:', err);
            }
        }
        const placeholder = el('div', 'ai-pet-drawer-section');
        placeholder.append(
            el('div', 'ai-pet-drawer-section-title', this._L('🎮 摸鱼游戏厅', '🎮 Mini Games')),
            el('div', 'ai-pet-drawer-muted', this._L('小游戏模块未挂载或正在初始化…', 'Mini-games module is not mounted yet…')),
        );
        this._gamesHostPane.appendChild(placeholder);
    }

    _ensureStudioMounted() {
        if (this._studioMounted)
            return;
        this._studioMounted = true;
        this._studioHostPane.replaceChildren();
        if (this._studioViewFactory) {
            try {
                const view = this._studioViewFactory({
                    api: this._api,
                    petId: this._petId,
                    locale: this._locale,
                });
                this._studioView = view ?? null;
                const node = view?.element ?? (view instanceof HTMLElement ? view : null);
                if (node) {
                    this._studioHostPane.appendChild(node);
                    this._syncSubViewsPet();
                    this._syncSubViewsLocale();
                    return;
                }
            } catch (err) {
                console.error('[hubPanels] Failed to mount studioViewFactory:', err);
            }
        }
    }

    _normalizeTab(tab) {
        if (tab === 'actions')
            return 'tools';
        if (tab === 'wardrobe' || tab === 'achievements' || tab === 'sound')
            return 'studio';
        if (TAB_ID_SET.has(tab))
            return tab;
        return 'care';
    }

    open(tab = this._activeTab, petId = null) {
        if (petId) {
            this._petId = petId;
            if (!this._petIds.includes(petId))
                this._petIds.push(petId);
        }
        const nextTab = this._normalizeTab(tab);
        this._open = true;
        this.element.classList.remove('is-hidden');
        this._switchTab(nextTab, true);
    }

    close() {
        if (!this._open)
            return;
        this._open = false;
        this.element.classList.add('is-hidden');
        this._stopTabTimers();
        this._onClose();
    }

    setLocale(locale) {
        this._locale = resolveLocale(locale);
        this._syncSubViewsLocale();
        this._syncChrome();
        if (this._open && this._activeTab !== 'chat' && this._activeTab !== 'games') {
            this._renderActiveTab();
        }
    }

    setPetIds(ids) {
        if (!Array.isArray(ids) || !ids.length)
            return;
        this._petIds = [...ids];
        if (!this._petIds.includes(this._petId))
            this._petId = this._petIds[0];
        this._syncSubViewsPet();
        this._syncChrome();
        if (this._open && this._activeTab === 'care') {
            this._renderCareTab();
        }
    }

    updateContext({ quotaProviders, rpgState } = {}) {
        if (Array.isArray(quotaProviders)) {
            this._quotaProviders = quotaProviders;
            this._chatView?.updateContext?.({ quotaProviders, rpgState: this._rpgState });
        }
        if (rpgState && typeof rpgState === 'object') {
            this._applyRpgState(rpgState);
            this._chatView?.updateContext?.({ quotaProviders: this._quotaProviders, rpgState: this._rpgState });
            this._gamesView?.updateContext?.({ rpgState: this._rpgState });
            this._syncChrome();
            if (this._open && this._activeTab === 'care') {
                this._renderCareTab();
            }
        }
    }

    getPomodoroBadge() {
        const running = this._pomoRunning;
        const mode = this._pomoMode;
        const active = running || mode !== 'idle';
        const formatted = formatMmSs(this._pomoRemainingSec);
        const modeIcon = mode === 'break' ? '☕' : '🍅';
        return {
            active,
            running,
            mode,
            remainingSec: this._pomoRemainingSec,
            formatted,
            label: active ? `${modeIcon} ${formatted}` : '',
            sessionsCompleted: this._pomoSessions,
        };
    }

    _switchTab(tabId, forceRefresh = false) {
        const nextTab = this._normalizeTab(tabId);
        const changed = nextTab !== this._activeTab;
        this._activeTab = nextTab;
        this._stopTabTimers();
        this._syncChrome();

        const isHost = nextTab === 'chat' || nextTab === 'games' || nextTab === 'studio';
        this._bodyEl.classList.toggle('is-host-mode', isHost);
        this._contentPane.style.display = isHost ? 'none' : 'flex';
        this._chatHostPane.classList.toggle('is-hidden', nextTab !== 'chat');
        this._gamesHostPane.classList.toggle('is-hidden', nextTab !== 'games');
        this._studioHostPane.classList.toggle('is-hidden', nextTab !== 'studio');
        this._gamesView?.setActive?.(nextTab === 'games');

        if (nextTab === 'chat') {
            this._ensureChatMounted();
            this._syncSubViewsPet();
            this._chatView?.refresh?.();
            return;
        }
        if (nextTab === 'games') {
            this._ensureGamesMounted();
            this._syncSubViewsPet();
            this._gamesView?.refresh?.();
            return;
        }
        if (nextTab === 'studio') {
            this._ensureStudioMounted();
            this._syncSubViewsPet();
            this._studioView?.refresh?.();
            return;
        }

        if (changed || forceRefresh) {
            this._loadTabData(nextTab);
        }
        this._renderActiveTab();
        this._startTabTimers(nextTab);
    }

    _stopTabTimers() {
        if (this._careJobTimer !== null) {
            clearInterval(this._careJobTimer);
            this._careJobTimer = null;
        }
        if (this._systemTimer !== null) {
            clearInterval(this._systemTimer);
            this._systemTimer = null;
        }
    }

    _startTabTimers(tabId) {
        if (!this._open)
            return;
        if (tabId === 'care') {
            this._careJobTimer = setInterval(() => {
                if (this._open && this._activeTab === 'care' && this._getActivePetStats().activeJob) {
                    this._updateCareJobProgressDom();
                }
            }, 1000);
        } else if (tabId === 'tools') {
            this._systemTimer = setInterval(() => {
                if (this._open && this._activeTab === 'tools') {
                    void this._refreshSystemStats();
                }
            }, 2000);
        }
    }

    _loadTabData(tabId) {
        if (tabId === 'care') {
            void this._refreshRpgState();
        } else if (tabId === 'launcher') {
            void this._refreshLaunchers();
        } else if (tabId === 'notes') {
            void this._refreshNotes();
        } else if (tabId === 'tools') {
            void this._refreshSystemStats();
            void this._refreshClipboardHistory();
        }
    }

    _renderActiveTab() {
        if (this._activeTab === 'care')
            this._renderCareTab();
        else if (this._activeTab === 'launcher')
            this._renderLauncherTab();
        else if (this._activeTab === 'pomodoro')
            this._renderPomodoroTab();
        else if (this._activeTab === 'notes')
            this._renderNotesTab();
        else if (this._activeTab === 'tools')
            this._renderToolsTab();
    }

    // ==================== RPG State Helpers ====================

    _applyRpgState(raw) {
        const source = raw?.state && typeof raw.state === 'object' ? raw.state : raw;
        if (!source || typeof source !== 'object')
            return;
        const nextCoins = Number.isFinite(Number(source.coins)) ? Math.max(0, Math.floor(Number(source.coins))) : this._rpgState.coins;
        const nextPets = source.pets && typeof source.pets === 'object'
            ? { ...this._rpgState.pets, ...source.pets }
            : { ...this._rpgState.pets };
        if (raw?.pet && typeof raw.pet === 'object') {
            nextPets[this._petId] = { ...raw.pet };
        }
        this._rpgState = {
            ...this._rpgState,
            ...source,
            coins: nextCoins,
            pets: nextPets,
        };
    }

    _getActivePetStats() {
        const pet = this._rpgState?.pets?.[this._petId];
        return {
            level: Math.max(1, Math.floor(Number(pet?.level) || 1)),
            exp: Math.max(0, Math.floor(Number(pet?.exp) || 0)),
            expToNext: Math.max(1, Math.floor(Number(pet?.expToNext ?? pet?.nextLevelExp) || 100)),
            hunger: clamp(Math.round(Number(pet?.hunger ?? 85)), 0, 100),
            mood: clamp(Math.round(Number(pet?.mood ?? 88)), 0, 100),
            energy: clamp(Math.round(Number(pet?.energy ?? 90)), 0, 100),
            affection: clamp(Math.round(Number(pet?.affection ?? 20)), 0, 100),
            activeJob: pet?.activeJob ?? null,
        };
    }

    async _refreshRpgState() {
        if (typeof this._api?.getRpgState !== 'function')
            return;
        try {
            const res = await this._api.getRpgState();
            if (this._destroyed)
                return;
            if (res) {
                this._applyRpgState(res);
                this._syncChrome();
                if (this._open && this._activeTab === 'care')
                    this._renderCareTab();
            }
        } catch (err) {
            console.error('[hubPanels] getRpgState failed:', err);
        }
    }

    async _callRpgInteract(action, payload = {}) {
        const petId = this._petId;
        if (typeof this._api?.rpgInteract !== 'function') {
            return { ok: false, offline: true };
        }
        try {
            const res = await this._api.rpgInteract(petId, action, payload);
            if (this._destroyed)
                return res;
            if (res) {
                this._applyRpgState(res);
                this._syncChrome();
            }
            return res ?? { ok: false };
        } catch (err) {
            console.error(`[hubPanels] rpgInteract(${action}) failed:`, err);
            return { ok: false, error: err?.message || String(err) };
        }
    }

    // ==================== Tab 1: Care & RPG ====================

    _renderCareTab() {
        const pane = this._contentPane;
        pane.replaceChildren();

        const stats = this._getActivePetStats();
        const coins = Math.max(0, Math.floor(Number(this._rpgState?.coins) || 0));
        const avatar = PET_AVATARS[this._petId] || '✨';
        const name = petDisplayName(this._petId, this._locale);

        if (this._careToast) {
            pane.appendChild(el('div', `ai-pet-drawer-toast${this._careToast.isError ? ' is-error' : ''}`, this._careToast.text));
        }

        // 1. Live RPG Stats Dashboard
        const dash = el('div', 'ai-pet-drawer-section');
        const topRow = el('div', 'ai-pet-drawer-stats-top');
        const petBadge = el('div', 'ai-pet-drawer-pet-badge');
        petBadge.append(
            el('span', '', `${avatar} ${name}`),
            el('span', 'ai-pet-drawer-lv-badge', `Lv.${stats.level}`),
        );
        const wallet = el('span', 'ai-pet-drawer-coins-pill', `🪙 ${coins}`);
        topRow.append(petBadge, wallet);

        const expPct = clamp(Math.round((stats.exp / stats.expToNext) * 100), 0, 100);
        const expBar = this._buildStatBar(
            this._L('✨ 经验值 EXP', '✨ Experience'),
            `${stats.exp} / ${stats.expToNext}`,
            expPct,
            '#82cfff',
        );

        const statGrid = el('div', 'ai-pet-drawer-stat-grid');
        statGrid.append(
            this._buildStatBar(this._L('🍖 饱食度', '🍖 Hunger'), `${stats.hunger}%`, stats.hunger, '#ffb454'),
            this._buildStatBar(this._L('💖 心情', '💖 Mood'), `${stats.mood}%`, stats.mood, '#f7a0ce'),
            this._buildStatBar(this._L('⚡ 精力', '⚡ Energy'), `${stats.energy}%`, stats.energy, '#7bdff2'),
            this._buildStatBar(this._L('🥰 好感度', '🥰 Affection'), `${stats.affection}%`, stats.affection, '#c3b9f5'),
        );

        dash.append(topRow, expBar, statGrid);

        // 2. Quick Interaction Bar
        const actionsRow = el('div', 'ai-pet-drawer-action-row');
        const isDancing = this._dancingPets.has(this._petId);
        const isNapping = this._nappingPets.has(this._petId);

        const patBtn = el('button', 'ai-pet-drawer-mini-btn', this._L('✋ 摸头', '✋ Pat'));
        patBtn.type = 'button';
        patBtn.addEventListener('click', () => void this._handlePat());

        const danceBtn = el(
            'button',
            `ai-pet-drawer-mini-btn${isDancing ? ' is-active' : ''}`,
            isDancing ? this._L('⏹ 停舞', '⏹ Stop') : this._L('🎵 跳舞', '🎵 Dance'),
        );
        danceBtn.type = 'button';
        danceBtn.addEventListener('click', () => this._handleToggleDance());

        const skitBtn = el('button', 'ai-pet-drawer-mini-btn', this._L('🎭 小剧场', '🎭 Skit'));
        skitBtn.type = 'button';
        skitBtn.addEventListener('click', () => this._handlePlaySkit());

        const napBtn = el(
            'button',
            `ai-pet-drawer-mini-btn${isNapping ? ' is-active' : ''}`,
            isNapping ? this._L('☀️ 唤醒', '☀️ Wake') : this._L('💤 午睡', '💤 Nap'),
        );
        napBtn.type = 'button';
        napBtn.addEventListener('click', () => this._handleToggleNap());

        actionsRow.append(patBtn, danceBtn, skitBtn, napBtn);
        dash.appendChild(actionsRow);
        pane.appendChild(dash);

        // 3. Snack Shop (6 foods, 2-column grid)
        const shop = el('div', 'ai-pet-drawer-section');
        const shopHead = el('div', 'ai-pet-drawer-section-head');
        shopHead.append(
            el('span', 'ai-pet-drawer-section-title', this._L('🍱 零食商店', '🍱 Snack Shop')),
            el('span', 'ai-pet-drawer-muted', this._L('点击购买并投喂', '1-click buy & feed')),
        );
        const foodGrid = el('div', 'ai-pet-drawer-grid-2');
        const foods = Array.isArray(this._rpgState?.foods) && this._rpgState.foods.length
            ? this._rpgState.foods
            : FOOD_CATALOG;

        for (const food of foods) {
            const card = el('button', 'ai-pet-drawer-card');
            card.type = 'button';
            const canAfford = coins >= (food.cost ?? 0);
            if (!canAfford)
                card.title = this._L('金币不足', 'Not enough coins');

            const cardTop = el('div', 'ai-pet-drawer-card-top');
            cardTop.append(
                el('span', 'ai-pet-drawer-card-name', `${food.icon || '🍰'} ${this._L(food.name, food.nameEn || food.name)}`),
                el('span', 'ai-pet-drawer-price', `🪙 ${food.cost}`),
            );

            const effects = [];
            if (food.hunger) effects.push(this._L(`饱食+${food.hunger}`, `Hgr+${food.hunger}`));
            if (food.mood) effects.push(this._L(`心情+${food.mood}`, `Mood+${food.mood}`));
            if (food.energy) effects.push(this._L(`精力+${food.energy}`, `Eng+${food.energy}`));
            if (food.affection) effects.push(this._L(`好感+${food.affection}`, `Aff+${food.affection}`));
            if (food.exp) effects.push(`EXP+${food.exp}`);

            card.append(cardTop, el('div', 'ai-pet-drawer-card-sub', effects.join(' · ')));
            card.addEventListener('click', () => void this._handleFeed(food));
            foodGrid.appendChild(card);
        }
        shop.append(shopHead, foodGrid);
        pane.appendChild(shop);

        // 4. Work & Study
        const work = el('div', 'ai-pet-drawer-section');
        const workHead = el('div', 'ai-pet-drawer-section-head');
        workHead.append(
            el('span', 'ai-pet-drawer-section-title', this._L('💼 打工 & 学习', '💼 Work & Study')),
            el('span', 'ai-pet-drawer-muted', this._L('挂机赚金币 & 经验', 'Earn coins & EXP')),
        );
        work.appendChild(workHead);

        const jobs = Array.isArray(this._rpgState?.jobs) && this._rpgState.jobs.length
            ? this._rpgState.jobs
            : JOB_CATALOG;

        if (stats.activeJob) {
            work.appendChild(this._buildActiveJobCard(stats.activeJob, jobs));
        } else {
            const jobGrid = el('div', 'ai-pet-drawer-grid-2');
            for (const job of jobs) {
                const card = el('button', 'ai-pet-drawer-card');
                card.type = 'button';

                const cardTop = el('div', 'ai-pet-drawer-card-top');
                cardTop.append(
                    el('span', 'ai-pet-drawer-card-name', `${job.icon || '💼'} ${this._L(job.name, job.nameEn || job.name)}`),
                    el('span', 'ai-pet-drawer-muted', formatDurationShort(job.durationSec, this._locale)),
                );

                const energyLabel = job.energyCost < 0
                    ? this._L(`⚡+${Math.abs(job.energyCost)}`, `⚡+${Math.abs(job.energyCost)}`)
                    : this._L(`⚡-${job.energyCost}`, `⚡-${job.energyCost}`);
                const sub = el(
                    'div',
                    'ai-pet-drawer-card-sub',
                    `🪙 +${job.rewardCoins} · EXP +${job.rewardExp} · ${energyLabel}`,
                );

                card.append(cardTop, sub);
                card.addEventListener('click', () => void this._handleStartJob(job));
                jobGrid.appendChild(card);
            }
            work.appendChild(jobGrid);
        }
        pane.appendChild(work);
    }

    _buildStatBar(label, valueText, percent, color) {
        const row = el('div', 'ai-pet-drawer-bar-row');
        const meta = el('div', 'ai-pet-drawer-bar-meta');
        meta.append(el('span', '', label), el('span', '', valueText));
        const track = el('div', 'ai-pet-drawer-bar-track');
        const fill = el('div', 'ai-pet-drawer-bar-fill');
        fill.style.width = `${clamp(percent, 0, 100)}%`;
        fill.style.setProperty('--bar-color', color);
        track.appendChild(fill);
        row.append(meta, track);
        return row;
    }

    _buildActiveJobCard(activeJob, jobs) {
        const jobDef = jobs.find(j => j.id === activeJob.jobId) ?? {
            id: activeJob.jobId,
            icon: '💼',
            name: activeJob.jobId,
            nameEn: activeJob.jobId,
            durationSec: activeJob.durationSec || 60,
            rewardCoins: 20,
            rewardExp: 30,
        };

        const box = el('div', 'ai-pet-drawer-section');
        box.style.margin = '0';
        box.style.background = 'rgba(255, 255, 255, 0.05)';

        const top = el('div', 'ai-pet-drawer-card-top');
        top.append(
            el('span', 'ai-pet-drawer-card-name', `${jobDef.icon || '💼'} ${this._L(jobDef.name, jobDef.nameEn || jobDef.name)}`),
            el('span', 'ai-pet-drawer-price', `🪙 +${jobDef.rewardCoins} · EXP +${jobDef.rewardExp}`),
        );

        const now = Date.now();
        const totalMs = Math.max(1000, (activeJob.endsAt - activeJob.startedAt) || (jobDef.durationSec * 1000));
        const remainingMs = Math.max(0, (activeJob.endsAt ?? now) - now);
        const pct = clamp(Math.round(((totalMs - remainingMs) / totalMs) * 100), 0, 100);
        const done = remainingMs <= 0;

        this._jobProgressMetaEl = el(
            'span',
            '',
            done
                ? this._L('🎉 已完成！可领取奖励', '🎉 Done! Ready to claim')
                : this._L(`剩余 ${formatMmSs(Math.ceil(remainingMs / 1000))}`, `${formatMmSs(Math.ceil(remainingMs / 1000))} left`),
        );
        const barRow = el('div', 'ai-pet-drawer-bar-row');
        const barMeta = el('div', 'ai-pet-drawer-bar-meta');
        barMeta.append(el('span', '', this._L('任务进度', 'Progress')), this._jobProgressMetaEl);
        const track = el('div', 'ai-pet-drawer-bar-track');
        this._jobProgressFillEl = el('div', 'ai-pet-drawer-bar-fill');
        this._jobProgressFillEl.style.width = `${pct}%`;
        this._jobProgressFillEl.style.setProperty('--bar-color', done ? '#66e098' : '#7bdff2');
        track.appendChild(this._jobProgressFillEl);
        barRow.append(barMeta, track);

        const btnRow = el('div', 'ai-pet-drawer-form-row');
        this._jobClaimBtn = el(
            'button',
            'ai-pet-panel-btn ai-pet-btn-primary',
            this._L('🎁 领取奖励', '🎁 Claim Reward'),
        );
        this._jobClaimBtn.type = 'button';
        this._jobClaimBtn.style.flex = '1 1 auto';
        this._jobClaimBtn.disabled = !done;
        this._jobClaimBtn.addEventListener('click', () => void this._handleClaimJob());

        const cancelBtn = el('button', 'ai-pet-panel-btn', this._L('取消', 'Cancel'));
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', () => void this._handleCancelJob());

        btnRow.append(this._jobClaimBtn, cancelBtn);
        box.append(top, barRow, btnRow);
        return box;
    }

    _updateCareJobProgressDom() {
        const activeJob = this._getActivePetStats().activeJob;
        if (!activeJob || !this._jobProgressFillEl || !this._jobProgressMetaEl)
            return;
        const now = Date.now();
        const totalMs = Math.max(1000, (activeJob.endsAt - activeJob.startedAt) || ((activeJob.durationSec || 60) * 1000));
        const remainingMs = Math.max(0, (activeJob.endsAt ?? now) - now);
        const pct = clamp(Math.round(((totalMs - remainingMs) / totalMs) * 100), 0, 100);
        const done = remainingMs <= 0;

        this._jobProgressFillEl.style.width = `${pct}%`;
        this._jobProgressFillEl.style.setProperty('--bar-color', done ? '#66e098' : '#7bdff2');
        this._jobProgressMetaEl.textContent = done
            ? this._L('🎉 已完成！可领取奖励', '🎉 Done! Ready to claim')
            : this._L(`剩余 ${formatMmSs(Math.ceil(remainingMs / 1000))}`, `${formatMmSs(Math.ceil(remainingMs / 1000))} left`);
        if (this._jobClaimBtn)
            this._jobClaimBtn.disabled = !done;
    }

    async _handlePat() {
        const res = await this._callRpgInteract('pat');
        const msg = this._L(res?.message || '摸摸头好开心～ 💕', res?.messageEn || 'Happy headpat~ 💕');
        this._careToast = { text: msg, isError: false };
        this._onPetEffect(this._petId, {
            reaction: res?.reaction || 'happy',
            bubble: msg,
            particles: res?.particles || ['heart', 'sparkle'],
        });
        if (res?.leveledUp) {
            this._onReward({ petId: this._petId, leveledUp: true, delta: res.delta, source: 'pat', state: this._rpgState });
        }
        if (this._open && this._activeTab === 'care')
            this._renderCareTab();
    }

    _handleToggleDance() {
        const next = !this._dancingPets.has(this._petId);
        if (next) {
            this._dancingPets.add(this._petId);
            this._nappingPets.delete(this._petId);
        } else {
            this._dancingPets.delete(this._petId);
        }
        const bubble = next
            ? this._L('🎵 跟着节拍跳起来！', '🎵 Let\'s dance to the beat!')
            : this._L('呼~ 跳完啦，歇会儿！', 'Whew~ fun dance!');
        this._careToast = { text: bubble, isError: false };
        this._onPetEffect(this._petId, {
            dancing: next,
            reaction: next ? 'happy' : 'idle',
            bubble,
            particles: next ? ['note', 'sparkle'] : [],
        });
        this._renderCareTab();
    }

    _handlePlaySkit() {
        const bubble = this._L('🎭 准备开演桌面小剧场！', '🎭 Starting a desktop skit!');
        this._careToast = { text: bubble, isError: false };
        this._onQuickAction('skit', this._petId);
        this._onPetEffect(this._petId, {
            reaction: 'happy',
            bubble,
            particles: ['sparkle'],
        });
        this._renderCareTab();
    }

    _handleToggleNap() {
        const next = !this._nappingPets.has(this._petId);
        if (next) {
            this._nappingPets.add(this._petId);
            this._dancingPets.delete(this._petId);
        } else {
            this._nappingPets.delete(this._petId);
        }
        const bubble = next
            ? this._L('💤 眯一会儿补充精力…', '💤 Taking a quick power nap…')
            : this._L('☀️ 睡醒啦！元气满满！', '☀️ Awake and refreshed!');
        this._careToast = { text: bubble, isError: false };
        this._onPetEffect(this._petId, {
            dancing: false,
            activityState: next ? 'idle' : 'completed',
            reaction: next ? 'sleep' : 'happy',
            bubble,
            particles: next ? ['zzz'] : ['sparkle'],
        });
        this._renderCareTab();
    }

    async _handleFeed(food) {
        const res = await this._callRpgInteract('feed', { foodId: food.id });
        const ok = res?.ok !== false;
        const defaultZh = ok ? `美味的${food.name}！谢谢投喂 ${food.icon}` : '金币不足哦～';
        const defaultEn = ok ? `Yummy ${food.nameEn || food.name}! ${food.icon}` : 'Not enough coins~';
        const msg = this._L(res?.message || defaultZh, res?.messageEn || defaultEn);
        this._careToast = { text: msg, isError: !ok };

        this._onPetEffect(this._petId, {
            reaction: ok ? (res?.reaction || 'happy') : 'sad',
            bubble: msg,
            particles: ok ? (res?.particles || ['food', 'heart']) : [],
        });
        if (ok && res?.leveledUp) {
            this._onReward({ petId: this._petId, leveledUp: true, delta: res.delta, source: 'feed', state: this._rpgState });
        }
        if (this._open && this._activeTab === 'care')
            this._renderCareTab();
    }

    async _handleStartJob(job) {
        const res = await this._callRpgInteract('start-job', { jobId: job.id });
        const ok = res?.ok !== false;
        const msg = this._L(
            res?.message || (ok ? `开始「${job.name}」！` : '精力不足或已有进行中的任务'),
            res?.messageEn || (ok ? `Started ${job.nameEn || job.name}!` : 'Not enough energy or already busy.'),
        );
        this._careToast = { text: msg, isError: !ok };
        if (ok) {
            this._onPetEffect(this._petId, {
                activityState: job.energyCost < 0 ? 'idle' : 'coding',
                reaction: res?.reaction || (job.energyCost < 0 ? 'sleep' : 'work'),
                bubble: msg,
                particles: res?.particles || ['sparkle'],
            });
        }
        if (this._open && this._activeTab === 'care')
            this._renderCareTab();
    }

    async _handleClaimJob() {
        const res = await this._callRpgInteract('claim-job');
        const ok = res?.ok !== false;
        const msg = this._L(
            res?.message || (ok ? '🎉 奖励领取成功！' : '任务还没完成呢～'),
            res?.messageEn || (ok ? '🎉 Reward claimed!' : 'Job is not ready yet~'),
        );
        this._careToast = { text: msg, isError: !ok };
        if (ok) {
            this._onPetEffect(this._petId, {
                activityState: 'completed',
                reaction: 'celebrate',
                bubble: msg,
                particles: res?.particles || ['coin', 'star'],
            });
            this._onReward({ petId: this._petId, delta: res?.delta, leveledUp: Boolean(res?.leveledUp), source: 'job', state: this._rpgState });
        }
        if (this._open && this._activeTab === 'care')
            this._renderCareTab();
    }

    async _handleCancelJob() {
        const res = await this._callRpgInteract('cancel-job');
        const msg = this._L(res?.message || '已取消当前任务', res?.messageEn || 'Active job cancelled');
        this._careToast = { text: msg, isError: false };
        this._onPetEffect(this._petId, { activityState: 'idle', bubble: msg });
        if (this._open && this._activeTab === 'care')
            this._renderCareTab();
    }

    // ==================== Tab 3: Launcher (Web & Desktop) ====================

    _normalizeLauncherCatalog(raw) {
        if (!raw)
            return { web: [...DEFAULT_WEB_FALLBACK], desktop: [], custom: [] };
        if (Array.isArray(raw)) {
            return {
                web: raw.filter(item => item.category === 'web' || item.kind === 'web'),
                desktop: raw.filter(item => item.category === 'desktop' || item.kind === 'app'),
                custom: raw.filter(item => item.category === 'custom' || item.builtin === false),
            };
        }
        const source = raw.catalog && typeof raw.catalog === 'object' ? raw.catalog : raw;
        return {
            web: Array.isArray(source.web) ? source.web : [...DEFAULT_WEB_FALLBACK],
            desktop: Array.isArray(source.desktop)
                ? source.desktop
                : (Array.isArray(source.apps) ? source.apps : []),
            custom: Array.isArray(source.custom) ? source.custom : [],
        };
    }

    async _refreshLaunchers() {
        if (typeof this._api?.getLaunchers !== 'function')
            return;
        try {
            const res = await this._api.getLaunchers();
            if (this._destroyed)
                return;
            this._launchers = this._normalizeLauncherCatalog(res);
            if (this._open && this._activeTab === 'launcher')
                this._renderLauncherTab();
        } catch (err) {
            console.error('[hubPanels] getLaunchers failed:', err);
        }
    }

    async _launchItem(item) {
        let result = null;
        try {
            if (typeof this._api?.launchItem === 'function') {
                result = await this._api.launchItem(item.id ?? item);
            } else if ((item.kind === 'web' || item.url) && typeof this._api?.openExternal === 'function') {
                await this._api.openExternal(item.url || item.target);
                result = { ok: true, name: item.name };
            }
        } catch (err) {
            result = { ok: false, message: err?.message || String(err) };
        }
        if (this._destroyed)
            return;

        if (result?.ok === false) {
            this._launcherToast = {
                text: result.message || this._L('启动失败，请检查路径或安装状态', 'Launch failed; check path or installation'),
                isError: true,
            };
        } else {
            const label = item.name || item.target || '';
            this._launcherToast = {
                text: this._L(`🚀 已启动：${label}`, `🚀 Launched: ${label}`),
                isError: false,
            };
            this._onPetEffect(this._petId, {
                reaction: 'happy',
                bubble: this._L(`🚀 帮你打开 ${label} 啦！`, `🚀 Opened ${label}!`),
                particles: ['sparkle'],
            });
        }
        if (this._open && this._activeTab === 'launcher')
            this._renderLauncherTab();
    }

    _renderLauncherTab() {
        const pane = this._contentPane;
        pane.replaceChildren();

        // Search filter input
        const searchRow = el('div', 'ai-pet-drawer-form-row');
        const searchInput = el('input', 'ai-pet-text-input');
        searchInput.type = 'search';
        searchInput.value = this._launcherQuery;
        searchInput.placeholder = this._L('🔍 搜索网页或本机应用…', '🔍 Search web portals or desktop apps…');
        searchInput.addEventListener('input', () => {
            this._launcherQuery = searchInput.value;
            this._renderLauncherSections(sectionsWrap);
        });

        const refreshBtn = el('button', 'ai-pet-panel-btn', '↻');
        refreshBtn.type = 'button';
        refreshBtn.title = this._L('重新检测本机应用', 'Rescan installed apps');
        refreshBtn.addEventListener('click', () => void this._refreshLaunchers());

        searchRow.append(searchInput, refreshBtn);
        pane.appendChild(searchRow);

        if (this._launcherToast) {
            pane.appendChild(el('div', `ai-pet-drawer-toast${this._launcherToast.isError ? ' is-error' : ''}`, this._launcherToast.text));
        }

        const sectionsWrap = el('div');
        sectionsWrap.style.display = 'flex';
        sectionsWrap.style.flexDirection = 'column';
        sectionsWrap.style.gap = '10px';
        pane.appendChild(sectionsWrap);

        this._renderLauncherSections(sectionsWrap);
    }

    _renderLauncherSections(container) {
        container.replaceChildren();
        const q = this._launcherQuery.trim().toLowerCase();
        const matches = item => {
            if (!q)
                return true;
            const hay = `${item.name || ''} ${item.id || ''} ${item.target || ''} ${item.url || ''}`.toLowerCase();
            return hay.includes(q);
        };

        const webItems = (this._launchers.web || []).filter(matches);
        const desktopItems = (this._launchers.desktop || []).filter(matches);
        const customItems = (this._launchers.custom || []).filter(matches);

        // 1. AI Web Portals
        const webSec = el('div', 'ai-pet-drawer-section');
        webSec.appendChild(el('div', 'ai-pet-drawer-section-title', this._L('🌐 AI 网页端', '🌐 AI Web Portals')));
        if (webItems.length) {
            const grid = el('div', 'ai-pet-drawer-grid-3');
            for (const item of webItems) {
                const btn = el('button', 'ai-pet-drawer-card ai-pet-drawer-launcher-card');
                btn.type = 'button';
                btn.title = item.url || item.target || item.name;
                btn.append(
                    el('span', 'ai-pet-drawer-launcher-icon', item.icon || '🌐'),
                    el('span', 'ai-pet-drawer-card-name', item.name || item.id),
                );
                btn.addEventListener('click', () => void this._launchItem(item));
                grid.appendChild(btn);
            }
            webSec.appendChild(grid);
        } else {
            webSec.appendChild(el('div', 'ai-pet-drawer-muted', this._L('无匹配网页项', 'No matching web portals')));
        }
        container.appendChild(webSec);

        // 2. Desktop Windows Apps
        const appSec = el('div', 'ai-pet-drawer-section');
        const appHead = el('div', 'ai-pet-drawer-section-head');
        appHead.append(
            el('span', 'ai-pet-drawer-section-title', this._L('💻 本机桌面端', '💻 Desktop Apps')),
            el('span', 'ai-pet-drawer-muted', this._L('绿点=已检测到', 'Green = detected')),
        );
        appSec.appendChild(appHead);
        if (desktopItems.length) {
            const grid = el('div', 'ai-pet-drawer-grid-3');
            for (const item of desktopItems) {
                const installed = Boolean(item.installed ?? item.detected ?? item.available ?? item.exists);
                const btn = el('button', 'ai-pet-drawer-card ai-pet-drawer-launcher-card');
                btn.type = 'button';
                btn.title = item.target
                    ? `${item.name} (${item.target})`
                    : `${item.name} (${installed ? this._L('已安装', 'Detected') : this._L('未检测到', 'Not detected')})`;
                const dot = el('span', `ai-pet-drawer-status-dot${installed ? ' is-installed' : ''}`);
                btn.append(
                    dot,
                    el('span', 'ai-pet-drawer-launcher-icon', item.icon || '💻'),
                    el('span', 'ai-pet-drawer-card-name', item.name || item.id),
                );
                btn.addEventListener('click', () => void this._launchItem(item));
                grid.appendChild(btn);
            }
            appSec.appendChild(grid);
        } else {
            appSec.appendChild(el('div', 'ai-pet-drawer-muted', this._L('未找到匹配的本机应用', 'No matching desktop apps')));
        }
        container.appendChild(appSec);

        // 3. Custom Shortcuts + Collapsible Add Form
        const customSec = el('div', 'ai-pet-drawer-section');
        const customHead = el('div', 'ai-pet-drawer-section-head');
        customHead.appendChild(el('span', 'ai-pet-drawer-section-title', this._L('⭐ 自定义快捷项', '⭐ Custom Shortcuts')));

        const toggleFormBtn = el(
            'button',
            'ai-pet-panel-btn ai-pet-btn-primary',
            this._launcherFormOpen ? this._L('收起表单', 'Close Form') : this._L('➕ 添加自定义网页/应用', '➕ Add Custom'),
        );
        toggleFormBtn.type = 'button';
        toggleFormBtn.addEventListener('click', () => {
            this._launcherFormOpen = !this._launcherFormOpen;
            this._renderLauncherSections(container);
        });
        customHead.appendChild(toggleFormBtn);
        customSec.appendChild(customHead);

        if (this._launcherFormOpen) {
            customSec.appendChild(this._buildCustomLauncherForm(container));
        }

        if (customItems.length) {
            for (const item of customItems) {
                const row = el('div', 'ai-pet-drawer-custom-row');
                const launchBtn = el('button', 'ai-pet-drawer-custom-launch');
                launchBtn.type = 'button';
                const meta = el('div', 'ai-pet-drawer-custom-meta');
                meta.append(
                    el('span', 'ai-pet-drawer-card-name', item.name || item.id),
                    el('span', 'ai-pet-drawer-custom-target', item.target || item.url || ''),
                );
                launchBtn.append(el('span', '', item.icon || '🔗'), meta);
                launchBtn.addEventListener('click', () => void this._launchItem(item));

                const delBtn = el('button', 'ai-pet-panel-btn ai-pet-panel-close', '×');
                delBtn.type = 'button';
                delBtn.title = this._L('删除', 'Remove');
                delBtn.addEventListener('click', () => void this._handleRemoveCustomLauncher(item.id));

                row.append(launchBtn, delBtn);
                customSec.appendChild(row);
            }
        } else if (!this._launcherFormOpen) {
            customSec.appendChild(el('div', 'ai-pet-drawer-muted', this._L('还没有自定义快捷项，点击右上角添加常用网站、.exe 或文件夹。', 'No custom shortcuts yet. Click Add Custom to pin URLs, apps, or folders.')));
        }
        container.appendChild(customSec);
    }

    _buildCustomLauncherForm(container) {
        const form = el('form');
        form.style.display = 'flex';
        form.style.flexDirection = 'column';
        form.style.gap = '7px';
        form.style.padding = '8px';
        form.style.borderRadius = '9px';
        form.style.background = 'rgba(0, 0, 0, 0.22)';
        form.style.border = '1px solid rgba(255, 255, 255, 0.1)';

        const row1 = el('div', 'ai-pet-drawer-form-row');
        const emojiInput = el('input', 'ai-pet-text-input');
        emojiInput.value = '🔗';
        emojiInput.maxLength = 6;
        emojiInput.style.width = '54px';
        emojiInput.style.textAlign = 'center';
        emojiInput.placeholder = '🔗';

        const nameInput = el('input', 'ai-pet-text-input');
        nameInput.placeholder = this._L('名称（如 GitHub / 项目目录）', 'Name (e.g., GitHub / Workspace)');
        nameInput.required = true;
        row1.append(emojiInput, nameInput);

        const row2 = el('div', 'ai-pet-drawer-form-row');
        const kindSelect = el('select', 'ai-pet-select');
        const kinds = [
            { value: 'web', zh: '🌐 网页 URL (https://)', en: '🌐 Web URL (https://)' },
            { value: 'app', zh: '💻 桌面程序 .exe', en: '💻 Desktop App (.exe)' },
            { value: 'folder', zh: '📁 文件夹路径', en: '📁 Folder Path' },
        ];
        for (const k of kinds) {
            const opt = el('option', '', this._L(k.zh, k.en));
            opt.value = k.value;
            kindSelect.appendChild(opt);
        }
        kindSelect.style.flex = '1 1 auto';
        row2.appendChild(kindSelect);

        const targetInput = el('input', 'ai-pet-text-input');
        targetInput.placeholder = 'https://example.com';
        targetInput.required = true;
        kindSelect.addEventListener('change', () => {
            if (kindSelect.value === 'web')
                targetInput.placeholder = 'https://example.com';
            else if (kindSelect.value === 'app')
                targetInput.placeholder = 'C:\\Path\\To\\App.exe';
            else
                targetInput.placeholder = 'D:\\Projects\\MyFolder';
        });

        const submitBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary', this._L('💾 保存快捷项', '💾 Save Shortcut'));
        submitBtn.type = 'submit';

        form.addEventListener('submit', async event => {
            event.preventDefault();
            const name = nameInput.value.trim();
            const icon = emojiInput.value.trim() || '🔗';
            const kind = kindSelect.value;
            const target = targetInput.value.trim();
            if (!name || !target)
                return;

            try {
                const res = await this._api.addCustomLauncher?.({
                    name,
                    icon,
                    kind,
                    target,
                });
                if (this._destroyed)
                    return;
                if (res?.ok === false) {
                    this._launcherToast = {
                        text: res.message || this._L('添加失败，请确认地址格式正确', 'Failed to add shortcut'),
                        isError: true,
                    };
                } else {
                    if (res?.catalog)
                        this._launchers = this._normalizeLauncherCatalog(res.catalog);
                    else
                        await this._refreshLaunchers();
                    this._launcherFormOpen = false;
                    this._launcherToast = {
                        text: this._L(`✅ 已添加快捷项「${name}」`, `✅ Added shortcut "${name}"`),
                        isError: false,
                    };
                }
            } catch (err) {
                this._launcherToast = { text: err?.message || String(err), isError: true };
            }
            if (this._open && this._activeTab === 'launcher')
                this._renderLauncherTab();
            else
                this._renderLauncherSections(container);
        });

        form.append(row1, row2, targetInput, submitBtn);
        return form;
    }

    async _handleRemoveCustomLauncher(id) {
        if (!id)
            return;
        try {
            const res = await this._api.removeCustomLauncher?.(id);
            if (this._destroyed)
                return;
            if (res?.catalog)
                this._launchers = this._normalizeLauncherCatalog(res.catalog);
            else
                await this._refreshLaunchers();
            this._launcherToast = { text: this._L('已删除自定义快捷项', 'Custom shortcut removed'), isError: false };
            if (this._open && this._activeTab === 'launcher')
                this._renderLauncherTab();
        } catch (err) {
            console.error('[hubPanels] removeCustomLauncher failed:', err);
        }
    }

    // ==================== Tab 4: Pomodoro & Health Reminders ====================

    _renderPomodoroTab() {
        const pane = this._contentPane;
        pane.replaceChildren();

        // 1. SVG Countdown Ring Section
        const pomoSec = el('div', 'ai-pet-drawer-section');
        const wrap = el('div', 'ai-pet-drawer-pomo-wrap');

        const ringBox = el('div', 'ai-pet-drawer-pomo-ring');
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'ai-pet-drawer-pomo-svg');
        svg.setAttribute('viewBox', '0 0 152 152');

        const track = document.createElementNS(SVG_NS, 'circle');
        track.setAttribute('class', 'ai-pet-drawer-pomo-track');
        track.setAttribute('cx', '76');
        track.setAttribute('cy', '76');
        track.setAttribute('r', String(RING_RADIUS));

        const progress = document.createElementNS(SVG_NS, 'circle');
        progress.setAttribute('class', 'ai-pet-drawer-pomo-progress');
        progress.setAttribute('cx', '76');
        progress.setAttribute('cy', '76');
        progress.setAttribute('r', String(RING_RADIUS));
        progress.setAttribute('stroke-dasharray', String(RING_CIRCUMFERENCE));
        this._pomoRingEl = progress;

        svg.append(track, progress);

        const center = el('div', 'ai-pet-drawer-pomo-center');
        this._pomoTimeEl = el('div', 'ai-pet-drawer-pomo-time', formatMmSs(this._pomoRemainingSec));
        this._pomoModeEl = el('div', 'ai-pet-drawer-pomo-mode');
        this._pomoCountEl = el('div', 'ai-pet-drawer-muted', `🍅 ×${this._pomoSessions}`);
        center.append(this._pomoTimeEl, this._pomoModeEl, this._pomoCountEl);

        ringBox.append(svg, center);
        wrap.appendChild(ringBox);

        // Presets row
        const presetRow = el('div', 'ai-pet-drawer-action-row');
        for (const preset of POMODORO_PRESETS) {
            const btn = el(
                'button',
                `ai-pet-drawer-mini-btn${this._pomoPreset.id === preset.id ? ' is-active' : ''}`,
                this._L(preset.zh, preset.en),
            );
            btn.type = 'button';
            btn.addEventListener('click', () => this._selectPomodoroPreset(preset));
            presetRow.appendChild(btn);
        }
        wrap.appendChild(presetRow);

        // Controls row
        const ctrlRow = el('div', 'ai-pet-drawer-form-row');
        ctrlRow.style.width = '100%';

        const toggleBtn = el(
            'button',
            'ai-pet-panel-btn ai-pet-btn-primary',
            this._pomoRunning ? this._L('⏸ 暂停', '⏸ Pause') : this._L('▶ 开始专注', '▶ Start'),
        );
        toggleBtn.type = 'button';
        toggleBtn.style.flex = '1 1 auto';
        toggleBtn.addEventListener('click', () => this._togglePomodoro());

        const resetBtn = el('button', 'ai-pet-panel-btn', this._L('↺ 重置', '↺ Reset'));
        resetBtn.type = 'button';
        resetBtn.addEventListener('click', () => this._resetPomodoro());

        const skipBtn = el('button', 'ai-pet-panel-btn', this._L('⏭ 跳过', '⏭ Skip'));
        skipBtn.type = 'button';
        skipBtn.addEventListener('click', () => void this._skipPomodoroPhase());

        ctrlRow.append(toggleBtn, resetBtn, skipBtn);
        wrap.appendChild(ctrlRow);

        wrap.appendChild(el(
            'div',
            'ai-pet-drawer-muted',
            this._L('完成一轮专注自动奖励 +30 🪙 / +50 EXP，关闭面板仍后台计时', 'Completing a focus round awards +30 🪙 / +50 EXP. Keeps ticking in background.'),
        ));

        pomoSec.appendChild(wrap);
        pane.appendChild(pomoSec);

        this._updatePomodoroRingDom();

        // 2. Health & Eye-Care Reminder Section
        const healthSec = el('div', 'ai-pet-drawer-section');
        healthSec.appendChild(el('div', 'ai-pet-drawer-section-title', this._L('💧 健康护眼 & 喝水提醒', '💧 Eye-Care & Hydration Reminder')));

        const toggleLabel = el('label', 'ai-pet-toggle-row');
        const labelText = el('span', 'ai-pet-toggle-label', this._L('开启护眼/喝水定时提醒', 'Enable periodic eye-care & water reminders'));
        const checkbox = el('input', 'ai-pet-checkbox');
        checkbox.type = 'checkbox';
        checkbox.checked = this._healthEnabled;
        checkbox.addEventListener('change', () => {
            this._setHealthReminder(checkbox.checked, this._healthIntervalMin);
            this._renderPomodoroTab();
        });
        toggleLabel.append(labelText, checkbox);
        healthSec.appendChild(toggleLabel);

        const intervalRow = el('div', 'ai-pet-drawer-form-row');
        intervalRow.appendChild(el('span', 'ai-pet-drawer-muted', this._L('提醒间隔：', 'Interval:')));
        for (const mins of HEALTH_INTERVALS) {
            const pill = el(
                'button',
                `ai-pet-drawer-mini-btn${this._healthIntervalMin === mins ? ' is-active' : ''}`,
                this._L(`${mins} 分钟`, `${mins} min`),
            );
            pill.type = 'button';
            pill.style.flex = '1 1 0';
            pill.addEventListener('click', () => {
                this._setHealthReminder(this._healthEnabled, mins);
                this._renderPomodoroTab();
            });
            intervalRow.appendChild(pill);
        }
        healthSec.appendChild(intervalRow);

        const testRow = el('div', 'ai-pet-drawer-section-head');
        const statusText = this._healthEnabled && this._healthNextAt
            ? this._L(
                `下次提醒：${new Date(this._healthNextAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
                `Next reminder: ${new Date(this._healthNextAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            )
            : this._L('提醒已暂停', 'Reminder paused');
        const testBtn = el('button', 'ai-pet-panel-btn', this._L('🔔 立即测试提醒', '🔔 Test Reminder'));
        testBtn.type = 'button';
        testBtn.addEventListener('click', () => this._triggerHealthReminder());
        testRow.append(el('span', 'ai-pet-drawer-muted', statusText), testBtn);
        healthSec.appendChild(testRow);

        pane.appendChild(healthSec);
    }

    _updatePomodoroRingDom() {
        if (!this._pomoRingEl || !this._pomoTimeEl || !this._pomoModeEl)
            return;
        const ratio = this._pomoTotalSec > 0 ? clamp(this._pomoRemainingSec / this._pomoTotalSec, 0, 1) : 1;
        const offset = RING_CIRCUMFERENCE * (1 - ratio);
        this._pomoRingEl.setAttribute('stroke-dashoffset', String(offset));

        const color = this._pomoMode === 'break'
            ? '#66e098'
            : (this._pomoMode === 'focus' ? '#ff7b89' : '#c3b9f5');
        this._pomoRingEl.style.setProperty('--pomo-color', color);
        this._pomoTimeEl.textContent = formatMmSs(this._pomoRemainingSec);

        const modeLabel = this._pomoMode === 'focus'
            ? this._L('专注中', 'Focusing')
            : (this._pomoMode === 'break' ? this._L('休息中', 'Break') : this._L('待机', 'Idle'));
        this._pomoModeEl.textContent = modeLabel;
        if (this._pomoCountEl)
            this._pomoCountEl.textContent = `🍅 ×${this._pomoSessions}`;
    }

    _selectPomodoroPreset(preset) {
        this._stopPomodoroInterval();
        this._pomoPreset = preset;
        this._pomoRunning = false;
        this._pomoMode = 'idle';
        this._pomoTotalSec = preset.focusMin * 60;
        this._pomoRemainingSec = this._pomoTotalSec;
        this._syncChrome();
        if (this._open && this._activeTab === 'pomodoro')
            this._renderPomodoroTab();
    }

    _togglePomodoro() {
        if (this._pomoRunning) {
            this._pomoRunning = false;
            this._stopPomodoroInterval();
            this._syncChrome();
            if (this._open && this._activeTab === 'pomodoro')
                this._renderPomodoroTab();
            return;
        }

        if (this._pomoMode === 'idle') {
            this._pomoMode = 'focus';
            this._pomoTotalSec = this._pomoPreset.focusMin * 60;
            this._pomoRemainingSec = this._pomoTotalSec;
        }
        this._pomoRunning = true;
        this._syncChrome();

        if (this._pomoMode === 'focus') {
            this._onPetEffect(this._petId, {
                activityState: 'coding',
                bubble: this._L(
                    `🍅 开始 ${this._pomoPreset.focusMin} 分钟番茄专注！一起加油~`,
                    `🍅 Starting ${this._pomoPreset.focusMin}m focus session!`,
                ),
                particles: ['sparkle'],
            });
        }

        this._stopPomodoroInterval();
        this._pomoTimer = setInterval(() => void this._tickPomodoro(), 1000);
        if (this._open && this._activeTab === 'pomodoro')
            this._renderPomodoroTab();
    }

    _resetPomodoro() {
        this._stopPomodoroInterval();
        this._pomoRunning = false;
        this._pomoMode = 'idle';
        this._pomoTotalSec = this._pomoPreset.focusMin * 60;
        this._pomoRemainingSec = this._pomoTotalSec;
        this._syncChrome();
        this._onPetEffect(this._petId, { activityState: 'idle' });
        if (this._open && this._activeTab === 'pomodoro')
            this._renderPomodoroTab();
    }

    async _skipPomodoroPhase() {
        if (this._pomoMode === 'focus') {
            this._pomoMode = 'break';
            this._pomoTotalSec = this._pomoPreset.breakMin * 60;
            this._pomoRemainingSec = this._pomoTotalSec;
        } else {
            this._pomoMode = 'focus';
            this._pomoTotalSec = this._pomoPreset.focusMin * 60;
            this._pomoRemainingSec = this._pomoTotalSec;
        }
        if (this._open && this._activeTab === 'pomodoro')
            this._renderPomodoroTab();
    }

    async _tickPomodoro() {
        if (!this._pomoRunning)
            return;
        this._pomoRemainingSec = Math.max(0, this._pomoRemainingSec - 1);
        if (this._open && this._activeTab === 'pomodoro') {
            this._updatePomodoroRingDom();
        }
        if (this._pomoRemainingSec > 0)
            return;

        if (this._pomoMode === 'focus') {
            this._pomoSessions += 1;
            const res = await this._callRpgInteract('reward', {
                type: 'pomodoro',
                coins: 30,
                exp: 50,
                source: 'pomodoro',
                reason: 'pomodoro',
            });
            this._onReward({
                petId: this._petId,
                coins: 30,
                exp: 50,
                leveledUp: Boolean(res?.leveledUp),
                source: 'pomodoro',
                state: this._rpgState,
            });
            this._onPetEffect(this._petId, {
                activityState: 'completed',
                reaction: 'celebrate',
                particles: ['coin', 'star', 'confetti'],
                bubble: this._L(
                    '🎉 番茄专注完成！奖励 +30 🪙 / +50 EXP，起来伸个懒腰吧~',
                    '🎉 Focus complete! +30 🪙 / +50 EXP — time for a quick break~',
                ),
            });

            this._pomoMode = 'break';
            this._pomoTotalSec = this._pomoPreset.breakMin * 60;
            this._pomoRemainingSec = this._pomoTotalSec;
        } else {
            this._pomoRunning = false;
            this._stopPomodoroInterval();
            this._pomoMode = 'idle';
            this._pomoTotalSec = this._pomoPreset.focusMin * 60;
            this._pomoRemainingSec = this._pomoTotalSec;
            this._onPetEffect(this._petId, {
                activityState: 'idle',
                reaction: 'happy',
                particles: ['sparkle'],
                bubble: this._L('☕ 休息结束！准备好开始下一轮番茄钟了吗？', '☕ Break over! Ready for the next round?'),
            });
        }

        this._syncChrome();
        if (this._open && this._activeTab === 'pomodoro')
            this._renderPomodoroTab();
    }

    _stopPomodoroInterval() {
        if (this._pomoTimer !== null) {
            clearInterval(this._pomoTimer);
            this._pomoTimer = null;
        }
    }

    _setHealthReminder(enabled, intervalMin) {
        this._healthEnabled = Boolean(enabled);
        this._healthIntervalMin = HEALTH_INTERVALS.includes(intervalMin) ? intervalMin : 45;
        if (this._healthTimer !== null) {
            clearInterval(this._healthTimer);
            this._healthTimer = null;
        }
        if (this._healthEnabled) {
            const ms = this._healthIntervalMin * 60_000;
            this._healthNextAt = Date.now() + ms;
            this._healthTimer = setInterval(() => {
                this._healthNextAt = Date.now() + ms;
                this._triggerHealthReminder();
                if (this._open && this._activeTab === 'pomodoro')
                    this._renderPomodoroTab();
            }, ms);
        } else {
            this._healthNextAt = null;
        }
    }

    _triggerHealthReminder() {
        this._onPetEffect(this._petId, {
            reaction: 'happy',
            particles: ['sparkle', 'heart'],
            bubble: this._L(
                '💧 护眼小助手提醒：喝口温水、眺望窗外 20 秒，活动一下肩颈哦~',
                '💧 Wellness tip: drink some water, look 20ft away for 20s, and stretch!',
            ),
        });
    }

    // ==================== Tab 5: Notes & Todo ====================

    async _refreshNotes() {
        if (typeof this._api?.getNotes !== 'function')
            return;
        try {
            const res = await this._api.getNotes();
            if (this._destroyed)
                return;
            if (res && typeof res === 'object') {
                this._notesText = typeof res.note === 'string'
                    ? res.note
                    : (typeof res.content === 'string' ? res.content : this._notesText);
                this._todos = Array.isArray(res.todos)
                    ? res.todos
                    : (Array.isArray(res.items) ? res.items : this._todos);
            }
            if (this._open && this._activeTab === 'notes')
                this._renderNotesTab();
        } catch (err) {
            console.error('[hubPanels] getNotes failed:', err);
        }
    }

    _renderNotesTab() {
        const pane = this._contentPane;
        pane.replaceChildren();

        // 1. Todo List Section
        const todoSec = el('div', 'ai-pet-drawer-section');
        const completedCount = this._todos.filter(t => Boolean(t.done ?? t.completed)).length;
        const todoHead = el('div', 'ai-pet-drawer-section-head');
        todoHead.append(
            el('span', 'ai-pet-drawer-section-title', this._L('✅ 今日待办清单', '✅ Todo Checklist')),
            el('span', 'ai-pet-drawer-muted', `${completedCount} / ${this._todos.length}`),
        );
        todoSec.appendChild(todoHead);

        const addRow = el('div', 'ai-pet-drawer-form-row');
        const todoInput = el('input', 'ai-pet-text-input');
        todoInput.placeholder = this._L('输入待办事项，按 Enter 添加…', 'Add a task and press Enter…');

        const addBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary', this._L('添加', 'Add'));
        addBtn.type = 'button';

        const submitTodo = async () => {
            const text = todoInput.value.trim();
            if (!text)
                return;
            todoInput.value = '';
            try {
                const res = await this._api.addTodo?.(text);
                if (this._destroyed)
                    return;
                if (Array.isArray(res?.todos)) {
                    this._todos = res.todos;
                } else if (res?.todo) {
                    this._todos = [...this._todos, res.todo];
                } else if (typeof this._api?.getNotes === 'function') {
                    await this._refreshNotes();
                    return;
                } else {
                    this._todos = [...this._todos, { id: `local-${Date.now()}`, text, done: false }];
                }
            } catch (err) {
                console.error('[hubPanels] addTodo failed:', err);
            }
            if (this._open && this._activeTab === 'notes')
                this._renderNotesTab();
        };

        todoInput.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                void submitTodo();
            }
        });
        addBtn.addEventListener('click', () => void submitTodo());

        addRow.append(todoInput, addBtn);
        todoSec.appendChild(addRow);

        if (this._todos.length) {
            for (const todo of this._todos) {
                const done = Boolean(todo.done ?? todo.completed);
                const row = el('div', `ai-pet-drawer-todo-item${done ? ' is-done' : ''}`);
                const cb = el('input', 'ai-pet-checkbox');
                cb.type = 'checkbox';
                cb.checked = done;
                cb.addEventListener('change', () => void this._handleToggleTodo(todo, !done));

                const textSpan = el('span', 'ai-pet-drawer-todo-text', todo.text || '');
                const delBtn = el('button', 'ai-pet-panel-btn ai-pet-panel-close', '×');
                delBtn.type = 'button';
                delBtn.title = this._L('删除', 'Delete');
                delBtn.addEventListener('click', () => void this._handleDeleteTodo(todo.id));

                row.append(cb, textSpan, delBtn);
                todoSec.appendChild(row);
            }
        } else {
            todoSec.appendChild(el('div', 'ai-pet-drawer-muted', this._L('暂无待办，勾选完成任务可获 +10 🪙 / +15 EXP！', 'No tasks yet. Completing a task awards +10 🪙 / +15 EXP!')));
        }

        if (completedCount > 0) {
            const foot = el('div', 'ai-pet-drawer-section-head');
            const clearBtn = el('button', 'ai-pet-panel-btn', this._L('🧹 清理已完成', '🧹 Clear Completed'));
            clearBtn.type = 'button';
            clearBtn.addEventListener('click', () => void this._handleClearCompletedTodos());
            foot.append(el('span', 'ai-pet-drawer-muted', this._L(`已完成 ${completedCount} 项`, `${completedCount} completed`)), clearBtn);
            todoSec.appendChild(foot);
        }
        pane.appendChild(todoSec);

        // 2. Desktop Sticky Note (auto-save debounced 400ms)
        const noteSec = el('div', 'ai-pet-drawer-section');
        const noteHead = el('div', 'ai-pet-drawer-section-head');
        this._noteStatusEl = el('span', 'ai-pet-drawer-muted', this._noteStatus || this._L('自动保存', 'Auto-save'));
        noteHead.append(
            el('span', 'ai-pet-drawer-section-title', this._L('🗒️ 桌面便签', '🗒️ Desktop Sticky Note')),
            this._noteStatusEl,
        );

        const textarea = el('textarea', 'ai-pet-drawer-textarea');
        textarea.value = this._notesText;
        textarea.placeholder = this._L('随手记下灵感、命令片段或链接，400ms 自动保存…', 'Jot down ideas, snippets, or links — auto-saves after 400ms…');
        textarea.addEventListener('input', () => {
            this._notesText = textarea.value;
            this._scheduleNoteSave();
        });

        noteSec.append(noteHead, textarea);
        pane.appendChild(noteSec);
    }

    async _handleToggleTodo(todo, nextDone) {
        try {
            const res = await this._api.toggleTodo?.(todo.id);
            if (this._destroyed)
                return;
            if (Array.isArray(res?.todos)) {
                this._todos = res.todos;
            } else {
                this._todos = this._todos.map(item => (
                    item.id === todo.id ? { ...item, done: nextDone, completed: nextDone } : item
                ));
            }
        } catch (err) {
            console.error('[hubPanels] toggleTodo failed:', err);
        }

        if (nextDone) {
            const rewardRes = await this._callRpgInteract('reward', {
                type: 'todo',
                coins: 10,
                exp: 15,
                source: 'todo',
                reason: 'todo',
            });
            this._onReward({
                petId: this._petId,
                coins: 10,
                exp: 15,
                leveledUp: Boolean(rewardRes?.leveledUp),
                source: 'todo',
                state: this._rpgState,
            });
            this._onPetEffect(this._petId, {
                reaction: 'happy',
                particles: ['heart', 'coin'],
                bubble: this._L(
                    `✅ 搞定「${(todo.text || '').slice(0, 18)}」！+10 🪙 +15 EXP 太棒啦~`,
                    `✅ Checked off "${(todo.text || '').slice(0, 18)}"! +10 🪙 +15 EXP!`,
                ),
            });
        }

        if (this._open && this._activeTab === 'notes')
            this._renderNotesTab();
    }

    async _handleDeleteTodo(id) {
        try {
            const res = await this._api.deleteTodo?.(id);
            if (this._destroyed)
                return;
            if (Array.isArray(res?.todos))
                this._todos = res.todos;
            else
                this._todos = this._todos.filter(item => item.id !== id);
        } catch (err) {
            console.error('[hubPanels] deleteTodo failed:', err);
        }
        if (this._open && this._activeTab === 'notes')
            this._renderNotesTab();
    }

    async _handleClearCompletedTodos() {
        try {
            const res = await this._api.clearCompletedTodos?.();
            if (this._destroyed)
                return;
            if (Array.isArray(res?.todos))
                this._todos = res.todos;
            else
                this._todos = this._todos.filter(item => !(item.done ?? item.completed));
        } catch (err) {
            console.error('[hubPanels] clearCompletedTodos failed:', err);
        }
        if (this._open && this._activeTab === 'notes')
            this._renderNotesTab();
    }

    _scheduleNoteSave() {
        if (this._noteSaveTimer !== null)
            clearTimeout(this._noteSaveTimer);
        this._noteStatus = this._L('保存中…', 'Saving…');
        if (this._noteStatusEl)
            this._noteStatusEl.textContent = this._noteStatus;

        this._noteSaveTimer = setTimeout(async () => {
            this._noteSaveTimer = null;
            try {
                await this._api.saveNote?.(this._notesText);
                if (this._destroyed)
                    return;
                this._noteStatus = this._L('已保存 ✓', 'Saved ✓');
            } catch (err) {
                console.error('[hubPanels] saveNote failed:', err);
                this._noteStatus = this._L('保存失败', 'Save failed');
            }
            if (this._noteStatusEl)
                this._noteStatusEl.textContent = this._noteStatus;
        }, 400);
    }

    // ==================== Tab 7: Dev Tools & Quick Controls ====================

    async _refreshSystemStats() {
        if (typeof this._api?.getSystemStats !== 'function')
            return;
        try {
            const res = await this._api.getSystemStats();
            if (this._destroyed)
                return;
            if (res && typeof res === 'object') {
                this._systemStats = res;
                this._updateSystemStatsDom();
            }
        } catch (err) {
            console.error('[hubPanels] getSystemStats failed:', err);
        }
    }

    async _refreshClipboardHistory() {
        if (typeof this._api?.getClipboardHistory !== 'function')
            return;
        try {
            const res = await this._api.getClipboardHistory();
            if (this._destroyed)
                return;
            const list = Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : (Array.isArray(res?.history) ? res.history : []));
            this._clipboardHistory = list;
            if (this._open && this._activeTab === 'tools')
                this._renderClipboardDom();
        } catch (err) {
            console.error('[hubPanels] getClipboardHistory failed:', err);
        }
    }

    _extractSystemMetrics() {
        const s = this._systemStats || {};
        const cpuPct = Number.isFinite(Number(s.cpuPercent ?? s.cpu?.percent ?? s.cpu))
            ? clamp(Math.round(Number(s.cpuPercent ?? s.cpu?.percent ?? s.cpu)), 0, 100)
            : null;

        const totalBytes = Number(s.memTotalBytes ?? s.memory?.totalBytes ?? s.memory?.total ?? s.totalMem);
        const usedBytes = Number(s.memUsedBytes ?? s.memory?.usedBytes ?? s.memory?.used ?? s.usedMem);
        let memTotalGb = Number.isFinite(Number(s.memTotalGb ?? s.memory?.totalGb))
            ? Number(s.memTotalGb ?? s.memory?.totalGb)
            : (Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes / (1024 ** 3) : null);
        let memUsedGb = Number.isFinite(Number(s.memUsedGb ?? s.memory?.usedGb))
            ? Number(s.memUsedGb ?? s.memory?.usedGb)
            : (Number.isFinite(usedBytes) && usedBytes >= 0 ? usedBytes / (1024 ** 3) : null);
        let memPct = Number.isFinite(Number(s.memPercent ?? s.memoryPercent ?? s.memory?.percent))
            ? clamp(Math.round(Number(s.memPercent ?? s.memoryPercent ?? s.memory?.percent)), 0, 100)
            : (memTotalGb && memUsedGb !== null ? clamp(Math.round((memUsedGb / memTotalGb) * 100), 0, 100) : null);

        if (memTotalGb !== null) memTotalGb = Number(memTotalGb.toFixed(1));
        if (memUsedGb !== null) memUsedGb = Number(memUsedGb.toFixed(1));

        const uptimeSec = Number.isFinite(Number(s.uptimeSec ?? s.uptime))
            ? Number(s.uptimeSec ?? s.uptime)
            : null;

        return { cpuPct, memUsedGb, memTotalGb, memPct, uptimeSec };
    }

    _updateSystemStatsDom() {
        if (!this._sysCpuValEl || !this._sysMemValEl)
            return;
        const { cpuPct, memUsedGb, memTotalGb, memPct, uptimeSec } = this._extractSystemMetrics();
        this._sysCpuValEl.textContent = cpuPct === null ? '--%' : `${cpuPct}%`;
        this._sysCpuFillEl.style.width = `${cpuPct ?? 0}%`;
        this._sysCpuFillEl.style.setProperty('--bar-color', (cpuPct ?? 0) >= 85 ? '#f66151' : '#7bdff2');

        const memText = memPct === null
            ? '--'
            : (memUsedGb !== null && memTotalGb !== null ? `${memUsedGb} / ${memTotalGb} GB (${memPct}%)` : `${memPct}%`);
        this._sysMemValEl.textContent = memText;
        this._sysMemFillEl.style.width = `${memPct ?? 0}%`;
        this._sysMemFillEl.style.setProperty('--bar-color', (memPct ?? 0) >= 85 ? '#ffb454' : '#98f5a1');

        if (this._sysUptimeEl) {
            this._sysUptimeEl.textContent = uptimeSec === null
                ? this._L('运行时间：--', 'Uptime: --')
                : this._L(`运行时间：${formatUptime(uptimeSec, this._locale)}`, `Uptime: ${formatUptime(uptimeSec, this._locale)}`);
        }
    }

    _renderClipboardDom() {
        if (!this._clipListEl)
            return;
        this._clipListEl.replaceChildren();
        if (!this._clipboardHistory.length) {
            this._clipListEl.appendChild(el('div', 'ai-pet-drawer-muted', this._L('剪贴板历史为空', 'Clipboard history is empty')));
            return;
        }
        for (const entry of this._clipboardHistory.slice(0, 12)) {
            const text = typeof entry === 'string' ? entry : (entry?.text ?? entry?.content ?? '');
            if (!text)
                continue;
            const btn = el('button', 'ai-pet-drawer-clip-item');
            btn.type = 'button';
            btn.title = text;
            const preview = text.replace(/\s+/g, ' ').trim();
            btn.append(
                el('span', 'ai-pet-drawer-clip-text', preview),
                el('span', 'ai-pet-drawer-muted', this._L('复制', 'Copy')),
            );
            btn.addEventListener('click', async () => {
                await copyTextFallback(this._api, text);
                this._showToolsToast(this._L('📋 已复制回剪贴板 ✓', '📋 Copied to clipboard ✓'));
            });
            this._clipListEl.appendChild(btn);
        }
    }

    _showToolsToast(message, isError = false) {
        this._toolsToast = { text: message, isError };
        if (this._toolsToastEl) {
            this._toolsToastEl.textContent = message;
            this._toolsToastEl.className = `ai-pet-drawer-toast${isError ? ' is-error' : ''}`;
            this._toolsToastEl.style.display = 'block';
        }
    }

    _renderToolsTab() {
        const pane = this._contentPane;
        pane.replaceChildren();

        this._toolsToastEl = el('div', 'ai-pet-drawer-toast');
        this._toolsToastEl.style.display = this._toolsToast ? 'block' : 'none';
        if (this._toolsToast) {
            this._toolsToastEl.textContent = this._toolsToast.text;
            this._toolsToastEl.classList.toggle('is-error', Boolean(this._toolsToast.isError));
        }
        pane.appendChild(this._toolsToastEl);

        // 1. Live System Monitor
        const sysSec = el('div', 'ai-pet-drawer-section');
        const sysHead = el('div', 'ai-pet-drawer-section-head');
        this._sysUptimeEl = el('span', 'ai-pet-drawer-muted', this._L('运行时间：--', 'Uptime: --'));
        sysHead.append(
            el('span', 'ai-pet-drawer-section-title', this._L('📊 本机实时监控 (每2秒刷新)', '📊 System Monitor (2s live)')),
            this._sysUptimeEl,
        );

        const cpuRow = el('div', 'ai-pet-drawer-bar-row');
        const cpuMeta = el('div', 'ai-pet-drawer-bar-meta');
        this._sysCpuValEl = el('span', '', '--%');
        cpuMeta.append(el('span', '', 'CPU'), this._sysCpuValEl);
        const cpuTrack = el('div', 'ai-pet-drawer-bar-track');
        this._sysCpuFillEl = el('div', 'ai-pet-drawer-bar-fill');
        cpuTrack.appendChild(this._sysCpuFillEl);
        cpuRow.append(cpuMeta, cpuTrack);

        const memRow = el('div', 'ai-pet-drawer-bar-row');
        const memMeta = el('div', 'ai-pet-drawer-bar-meta');
        this._sysMemValEl = el('span', '', '--');
        memMeta.append(el('span', '', this._L('内存 RAM', 'Memory RAM')), this._sysMemValEl);
        const memTrack = el('div', 'ai-pet-drawer-bar-track');
        this._sysMemFillEl = el('div', 'ai-pet-drawer-bar-fill');
        memTrack.appendChild(this._sysMemFillEl);
        memRow.append(memMeta, memTrack);

        sysSec.append(sysHead, cpuRow, memRow);
        pane.appendChild(sysSec);
        this._updateSystemStatsDom();

        // 2. Clipboard History
        const clipSec = el('div', 'ai-pet-drawer-section');
        const clipHead = el('div', 'ai-pet-drawer-section-head');
        const clipBtns = el('div', 'ai-pet-drawer-form-row');
        const clipRefresh = el('button', 'ai-pet-panel-btn', '↻');
        clipRefresh.type = 'button';
        clipRefresh.addEventListener('click', () => void this._refreshClipboardHistory());
        const clipClear = el('button', 'ai-pet-panel-btn', this._L('清空', 'Clear'));
        clipClear.type = 'button';
        clipClear.addEventListener('click', async () => {
            await this._api.clearClipboardHistory?.();
            this._clipboardHistory = [];
            this._renderClipboardDom();
            this._showToolsToast(this._L('已清空剪贴板历史', 'Clipboard history cleared'));
        });
        clipBtns.append(clipRefresh, clipClear);
        clipHead.append(
            el('span', 'ai-pet-drawer-section-title', this._L('📋 剪贴板历史', '📋 Clipboard History')),
            clipBtns,
        );
        this._clipListEl = el('div', 'ai-pet-drawer-clip-list');
        clipSec.append(clipHead, this._clipListEl);
        pane.appendChild(clipSec);
        this._renderClipboardDom();

        // 3. Developer Mini-Utilities
        const devSec = el('div', 'ai-pet-drawer-section');
        devSec.appendChild(el('div', 'ai-pet-drawer-section-title', this._L('🧰 开发者小工具', '🧰 Developer Mini-Tools')));

        const subBar = el('div', 'ai-pet-drawer-form-row');
        const subTabs = [
            { id: 'timestamp', zh: '⏱ 时间戳', en: '⏱ Timestamp' },
            { id: 'json', zh: '{} JSON 格式化', en: '{} JSON Tool' },
            { id: 'keygen', zh: '🔑 UUID & 密码', en: '🔑 UUID & Pass' },
        ];
        const devBody = el('div');
        devBody.style.display = 'flex';
        devBody.style.flexDirection = 'column';
        devBody.style.gap = '7px';

        for (const st of subTabs) {
            const btn = el(
                'button',
                `ai-pet-drawer-mini-btn${this._toolsSubTab === st.id ? ' is-active' : ''}`,
                this._L(st.zh, st.en),
            );
            btn.type = 'button';
            btn.style.flex = '1 1 0';
            btn.addEventListener('click', () => {
                this._toolsSubTab = st.id;
                for (const child of subBar.children)
                    child.classList.remove('is-active');
                btn.classList.add('is-active');
                this._renderDevToolSubBody(devBody);
            });
            subBar.appendChild(btn);
        }
        devSec.append(subBar, devBody);
        this._renderDevToolSubBody(devBody);
        pane.appendChild(devSec);

        // 4. Quick Controls
        const ctrlSec = el('div', 'ai-pet-drawer-section');
        ctrlSec.appendChild(el('div', 'ai-pet-drawer-section-title', this._L('⚡ 快捷控制', '⚡ Quick Controls')));
        const ctrlGrid = el('div', 'ai-pet-drawer-grid-2');

        const controls = [
            {
                icon: '📊',
                zh: '额度详情',
                en: 'Quota Details',
                action: () => this._onOpenQuota(),
            },
            {
                icon: '⚙️',
                zh: '设置与诊断',
                en: 'Settings & Diag',
                action: () => this._onOpenSettings(),
            },
            {
                icon: '🐾',
                zh: '切换漫步模式',
                en: 'Toggle Wander',
                action: () => this._onQuickAction('toggle-wander', this._petId),
            },
            {
                icon: '🙈',
                zh: '隐藏桌宠',
                en: 'Hide Pet',
                action: () => this._onQuickAction('hide-pet', this._petId),
            },
        ];

        for (const ctrl of controls) {
            const btn = el('button', 'ai-pet-drawer-mini-btn', `${ctrl.icon} ${this._L(ctrl.zh, ctrl.en)}`);
            btn.type = 'button';
            btn.addEventListener('click', ctrl.action);
            ctrlGrid.appendChild(btn);
        }
        ctrlSec.appendChild(ctrlGrid);
        pane.appendChild(ctrlSec);
    }

    _renderDevToolSubBody(container) {
        container.replaceChildren();

        if (this._toolsSubTab === 'timestamp') {
            const nowSec = Math.floor(Date.now() / 1000);
            const nowRow = el('div', 'ai-pet-drawer-form-row');
            const nowBadge = el('span', 'ai-pet-drawer-mono ai-pet-drawer-selectable', `Now: ${nowSec}`);
            nowBadge.style.flex = '1 1 auto';
            const copyNowBtn = el('button', 'ai-pet-panel-btn', this._L('复制当前', 'Copy Now'));
            copyNowBtn.type = 'button';
            copyNowBtn.addEventListener('click', async () => {
                const fresh = String(Math.floor(Date.now() / 1000));
                nowBadge.textContent = `Now: ${fresh}`;
                await copyTextFallback(this._api, fresh);
                this._showToolsToast(this._L(`已复制时间戳 ${fresh}`, `Copied ${fresh}`));
            });
            nowRow.append(nowBadge, copyNowBtn);

            // Unix -> Local
            const tsInput = el('input', 'ai-pet-text-input ai-pet-drawer-mono');
            tsInput.placeholder = this._L('输入 Unix 秒或毫秒，如 1735223400', 'Unix timestamp (sec or ms)');
            const tsResult = el('div', 'ai-pet-drawer-muted ai-pet-drawer-mono ai-pet-drawer-selectable', '→ —');
            tsInput.addEventListener('input', () => {
                const raw = tsInput.value.trim();
                if (!raw) {
                    tsResult.textContent = '→ —';
                    return;
                }
                const num = Number(raw);
                if (!Number.isFinite(num)) {
                    tsResult.textContent = this._L('→ 无效时间戳', '→ Invalid timestamp');
                    return;
                }
                const ms = Math.abs(num) < 1e12 ? num * 1000 : num;
                const d = new Date(ms);
                if (Number.isNaN(d.getTime())) {
                    tsResult.textContent = this._L('→ 无法解析日期', '→ Invalid date');
                    return;
                }
                tsResult.textContent = `→ ${d.toLocaleString()} | ${d.toISOString()}`;
            });

            // Local -> Unix
            const dateInput = el('input', 'ai-pet-text-input ai-pet-drawer-mono');
            dateInput.placeholder = this._L('输入日期时间，如 2026-12-26 14:30:00', 'Date string (e.g. 2026-12-26 14:30:00)');
            const dateResult = el('div', 'ai-pet-drawer-muted ai-pet-drawer-mono ai-pet-drawer-selectable', '→ —');
            dateInput.addEventListener('input', () => {
                const raw = dateInput.value.trim();
                if (!raw) {
                    dateResult.textContent = '→ —';
                    return;
                }
                const parsed = Date.parse(raw.replace(' ', 'T'));
                const fallback = Number.isNaN(parsed) ? Date.parse(raw) : parsed;
                if (Number.isNaN(fallback)) {
                    dateResult.textContent = this._L('→ 无效日期格式', '→ Invalid date format');
                    return;
                }
                dateResult.textContent = `→ ${Math.floor(fallback / 1000)} s  (${fallback} ms)`;
            });

            container.append(nowRow, tsInput, tsResult, dateInput, dateResult);
            return;
        }

        if (this._toolsSubTab === 'json') {
            const area = el('textarea', 'ai-pet-drawer-textarea ai-pet-drawer-mono');
            area.style.minHeight = '92px';
            area.value = this._jsonDraft;
            area.placeholder = '{"hello":"ai-pet","tags":["codex","antigravity"]}';
            area.addEventListener('input', () => {
                this._jsonDraft = area.value;
            });

            const errEl = el('div', 'ai-pet-drawer-muted');
            errEl.style.color = '#ffaaa1';
            errEl.textContent = this._jsonError;

            const btnRow = el('div', 'ai-pet-drawer-form-row');
            const prettyBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary', this._L('✨ 美化', '✨ Pretty'));
            prettyBtn.type = 'button';
            prettyBtn.addEventListener('click', () => {
                try {
                    const parsed = JSON.parse(area.value);
                    area.value = JSON.stringify(parsed, null, 2);
                    this._jsonDraft = area.value;
                    this._jsonError = '';
                    errEl.textContent = '';
                } catch (err) {
                    this._jsonError = `JSON Error: ${err.message}`;
                    errEl.textContent = this._jsonError;
                }
            });

            const minifyBtn = el('button', 'ai-pet-panel-btn', this._L('📦 压缩', '📦 Minify'));
            minifyBtn.type = 'button';
            minifyBtn.addEventListener('click', () => {
                try {
                    const parsed = JSON.parse(area.value);
                    area.value = JSON.stringify(parsed);
                    this._jsonDraft = area.value;
                    this._jsonError = '';
                    errEl.textContent = '';
                } catch (err) {
                    this._jsonError = `JSON Error: ${err.message}`;
                    errEl.textContent = this._jsonError;
                }
            });

            const copyBtn = el('button', 'ai-pet-panel-btn', this._L('📋 复制', '📋 Copy'));
            copyBtn.type = 'button';
            copyBtn.addEventListener('click', async () => {
                if (!area.value)
                    return;
                await copyTextFallback(this._api, area.value);
                this._showToolsToast(this._L('已复制 JSON 内容 ✓', 'Copied JSON ✓'));
            });

            const clearBtn = el('button', 'ai-pet-panel-btn', this._L('清空', 'Clear'));
            clearBtn.type = 'button';
            clearBtn.addEventListener('click', () => {
                area.value = '';
                this._jsonDraft = '';
                this._jsonError = '';
                errEl.textContent = '';
            });

            btnRow.append(prettyBtn, minifyBtn, copyBtn, clearBtn);
            container.append(area, btnRow, errEl);
            return;
        }

        // Keygen: UUID v4 & Strong Password
        const uuidRow = el('div', 'ai-pet-drawer-form-row');
        const uuidInput = el('input', 'ai-pet-text-input ai-pet-drawer-mono');
        uuidInput.readOnly = true;
        uuidInput.value = this._generatedUuid;
        const uuidGenBtn = el('button', 'ai-pet-panel-btn', this._L('生成 UUID', 'New UUID'));
        uuidGenBtn.type = 'button';
        uuidGenBtn.addEventListener('click', async () => {
            this._generatedUuid = generateUuidV4();
            uuidInput.value = this._generatedUuid;
            await copyTextFallback(this._api, this._generatedUuid);
            this._showToolsToast(this._L('🔑 已生成并复制 UUID ✓', '🔑 UUID generated & copied ✓'));
        });
        uuidRow.append(uuidInput, uuidGenBtn);

        const pwdRow = el('div', 'ai-pet-drawer-form-row');
        const pwdInput = el('input', 'ai-pet-text-input ai-pet-drawer-mono');
        pwdInput.readOnly = true;
        pwdInput.value = this._generatedPassword;

        const lenSelect = el('select', 'ai-pet-select');
        lenSelect.style.width = '64px';
        for (const n of [12, 16, 24]) {
            const opt = el('option', '', this._L(`${n}位`, `${n}ch`));
            opt.value = String(n);
            if (n === this._passwordLength)
                opt.selected = true;
            lenSelect.appendChild(opt);
        }
        lenSelect.addEventListener('change', () => {
            this._passwordLength = Number(lenSelect.value) || 16;
        });

        const pwdGenBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary', this._L('强密码', 'Password'));
        pwdGenBtn.type = 'button';
        pwdGenBtn.addEventListener('click', async () => {
            this._generatedPassword = generateStrongPassword(this._passwordLength);
            pwdInput.value = this._generatedPassword;
            await copyTextFallback(this._api, this._generatedPassword);
            this._showToolsToast(this._L('🛡️ 已生成并复制强密码 ✓', '🛡️ Strong password generated & copied ✓'));
        });

        pwdRow.append(pwdInput, lenSelect, pwdGenBtn);
        container.append(uuidRow, pwdRow);
    }

    destroy() {
        this._destroyed = true;
        this._open = false;
        this._stopTabTimers();
        this._stopPomodoroInterval();
        if (this._healthTimer !== null) {
            clearInterval(this._healthTimer);
            this._healthTimer = null;
        }
        if (this._noteSaveTimer !== null) {
            clearTimeout(this._noteSaveTimer);
            this._noteSaveTimer = null;
        }
        if (typeof window !== 'undefined') {
            window.removeEventListener('keydown', this._handleKeyDown);
        }
        this._chatView?.destroy?.();
        this._gamesView?.destroy?.();
        this._studioView?.destroy?.();
        this.element?.remove();
    }
}
