import { PROVIDER_META } from '../shared/constants.js';
import { resolveLocale } from '../shared/i18n.js';

const STYLE_ELEMENT_ID = 'ai-pet-mini-games-styles';
const STORAGE_BEST_2048 = 'ai-pet:best2048';
const STORAGE_BEST_WPM = 'ai-pet:bestWpm';
const TYPING_DURATION_MS = 30_000;

const PET_AVATARS = Object.freeze({
    codex: '🐉',
    antigravity: '🐱',
    claude: '🦊',
    cursor: '🦉',
    copilot: '🐕',
});

const RPS_CHOICES = Object.freeze([
    { id: 'rock', emoji: '✊', zh: '石头', en: 'Rock' },
    { id: 'scissors', emoji: '✌️', zh: '剪刀', en: 'Scissors' },
    { id: 'paper', emoji: '🖐️', zh: '布', en: 'Paper' },
]);

const RPS_BEATS = Object.freeze({
    rock: 'scissors',
    scissors: 'paper',
    paper: 'rock',
});

const RPS_BANTER = Object.freeze({
    codex: {
        win: {
            zh: ['嗷呜…竟然被你预判了！龙娘甘拜下风～', '好厉害！这一局算你赢，金币归你啦！'],
            en: ['Whoa, you read my move! Dragon concedes this round~', 'Nice play! Take the coins, you earned it!'],
        },
        lose: {
            zh: ['哼哼，龙瞳早已看穿一切！再来一局？', '哈哈，这次是龙娘赢咯～不服再战！'],
            en: ['Hehe, dragon eyes saw right through you! Rematch?', 'Dragon wins this round! Dare to try again?'],
        },
        draw: {
            zh: ['哇，心有灵犀！平局再来～', '默契满分！我们想到一块去啦！'],
            en: ['Great minds think alike! Draw — go again~', 'Total sync! A tie!'],
        },
    },
    antigravity: {
        win: {
            zh: ['喵呜！我的猫爪慢了半拍…奖励你小鱼干金币！', '被你看穿啦喵～下次我可不会让着你！'],
            en: ['Meow! My paws were too slow… here are your coins!', 'Caught me! Next time I will not go easy, nya~'],
        },
        lose: {
            zh: ['喵哈哈～猫娘大获全胜！摸摸头安慰你一下～', '耶！反重力猫拳命中！再来一盘喵？'],
            en: ['Meow-haha! Cat wins! Sending comforting headpats~', 'Antigravity paw strikes again! One more round?'],
        },
        draw: {
            zh: ['喵？出得一模一样耶！再猜一次～', '平手喵！咱俩同步率 100%！'],
            en: ['Nya? Exact same move! Let us go again~', 'Tie! 100% paw synchronization!'],
        },
    },
    claude: {
        win: {
            zh: ['不愧是你，推理比狐狸还缜密～收好奖励！', '精彩的对局，我心服口服！'],
            en: ['Sharp deduction — even sharper than a fox! Take your reward!', 'Well played, I concede gracefully!'],
        },
        lose: {
            zh: ['狐狸的小计谋奏效了哦～要不要再来一回合？', '这一招我早有准备呢，继续挑战吧！'],
            en: ['A little fox strategy paid off~ Ready for round two?', 'Calculated! Want a rematch?'],
        },
        draw: {
            zh: ['势均力敌的博弈呢，再来一局分胜负吧！', '平局！看来我们的思考频率一致～'],
            en: ['Evenly matched! Shall we break the tie?', 'A draw — our wavelengths match!'],
        },
    },
    cursor: {
        win: {
            zh: ['咕咕！你的手速比自动补全还快！', '完美命中！鸮灵为你奉上奖励～'],
            en: ['Hoo! Faster than Tab autocomplete!', 'Bullseye! Owl awards you shiny coins~'],
        },
        lose: {
            zh: ['咕嘿嘿，我的夜间视力可不是盖的！', '被我预测到下一行啦～再来一次？'],
            en: ['Hoo-hehe, night vision predicted your move!', 'Predicted your next token~ Rematch?'],
        },
        draw: {
            zh: ['咕？完全同步！再试一次吧！', '平局！双倍默契～'],
            en: ['Hoo? Identical move! Go again!', 'A tie — double synergy~'],
        },
    },
    copilot: {
        win: {
            zh: ['汪！干得漂亮，黄金搭档！奖励奉上～', '哇哦你赢啦！柴犬为你摇尾巴庆祝！'],
            en: ['Woof! Awesome win, co-pilot! Here is your loot~', 'You got me! Tail-wagging celebration!'],
        },
        lose: {
            zh: ['汪哈哈！这次副驾驶领先一步哦～', '柴犬小胜一局！再来切磋吧！'],
            en: ['Woof-haha! Co-pilot takes the lead this time~', 'Shiba snags the win! Another round?'],
        },
        draw: {
            zh: ['汪汪！搭档之间果然心意相通！', '平局啦！再来一局看看谁先破冰！'],
            en: ['Woof! True pair-programming telepathy!', 'Tie game! Let us run it back!'],
        },
    },
});

const DEV_WORDS = Object.freeze([
    'async', 'await', 'function', 'Promise', 'docker', 'kubernetes', 'typescript',
    'antigravity', 'refactor', 'websocket', 'algorithm', 'closure', 'middleware',
    'compiler', 'pipeline', 'electron', 'recursion', 'interface', 'generics',
    'snapshot', 'telemetry', 'gradient', 'protocol', 'endpoint', 'callback',
    'iterator', 'immutable', 'debounce', 'throttle', 'microservice', 'graphql',
    'postgres', 'terraform', 'webpack', 'bytecode', 'deadlock', 'mutex',
    'hashmap', 'runtime', 'sandbox', 'manifest', 'renderer', 'preload',
    'codex', 'claude', 'copilot', 'cursor', 'commit', 'rebase', 'hotfix',
    'deploy', 'container', 'cluster', 'schema', 'payload', 'vector',
    'token', 'stream', 'module', 'bundle', 'kernel', 'socket', 'cache',
    'syntax', 'linter', 'parser', 'server', 'worker', 'thread', 'matrix',
]);

const GAMES_FALLBACK_CSS = `
:where(.ai-pet-games-view) {
    --game-pet-accent: var(--ai-pet-accent, #c3b9f5);
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    gap: 8px;
    color: #f6f5f4;
    font-size: 12.5px;
    overflow: hidden;
}
:where(.ai-pet-games-tabs) {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
    flex-shrink: 0;
}
:where(.ai-pet-games-tab) {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.05);
    color: rgba(246, 245, 244, 0.78);
    border-radius: 9px;
    padding: 6px 6px;
    font-size: 11.5px;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}
:where(.ai-pet-games-tab:hover) {
    background: rgba(255, 255, 255, 0.1);
    color: #ffffff;
}
:where(.ai-pet-games-tab.is-active) {
    color: #ffffff;
    background: color-mix(in srgb, var(--game-pet-accent) 26%, rgba(255, 255, 255, 0.06));
    border-color: color-mix(in srgb, var(--game-pet-accent) 70%, transparent);
}
:where(.ai-pet-games-stage) {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
    gap: 8px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
}

/* ---- 2048 ---- */
:where(.ai-pet-g2048) {
    display: flex;
    flex-direction: column;
    gap: 8px;
}
:where(.ai-pet-g2048-top) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
}
:where(.ai-pet-g2048-scores) {
    display: flex;
    align-items: center;
    gap: 6px;
}
:where(.ai-pet-score-pill) {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 66px;
    padding: 4px 9px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    font-variant-numeric: tabular-nums;
}
:where(.ai-pet-score-label) {
    font-size: 9.5px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: rgba(246, 245, 244, 0.62);
}
:where(.ai-pet-score-val) {
    font-size: 14px;
    font-weight: 800;
    color: #ffffff;
}
:where(.ai-pet-g2048-board-wrap) {
    position: relative;
    width: 100%;
    max-width: 268px;
    margin: 0 auto;
    aspect-ratio: 1 / 1;
    border-radius: 12px;
    padding: 7px;
    background: rgba(12, 11, 20, 0.78);
    border: 1px solid rgba(255, 255, 255, 0.14);
    touch-action: none;
}
:where(.ai-pet-g2048-grid) {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-template-rows: repeat(4, minmax(0, 1fr));
    gap: 6px;
    width: 100%;
    height: 100%;
}
:where(.ai-pet-g2048-cell) {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.06);
    font-weight: 800;
    font-size: 18px;
    font-variant-numeric: tabular-nums;
    color: #f6f5f4;
    transition: background-color 110ms ease, transform 110ms ease, color 110ms ease;
}
:where(.ai-pet-g2048-cell.is-pop) {
    animation: ai-pet-tile-pop 160ms ease-out;
}
@keyframes ai-pet-tile-pop {
    0% { transform: scale(0.75); }
    65% { transform: scale(1.08); }
    100% { transform: scale(1); }
}
:where(.ai-pet-g2048-cell[data-val="2"]) { background: #3b3754; color: #f4f2ff; }
:where(.ai-pet-g2048-cell[data-val="4"]) { background: #4c4370; color: #ffffff; }
:where(.ai-pet-g2048-cell[data-val="8"]) { background: #d9824f; color: #ffffff; }
:where(.ai-pet-g2048-cell[data-val="16"]) { background: #e26d47; color: #ffffff; }
:where(.ai-pet-g2048-cell[data-val="32"]) { background: #e55858; color: #ffffff; }
:where(.ai-pet-g2048-cell[data-val="64"]) { background: #d63f57; color: #ffffff; }
:where(.ai-pet-g2048-cell[data-val="128"]) { background: #d4a644; color: #191624; font-size: 16px; }
:where(.ai-pet-g2048-cell[data-val="256"]) { background: #e3b942; color: #191624; font-size: 16px; box-shadow: 0 0 10px rgba(227, 185, 66, 0.35); }
:where(.ai-pet-g2048-cell[data-val="512"]) { background: #f0c942; color: #191624; font-size: 16px; box-shadow: 0 0 12px rgba(240, 201, 66, 0.45); }
:where(.ai-pet-g2048-cell[data-val="1024"]) { background: #62b6f0; color: #111522; font-size: 13.5px; box-shadow: 0 0 14px rgba(98, 182, 240, 0.5); }
:where(.ai-pet-g2048-cell[data-val="2048"]) { background: #7bf0a5; color: #0f2018; font-size: 13.5px; box-shadow: 0 0 16px rgba(123, 240, 165, 0.65); }
:where(.ai-pet-g2048-cell[data-val="super"]) { background: #d896ff; color: #170e24; font-size: 12.5px; box-shadow: 0 0 18px rgba(216, 150, 255, 0.7); }

:where(.ai-pet-g2048-overlay) {
    position: absolute;
    inset: 0;
    border-radius: 12px;
    background: rgba(16, 14, 28, 0.86);
    backdrop-filter: blur(4px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 14px;
    text-align: center;
}
:where(.ai-pet-g2048-overlay.is-hidden) {
    display: none;
}
:where(.ai-pet-g2048-overlay-title) {
    font-size: 16px;
    font-weight: 800;
    color: #ffffff;
}
:where(.ai-pet-g2048-overlay-sub) {
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.82);
}
:where(.ai-pet-g2048-overlay-btns) {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
}
:where(.ai-pet-g2048-dpad) {
    display: grid;
    grid-template-columns: repeat(3, 38px);
    grid-template-rows: repeat(2, 30px);
    gap: 4px;
    justify-content: center;
    align-items: center;
}
:where(.ai-pet-g2048-dir-btn) {
    width: 38px;
    height: 30px;
    padding: 0;
    font-size: 14px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
:where(.ai-pet-game-hint) {
    text-align: center;
    font-size: 11px;
    color: rgba(246, 245, 244, 0.6);
}

/* ---- RPS ---- */
:where(.ai-pet-rps) {
    display: flex;
    flex-direction: column;
    gap: 10px;
}
:where(.ai-pet-rps-stats) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
}
:where(.ai-pet-rps-streak) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: #f6f5f4;
}
:where(.ai-pet-rps-streak.is-hot) {
    background: rgba(255, 180, 84, 0.22);
    border-color: rgba(255, 180, 84, 0.65);
    color: #ffd58a;
}
:where(.ai-pet-rps-tally) {
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.74);
    font-variant-numeric: tabular-nums;
}
:where(.ai-pet-rps-arena) {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 8px;
    padding: 14px 10px;
    border-radius: 12px;
    background: rgba(12, 11, 20, 0.62);
    border: 1px solid rgba(255, 255, 255, 0.12);
    text-align: center;
}
:where(.ai-pet-rps-side) {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
}
:where(.ai-pet-rps-side-name) {
    font-size: 11px;
    font-weight: 600;
    color: rgba(246, 245, 244, 0.74);
}
:where(.ai-pet-rps-hand) {
    width: 58px;
    height: 58px;
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 30px;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(255, 255, 255, 0.14);
}
:where(.ai-pet-rps-hand.is-shaking) {
    animation: ai-pet-rps-shake 220ms ease-in-out infinite;
}
:where(.ai-pet-rps-hand.is-winner) {
    border-color: #98f5a1;
    background: rgba(102, 224, 152, 0.18);
    box-shadow: 0 0 12px rgba(102, 224, 152, 0.3);
}
@keyframes ai-pet-rps-shake {
    0%, 100% { transform: translateY(0) rotate(0deg); }
    50% { transform: translateY(-6px) rotate(-8deg); }
}
:where(.ai-pet-rps-vs) {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: var(--game-pet-accent);
}
:where(.ai-pet-rps-result) {
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 3px;
}
:where(.ai-pet-rps-result.is-win) {
    background: rgba(102, 224, 152, 0.12);
    border-color: rgba(102, 224, 152, 0.45);
}
:where(.ai-pet-rps-result.is-lose) {
    background: rgba(246, 97, 81, 0.12);
    border-color: rgba(246, 97, 81, 0.4);
}
:where(.ai-pet-rps-result-title) {
    font-weight: 700;
    font-size: 12.5px;
    color: #ffffff;
}
:where(.ai-pet-rps-banter) {
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.82);
    line-height: 1.4;
}
:where(.ai-pet-rps-buttons) {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
}
:where(.ai-pet-rps-btn) {
    appearance: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 10px 6px;
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.07);
    color: #ffffff;
    font-family: inherit;
    cursor: pointer;
    transition: transform 110ms ease, background-color 120ms ease, border-color 120ms ease;
}
:where(.ai-pet-rps-btn:hover:not(:disabled)) {
    transform: translateY(-2px);
    background: color-mix(in srgb, var(--game-pet-accent) 22%, rgba(255, 255, 255, 0.08));
    border-color: var(--game-pet-accent);
}
:where(.ai-pet-rps-btn:active:not(:disabled)) {
    transform: translateY(0) scale(0.97);
}
:where(.ai-pet-rps-btn:disabled) {
    opacity: 0.55;
    cursor: default;
}
:where(.ai-pet-rps-btn-emoji) {
    font-size: 24px;
    line-height: 1.1;
}
:where(.ai-pet-rps-btn-label) {
    font-size: 11.5px;
    font-weight: 600;
}

/* ---- Bongo Typing ---- */
:where(.ai-pet-typing) {
    display: flex;
    flex-direction: column;
    gap: 9px;
}
:where(.ai-pet-typing-metrics) {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
}
:where(.ai-pet-typing-metric) {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 5px 4px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.055);
    border: 1px solid rgba(255, 255, 255, 0.11);
    font-variant-numeric: tabular-nums;
}
:where(.ai-pet-typing-metric-label) {
    font-size: 9.5px;
    color: rgba(246, 245, 244, 0.62);
}
:where(.ai-pet-typing-metric-val) {
    font-size: 13.5px;
    font-weight: 800;
    color: #ffffff;
}
:where(.ai-pet-typing-bar-track) {
    width: 100%;
    height: 5px;
    border-radius: 99px;
    background: rgba(255, 255, 255, 0.12);
    overflow: hidden;
}
:where(.ai-pet-typing-bar-fill) {
    height: 100%;
    width: 100%;
    border-radius: 99px;
    background: var(--game-pet-accent);
    transform-origin: left center;
    transition: transform 90ms linear, background-color 150ms ease;
}
:where(.ai-pet-typing-bar-fill.is-urgent) {
    background: #ffb454;
}
:where(.ai-pet-typing-arena) {
    padding: 12px 11px;
    border-radius: 12px;
    background: rgba(10, 11, 20, 0.78);
    border: 1px solid rgba(255, 255, 255, 0.14);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    cursor: text;
}
:where(.ai-pet-typing-paws) {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 15px;
    height: 20px;
}
:where(.ai-pet-typing-paw) {
    display: inline-block;
    transition: transform 70ms ease;
    opacity: 0.7;
}
:where(.ai-pet-typing-paw.is-hit) {
    transform: translateY(3px) scale(1.22);
    opacity: 1;
}
:where(.ai-pet-typing-word) {
    font-family: "Cascadia Code", Consolas, "Courier New", monospace;
    font-size: 21px;
    font-weight: 700;
    letter-spacing: 0.04em;
    min-height: 30px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    word-break: break-all;
}
:where(.ai-pet-typing-ch.is-correct) {
    color: #98f5a1;
}
:where(.ai-pet-typing-ch.is-wrong) {
    color: #ff7b72;
    background: rgba(246, 97, 81, 0.25);
    border-radius: 3px;
}
:where(.ai-pet-typing-ch.is-cursor) {
    color: #ffffff;
    border-bottom: 2px solid var(--game-pet-accent);
}
:where(.ai-pet-typing-ch.is-pending) {
    color: rgba(246, 245, 244, 0.45);
}
:where(.ai-pet-typing-next) {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
    font-family: "Cascadia Code", Consolas, "Courier New", monospace;
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.44);
}
:where(.ai-pet-typing-input) {
    width: 100%;
    padding: 8px 10px;
    font-family: "Cascadia Code", Consolas, "Courier New", monospace;
    font-size: 14px;
    text-align: center;
    user-select: text;
    -webkit-user-select: text;
}
:where(.ai-pet-typing-summary) {
    padding: 10px 12px;
    border-radius: 11px;
    background: color-mix(in srgb, var(--game-pet-accent) 16%, rgba(255, 255, 255, 0.05));
    border: 1px solid color-mix(in srgb, var(--game-pet-accent) 55%, transparent);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
}
:where(.ai-pet-typing-summary.is-hidden) {
    display: none;
}
:where(.ai-pet-typing-badge) {
    display: inline-flex;
    align-items: center;
    padding: 2px 10px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.12);
    color: #ffffff;
}
:where(.ai-pet-typing-actions) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || !document.head)
        return;
    if (document.getElementById(STYLE_ELEMENT_ID))
        return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = GAMES_FALLBACK_CSS;
    document.head.insertBefore(style, document.head.firstChild);
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined && text !== null)
        node.textContent = text;
    return node;
}

function normalizePetId(petId) {
    if (typeof petId === 'string' && Object.hasOwn(PROVIDER_META, petId))
        return petId;
    return 'codex';
}

function readStoredBest(key) {
    try {
        const raw = globalThis.localStorage?.getItem(key);
        const num = Number(raw);
        return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
    } catch {
        return 0;
    }
}

function writeStoredBest(key, value) {
    try {
        globalThis.localStorage?.setItem(key, String(Math.max(0, Math.floor(value))));
    } catch {
        // Ignore storage quota or sandbox restrictions
    }
}

function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
}

function shuffleWords(words) {
    const arr = [...words];
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function isEditableTarget(target) {
    if (!target || typeof target !== 'object')
        return false;
    const tag = String(target.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT')
        return true;
    return Boolean(target.isContentEditable);
}

function slideLineLeft(line) {
    const compact = line.filter(v => v !== 0);
    const result = [];
    const mergedIndices = [];
    let gained = 0;

    for (let i = 0; i < compact.length; i += 1) {
        if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
            const val = compact[i] * 2;
            mergedIndices.push(result.length);
            result.push(val);
            gained += val;
            i += 1;
        } else {
            result.push(compact[i]);
        }
    }
    while (result.length < 4)
        result.push(0);

    return { line: result, gained, mergedIndices };
}

function createEmptyGrid() {
    return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function hasMovesAvailable(grid) {
    for (let r = 0; r < 4; r += 1) {
        for (let c = 0; c < 4; c += 1) {
            const val = grid[r][c];
            if (val === 0)
                return true;
            if (c + 1 < 4 && grid[r][c + 1] === val)
                return true;
            if (r + 1 < 4 && grid[r + 1][c] === val)
                return true;
        }
    }
    return false;
}

export class MiniGamesView {
    constructor({ api, petId = 'codex', locale = 'zh-CN', onGameEvent = () => {}, onKeyBeat = () => {} } = {}) {
        ensureStyles();

        this._api = api ?? {};
        this._petId = normalizePetId(petId);
        this._locale = resolveLocale(locale);
        this._onGameEvent = typeof onGameEvent === 'function' ? onGameEvent : () => {};
        this._onKeyBeat = typeof onKeyBeat === 'function' ? onKeyBeat : () => {};

        this._active = false;
        this._activeGame = '2048';
        this._destroyed = false;
        this._keyListenerAttached = false;
        this._timers = new Set();
        this._typingInterval = null;

        // 2048 state
        this._g2048 = {
            grid: createEmptyGrid(),
            score: 0,
            best: readStoredBest(STORAGE_BEST_2048),
            won: false,
            showWinBanner: false,
            gameOver: false,
            rewardedWin: false,
            rewardedOver: false,
            popCells: new Set(),
            lastRewardText: '',
        };
        this._init2048Board();

        // RPS state
        this._rps = {
            busy: false,
            userChoice: null,
            petChoice: null,
            outcome: null, // 'win' | 'lose' | 'draw' | null
            streak: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            banter: '',
            rewardLine: '',
        };

        // Bongo Typing state
        this._typing = {
            status: 'ready', // 'ready' | 'running' | 'paused' | 'finished'
            remainingMs: TYPING_DURATION_MS,
            lastTickAt: 0,
            words: shuffleWords(DEV_WORDS),
            wordIndex: 0,
            typed: '',
            completedWords: 0,
            completedChars: 0,
            totalKeys: 0,
            correctKeys: 0,
            bestWpm: readStoredBest(STORAGE_BEST_WPM),
            finalWpm: 0,
            finalAccuracy: 100,
            lastAutoAdvanceAt: 0,
            pawSide: 0,
            lastRewardLine: '',
        };

        this._boundKeyDown = this._handleGlobalKeyDown.bind(this);

        this.element = el('div', 'ai-pet-games-view');
        this.element.setAttribute('data-pet-id', this._petId);
        this.element.addEventListener('pointerdown', () => {
            if (!this._destroyed && !this._active) {
                this._active = true;
                this._syncKeyListener();
            }
        });

        this._tabsEl = el('div', 'ai-pet-games-tabs');
        this._tabsEl.setAttribute('role', 'tablist');
        this._stageEl = el('div', 'ai-pet-games-stage');

        this.element.appendChild(this._tabsEl);
        this.element.appendChild(this._stageEl);

        this._typingRefs = null;
        this._syncTheme();
        this._renderTabs();
        this._renderActiveGame();
    }

    _isEn() {
        return this._locale === 'en-US';
    }

    _L(zh, en) {
        return this._isEn() ? en : zh;
    }

    _meta() {
        return PROVIDER_META[this._petId] ?? PROVIDER_META.codex;
    }

    _petDisplayName() {
        const meta = this._meta();
        return this._isEn() ? meta.petNameEn : meta.petName;
    }

    _syncTheme() {
        const meta = this._meta();
        this.element.style.setProperty('--game-pet-accent', meta.accent);
        this.element.setAttribute('data-pet-id', this._petId);
    }

    _schedule(fn, ms) {
        const id = setTimeout(() => {
            this._timers.delete(id);
            if (!this._destroyed)
                fn();
        }, ms);
        this._timers.add(id);
        return id;
    }

    _emitReward(payload, eventInfo) {
        if (this._destroyed)
            return;
        try {
            this._api?.rpgInteract?.(this._petId, 'reward', payload)?.catch?.(() => {});
        } catch {
            // Ignore IPC errors when running standalone
        }
        if (eventInfo) {
            try {
                this._onGameEvent(this._petId, eventInfo);
            } catch (err) {
                console.error('[miniGames] onGameEvent error:', err);
            }
        }
    }

    _emitGameEventOnly(eventInfo) {
        if (this._destroyed || !eventInfo)
            return;
        try {
            this._onGameEvent(this._petId, eventInfo);
        } catch (err) {
            console.error('[miniGames] onGameEvent error:', err);
        }
    }

    _syncKeyListener() {
        if (typeof window === 'undefined')
            return;
        const shouldListen = !this._destroyed && this._active && this._activeGame === '2048';
        if (shouldListen && !this._keyListenerAttached) {
            window.addEventListener('keydown', this._boundKeyDown);
            this._keyListenerAttached = true;
        } else if (!shouldListen && this._keyListenerAttached) {
            window.removeEventListener('keydown', this._boundKeyDown);
            this._keyListenerAttached = false;
        }
    }

    _isVisibleOnScreen() {
        if (!this.element.isConnected)
            return false;
        if (typeof getComputedStyle === 'function') {
            const style = getComputedStyle(this.element);
            if (style.display === 'none' || style.visibility === 'hidden')
                return false;
        }
        return this.element.offsetParent !== null || this.element.getBoundingClientRect().width > 0;
    }

    _handleGlobalKeyDown(e) {
        if (this._destroyed || !this._active || this._activeGame !== '2048')
            return;
        if (e.ctrlKey || e.altKey || e.metaKey)
            return;
        if (isEditableTarget(e.target) || isEditableTarget(document?.activeElement))
            return;
        if (!this._isVisibleOnScreen())
            return;

        const keyMap = {
            ArrowUp: 'up',
            ArrowDown: 'down',
            ArrowLeft: 'left',
            ArrowRight: 'right',
            w: 'up',
            W: 'up',
            s: 'down',
            S: 'down',
            a: 'left',
            A: 'left',
            d: 'right',
            D: 'right',
        };
        const dir = keyMap[e.key];
        if (!dir)
            return;
        e.preventDefault();
        e.stopPropagation();
        this._move2048(dir);
    }

    _renderTabs() {
        this._tabsEl.replaceChildren();
        const tabs = [
            { id: '2048', label: this._L('🧩 经典 2048', '🧩 2048') },
            { id: 'rps', label: this._L('✊ 猜拳大战', '✊ RPS Duel') },
            { id: 'typing', label: this._L('⌨️ 极速打字', '⌨️ Bongo Type') },
        ];

        for (const tab of tabs) {
            const btn = el('button', `ai-pet-games-tab${this._activeGame === tab.id ? ' is-active' : ''}`, tab.label);
            btn.type = 'button';
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', String(this._activeGame === tab.id));
            btn.addEventListener('click', () => this._switchGame(tab.id));
            this._tabsEl.appendChild(btn);
        }
    }

    _switchGame(gameId) {
        if (this._activeGame === gameId)
            return;
        if (this._activeGame === 'typing' && this._typing.status === 'running') {
            this._pauseTypingTimer();
        }
        this._activeGame = gameId;
        this._renderTabs();
        this._renderActiveGame();
        this._syncKeyListener();
        if (gameId === 'typing' && this._active && this._typing.status === 'paused') {
            this._resumeTypingTimer();
        }
    }

    _renderActiveGame() {
        this._typingRefs = null;
        this._stageEl.replaceChildren();
        if (this._activeGame === '2048') {
            this._render2048(this._stageEl);
        } else if (this._activeGame === 'rps') {
            this._renderRps(this._stageEl);
        } else {
            this._renderTyping(this._stageEl);
        }
    }

    // ==================== GAME 1: 2048 ====================

    _init2048Board() {
        const g = this._g2048;
        g.grid = createEmptyGrid();
        g.score = 0;
        g.won = false;
        g.showWinBanner = false;
        g.gameOver = false;
        g.rewardedWin = false;
        g.rewardedOver = false;
        g.popCells = new Set();
        g.lastRewardText = '';
        this._spawn2048Tile();
        this._spawn2048Tile();
    }

    _spawn2048Tile() {
        const empty = [];
        for (let r = 0; r < 4; r += 1) {
            for (let c = 0; c < 4; c += 1) {
                if (this._g2048.grid[r][c] === 0)
                    empty.push([r, c]);
            }
        }
        if (!empty.length)
            return false;
        const [r, c] = pickRandom(empty);
        this._g2048.grid[r][c] = Math.random() < 0.9 ? 2 : 4;
        this._g2048.popCells.add(`${r},${c}`);
        return true;
    }

    _move2048(direction) {
        const g = this._g2048;
        if (g.gameOver || g.showWinBanner)
            return;

        const next = g.grid.map(row => [...row]);
        const mergedCells = new Set();
        let totalGained = 0;
        let changed = false;

        if (direction === 'left' || direction === 'right') {
            for (let r = 0; r < 4; r += 1) {
                const raw = direction === 'left' ? [...next[r]] : [...next[r]].reverse();
                const { line, gained, mergedIndices } = slideLineLeft(raw);
                const finalRow = direction === 'left' ? line : [...line].reverse();
                for (let c = 0; c < 4; c += 1) {
                    if (finalRow[c] !== next[r][c])
                        changed = true;
                    next[r][c] = finalRow[c];
                }
                for (const idx of mergedIndices) {
                    const col = direction === 'left' ? idx : 3 - idx;
                    mergedCells.add(`${r},${col}`);
                }
                totalGained += gained;
            }
        } else if (direction === 'up' || direction === 'down') {
            for (let c = 0; c < 4; c += 1) {
                const colArr = [next[0][c], next[1][c], next[2][c], next[3][c]];
                const raw = direction === 'up' ? colArr : [...colArr].reverse();
                const { line, gained, mergedIndices } = slideLineLeft(raw);
                const finalCol = direction === 'up' ? line : [...line].reverse();
                for (let r = 0; r < 4; r += 1) {
                    if (finalCol[r] !== next[r][c])
                        changed = true;
                    next[r][c] = finalCol[r];
                }
                for (const idx of mergedIndices) {
                    const row = direction === 'up' ? idx : 3 - idx;
                    mergedCells.add(`${row},${c}`);
                }
                totalGained += gained;
            }
        }

        if (!changed)
            return;

        g.grid = next;
        g.score += totalGained;
        if (g.score > g.best) {
            g.best = g.score;
            writeStoredBest(STORAGE_BEST_2048, g.best);
        }
        g.popCells = mergedCells;
        this._spawn2048Tile();

        // Detect first 2048 tile milestone
        if (!g.won) {
            let reached2048 = false;
            for (let r = 0; r < 4; r += 1) {
                for (let c = 0; c < 4; c += 1) {
                    if (g.grid[r][c] >= 2048)
                        reached2048 = true;
                }
            }
            if (reached2048) {
                g.won = true;
                g.showWinBanner = true;
                if (!g.rewardedWin) {
                    g.rewardedWin = true;
                    const coins = Math.max(25, Math.floor(g.score / 40));
                    const exp = Math.max(30, Math.floor(g.score / 30));
                    g.lastRewardText = this._L(`🎉 达成 2048！+${coins} 金币 / +${exp} EXP`, `🎉 2048 Reached! +${coins} coins / +${exp} EXP`);
                    this._emitReward(
                        { type: '2048', coins, exp, mood: 15, affection: 10, best2048: g.best },
                        {
                            reaction: 'celebrate',
                            bubble: this._L(`太强啦！居然合成了 2048！+${coins} 金币🎉`, `Whoa! You hit 2048! +${coins} coins 🎉`),
                            particles: 'confetti',
                            coins,
                            exp,
                        },
                    );
                }
            }
        }

        // Detect game over
        if (!hasMovesAvailable(g.grid)) {
            g.gameOver = true;
            g.showWinBanner = false;
            if (!g.rewardedOver) {
                g.rewardedOver = true;
                const coins = Math.max(5, Math.floor(g.score / 40));
                const exp = Math.max(8, Math.floor(g.score / 35));
                g.lastRewardText = this._L(`本局得分 ${g.score} · 获得 +${coins} 金币`, `Score ${g.score} · Earned +${coins} coins`);
                const highScore = g.score >= 1000;
                this._emitReward(
                    { type: '2048', coins, exp, mood: highScore ? 10 : 4, affection: highScore ? 6 : 2, best2048: g.best },
                    {
                        reaction: highScore ? 'happy' : 'tease',
                        bubble: highScore
                            ? this._L(`2048 拿下 ${g.score} 分！奖励 +${coins} 金币✨`, `Nice ${g.score} pts in 2048! +${coins} coins ✨`)
                            : this._L(`棋盘满啦～拿到 ${g.score} 分，送你 +${coins} 金币加油！`, `Board full at ${g.score} pts! +${coins} coins for the effort!`),
                        particles: highScore ? 'sparkle' : 'none',
                        coins,
                        exp,
                    },
                );
            }
        }

        if (this._activeGame === '2048')
            this._renderActiveGame();
    }

    _render2048(container) {
        const g = this._g2048;
        const wrap = el('div', 'ai-pet-g2048');

        // Header: scores + new game
        const top = el('div', 'ai-pet-g2048-top');
        const scores = el('div', 'ai-pet-g2048-scores');

        const scorePill = el('div', 'ai-pet-score-pill');
        scorePill.appendChild(el('span', 'ai-pet-score-label', this._L('得分', 'SCORE')));
        scorePill.appendChild(el('span', 'ai-pet-score-val', String(g.score)));

        const bestPill = el('div', 'ai-pet-score-pill');
        bestPill.appendChild(el('span', 'ai-pet-score-label', this._L('最高', 'BEST')));
        bestPill.appendChild(el('span', 'ai-pet-score-val', String(g.best)));

        scores.appendChild(scorePill);
        scores.appendChild(bestPill);

        const newBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary', this._L('新游戏', 'New Game'));
        newBtn.type = 'button';
        newBtn.addEventListener('click', () => {
            this._init2048Board();
            this._renderActiveGame();
        });

        top.appendChild(scores);
        top.appendChild(newBtn);
        wrap.appendChild(top);

        // 4x4 Board
        const boardWrap = el('div', 'ai-pet-g2048-board-wrap');
        const gridEl = el('div', 'ai-pet-g2048-grid');

        for (let r = 0; r < 4; r += 1) {
            for (let c = 0; c < 4; c += 1) {
                const val = g.grid[r][c];
                const isPop = g.popCells.has(`${r},${c}`);
                const cell = el('div', `ai-pet-g2048-cell${isPop ? ' is-pop' : ''}`, val ? String(val) : '');
                if (val > 0) {
                    cell.setAttribute('data-val', val > 2048 ? 'super' : String(val));
                }
                gridEl.appendChild(cell);
            }
        }
        boardWrap.appendChild(gridEl);

        // Pointer swipe gesture on board
        let swipeStart = null;
        boardWrap.addEventListener('pointerdown', e => {
            swipeStart = { x: e.clientX, y: e.clientY };
        });
        boardWrap.addEventListener('pointerup', e => {
            if (!swipeStart)
                return;
            const dx = e.clientX - swipeStart.x;
            const dy = e.clientY - swipeStart.y;
            swipeStart = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24)
                return;
            if (Math.abs(dx) > Math.abs(dy))
                this._move2048(dx > 0 ? 'right' : 'left');
            else
                this._move2048(dy > 0 ? 'down' : 'up');
        });

        // Win / Game Over Overlay
        const overlay = el('div', `ai-pet-g2048-overlay${g.showWinBanner || g.gameOver ? '' : ' is-hidden'}`);
        if (g.showWinBanner) {
            overlay.appendChild(el('div', 'ai-pet-g2048-overlay-title', this._L('🏆 恭喜合成 2048！', '🏆 You Made 2048!')));
            overlay.appendChild(el('div', 'ai-pet-g2048-overlay-sub', g.lastRewardText));
            const btns = el('div', 'ai-pet-g2048-overlay-btns');
            const contBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary', this._L('继续冲击高分', 'Keep Playing'));
            contBtn.type = 'button';
            contBtn.addEventListener('click', () => {
                g.showWinBanner = false;
                this._renderActiveGame();
            });
            const againBtn = el('button', 'ai-pet-panel-btn', this._L('再来一局', 'New Game'));
            againBtn.type = 'button';
            againBtn.addEventListener('click', () => {
                this._init2048Board();
                this._renderActiveGame();
            });
            btns.appendChild(contBtn);
            btns.appendChild(againBtn);
            overlay.appendChild(btns);
        } else if (g.gameOver) {
            overlay.appendChild(el('div', 'ai-pet-g2048-overlay-title', this._L('游戏结束', 'Game Over')));
            overlay.appendChild(el('div', 'ai-pet-g2048-overlay-sub', g.lastRewardText || `${this._L('得分：', 'Score: ')}${g.score}`));
            const againBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary', this._L('再来一局', 'Try Again'));
            againBtn.type = 'button';
            againBtn.addEventListener('click', () => {
                this._init2048Board();
                this._renderActiveGame();
            });
            overlay.appendChild(againBtn);
        }
        boardWrap.appendChild(overlay);
        wrap.appendChild(boardWrap);

        // On-screen directional buttons
        const dpad = el('div', 'ai-pet-g2048-dpad');
        dpad.appendChild(el('span')); // empty top-left
        dpad.appendChild(this._makeDirBtn('↑', 'up'));
        dpad.appendChild(el('span')); // empty top-right
        dpad.appendChild(this._makeDirBtn('←', 'left'));
        dpad.appendChild(this._makeDirBtn('↓', 'down'));
        dpad.appendChild(this._makeDirBtn('→', 'right'));
        wrap.appendChild(dpad);

        wrap.appendChild(el('div', 'ai-pet-game-hint',
            this._L('支持方向键 / WASD 或点击方向按钮滑动', 'Use Arrow keys / WASD, swipe, or tap controls')));

        container.appendChild(wrap);
    }

    _makeDirBtn(symbol, direction) {
        const btn = el('button', 'ai-pet-panel-btn ai-pet-g2048-dir-btn', symbol);
        btn.type = 'button';
        btn.setAttribute('aria-label', direction);
        btn.addEventListener('click', () => this._move2048(direction));
        return btn;
    }

    // ==================== GAME 2: RPS DUEL ====================

    _playRps(userChoiceId) {
        if (this._rps.busy)
            return;
        this._rps.busy = true;
        this._rps.userChoice = userChoiceId;
        this._rps.petChoice = null;
        this._rps.outcome = null;
        this._rps.rewardLine = '';
        this._rps.banter = this._L('猜拳中…', 'Rock, Paper, Scissors…');
        if (this._activeGame === 'rps')
            this._renderActiveGame();

        this._schedule(() => {
            const petChoice = pickRandom(RPS_CHOICES).id;
            this._rps.petChoice = petChoice;
            this._rps.busy = false;

            let outcome = 'draw';
            if (userChoiceId === petChoice) {
                outcome = 'draw';
                this._rps.draws += 1;
            } else if (RPS_BEATS[userChoiceId] === petChoice) {
                outcome = 'win';
                this._rps.wins += 1;
                this._rps.streak += 1;
            } else {
                outcome = 'lose';
                this._rps.losses += 1;
                this._rps.streak = 0;
            }

            this._rps.outcome = outcome;
            const bank = RPS_BANTER[this._petId] ?? RPS_BANTER.codex;
            const lines = bank[outcome][this._isEn() ? 'en' : 'zh'];
            const banter = pickRandom(lines);
            this._rps.banter = banter;

            if (outcome === 'win') {
                const bonus = Math.min(this._rps.streak - 1, 10) * 3;
                const coins = 6 + bonus;
                const exp = 5 + Math.min(this._rps.streak - 1, 10) * 2;
                const affection = 3 + Math.min(this._rps.streak, 5);
                this._rps.rewardLine = this._L(
                    `+${coins} 金币 · +${affection} 好感${this._rps.streak > 1 ? ` (连胜 ×${this._rps.streak} 加成!)` : ''}`,
                    `+${coins} coins · +${affection} affection${this._rps.streak > 1 ? ` (×${this._rps.streak} Streak Bonus!)` : ''}`,
                );
                this._emitReward(
                    { type: 'rps', coins, exp, mood: 6, affection },
                    {
                        reaction: this._rps.streak >= 3 ? 'celebrate' : 'happy',
                        bubble: banter,
                        particles: this._rps.streak >= 3 ? 'confetti' : 'hearts',
                        coins,
                        exp,
                    },
                );
            } else if (outcome === 'lose') {
                this._rps.rewardLine = this._L('连胜中断啦，再挑战一次吧！', 'Streak reset — go for a rematch!');
                this._emitGameEventOnly({
                    reaction: 'tease',
                    bubble: banter,
                    particles: 'sparkle',
                    coins: 0,
                    exp: 0,
                });
            } else {
                this._rps.rewardLine = this._L('平局不中断连胜～', 'Draw — streak stays intact~');
                this._emitGameEventOnly({
                    reaction: 'nod',
                    bubble: banter,
                    particles: 'none',
                    coins: 0,
                    exp: 0,
                });
            }

            if (this._activeGame === 'rps')
                this._renderActiveGame();
        }, 220);
    }

    _choiceEmoji(choiceId) {
        return RPS_CHOICES.find(c => c.id === choiceId)?.emoji ?? '❔';
    }

    _renderRps(container) {
        const r = this._rps;
        const petName = this._petDisplayName();
        const petAvatar = PET_AVATARS[this._petId] ?? '✨';

        const wrap = el('div', 'ai-pet-rps');

        // Streak & W/D/L bar
        const stats = el('div', 'ai-pet-rps-stats');
        const streakBadge = el(
            'span',
            `ai-pet-rps-streak${r.streak >= 2 ? ' is-hot' : ''}`,
            this._L(`🔥 连胜 ×${r.streak}`, `🔥 Streak ×${r.streak}`),
        );
        const tally = el(
            'span',
            'ai-pet-rps-tally',
            this._L(`${r.wins}胜 · ${r.draws}平 · ${r.losses}负`, `${r.wins}W · ${r.draws}D · ${r.losses}L`),
        );
        stats.appendChild(streakBadge);
        stats.appendChild(tally);
        wrap.appendChild(stats);

        // Duel Arena
        const arena = el('div', 'ai-pet-rps-arena');

        const userSide = el('div', 'ai-pet-rps-side');
        userSide.appendChild(el('div', 'ai-pet-rps-side-name', this._L('你', 'You')));
        const userHand = el(
            'div',
            `ai-pet-rps-hand${r.busy ? ' is-shaking' : ''}${r.outcome === 'win' ? ' is-winner' : ''}`,
            r.busy ? '✊' : this._choiceEmoji(r.userChoice),
        );
        userSide.appendChild(userHand);

        const vs = el('div', 'ai-pet-rps-vs', 'VS');

        const petSide = el('div', 'ai-pet-rps-side');
        petSide.appendChild(el('div', 'ai-pet-rps-side-name', `${petAvatar} ${petName}`));
        const petHand = el(
            'div',
            `ai-pet-rps-hand${r.busy ? ' is-shaking' : ''}${r.outcome === 'lose' ? ' is-winner' : ''}`,
            r.busy ? '✊' : this._choiceEmoji(r.petChoice),
        );
        petSide.appendChild(petHand);

        arena.appendChild(userSide);
        arena.appendChild(vs);
        arena.appendChild(petSide);
        wrap.appendChild(arena);

        // Result & pet banter
        const resBox = el('div', `ai-pet-rps-result${r.outcome ? ` is-${r.outcome}` : ''}`);
        let titleText = this._L(`选择出拳，与 ${petName} 一决高下！`, `Pick your move against ${petName}!`);
        if (r.busy) {
            titleText = this._L('石头、剪刀、布…', 'Rock, Paper, Scissors…');
        } else if (r.outcome === 'win') {
            titleText = this._L('🎉 你赢了！', '🎉 You Win!');
        } else if (r.outcome === 'lose') {
            titleText = this._L(`😈 ${petName} 赢了！`, `😈 ${petName} Wins!`);
        } else if (r.outcome === 'draw') {
            titleText = this._L('🤝 平局！', '🤝 Draw!');
        }
        resBox.appendChild(el('div', 'ai-pet-rps-result-title', titleText));
        if (r.banter)
            resBox.appendChild(el('div', 'ai-pet-rps-banter', r.banter));
        if (r.rewardLine)
            resBox.appendChild(el('div', 'ai-pet-game-hint', r.rewardLine));
        wrap.appendChild(resBox);

        // Tactile choice buttons
        const btnRow = el('div', 'ai-pet-rps-buttons');
        for (const choice of RPS_CHOICES) {
            const btn = el('button', 'ai-pet-rps-btn');
            btn.type = 'button';
            btn.disabled = r.busy;
            btn.appendChild(el('span', 'ai-pet-rps-btn-emoji', choice.emoji));
            btn.appendChild(el('span', 'ai-pet-rps-btn-label', this._L(choice.zh, choice.en)));
            btn.addEventListener('click', () => this._playRps(choice.id));
            btnRow.appendChild(btn);
        }
        wrap.appendChild(btnRow);

        container.appendChild(wrap);
    }

    // ==================== GAME 3: BONGO TYPING ====================

    _resetTyping() {
        this._stopTypingTimer();
        const t = this._typing;
        t.status = 'ready';
        t.remainingMs = TYPING_DURATION_MS;
        t.lastTickAt = 0;
        t.words = shuffleWords(DEV_WORDS);
        t.wordIndex = 0;
        t.typed = '';
        t.completedWords = 0;
        t.completedChars = 0;
        t.totalKeys = 0;
        t.correctKeys = 0;
        t.finalWpm = 0;
        t.finalAccuracy = 100;
        t.lastAutoAdvanceAt = 0;
        t.lastRewardLine = '';
        if (this._activeGame === 'typing') {
            this._renderActiveGame();
            this._typingRefs?.inputEl?.focus();
        }
    }

    _currentTypingWord() {
        const t = this._typing;
        if (t.wordIndex >= t.words.length - 4) {
            t.words.push(...shuffleWords(DEV_WORDS));
        }
        return t.words[t.wordIndex];
    }

    _computeLiveWpm() {
        const t = this._typing;
        const elapsedMs = Math.max(500, TYPING_DURATION_MS - t.remainingMs);
        if (t.status === 'ready')
            return 0;
        let currentCorrect = 0;
        const target = this._currentTypingWord();
        for (let i = 0; i < t.typed.length && i < target.length; i += 1) {
            if (t.typed[i] === target[i])
                currentCorrect += 1;
        }
        const totalChars = t.completedChars + currentCorrect;
        return Math.max(0, Math.round((totalChars / 5) / (elapsedMs / 60_000)));
    }

    _computeLiveAccuracy() {
        const t = this._typing;
        if (t.totalKeys === 0)
            return 100;
        return Math.max(0, Math.min(100, Math.round((t.correctKeys / t.totalKeys) * 100)));
    }

    _startTypingTimer() {
        const t = this._typing;
        if (t.status === 'running')
            return;
        t.status = 'running';
        t.lastTickAt = Date.now();
        this._stopTypingTimer();
        this._typingInterval = setInterval(() => this._tickTyping(), 100);
    }

    _pauseTypingTimer() {
        const t = this._typing;
        if (t.status !== 'running')
            return;
        const now = Date.now();
        t.remainingMs = Math.max(0, t.remainingMs - Math.max(0, now - t.lastTickAt));
        t.status = 'paused';
        this._stopTypingTimer();
    }

    _resumeTypingTimer() {
        const t = this._typing;
        if (t.status !== 'paused' || t.remainingMs <= 0)
            return;
        t.status = 'running';
        t.lastTickAt = Date.now();
        this._stopTypingTimer();
        this._typingInterval = setInterval(() => this._tickTyping(), 100);
    }

    _stopTypingTimer() {
        if (this._typingInterval !== null) {
            clearInterval(this._typingInterval);
            this._typingInterval = null;
        }
    }

    _tickTyping() {
        if (this._destroyed) {
            this._stopTypingTimer();
            return;
        }
        const t = this._typing;
        if (t.status !== 'running')
            return;
        const now = Date.now();
        const delta = Math.max(0, now - t.lastTickAt);
        t.lastTickAt = now;
        t.remainingMs = Math.max(0, t.remainingMs - delta);

        if (t.remainingMs <= 0) {
            this._finishTypingSprint();
        } else {
            this._updateTypingLiveDOM();
        }
    }

    _finishTypingSprint() {
        this._stopTypingTimer();
        const t = this._typing;
        t.status = 'finished';
        t.remainingMs = 0;

        const wpm = this._computeLiveWpm();
        const accuracy = this._computeLiveAccuracy();
        t.finalWpm = wpm;
        t.finalAccuracy = accuracy;

        const isNewBest = wpm > t.bestWpm;
        if (isNewBest) {
            t.bestWpm = wpm;
            writeStoredBest(STORAGE_BEST_WPM, t.bestWpm);
        }

        const coins = Math.max(5, Math.round(wpm * 0.4 + accuracy * 0.1));
        const exp = Math.max(10, Math.round(wpm * 0.5 + t.completedWords * 2));
        t.lastRewardLine = this._L(
            `完成 ${t.completedWords} 词 · 获得 +${coins} 金币 / +${exp} EXP${isNewBest ? ' · 新纪录!' : ''}`,
            `${t.completedWords} words · +${coins} coins / +${exp} EXP${isNewBest ? ' · New Best!' : ''}`,
        );

        const rank = this._typingRank(wpm);
        this._emitReward(
            { type: 'typing', coins, exp, mood: wpm >= 55 ? 12 : 7, affection: 4, bestWpm: t.bestWpm },
            {
                reaction: wpm >= 60 ? 'celebrate' : 'happy',
                bubble: this._L(
                    `打字测速完成！${wpm} WPM (${accuracy}%) · ${rank}！+${coins} 金币⌨️`,
                    `Typing done! ${wpm} WPM (${accuracy}%) · ${rank}! +${coins} coins ⌨️`,
                ),
                particles: wpm >= 60 ? 'confetti' : 'sparkle',
                coins,
                exp,
            },
        );

        if (this._activeGame === 'typing')
            this._renderActiveGame();
    }

    _typingRank(wpm) {
        if (wpm >= 85)
            return this._L('⚡ 键盘残影大师', '⚡ Keyboard Ninja');
        if (wpm >= 60)
            return this._L('🚀 10x 全栈极客', '🚀 10x Dev Sprinter');
        if (wpm >= 35)
            return this._L('💻 稳健代码手', '💻 Steady Coder');
        return this._L('🌱 热身进行中', '🌱 Warming Up');
    }

    _triggerKeyBeat() {
        const t = this._typing;
        t.pawSide = t.pawSide === 0 ? 1 : 0;
        if (this._typingRefs) {
            const left = this._typingRefs.leftPawEl;
            const right = this._typingRefs.rightPawEl;
            const activePaw = t.pawSide === 0 ? left : right;
            left.classList.remove('is-hit');
            right.classList.remove('is-hit');
            activePaw.classList.add('is-hit');
            this._schedule(() => {
                activePaw.classList.remove('is-hit');
            }, 90);
        }
        try {
            this._onKeyBeat(this._petId);
        } catch (err) {
            console.error('[miniGames] onKeyBeat error:', err);
        }
    }

    _advanceTypingWord(autoAdvanced) {
        const t = this._typing;
        const target = this._currentTypingWord();
        let matched = 0;
        for (let i = 0; i < t.typed.length && i < target.length; i += 1) {
            if (t.typed[i] === target[i])
                matched += 1;
        }
        if (t.typed === target) {
            t.completedWords += 1;
            t.completedChars += target.length + 1;
        } else {
            t.completedChars += matched;
        }
        t.wordIndex += 1;
        t.typed = '';
        if (autoAdvanced)
            t.lastAutoAdvanceAt = Date.now();
        if (this._typingRefs?.inputEl)
            this._typingRefs.inputEl.value = '';
    }

    _renderTypingWordDOM() {
        if (!this._typingRefs)
            return;
        const t = this._typing;
        const target = this._currentTypingWord();
        const wordEl = this._typingRefs.wordEl;
        wordEl.replaceChildren();

        for (let i = 0; i < target.length; i += 1) {
            let cls = 'ai-pet-typing-ch ';
            if (i < t.typed.length) {
                cls += t.typed[i] === target[i] ? 'is-correct' : 'is-wrong';
            } else if (i === t.typed.length) {
                cls += 'is-cursor';
            } else {
                cls += 'is-pending';
            }
            wordEl.appendChild(el('span', cls, target[i]));
        }
        // Extra wrong characters typed past word length
        if (t.typed.length > target.length) {
            for (let i = target.length; i < t.typed.length; i += 1) {
                wordEl.appendChild(el('span', 'ai-pet-typing-ch is-wrong', t.typed[i]));
            }
        }

        const nextEl = this._typingRefs.nextEl;
        nextEl.replaceChildren();
        for (let offset = 1; offset <= 3; offset += 1) {
            const w = t.words[t.wordIndex + offset];
            if (w)
                nextEl.appendChild(el('span', '', w));
        }
    }

    _updateTypingLiveDOM() {
        if (!this._typingRefs)
            return;
        const t = this._typing;
        const secs = (t.remainingMs / 1000).toFixed(1);
        this._typingRefs.timeValEl.textContent = `${secs}s`;
        this._typingRefs.wpmValEl.textContent = String(t.status === 'finished' ? t.finalWpm : this._computeLiveWpm());
        this._typingRefs.accValEl.textContent = `${t.status === 'finished' ? t.finalAccuracy : this._computeLiveAccuracy()}%`;
        this._typingRefs.bestValEl.textContent = String(t.bestWpm);

        const ratio = Math.max(0, Math.min(1, t.remainingMs / TYPING_DURATION_MS));
        this._typingRefs.barFillEl.style.transform = `scaleX(${ratio})`;
        this._typingRefs.barFillEl.classList.toggle('is-urgent', t.remainingMs > 0 && t.remainingMs <= 7000);
    }

    _renderTyping(container) {
        const t = this._typing;
        const wrap = el('div', 'ai-pet-typing');

        // Metrics bar
        const metrics = el('div', 'ai-pet-typing-metrics');
        const makeMetric = (label, value) => {
            const box = el('div', 'ai-pet-typing-metric');
            box.appendChild(el('span', 'ai-pet-typing-metric-label', label));
            const valEl = el('span', 'ai-pet-typing-metric-val', value);
            box.appendChild(valEl);
            return { box, valEl };
        };

        const mTime = makeMetric(this._L('倒计时', 'TIME'), `${(t.remainingMs / 1000).toFixed(1)}s`);
        const mWpm = makeMetric('WPM', String(t.status === 'finished' ? t.finalWpm : this._computeLiveWpm()));
        const mAcc = makeMetric(this._L('准确率', 'ACC'), `${t.status === 'finished' ? t.finalAccuracy : this._computeLiveAccuracy()}%`);
        const mBest = makeMetric(this._L('最高 WPM', 'BEST'), String(t.bestWpm));

        metrics.appendChild(mTime.box);
        metrics.appendChild(mWpm.box);
        metrics.appendChild(mAcc.box);
        metrics.appendChild(mBest.box);
        wrap.appendChild(metrics);

        // Progress bar
        const track = el('div', 'ai-pet-typing-bar-track');
        const fill = el('div', 'ai-pet-typing-bar-fill');
        track.appendChild(fill);
        wrap.appendChild(track);

        // Word arena
        const arena = el('div', 'ai-pet-typing-arena');
        const paws = el('div', 'ai-pet-typing-paws');
        const leftPaw = el('span', 'ai-pet-typing-paw', '🐾');
        const petCenter = el('span', '', PET_AVATARS[this._petId] ?? '✨');
        const rightPaw = el('span', 'ai-pet-typing-paw', '🐾');
        paws.appendChild(leftPaw);
        paws.appendChild(petCenter);
        paws.appendChild(rightPaw);

        const wordEl = el('div', 'ai-pet-typing-word');
        const nextEl = el('div', 'ai-pet-typing-next');

        arena.appendChild(paws);
        arena.appendChild(wordEl);
        arena.appendChild(nextEl);
        wrap.appendChild(arena);

        // Typing input
        const inputEl = document.createElement('input');
        inputEl.type = 'text';
        inputEl.className = 'ai-pet-text-input ai-pet-typing-input';
        inputEl.autocomplete = 'off';
        inputEl.spellcheck = false;
        inputEl.autocapitalize = 'off';
        inputEl.disabled = t.status === 'finished';
        inputEl.value = t.typed;
        inputEl.placeholder = t.status === 'finished'
            ? this._L('本轮已结束，点击下方重新挑战！', 'Sprint finished — click Play Again!')
            : this._L('输入上方代码词开始 30s Bongo 冲刺…', 'Type the code word above to start 30s sprint…');

        arena.addEventListener('click', () => {
            if (!inputEl.disabled)
                inputEl.focus();
        });

        inputEl.addEventListener('keydown', e => {
            e.stopPropagation();
            if (t.status === 'finished')
                return;
            if (e.ctrlKey || e.altKey || e.metaKey)
                return;

            // Ignore pure modifier keys for Bongo beat
            const isModifier = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key);
            if (!isModifier) {
                if (t.status === 'ready' && e.key.length === 1 && e.key !== ' ') {
                    this._startTypingTimer();
                } else if (t.status === 'paused' && e.key.length === 1) {
                    this._resumeTypingTimer();
                }
                if (t.status === 'running') {
                    this._triggerKeyBeat();
                }
            }

            if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (!inputEl.value && Date.now() - t.lastAutoAdvanceAt < 380) {
                    return; // Swallow habitual space right after auto-advance
                }
                if (inputEl.value.length > 0 && t.status === 'running') {
                    this._advanceTypingWord(false);
                    this._renderTypingWordDOM();
                    this._updateTypingLiveDOM();
                }
            }
        });

        inputEl.addEventListener('input', () => {
            if (t.status === 'finished')
                return;
            const prevLen = t.typed.length;
            const val = inputEl.value.replace(/\s+/g, '');
            if (val !== inputEl.value)
                inputEl.value = val;

            if (t.status === 'ready' && val.length > 0) {
                this._startTypingTimer();
            } else if (t.status === 'paused' && val.length > 0) {
                this._resumeTypingTimer();
            }

            const target = this._currentTypingWord();
            if (val.length > prevLen) {
                for (let i = prevLen; i < val.length; i += 1) {
                    t.totalKeys += 1;
                    if (i < target.length && val[i] === target[i])
                        t.correctKeys += 1;
                }
            }
            t.typed = val;

            if (t.typed === target && t.status === 'running') {
                this._advanceTypingWord(true);
            }
            this._renderTypingWordDOM();
            this._updateTypingLiveDOM();
        });

        wrap.appendChild(inputEl);

        // Finished summary banner
        const summary = el('div', `ai-pet-typing-summary${t.status === 'finished' ? '' : ' is-hidden'}`);
        if (t.status === 'finished') {
            summary.appendChild(el('div', 'ai-pet-typing-badge', this._typingRank(t.finalWpm)));
            summary.appendChild(el('div', 'ai-pet-rps-result-title',
                `${t.finalWpm} WPM · ${t.finalAccuracy}% ${this._L('准确率', 'Accuracy')}`));
            if (t.lastRewardLine)
                summary.appendChild(el('div', 'ai-pet-game-hint', t.lastRewardLine));
        }
        wrap.appendChild(summary);

        // Bottom controls
        const actions = el('div', 'ai-pet-typing-actions');
        actions.appendChild(el('span', 'ai-pet-game-hint',
            this._L('每次按键桌宠都会跟着打节拍 🥁', 'Every keystroke bounces your desktop pet 🥁')));
        const restartBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary',
            t.status === 'finished' ? this._L('再来一次', 'Play Again') : this._L('重置', 'Reset'));
        restartBtn.type = 'button';
        restartBtn.addEventListener('click', () => this._resetTyping());
        actions.appendChild(restartBtn);
        wrap.appendChild(actions);

        container.appendChild(wrap);

        this._typingRefs = {
            timeValEl: mTime.valEl,
            wpmValEl: mWpm.valEl,
            accValEl: mAcc.valEl,
            bestValEl: mBest.valEl,
            barFillEl: fill,
            leftPawEl: leftPaw,
            rightPawEl: rightPaw,
            wordEl,
            nextEl,
            inputEl,
        };

        this._renderTypingWordDOM();
        this._updateTypingLiveDOM();
    }

    // ==================== PUBLIC API ====================

    setPet(petId) {
        const nextId = normalizePetId(petId);
        if (nextId === this._petId)
            return;
        this._petId = nextId;
        this._syncTheme();
        this._renderActiveGame();
    }

    setLocale(locale) {
        const nextLocale = resolveLocale(locale ?? 'auto');
        if (nextLocale === this._locale)
            return;
        this._locale = nextLocale;
        this._renderTabs();
        this._renderActiveGame();
    }

    setActive(active) {
        const nextActive = Boolean(active);
        if (nextActive === this._active) {
            this._syncKeyListener();
            return;
        }
        this._active = nextActive;
        this._syncKeyListener();

        if (!nextActive) {
            if (this._typing.status === 'running')
                this._pauseTypingTimer();
            if (this._typingRefs?.inputEl && document?.activeElement === this._typingRefs.inputEl) {
                this._typingRefs.inputEl.blur();
            }
        } else if (this._activeGame === 'typing' && this._typing.status === 'paused') {
            this._resumeTypingTimer();
        }
    }

    destroy() {
        this._destroyed = true;
        this._active = false;
        this._syncKeyListener();
        this._stopTypingTimer();
        for (const id of this._timers)
            clearTimeout(id);
        this._timers.clear();
        this._typingRefs = null;
        this.element.replaceChildren();
    }
}
