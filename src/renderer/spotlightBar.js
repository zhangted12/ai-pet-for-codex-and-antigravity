/**
 * Floating Spotlight Command Bar for AI Desktop Pet.
 * Supports safe arithmetic evaluation (`=`), pet slash commands (`/`),
 * fuzzy web/desktop app launcher search, clipboard AI actions, screenshot Q&A,
 * and direct pet Q&A.
 *
 * Pure browser ESM module with zero runtime dependencies.
 */

import { PROVIDER_META } from '../shared/constants.js';
import { resolveLocale } from '../shared/i18n.js';

const STYLE_ELEMENT_ID = 'ai-pet-spotlight-fallback-styles';
const MAX_MATH_DEPTH = 64;
const MAX_MATH_TOKENS = 256;

const PET_AVATARS = Object.freeze({
    codex: '🐉',
    antigravity: '🐱',
    claude: '🦊',
    cursor: '🦉',
    copilot: '🐕',
});

export const SLASH_COMMANDS = Object.freeze([
    Object.freeze({
        id: 'cmd-dance',
        slash: '/dance',
        command: 'dance',
        icon: '💃',
        zh: '跳舞',
        en: 'Dance',
        descZh: '让桌宠跳一段开心舞蹈',
        descEn: 'Make your pet do a happy dance',
        keywords: ['dance', 'tiaowu', '跳舞', 'party'],
    }),
    Object.freeze({
        id: 'cmd-pat',
        slash: '/pat',
        command: 'pat',
        icon: '✋',
        zh: '摸头',
        en: 'Pat Head',
        descZh: '摸摸桌宠的头，提升亲密度',
        descEn: 'Pat your pet for mood & affection',
        keywords: ['pat', 'pet', 'head', '摸头', 'motou'],
    }),
    Object.freeze({
        id: 'cmd-feed',
        slash: '/feed',
        command: 'feed',
        icon: '🍰',
        zh: '喂食',
        en: 'Feed Pet',
        descZh: '投喂美味零食补充饱食度',
        descEn: 'Feed a snack to refill hunger',
        keywords: ['feed', 'food', 'snack', '喂食', 'weishi'],
    }),
    Object.freeze({
        id: 'cmd-pomodoro',
        slash: '/pomodoro',
        command: 'pomodoro',
        icon: '🍅',
        zh: '番茄钟',
        en: 'Pomodoro',
        descZh: '打开 25 分钟番茄专注计时器',
        descEn: 'Open 25-minute Pomodoro focus timer',
        keywords: ['pomodoro', 'focus', 'timer', '番茄钟', '专注'],
    }),
    Object.freeze({
        id: 'cmd-2048',
        slash: '/2048',
        command: '2048',
        icon: '🔢',
        zh: '2048游戏',
        en: '2048 Game',
        descZh: '在摸鱼游戏厅开一局 2048',
        descEn: 'Launch 2048 in Mini Games',
        keywords: ['2048', 'game', 'puzzle', '游戏'],
    }),
    Object.freeze({
        id: 'cmd-rps',
        slash: '/rps',
        command: 'rps',
        icon: '✊',
        zh: '猜拳',
        en: 'Rock Paper Scissors',
        descZh: '和桌宠来一局石头剪刀布',
        descEn: 'Play Rock Paper Scissors with your pet',
        keywords: ['rps', 'rock', 'paper', 'scissors', '猜拳'],
    }),
    Object.freeze({
        id: 'cmd-typing',
        slash: '/typing',
        command: 'typing',
        icon: '⌨️',
        zh: '打字测速',
        en: 'Typing Speed',
        descZh: '30 秒程序员英文打字速度挑战',
        descEn: '30-second developer typing speed test',
        keywords: ['typing', 'wpm', 'speed', '打字', '测速'],
    }),
    Object.freeze({
        id: 'cmd-chat',
        slash: '/chat',
        command: 'chat',
        icon: '💬',
        zh: 'AI对话',
        en: 'AI Chat',
        descZh: '打开桌宠 AI 对话面板',
        descEn: 'Open the AI Pet chat drawer',
        keywords: ['chat', 'ai', 'ask', '对话', '聊天'],
    }),
    Object.freeze({
        id: 'cmd-capture',
        slash: '/capture',
        command: 'capture',
        icon: '📸',
        zh: '截屏问桌宠',
        en: 'Capture & Ask',
        descZh: '截取当前屏幕并附带给桌宠分析',
        descEn: 'Capture screen and ask your pet about it',
        keywords: ['capture', 'screenshot', 'screen', '截屏', '截图'],
    }),
    Object.freeze({
        id: 'cmd-chase',
        slash: '/chase',
        command: 'chase',
        icon: '🖱️',
        zh: '追鼠标玩耍',
        en: 'Chase Cursor',
        descZh: '让桌宠在桌面上追逐你的鼠标指针',
        descEn: 'Let your pet playfully chase your mouse cursor',
        keywords: ['chase', 'mouse', 'cursor', 'play', '追鼠标', '玩耍'],
    }),
    Object.freeze({
        id: 'cmd-wardrobe',
        slash: '/wardrobe',
        command: 'wardrobe',
        icon: '👒',
        zh: '成就与衣橱',
        en: 'Wardrobe & Studio',
        descZh: '打开配饰衣橱、每日签到、成就与白噪音',
        descEn: 'Open Wardrobe, Daily Check-In, Achievements & Ambience',
        keywords: ['wardrobe', 'studio', 'shop', 'achievements', '衣橱', '成就', '配饰'],
    }),
    Object.freeze({
        id: 'cmd-settings',
        slash: '/settings',
        command: 'settings',
        icon: '⚙️',
        zh: '设置面板',
        en: 'Settings',
        descZh: '打开外观、语言、皮肤与诊断设置',
        descEn: 'Open preferences, skins & diagnostics',
        keywords: ['settings', 'config', 'prefs', '设置'],
    }),
    Object.freeze({
        id: 'cmd-skin-neon',
        slash: '/skin neon',
        command: 'skin',
        arg: 'neon',
        skinId: 'cyber-neon',
        icon: '🌆',
        zh: '赛博霓虹皮肤',
        en: 'Cyber Neon Skin',
        descZh: '一键切换至赛博霓虹视觉主题',
        descEn: 'Switch to the Cyber Neon theme',
        keywords: ['skin', 'neon', 'cyber', '赛博', '霓虹', '皮肤'],
    }),
    Object.freeze({
        id: 'cmd-skin-classic',
        slash: '/skin classic',
        command: 'skin',
        arg: 'classic',
        skinId: 'classic',
        icon: '🎓',
        zh: '经典皮肤',
        en: 'Classic Skin',
        descZh: '一键恢复柔和经典的学院主题',
        descEn: 'Switch to the Classic Cozy theme',
        keywords: ['skin', 'classic', 'default', '经典', '皮肤'],
    }),
    Object.freeze({
        id: 'cmd-skin-pixel',
        slash: '/skin pixel',
        command: 'skin',
        arg: 'pixel',
        skinId: 'pixel-studio',
        icon: '🕹️',
        zh: '专注工坊皮肤',
        en: 'Focus Studio Skin',
        descZh: '一键切换至像素专注工坊主题',
        descEn: 'Switch to the Pixel Focus Studio theme',
        keywords: ['skin', 'pixel', 'studio', 'focus', '专注工坊', '像素', '皮肤'],
    }),
]);

const QUICK_CHIPS = Object.freeze([
    Object.freeze({ id: 'translate-clipboard', icon: '🌐', zh: '翻译剪贴板', en: 'Translate Clipboard' }),
    Object.freeze({ id: 'explain-clipboard', icon: '🐛', zh: '解释剪贴板报错/代码', en: 'Explain Clipboard Error/Code' }),
    Object.freeze({ id: 'capture-ask', icon: '📸', zh: '截屏问桌宠', en: 'Capture & Ask' }),
    Object.freeze({ id: 'pomodoro-25', icon: '🍅', zh: '25分钟番茄钟', en: '25m Pomodoro' }),
    Object.freeze({ id: 'chase-cursor', icon: '🖱️', zh: '追鼠标玩耍', en: 'Chase Cursor' }),
    Object.freeze({ id: 'daily-checkin', icon: '🏆', zh: '每日签到', en: 'Daily Check-In' }),
]);

const FALLBACK_LAUNCHERS = Object.freeze([
    { id: 'web-chatgpt', name: 'ChatGPT / Codex', icon: '🤖', category: 'web', kind: 'web', target: 'https://chatgpt.com', url: 'https://chatgpt.com' },
    { id: 'web-gemini', name: 'Gemini', icon: '✨', category: 'web', kind: 'web', target: 'https://gemini.google.com', url: 'https://gemini.google.com' },
    { id: 'web-claude', name: 'Claude', icon: '🦊', category: 'web', kind: 'web', target: 'https://claude.ai', url: 'https://claude.ai' },
    { id: 'web-github', name: 'GitHub', icon: '🐙', category: 'web', kind: 'web', target: 'https://github.com', url: 'https://github.com' },
    { id: 'web-deepseek', name: 'DeepSeek', icon: '🐋', category: 'web', kind: 'web', target: 'https://chat.deepseek.com', url: 'https://chat.deepseek.com' },
    { id: 'app-cursor', name: 'Cursor IDE', icon: '🦉', category: 'desktop', kind: 'app', target: 'Cursor.exe' },
    { id: 'app-vscode', name: 'VS Code', icon: '💙', category: 'desktop', kind: 'app', target: 'Code.exe' },
    { id: 'app-calc', name: 'Calculator', icon: '🧮', category: 'desktop', kind: 'app', target: 'calc.exe' },
]);

/**
 * Safe recursive-descent arithmetic evaluator supporting `+ - * / % ^ ( )`,
 * unary signs, and decimals. Strictly avoids `eval()` and `Function()`.
 * Returns a finite number, or `null` if the expression is empty or invalid.
 *
 * @param {string} expr
 * @returns {number | null}
 */
export function evaluateQuickMath(expr) {
    if (typeof expr !== 'string')
        return null;
    const cleaned = expr.trim().replace(/^=\s*/, '').trim();
    if (!cleaned || cleaned.length > 512)
        return null;

    // Tokenize into numbers, operators, and parentheses
    const tokens = [];
    let i = 0;
    while (i < cleaned.length) {
        const ch = cleaned[i];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
            i += 1;
            continue;
        }
        if ((ch >= '0' && ch <= '9') || ch === '.') {
            const start = i;
            let dotCount = 0;
            while (i < cleaned.length && ((cleaned[i] >= '0' && cleaned[i] <= '9') || cleaned[i] === '.')) {
                if (cleaned[i] === '.')
                    dotCount += 1;
                i += 1;
            }
            const raw = cleaned.slice(start, i);
            if (dotCount > 1 || raw === '.')
                return null;
            const num = Number(raw);
            if (!Number.isFinite(num))
                return null;
            tokens.push({ type: 'num', value: num });
        } else if ('+-*/%^()'.includes(ch)) {
            tokens.push({ type: 'op', value: ch });
            i += 1;
        } else {
            return null;
        }
        if (tokens.length > MAX_MATH_TOKENS)
            return null;
    }

    if (tokens.length === 0)
        return null;

    let pos = 0;
    const peek = () => tokens[pos] ?? null;
    const consume = () => tokens[pos++];

    function parseExpr(depth) {
        if (depth > MAX_MATH_DEPTH)
            return NaN;
        let left = parseTerm(depth + 1);
        while (Number.isFinite(left)) {
            const tok = peek();
            if (!tok || tok.type !== 'op' || (tok.value !== '+' && tok.value !== '-'))
                break;
            consume();
            const right = parseTerm(depth + 1);
            left = tok.value === '+' ? left + right : left - right;
        }
        return left;
    }

    function parseTerm(depth) {
        if (depth > MAX_MATH_DEPTH)
            return NaN;
        let left = parseUnary(depth + 1);
        while (Number.isFinite(left)) {
            const tok = peek();
            if (!tok || tok.type !== 'op' || (tok.value !== '*' && tok.value !== '/' && tok.value !== '%'))
                break;
            consume();
            const right = parseUnary(depth + 1);
            if (!Number.isFinite(right))
                return NaN;
            if (tok.value === '*') {
                left *= right;
            } else if (tok.value === '/') {
                if (right === 0)
                    return NaN;
                left /= right;
            } else {
                if (right === 0)
                    return NaN;
                left %= right;
            }
        }
        return left;
    }

    function parseUnary(depth) {
        if (depth > MAX_MATH_DEPTH)
            return NaN;
        const tok = peek();
        if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
            consume();
            const val = parseUnary(depth + 1);
            return tok.value === '-' ? -val : val;
        }
        return parsePower(depth + 1);
    }

    function parsePower(depth) {
        if (depth > MAX_MATH_DEPTH)
            return NaN;
        const base = parsePrimary(depth + 1);
        const tok = peek();
        if (tok && tok.type === 'op' && tok.value === '^') {
            consume();
            const exp = parseUnary(depth + 1);
            return Math.pow(base, exp);
        }
        return base;
    }

    function parsePrimary(depth) {
        if (depth > MAX_MATH_DEPTH)
            return NaN;
        const tok = peek();
        if (!tok)
            return NaN;
        if (tok.type === 'num') {
            consume();
            return tok.value;
        }
        if (tok.type === 'op' && tok.value === '(') {
            consume();
            const val = parseExpr(depth + 1);
            const close = peek();
            if (!close || close.type !== 'op' || close.value !== ')')
                return NaN;
            consume();
            return val;
        }
        return NaN;
    }

    const result = parseExpr(0);
    if (pos !== tokens.length || !Number.isFinite(result))
        return null;

    if (Object.is(result, -0))
        return 0;
    const rounded = Number(result.toPrecision(12));
    return Number.isFinite(rounded) ? rounded : result;
}

function formatMathDisplay(value) {
    if (!Number.isFinite(value))
        return '';
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e12 || abs < 1e-6)) {
        return value.toExponential(6).replace(/\.?0+e/, 'e');
    }
    if (Number.isInteger(value)) {
        return value.toLocaleString('en-US');
    }
    const fixed = Number(value.toPrecision(12));
    return String(fixed);
}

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

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined && text !== null)
        node.textContent = String(text);
    return node;
}

/**
 * Simple subsequence + substring fuzzy matcher.
 * Returns a positive score when matched, or 0 when unmatched.
 */
function fuzzyScore(query, candidate) {
    const q = String(query || '').trim().toLowerCase();
    const text = String(candidate || '').trim().toLowerCase();
    if (!q || !text)
        return 0;
    if (text === q)
        return 1000;
    if (text.startsWith(q))
        return 700 + Math.min(200, Math.round((q.length / text.length) * 200));

    const idx = text.indexOf(q);
    if (idx !== -1) {
        const boundaryBonus = idx === 0 || /[\s/_.-]/.test(text[idx - 1]) ? 120 : 0;
        return 420 + boundaryBonus - Math.min(180, idx * 4);
    }

    // Subsequence match for short ASCII queries (e.g. "vsc" -> "VS Code", "cgpt" -> "ChatGPT")
    if (q.length >= 2) {
        let qi = 0;
        let streak = 0;
        let bestStreak = 0;
        let firstMatch = -1;
        for (let ti = 0; ti < text.length && qi < q.length; ti += 1) {
            if (text[ti] === q[qi]) {
                if (firstMatch === -1)
                    firstMatch = ti;
                qi += 1;
                streak += 1;
                if (streak > bestStreak)
                    bestStreak = streak;
            } else {
                streak = 0;
            }
        }
        if (qi === q.length) {
            const density = q.length / Math.max(1, text.length - firstMatch);
            if (density >= 0.22 || bestStreak >= 2) {
                return Math.round(140 + bestStreak * 28 + density * 90);
            }
        }
    }
    return 0;
}

function flattenLaunchers(raw) {
    if (!raw)
        return [];
    if (Array.isArray(raw))
        return raw.filter(item => item && typeof item === 'object');
    const lists = [];
    for (const key of ['web', 'desktop', 'apps', 'custom', 'items', 'launchers']) {
        if (Array.isArray(raw[key]))
            lists.push(...raw[key]);
    }
    const seen = new Set();
    const merged = [];
    for (const item of lists) {
        if (!item || typeof item !== 'object')
            continue;
        const dedupKey = item.id || `${item.name || ''}:${item.target || item.url || ''}`;
        if (seen.has(dedupKey))
            continue;
        seen.add(dedupKey);
        merged.push(item);
    }
    return merged;
}

async function copyTextWithFallback(api, text) {
    const str = String(text ?? '');
    if (!str)
        return false;
    if (typeof api?.copyToClipboard === 'function') {
        try {
            await api.copyToClipboard(str);
            return true;
        } catch {
            // Fall through
        }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(str);
            return true;
        } catch {
            // Fall through
        }
    }
    if (typeof document !== 'undefined' && document.body) {
        const ta = document.createElement('textarea');
        ta.value = str;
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

async function readLatestClipboardText(api) {
    if (typeof api?.getClipboardHistory === 'function') {
        try {
            const history = await api.getClipboardHistory();
            const list = Array.isArray(history)
                ? history
                : (Array.isArray(history?.history) ? history.history : []);
            const first = list.find(entry => typeof (entry?.text ?? entry) === 'string' && String(entry?.text ?? entry).trim());
            if (first) {
                return typeof first === 'string' ? first.trim() : String(first.text).trim();
            }
        } catch {
            // Fall through to navigator clipboard
        }
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        try {
            const clip = await navigator.clipboard.readText();
            if (typeof clip === 'string' && clip.trim())
                return clip.trim();
        } catch {
            // Ignore clipboard permission errors
        }
    }
    return '';
}

function detectMostlyChinese(text) {
    const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const latin = (text.match(/[a-zA-Z]/g) || []).length;
    return cjk >= latin && cjk > 0;
}

const SPOTLIGHT_FALLBACK_CSS = `
:where(.ai-pet-spotlight) {
    --spotlight-accent: var(--ai-pet-accent, #c3b9f5);
    position: fixed;
    left: 50%;
    top: 13vh;
    transform: translateX(-50%);
    z-index: 56;
    width: 540px;
    max-width: calc(100vw - 32px);
    display: flex;
    flex-direction: column;
    pointer-events: auto;
    color: #f6f5f4;
    font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, -apple-system, sans-serif;
    background: linear-gradient(160deg, rgba(26, 24, 42, 0.94), rgba(16, 15, 28, 0.96));
    border: 1px solid color-mix(in srgb, var(--spotlight-accent) 48%, rgba(255, 255, 255, 0.16));
    border-radius: 18px;
    box-shadow:
        0 26px 68px rgba(4, 4, 12, 0.68),
        0 0 0 1px rgba(255, 255, 255, 0.06) inset,
        0 0 34px color-mix(in srgb, var(--spotlight-accent) 22%, transparent);
    backdrop-filter: blur(22px) saturate(145%);
    -webkit-backdrop-filter: blur(22px) saturate(145%);
    overflow: hidden;
    animation: ai-pet-spotlight-in 150ms cubic-bezier(0.22, 1, 0.36, 1);
}
:where(.ai-pet-spotlight.is-hidden) {
    display: none;
}
@keyframes ai-pet-spotlight-in {
    from {
        opacity: 0;
        transform: translateX(-50%) translateY(-10px) scale(0.97);
    }
    to {
        opacity: 1;
        transform: translateX(-50%) translateY(0) scale(1);
    }
}
:where(.ai-pet-spotlight-input-row) {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 13px 15px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.09);
    background: rgba(255, 255, 255, 0.025);
}
:where(.ai-pet-spotlight-pet-badge) {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 700;
    color: #ffffff;
    background: color-mix(in srgb, var(--spotlight-accent) 22%, rgba(255, 255, 255, 0.06));
    border: 1px solid color-mix(in srgb, var(--spotlight-accent) 55%, rgba(255, 255, 255, 0.16));
    flex-shrink: 0;
    white-space: nowrap;
}
:where(.ai-pet-spotlight-input) {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    color: #ffffff;
    font-size: 14.5px;
    font-weight: 500;
    font-family: inherit;
    caret-color: var(--spotlight-accent);
    user-select: text;
    -webkit-user-select: text;
}
:where(.ai-pet-spotlight-input)::placeholder {
    color: rgba(246, 245, 244, 0.44);
    font-size: 13px;
}
:where(.ai-pet-spotlight-clear) {
    appearance: none;
    border: none;
    background: rgba(255, 255, 255, 0.09);
    color: rgba(246, 245, 244, 0.8);
    width: 22px;
    height: 22px;
    border-radius: 999px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    flex-shrink: 0;
    transition: background-color 120ms ease, color 120ms ease;
}
:where(.ai-pet-spotlight-clear:hover) {
    background: rgba(255, 255, 255, 0.18);
    color: #ffffff;
}
:where(.ai-pet-spotlight-clear.is-hidden) {
    display: none;
}
:where(.ai-pet-spotlight-kbd) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px 6px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.03em;
    color: rgba(246, 245, 244, 0.65);
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.14);
    flex-shrink: 0;
    cursor: pointer;
}
:where(.ai-pet-spotlight-toast) {
    padding: 6px 15px;
    font-size: 11.5px;
    font-weight: 600;
    color: #e8f6ff;
    background: color-mix(in srgb, var(--spotlight-accent) 20%, rgba(16, 22, 38, 0.85));
    border-bottom: 1px solid color-mix(in srgb, var(--spotlight-accent) 40%, transparent);
}
:where(.ai-pet-spotlight-toast.is-hidden) {
    display: none;
}
:where(.ai-pet-spotlight-toast.is-warn) {
    color: #ffd89b;
    background: rgba(66, 44, 16, 0.82);
    border-bottom-color: rgba(255, 190, 92, 0.45);
}
:where(.ai-pet-spotlight-chips) {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    padding: 12px 14px 14px;
}
:where(.ai-pet-spotlight-chips.is-hidden) {
    display: none;
}
:where(.ai-pet-spotlight-chip) {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.055);
    color: #f2f1f7;
    border-radius: 999px;
    padding: 6px 11px;
    font-size: 12px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: transform 110ms ease, border-color 120ms ease, background-color 120ms ease;
}
:where(.ai-pet-spotlight-chip:hover) {
    transform: translateY(-1px);
    border-color: color-mix(in srgb, var(--spotlight-accent) 68%, rgba(255, 255, 255, 0.2));
    background: color-mix(in srgb, var(--spotlight-accent) 18%, rgba(255, 255, 255, 0.08));
}
:where(.ai-pet-spotlight-chip:active) {
    transform: translateY(0);
}
:where(.ai-pet-spotlight-results) {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px 10px;
    max-height: min(360px, 56vh);
    overflow-y: auto;
}
:where(.ai-pet-spotlight-results.is-hidden) {
    display: none;
}
:where(.ai-pet-spotlight-math-card) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 13px 14px;
    border-radius: 13px;
    background: linear-gradient(
        135deg,
        color-mix(in srgb, var(--spotlight-accent) 22%, rgba(255, 255, 255, 0.06)),
        rgba(255, 255, 255, 0.04)
    );
    border: 1px solid color-mix(in srgb, var(--spotlight-accent) 58%, rgba(255, 255, 255, 0.16));
    cursor: pointer;
}
:where(.ai-pet-spotlight-math-main) {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}
:where(.ai-pet-spotlight-math-expr) {
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.66);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
:where(.ai-pet-spotlight-math-val) {
    font-size: 24px;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #ffffff;
    font-variant-numeric: tabular-nums;
    user-select: text;
    -webkit-user-select: text;
}
:where(.ai-pet-spotlight-copy-btn) {
    appearance: none;
    border: 1px solid color-mix(in srgb, var(--spotlight-accent) 60%, rgba(255, 255, 255, 0.2));
    background: color-mix(in srgb, var(--spotlight-accent) 26%, rgba(255, 255, 255, 0.08));
    color: #ffffff;
    border-radius: 10px;
    padding: 7px 12px;
    font-size: 12px;
    font-weight: 700;
    font-family: inherit;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 120ms ease, transform 110ms ease;
}
:where(.ai-pet-spotlight-copy-btn:hover) {
    background: color-mix(in srgb, var(--spotlight-accent) 40%, rgba(255, 255, 255, 0.12));
    transform: translateY(-1px);
}
:where(.ai-pet-spotlight-hint-card) {
    padding: 12px 14px;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px dashed rgba(255, 255, 255, 0.16);
    color: rgba(246, 245, 244, 0.65);
    font-size: 12px;
}
:where(.ai-pet-spotlight-row) {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 11px;
    border-radius: 11px;
    border: 1px solid transparent;
    background: transparent;
    color: #f6f5f4;
    cursor: pointer;
    text-align: left;
    width: 100%;
    font-family: inherit;
    transition: background-color 100ms ease, border-color 100ms ease;
}
:where(.ai-pet-spotlight-row:hover),
:where(.ai-pet-spotlight-row.is-active) {
    background: color-mix(in srgb, var(--spotlight-accent) 18%, rgba(255, 255, 255, 0.06));
    border-color: color-mix(in srgb, var(--spotlight-accent) 52%, rgba(255, 255, 255, 0.14));
}
:where(.ai-pet-spotlight-row-icon) {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.07);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    flex-shrink: 0;
}
:where(.ai-pet-spotlight-row-body) {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
}
:where(.ai-pet-spotlight-row-title) {
    font-size: 13px;
    font-weight: 600;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
:where(.ai-pet-spotlight-row-sub) {
    font-size: 11px;
    color: rgba(246, 245, 244, 0.58);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
:where(.ai-pet-spotlight-row-tag) {
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 700;
    color: rgba(246, 245, 244, 0.78);
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
    flex-shrink: 0;
}
:where(.ai-pet-spotlight-footer) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 14px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(8, 8, 16, 0.38);
    font-size: 10.5px;
    color: rgba(246, 245, 244, 0.52);
}
`;

function ensureSpotlightStyles() {
    if (typeof document === 'undefined' || !document.head)
        return;
    if (document.getElementById(STYLE_ELEMENT_ID))
        return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = SPOTLIGHT_FALLBACK_CSS;
    document.head.appendChild(style);
}

export class SpotlightBar {
    constructor({
        api = null,
        locale = 'zh-CN',
        onClose = () => {},
        onCommand = () => {},
        onAskAi = () => {},
        onCaptureAsk = () => {},
    } = {}) {
        this._api = api;
        this._locale = resolveLocale(locale ?? 'auto');
        this._onClose = typeof onClose === 'function' ? onClose : () => {};
        this._onCommand = typeof onCommand === 'function' ? onCommand : () => {};
        this._onAskAi = typeof onAskAi === 'function' ? onAskAi : () => {};
        this._onCaptureAsk = typeof onCaptureAsk === 'function' ? onCaptureAsk : () => {};

        this._petId = 'codex';
        this._open = false;
        this._destroyed = false;
        this._query = '';
        this._results = [];
        this._activeIndex = 0;
        this._launchers = [...FALLBACK_LAUNCHERS];
        this._launchersLoadedAt = 0;
        this._timers = new Set();

        ensureSpotlightStyles();

        this.element = el('div', 'ai-pet-spotlight is-hidden');
        this.element.setAttribute('role', 'dialog');
        this.element.setAttribute('aria-modal', 'true');
        this.element.setAttribute('aria-label', 'AI Pet Spotlight');

        this._buildDom();
        this._bindEvents();
        this._syncTheme();
        this._renderAll();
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

    _buildDom() {
        const inputRow = el('div', 'ai-pet-spotlight-input-row');

        this._petBadgeEl = el('span', 'ai-pet-spotlight-pet-badge');
        this._inputEl = el('input', 'ai-pet-spotlight-input');
        this._inputEl.type = 'text';
        this._inputEl.autocomplete = 'off';
        this._inputEl.spellcheck = false;

        this._clearBtnEl = el('button', 'ai-pet-spotlight-clear is-hidden', '✕');
        this._clearBtnEl.type = 'button';

        this._escKbdEl = el('button', 'ai-pet-spotlight-kbd', 'ESC');
        this._escKbdEl.type = 'button';

        inputRow.append(this._petBadgeEl, this._inputEl, this._clearBtnEl, this._escKbdEl);

        this._toastEl = el('div', 'ai-pet-spotlight-toast is-hidden');
        this._chipsEl = el('div', 'ai-pet-spotlight-chips');
        this._resultsEl = el('div', 'ai-pet-spotlight-results is-hidden');
        this._footerEl = el('div', 'ai-pet-spotlight-footer');

        this.element.append(
            inputRow,
            this._toastEl,
            this._chipsEl,
            this._resultsEl,
            this._footerEl,
        );
    }

    _bindEvents() {
        this._onInput = () => {
            this._query = this._inputEl.value;
            this._activeIndex = 0;
            this._clearToast();
            this._renderBody();
        };

        this._onInputKeyDown = (event) => {
            if (!this._open)
                return;
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                this.close();
                return;
            }
            if (event.key === 'ArrowDown') {
                if (this._results.length > 0) {
                    event.preventDefault();
                    this._activeIndex = (this._activeIndex + 1) % this._results.length;
                    this._syncActiveRow();
                }
                return;
            }
            if (event.key === 'ArrowUp') {
                if (this._results.length > 0) {
                    event.preventDefault();
                    this._activeIndex = (this._activeIndex - 1 + this._results.length) % this._results.length;
                    this._syncActiveRow();
                }
                return;
            }
            if (event.key === 'Enter') {
                event.preventDefault();
                if (this._results.length > 0) {
                    const target = this._results[this._activeIndex] ?? this._results[0];
                    if (target)
                        void this._executeResult(target);
                }
            }
        };

        this._onDocKeyDown = (event) => {
            if (this._open && event.key === 'Escape') {
                event.preventDefault();
                this.close();
            }
        };

        this._onDocMouseDown = (event) => {
            if (!this._open)
                return;
            if (!this.element.contains(event.target)) {
                this.close();
            }
        };

        this._inputEl.addEventListener('input', this._onInput);
        this._inputEl.addEventListener('keydown', this._onInputKeyDown);
        this._clearBtnEl.addEventListener('click', () => {
            this._query = '';
            this._inputEl.value = '';
            this._activeIndex = 0;
            this._clearToast();
            this._renderBody();
            this._inputEl.focus();
        });
        this._escKbdEl.addEventListener('click', () => this.close());

        if (typeof document !== 'undefined') {
            document.addEventListener('keydown', this._onDocKeyDown);
            document.addEventListener('mousedown', this._onDocMouseDown);
        }
    }

    _syncTheme() {
        const meta = PROVIDER_META[normalizePetId(this._petId)];
        if (meta?.accent) {
            this.element.style.setProperty('--spotlight-accent', meta.accent);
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
                if (this._toastEl.textContent === stamp)
                    this._clearToast();
            }, autoHideMs);
        }
    }

    _clearToast() {
        this._toastEl.textContent = '';
        this._toastEl.classList.add('is-hidden');
        this._toastEl.classList.remove('is-warn');
    }

    async _loadLaunchers(force = false) {
        if (typeof this._api?.getLaunchers !== 'function')
            return;
        const now = Date.now();
        if (!force && now - this._launchersLoadedAt < 20_000 && this._launchers.length > 0)
            return;
        try {
            const raw = await this._api.getLaunchers();
            const items = flattenLaunchers(raw);
            if (!this._destroyed && items.length > 0) {
                this._launchers = items;
                this._launchersLoadedAt = Date.now();
                if (this._open && this._query.trim()) {
                    this._renderBody();
                }
            }
        } catch {
            // Keep fallback launchers
        }
    }

    _renderAll() {
        const petId = normalizePetId(this._petId);
        const avatar = PET_AVATARS[petId] || '✨';
        this._petBadgeEl.textContent = `${avatar} ${petDisplayName(petId, this._locale)}`;
        this._inputEl.placeholder = this._L(
            '输入提问、= 数学计算、/ 指令，或搜索网页/应用… (Esc 关闭)',
            'Ask pet, = calculate, / commands, or search apps/web… (Esc to close)',
        );
        this._clearBtnEl.title = this._L('清空', 'Clear');
        this._escKbdEl.title = this._L('关闭 (Esc)', 'Close (Esc)');

        this._renderChips();
        this._renderFooter();
        this._renderBody();
    }

    _renderChips() {
        this._chipsEl.replaceChildren();
        for (const chip of QUICK_CHIPS) {
            const btn = el('button', 'ai-pet-spotlight-chip');
            btn.type = 'button';
            btn.dataset.chipId = chip.id;
            btn.textContent = `${chip.icon} ${this._L(chip.zh, chip.en)}`;
            btn.addEventListener('click', () => {
                void this._handleChipClick(chip.id);
            });
            this._chipsEl.appendChild(btn);
        }
    }

    _renderFooter() {
        this._footerEl.replaceChildren();
        const left = el('span', '', this._L(
            '↑↓ 选择  ·  Enter 执行  ·  = 计算  ·  / 指令',
            '↑↓ Navigate  ·  Enter Run  ·  = Math  ·  / Commands',
        ));
        const right = el('span', '', this._L('AI 桌宠 Spotlight', 'AI Pet Spotlight'));
        this._footerEl.append(left, right);
    }

    _computeResults(rawQuery) {
        const trimmed = String(rawQuery || '').trim();
        if (!trimmed)
            return [];

        // 1. Live math calculation (`= ...`)
        if (trimmed.startsWith('=')) {
            const expr = trimmed.slice(1).trim();
            const val = evaluateQuickMath(expr);
            if (val !== null) {
                return [{
                    kind: 'math',
                    expr,
                    value: val,
                    rawValue: String(val),
                    displayValue: formatMathDisplay(val),
                }];
            }
            return [{
                kind: 'math-hint',
                expr,
            }];
        }

        // 2. Slash commands (`/ ...`)
        if (trimmed.startsWith('/')) {
            const q = trimmed.toLowerCase();
            const qNoSlash = q.slice(1).trim();
            const scored = [];
            for (const cmd of SLASH_COMMANDS) {
                let score = 0;
                if (!qNoSlash) {
                    score = 500;
                } else {
                    const fields = [cmd.slash, cmd.command, cmd.zh, cmd.en, ...(cmd.keywords || [])];
                    for (const field of fields) {
                        const s = Math.max(fuzzyScore(q, field), fuzzyScore(qNoSlash, field));
                        if (s > score)
                            score = s;
                    }
                }
                if (score > 0) {
                    scored.push({ kind: 'command', cmd, score });
                }
            }
            scored.sort((a, b) => b.score - a.score);
            return scored;
        }

        // 3. Free text: fuzzy-match launchers + default Ask Pet row
        const launcherMatches = [];
        for (const item of this._launchers) {
            if (!item || typeof item !== 'object')
                continue;
            const fields = [
                item.name,
                item.id,
                item.target,
                item.url,
                item.category,
            ];
            let best = 0;
            for (const f of fields) {
                const s = fuzzyScore(trimmed, f);
                if (s > best)
                    best = s;
            }
            if (best >= 220) {
                // Prefer installed apps slightly over uninstalled entries
                const installBoost = item.installed === false ? -40 : 20;
                launcherMatches.push({
                    kind: 'launcher',
                    item,
                    score: best + installBoost,
                });
            }
        }
        launcherMatches.sort((a, b) => b.score - a.score);
        const topLaunchers = launcherMatches.slice(0, 6);

        const askRow = {
            kind: 'ask',
            query: trimmed,
        };

        if (topLaunchers.length > 0 && topLaunchers[0].score >= 380) {
            return [...topLaunchers, askRow];
        }
        return [askRow, ...topLaunchers];
    }

    _renderBody() {
        const trimmed = this._query.trim();
        this._clearBtnEl.classList.toggle('is-hidden', !this._query);

        if (!trimmed) {
            this._results = [];
            this._activeIndex = 0;
            this._chipsEl.classList.remove('is-hidden');
            this._resultsEl.classList.add('is-hidden');
            this._resultsEl.replaceChildren();
            return;
        }

        this._chipsEl.classList.add('is-hidden');
        this._resultsEl.classList.remove('is-hidden');
        this._results = this._computeResults(trimmed);

        if (this._activeIndex >= this._results.length)
            this._activeIndex = 0;

        this._resultsEl.replaceChildren();

        if (this._results.length === 0) {
            const empty = el('div', 'ai-pet-spotlight-hint-card', this._L(
                '未找到匹配指令，试试输入 / 查看所有快捷指令',
                'No matching commands — type / to browse all commands',
            ));
            this._resultsEl.appendChild(empty);
            return;
        }

        this._results.forEach((entry, index) => {
            if (entry.kind === 'math') {
                const card = el('div', 'ai-pet-spotlight-math-card');
                card.dataset.index = String(index);

                const main = el('div', 'ai-pet-spotlight-math-main');
                main.append(
                    el('div', 'ai-pet-spotlight-math-expr', `${entry.expr} =`),
                    el('div', 'ai-pet-spotlight-math-val', entry.displayValue),
                );

                const copyBtn = el('button', 'ai-pet-spotlight-copy-btn', this._L('📋 复制结果', '📋 Copy'));
                copyBtn.type = 'button';
                copyBtn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    void this._executeResult(entry);
                });

                card.addEventListener('click', () => {
                    void this._executeResult(entry);
                });
                card.append(main, copyBtn);
                this._resultsEl.appendChild(card);
                return;
            }

            if (entry.kind === 'math-hint') {
                const hint = el('div', 'ai-pet-spotlight-hint-card', this._L(
                    '输入算式即可实时计算，支持 + - * / % ^ ( )，例如：= (1024 * 8) + 256',
                    'Type an expression for live math (+ - * / % ^ ( )), e.g. = (1024 * 8) + 256',
                ));
                this._resultsEl.appendChild(hint);
                return;
            }

            const row = el('button', `ai-pet-spotlight-row${index === this._activeIndex ? ' is-active' : ''}`);
            row.type = 'button';
            row.dataset.index = String(index);

            let iconText = '✨';
            let titleText = '';
            let subText = '';
            let tagText = '';

            if (entry.kind === 'command') {
                const cmd = entry.cmd;
                iconText = cmd.icon;
                titleText = `${cmd.slash}  ·  ${this._L(cmd.zh, cmd.en)}`;
                subText = this._L(cmd.descZh, cmd.descEn);
                tagText = this._L('指令', 'CMD');
            } else if (entry.kind === 'launcher') {
                const item = entry.item;
                iconText = item.icon || (item.kind === 'web' ? '🌐' : '🚀');
                titleText = item.name || item.id || 'App';
                subText = item.target || item.url || '';
                tagText = item.kind === 'web'
                    ? this._L('网页', 'WEB')
                    : (item.kind === 'folder' ? this._L('目录', 'DIR') : this._L('应用', 'APP'));
            } else if (entry.kind === 'ask') {
                iconText = '💬';
                titleText = this._L(`直接问桌宠：${entry.query}`, `Ask Pet: ${entry.query}`);
                subText = this._L(
                    `立即发送给 ${petDisplayName(this._petId, this._locale)} 并打开对话`,
                    `Send immediately to ${petDisplayName(this._petId, this._locale)}`,
                );
                tagText = 'AI';
            }

            const iconEl = el('span', 'ai-pet-spotlight-row-icon', iconText);
            const bodyEl = el('span', 'ai-pet-spotlight-row-body');
            bodyEl.append(
                el('span', 'ai-pet-spotlight-row-title', titleText),
                el('span', 'ai-pet-spotlight-row-sub', subText),
            );
            const tagEl = el('span', 'ai-pet-spotlight-row-tag', tagText);

            row.append(iconEl, bodyEl, tagEl);
            row.addEventListener('mouseenter', () => {
                this._activeIndex = index;
                this._syncActiveRow();
            });
            row.addEventListener('click', () => {
                void this._executeResult(entry);
            });

            this._resultsEl.appendChild(row);
        });
    }

    _syncActiveRow() {
        const rows = this._resultsEl.querySelectorAll('.ai-pet-spotlight-row');
        rows.forEach((node) => {
            const idx = Number(node.dataset.index);
            const isActive = idx === this._activeIndex;
            node.classList.toggle('is-active', isActive);
            if (isActive && typeof node.scrollIntoView === 'function') {
                node.scrollIntoView({ block: 'nearest' });
            }
        });
    }

    async _executeResult(entry) {
        if (!entry || this._destroyed)
            return;

        if (entry.kind === 'math') {
            const copied = await copyTextWithFallback(this._api, entry.rawValue);
            this._showToast(
                copied
                    ? this._L(`✓ 已复制计算结果：${entry.displayValue}`, `✓ Copied result: ${entry.displayValue}`)
                    : this._L('复制失败，请手动选中复制', 'Copy failed — please copy manually'),
                { warn: !copied, autoHideMs: 2200 },
            );
            return;
        }

        if (entry.kind === 'math-hint')
            return;

        if (entry.kind === 'command') {
            const cmd = entry.cmd;
            if (cmd.command === 'capture') {
                await this._runCaptureAndAsk();
                return;
            }
            const payload = {
                petId: this._petId,
                arg: cmd.arg ?? null,
                skinId: cmd.skinId ?? null,
                raw: cmd.slash,
            };
            this.close();
            this._onCommand(cmd.command, payload);
            return;
        }

        if (entry.kind === 'launcher') {
            const item = entry.item;
            try {
                if (typeof this._api?.launchItem === 'function') {
                    await this._api.launchItem(item.id || item);
                } else if (item.kind === 'web' && (item.url || item.target) && typeof this._api?.openExternal === 'function') {
                    await this._api.openExternal(item.url || item.target);
                }
            } catch (err) {
                this._showToast(
                    this._L(`启动失败：${err?.message || String(err)}`, `Launch failed: ${err?.message || String(err)}`),
                    { warn: true },
                );
                return;
            }
            this.close();
            return;
        }

        if (entry.kind === 'ask') {
            const question = entry.query;
            const petId = this._petId;
            this.close();
            this._onAskAi(petId, question);
        }
    }

    async _runCaptureAndAsk() {
        if (typeof this._api?.captureScreen !== 'function') {
            this._showToast(
                this._L('当前环境暂不支持一键截屏', 'Screen capture is unavailable in this environment'),
                { warn: true },
            );
            return;
        }

        this._showToast(this._L('📸 正在截取屏幕…', '📸 Capturing screen…'), { autoHideMs: 0 });
        try {
            const res = await this._api.captureScreen();
            const imageDataUrl = typeof res === 'string'
                ? res
                : (res?.imageDataUrl || res?.dataUrl || res?.image || '');
            if (!imageDataUrl) {
                this._showToast(
                    this._L('截屏失败，请稍后重试', 'Screen capture failed, please try again'),
                    { warn: true },
                );
                return;
            }
            const petId = this._petId;
            const prompt = this._L(
                '帮我看看这张屏幕截图里有什么，如果有问题或可以改进的地方请告诉我：',
                'Please inspect this screenshot and help explain or debug what is on screen:',
            );
            this.close();
            this._onCaptureAsk(petId, imageDataUrl, prompt);
        } catch (err) {
            this._showToast(
                this._L(`截屏出错：${err?.message || String(err)}`, `Capture error: ${err?.message || String(err)}`),
                { warn: true },
            );
        }
    }

    async _handleChipClick(chipId) {
        if (this._destroyed)
            return;
        const petId = this._petId;

        if (chipId === 'translate-clipboard') {
            const clip = await readLatestClipboardText(this._api);
            if (!clip) {
                this._showToast(
                    this._L('剪贴板里还没有文本内容哦', 'Clipboard has no text to translate'),
                    { warn: true },
                );
                return;
            }
            const isZh = detectMostlyChinese(clip);
            const prompt = isZh
                ? `请将以下中文自然流畅地翻译为英文：\n\n${clip}`
                : `请将以下内容自然准确地翻译为简体中文：\n\n${clip}`;
            this.close();
            this._onAskAi(petId, prompt);
            return;
        }

        if (chipId === 'explain-clipboard') {
            const clip = await readLatestClipboardText(this._api);
            if (!clip) {
                this._showToast(
                    this._L('剪贴板里还没有代码或报错文本哦', 'Clipboard has no code or error text'),
                    { warn: true },
                );
                return;
            }
            const prompt = this._L(
                `请帮我分析解释下面这段报错或代码，并给出清晰的解决建议：\n\n\`\`\`\n${clip}\n\`\`\``,
                `Please explain and help debug this error or code snippet:\n\n\`\`\`\n${clip}\n\`\`\``,
            );
            this.close();
            this._onAskAi(petId, prompt);
            return;
        }

        if (chipId === 'capture-ask') {
            await this._runCaptureAndAsk();
            return;
        }

        if (chipId === 'pomodoro-25') {
            this.close();
            this._onCommand('pomodoro', { petId, minutes: 25, autoStart: true });
            return;
        }

        if (chipId === 'chase-cursor') {
            this.close();
            this._onCommand('chase', { petId });
            return;
        }

        if (chipId === 'daily-checkin') {
            if (typeof this._api?.dailyCheckIn === 'function') {
                try {
                    const res = await this._api.dailyCheckIn();
                    const reward = Number(res?.rewardCoins ?? res?.reward ?? res?.coinsEarned ?? res?.coins ?? 0);
                    const bonus = Number(res?.bonusCoins ?? 0);
                    const totalReward = reward + bonus;
                    const streak = Number(res?.streak ?? res?.days ?? 1);
                    const already = Boolean(res?.alreadyCheckedIn || res?.alreadyDone || res?.ok === false);
                    if (already) {
                        this._showToast(
                            this._L(
                                `今日已经签到过啦 ✓（连续 ${streak} 天）`,
                                `Already checked in today ✓ (${streak}-day streak)`,
                            ),
                        );
                    } else {
                        this._showToast(
                            this._L(
                                `✨ 签到成功！+${totalReward || 15} 🪙（连续 ${streak} 天）`,
                                `✨ Checked in! +${totalReward || 15} 🪙 (${streak}-day streak)`,
                            ),
                        );
                        this._onCommand('checkin', { petId, result: res, reward: totalReward, streak });
                    }
                    return;
                } catch (err) {
                    this._showToast(
                        this._L(`签到失败：${err?.message || String(err)}`, `Check-in failed: ${err?.message || String(err)}`),
                        { warn: true },
                    );
                    return;
                }
            }
            this.close();
            this._onCommand('wardrobe', { petId, subTab: 'wardrobe', action: 'checkin' });
        }
    }

    get isOpen() {
        return Boolean(!this._destroyed && this._open);
    }

    open(petId) {
        if (this._destroyed)
            return;
        if (petId)
            this._petId = normalizePetId(petId);
        this._open = true;
        this._query = '';
        this._activeIndex = 0;
        this._inputEl.value = '';
        this._clearToast();
        this._syncTheme();
        this._renderAll();
        this.element.classList.remove('is-hidden');

        try {
            this._api?.setWindowFocusable?.(true);
        } catch {
            // Ignore in headless/test environments
        }

        void this._loadLaunchers();

        this._setTimer(() => {
            if (this._open && typeof this._inputEl?.focus === 'function') {
                this._inputEl.focus();
            }
        }, 16);
    }

    close() {
        if (this._destroyed || !this._open)
            return;
        this._open = false;
        this.element.classList.add('is-hidden');
        this._clearToast();
        try {
            this._inputEl?.blur?.();
        } catch {
            // Ignore
        }
        try {
            this._onClose();
        } catch (err) {
            console.error('[spotlightBar] onClose error:', err);
        }
    }

    toggle(petId) {
        if (this.isOpen) {
            this.close();
        } else {
            this.open(petId);
        }
    }

    setLocale(locale) {
        const next = resolveLocale(locale ?? 'auto');
        if (next === this._locale)
            return;
        this._locale = next;
        this._renderAll();
    }

    destroy() {
        this._destroyed = true;
        this._open = false;
        for (const id of this._timers)
            clearTimeout(id);
        this._timers.clear();

        if (typeof document !== 'undefined') {
            document.removeEventListener('keydown', this._onDocKeyDown);
            document.removeEventListener('mousedown', this._onDocMouseDown);
        }
        this._inputEl?.removeEventListener('input', this._onInput);
        this._inputEl?.removeEventListener('keydown', this._onInputKeyDown);
        this.element.replaceChildren();
        this.element?.remove?.();
    }
}
