import {PROVIDER_META} from '../shared/constants.js';
import {resolveLocale} from '../shared/i18n.js';
import {buildCompanionSvgDataUrl, mergeSkinCharacter} from '../shared/skinCatalog.js';

const BODY_FRAMES = {idle: 'body_idle', low: 'body_low', depleted: 'depleted', error: 'error'};
const FRAMES = [
    ...Object.values(BODY_FRAMES),
    'body_blink',
    'body_happy',
    'body_low_blink',
    'body_low_fluster',
    'body_drag',
    'body_jealous',
];
const WALK_FRAMES = ['walk_1', 'walk_2', 'walk_3', 'walk_4'];
const LOW_WALK_FRAMES = WALK_FRAMES.map(frame => `low_${frame}`);

const SVG_FRAME_TO_MOOD = Object.freeze({
    body_idle: 'idle',
    body_low: 'low',
    depleted: 'depleted',
    error: 'error',
    body_blink: 'blink',
    body_happy: 'happy',
    body_low_blink: 'blink',
    body_low_fluster: 'low',
    body_drag: 'drag',
    body_jealous: 'jealous',
    body_working: 'working',
    walk_1: 'idle',
    walk_2: 'idle',
    walk_3: 'idle',
    walk_4: 'idle',
    low_walk_1: 'low',
    low_walk_2: 'low',
    low_walk_3: 'low',
    low_walk_4: 'low',
});

const ACTIVITY_WORKING_STATES = new Set(['thinking', 'coding', 'testing']);

const REACTION_NORMALIZE_MAP = Object.freeze({
    happy: 'happy',
    eat: 'happy',
    celebrate: 'happy',
    jealous: 'jealous',
    tease: 'jealous',
    sad: 'jealous',
    nod: 'nod',
    work: 'nod',
    sleep: 'nod',
    idle: 'nod',
});

const ACTIVITY_BADGES = Object.freeze({
    'en-US': Object.freeze({
        thinking: '⚡ Thinking',
        coding: '💻 Coding',
        testing: '🧪 Testing',
        waiting_approval: '🔔 Approval!',
        completed: '✅ Done',
        error: '⚠️ Error',
    }),
    'zh-CN': Object.freeze({
        thinking: '⚡ 思考中',
        coding: '💻 编码中',
        testing: '🧪 测试中',
        waiting_approval: '🔔 待审批!',
        completed: '✅ 已完成',
        error: '⚠️ 出错',
    }),
});

const EASE_IN_OUT_SINE = 'cubic-bezier(0.37, 0, 0.63, 1)';
const EASE_OUT_QUAD = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)';
const FADE_MS = 180;
const WALK_FADE_MS = 150;
const BLINK_DURATION = 150;
const COMPLETED_BADGE_MS = 4500;

const REST = {scaleX: 1, scaleY: 1, ty: 0, rot: 0};

const FLIGHT_PARTS = {
    wing_left: {angle: 12, halfCycle: 340, wing: true},
    wing_right: {angle: -12, halfCycle: 340, wing: true},
    tail: {angle: 11, halfCycle: 620},
    ahoge: {angle: 9, halfCycle: 470},
};

const LOW_PARTS = {
    wing_left: {angle: 4.5, halfCycle: 370},
    wing_right: {angle: -4.5, halfCycle: 415},
    tail: {angle: 5, halfCycle: 670},
    ahoge: {angle: 4, halfCycle: 260},
};

function randomDelay(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

function rigTransform({ty = 0, rot = 0, scaleX = 1, scaleY = 1}) {
    return `translate3d(0px, ${ty}px, 0px) rotate(${rot}deg) scale(${scaleX}, ${scaleY})`;
}

function partTransform({rot = 0, scaleX = 1, scaleY = 1}) {
    return `rotate(${rot}deg) scale(${scaleX}, ${scaleY})`;
}

function currentTransform(el, fallback) {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const computed = window.getComputedStyle(el).transform;
        if (computed && computed !== 'none')
            return computed;
    }
    return el.style.transform || fallback;
}

function currentOpacity(el) {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const value = Number.parseFloat(window.getComputedStyle(el).opacity);
        if (Number.isFinite(value))
            return value;
    }
    const inline = Number.parseFloat(el.style.opacity);
    return Number.isFinite(inline) ? inline : 0;
}

function setCssVar(el, name, value) {
    if (el?.style && typeof el.style.setProperty === 'function')
        el.style.setProperty(name, value);
}

export const ACCESSORY_IDS = Object.freeze([
    'crown',
    'headset',
    'shades',
    'grad-cap',
    'ribbon',
    'wizard',
    'sakura',
    'halo',
]);

const ACCESSORY_SVG_CACHE = new Map();

/**
 * Per-accessory and per-pet precision fit transforms (CSS transform applied to the 128x128 accessory layer).
 * Calibrated against the actual head bounding boxes of assets/codex (center ~61.8, crown ~18, eyes ~46)
 * and assets/antigravity (center ~60.3, crown ~19, eyes ~47).
 */
const ACCESSORY_FIT_DEFAULT = Object.freeze({
    crown: 'translate(-2.5%, -10%) scale(0.56) rotate(-7deg)',
    headset: 'translate(-2.5%, -5%) scale(0.66)',
    shades: 'translate(-2.5%, -3%) scale(0.64)',
    'grad-cap': 'translate(-2%, -11%) scale(0.58) rotate(-6deg)',
    ribbon: 'translate(10%, -2%) scale(0.56) rotate(14deg)',
    wizard: 'translate(-2%, -15%) scale(0.64) rotate(-5deg)',
    sakura: 'translate(-9%, -2%) scale(0.68)',
    halo: 'translate(-2.5%, -14%) scale(0.66)',
});

const ACCESSORY_FIT_BY_PET = Object.freeze({
    codex: Object.freeze({
        crown: 'translate(-2%, -11%) scale(0.54) rotate(-6deg)',
        headset: 'translate(-2%, -5%) scale(0.65)',
        shades: 'translate(-2%, -4%) scale(0.63)',
        'grad-cap': 'translate(-2%, -12%) scale(0.56) rotate(-5deg)',
        ribbon: 'translate(9%, -2%) scale(0.54) rotate(12deg)',
        wizard: 'translate(-2%, -16%) scale(0.62) rotate(-5deg)',
        sakura: 'translate(-8%, -3%) scale(0.66)',
        halo: 'translate(-2%, -15%) scale(0.64)',
    }),
    antigravity: Object.freeze({
        crown: 'translate(-3%, -10%) scale(0.54) rotate(-6deg)',
        headset: 'translate(-3%, -4%) scale(0.64)',
        shades: 'translate(-3%, -3%) scale(0.62)',
        'grad-cap': 'translate(-3%, -11%) scale(0.56) rotate(-6deg)',
        ribbon: 'translate(10%, -1%) scale(0.54) rotate(14deg)',
        wizard: 'translate(-3%, -15%) scale(0.62) rotate(-5deg)',
        sakura: 'translate(-9%, -2%) scale(0.66)',
        halo: 'translate(-3%, -14%) scale(0.64)',
    }),
});

function getAccessoryFitTransform(petId, accessoryId) {
    return ACCESSORY_FIT_BY_PET[petId]?.[accessoryId]
        ?? ACCESSORY_FIT_DEFAULT[accessoryId]
        ?? '';
}

function buildAccessoryInnerSvg(id) {
    switch (id) {
    case 'crown':
        return `
            <defs>
                <linearGradient id="acc-crown-gold" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#fff199"/>
                    <stop offset="52%" stop-color="#f7be2d"/>
                    <stop offset="100%" stop-color="#d48806"/>
                </linearGradient>
            </defs>
            <g>
                <path d="M 41 33 L 36 13 L 52 23 L 64 9 L 76 23 L 92 13 L 87 33 Q 64 38 41 33 Z"
                      fill="url(#acc-crown-gold)" stroke="#6e4100" stroke-width="2.4" stroke-linejoin="round"/>
                <path d="M 42 29 Q 64 34 86 29" fill="none" stroke="#fff7c2" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
                <circle cx="36" cy="12" r="3.4" fill="#ffe675" stroke="#6e4100" stroke-width="1.8"/>
                <circle cx="64" cy="8" r="4" fill="#ffe675" stroke="#6e4100" stroke-width="1.8"/>
                <circle cx="92" cy="12" r="3.4" fill="#ffe675" stroke="#6e4100" stroke-width="1.8"/>
                <polygon points="64,19 68.5,25 64,31 59.5,25" fill="#ff3b6b" stroke="#7a1130" stroke-width="1.4"/>
                <circle cx="63" cy="23.5" r="1.2" fill="#ffd6e3"/>
                <circle cx="49" cy="26.5" r="3.1" fill="#10b981" stroke="#065f46" stroke-width="1.3"/>
                <circle cx="48.2" cy="25.6" r="0.9" fill="#a7f3d0"/>
                <circle cx="79" cy="26.5" r="3.1" fill="#10b981" stroke="#065f46" stroke-width="1.3"/>
                <circle cx="78.2" cy="25.6" r="0.9" fill="#a7f3d0"/>
            </g>
        `;
    case 'headset':
        return `
            <defs>
                <linearGradient id="acc-hs-neon" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#38f2ff"/>
                    <stop offset="100%" stop-color="#a855f7"/>
                </linearGradient>
            </defs>
            <g>
                <path d="M 33 50 C 33 17, 95 17, 95 50" fill="none" stroke="#1e2436" stroke-width="7.5" stroke-linecap="round"/>
                <path d="M 34 49 C 34 20, 94 20, 94 49" fill="none" stroke="url(#acc-hs-neon)" stroke-width="2.8" stroke-linecap="round"/>
                <rect x="24" y="42" width="12" height="20" rx="5.5" fill="#23293d" stroke="#0f172a" stroke-width="2"/>
                <rect x="27" y="46" width="4.5" height="12" rx="2.2" fill="#38f2ff" opacity="0.95"/>
                <rect x="92" y="42" width="12" height="20" rx="5.5" fill="#23293d" stroke="#0f172a" stroke-width="2"/>
                <rect x="96.5" y="46" width="4.5" height="12" rx="2.2" fill="#c084fc" opacity="0.95"/>
                <path d="M 29 60 Q 35 69 47 68" fill="none" stroke="#1e2436" stroke-width="2.6" stroke-linecap="round"/>
                <circle cx="48" cy="68" r="2.6" fill="#38f2ff" stroke="#0f172a" stroke-width="1.2"/>
            </g>
        `;
    case 'shades':
        return `
            <defs>
                <linearGradient id="acc-shades-lens" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#1e293b"/>
                    <stop offset="50%" stop-color="#0f172a"/>
                    <stop offset="100%" stop-color="#312e81"/>
                </linearGradient>
                <linearGradient id="acc-shades-rim" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stop-color="#00f5ff"/>
                    <stop offset="50%" stop-color="#818cf8"/>
                    <stop offset="100%" stop-color="#f472b6"/>
                </linearGradient>
            </defs>
            <g>
                <path d="M 33 50 L 38 48 L 90 48 L 95 50" fill="none" stroke="url(#acc-shades-rim)" stroke-width="3" stroke-linecap="round"/>
                <rect x="37" y="48" width="24" height="14" rx="3" fill="url(#acc-shades-lens)" stroke="url(#acc-shades-rim)" stroke-width="2.4"/>
                <rect x="67" y="48" width="24" height="14" rx="3" fill="url(#acc-shades-lens)" stroke="url(#acc-shades-rim)" stroke-width="2.4"/>
                <rect x="61" y="51" width="6" height="3.2" rx="1" fill="#00f5ff"/>
                <rect x="41" y="51" width="4" height="4" fill="#ffffff" opacity="0.92"/>
                <rect x="45" y="55" width="4" height="4" fill="#67e8f9" opacity="0.82"/>
                <rect x="71" y="51" width="4" height="4" fill="#ffffff" opacity="0.92"/>
                <rect x="75" y="55" width="4" height="4" fill="#f9a8d4" opacity="0.82"/>
            </g>
        `;
    case 'grad-cap':
        return `
            <g>
                <path d="M 45 27 L 45 36 Q 64 42 83 36 L 83 27 Z" fill="#1e2538" stroke="#0b1020" stroke-width="2.2" stroke-linejoin="round"/>
                <polygon points="64,10 97,22 64,33 31,22" fill="#252f47" stroke="#0b1020" stroke-width="2.4" stroke-linejoin="round"/>
                <polygon points="64,12.5 91,22 64,30.5 37,22" fill="none" stroke="#475569" stroke-width="1.2" opacity="0.7"/>
                <circle cx="64" cy="21.5" r="3" fill="#fbbf24" stroke="#78350f" stroke-width="1.3"/>
                <path d="M 64 21.5 Q 84 22 93 29 L 94 44" fill="none" stroke="#fbbf24" stroke-width="2.6" stroke-linecap="round"/>
                <polygon points="94,42 90,51 98,51" fill="#f59e0b" stroke="#78350f" stroke-width="1.3" stroke-linejoin="round"/>
            </g>
        `;
    case 'ribbon':
        return `
            <defs>
                <linearGradient id="acc-ribbon-pink" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#ffb3c6"/>
                    <stop offset="100%" stop-color="#ff4d88"/>
                </linearGradient>
            </defs>
            <g>
                <path d="M 59 27 L 49 41 L 57 38 L 62 29 Z" fill="#ff5c8a" stroke="#7a183b" stroke-width="2" stroke-linejoin="round"/>
                <path d="M 69 27 L 79 41 L 71 38 L 66 29 Z" fill="#ff5c8a" stroke="#7a183b" stroke-width="2" stroke-linejoin="round"/>
                <path d="M 61 24 C 46 11, 35 16, 39 27 C 42 35, 53 34, 61 28 Z" fill="url(#acc-ribbon-pink)" stroke="#7a183b" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M 67 24 C 82 11, 93 16, 89 27 C 86 35, 75 34, 67 28 Z" fill="url(#acc-ribbon-pink)" stroke="#7a183b" stroke-width="2.2" stroke-linejoin="round"/>
                <path d="M 48 24 Q 54 25 58 26" fill="none" stroke="#ffe5ec" stroke-width="1.8" stroke-linecap="round"/>
                <path d="M 80 24 Q 74 25 70 26" fill="none" stroke="#ffe5ec" stroke-width="1.8" stroke-linecap="round"/>
                <ellipse cx="64" cy="26" rx="5.5" ry="6" fill="#ff759f" stroke="#7a183b" stroke-width="2.1"/>
                <circle cx="62.5" cy="24" r="1.5" fill="#fff0f3"/>
            </g>
        `;
    case 'wizard':
        return `
            <defs>
                <linearGradient id="acc-wiz-sky" x1="0" y1="0" x2="0.4" y2="1">
                    <stop offset="0%" stop-color="#312e81"/>
                    <stop offset="60%" stop-color="#1e1b4b"/>
                    <stop offset="100%" stop-color="#0f172a"/>
                </linearGradient>
            </defs>
            <g>
                <ellipse cx="64" cy="34" rx="35" ry="9" fill="#1e1b4b" stroke="#090d1f" stroke-width="2.4"/>
                <path d="M 41 33 Q 48 16 61 6 Q 71 1 78 8 Q 71 11 72 17 Q 79 25 87 33 Q 64 39 41 33 Z"
                      fill="url(#acc-wiz-sky)" stroke="#090d1f" stroke-width="2.4" stroke-linejoin="round"/>
                <path d="M 43 31 Q 64 37 85 31" fill="none" stroke="#a855f7" stroke-width="4.4" stroke-linecap="round"/>
                <rect x="60" y="30" width="8" height="6" rx="1.4" fill="#fbbf24" stroke="#78350f" stroke-width="1.3"/>
                <path d="M 58 17 L 59.5 20.5 L 63 22 L 59.5 23.5 L 58 27 L 56.5 23.5 L 53 22 L 56.5 20.5 Z" fill="#fde047"/>
                <path d="M 70 15 A 4.2 4.2 0 1 0 74 21 A 3.1 3.1 0 1 1 70 15 Z" fill="#fef08a"/>
                <circle cx="51" cy="27" r="1.5" fill="#fde047"/>
                <circle cx="77" cy="26" r="1.4" fill="#e9d5ff"/>
            </g>
        `;
    case 'sakura':
        return `
            <g transform="translate(83, 30) rotate(12)">
                <ellipse cx="-11" cy="9" rx="7" ry="3.5" transform="rotate(-24 -11 9)" fill="#6ee7b7" stroke="#065f46" stroke-width="1.6"/>
                <ellipse cx="10" cy="10" rx="6.5" ry="3.2" transform="rotate(28 10 10)" fill="#34d399" stroke="#065f46" stroke-width="1.6"/>
                <path d="M 0 -2 C -6 -14, -2 -17, 0 -13 C 2 -17, 6 -14, 0 -2 Z" fill="#ffb3c6" stroke="#9d174d" stroke-width="1.6"/>
                <path d="M 0 -2 C -6 -14, -2 -17, 0 -13 C 2 -17, 6 -14, 0 -2 Z" transform="rotate(72)" fill="#ffc2d4" stroke="#9d174d" stroke-width="1.6"/>
                <path d="M 0 -2 C -6 -14, -2 -17, 0 -13 C 2 -17, 6 -14, 0 -2 Z" transform="rotate(144)" fill="#ffb3c6" stroke="#9d174d" stroke-width="1.6"/>
                <path d="M 0 -2 C -6 -14, -2 -17, 0 -13 C 2 -17, 6 -14, 0 -2 Z" transform="rotate(216)" fill="#ffc2d4" stroke="#9d174d" stroke-width="1.6"/>
                <path d="M 0 -2 C -6 -14, -2 -17, 0 -13 C 2 -17, 6 -14, 0 -2 Z" transform="rotate(288)" fill="#ffb3c6" stroke="#9d174d" stroke-width="1.6"/>
                <circle cx="0" cy="0" r="3.6" fill="#ffd166" stroke="#92400e" stroke-width="1.2"/>
                <circle cx="-1" cy="-1" r="1" fill="#fffbeb"/>
            </g>
        `;
    case 'halo':
        return `
            <g>
                <ellipse cx="64" cy="14" rx="27" ry="7.2" fill="none" stroke="#38f2ff" stroke-width="7.5" opacity="0.28"/>
                <ellipse cx="64" cy="14" rx="27" ry="7.2" fill="none" stroke="#fde047" stroke-width="5.2" opacity="0.58"/>
                <ellipse cx="64" cy="14" rx="27" ry="7.2" fill="none" stroke="#fffbeb" stroke-width="2.6"/>
                <path d="M 30 10 L 31.3 13 L 34.3 14.3 L 31.3 15.6 L 30 18.6 L 28.7 15.6 L 25.7 14.3 L 28.7 13 Z" fill="#fef08a"/>
                <path d="M 98 8 L 99 10.4 L 101.4 11.4 L 99 12.4 L 98 14.8 L 97 12.4 L 94.6 11.4 L 97 10.4 Z" fill="#67e8f9"/>
            </g>
        `;
    default:
        return '';
    }
}

export function buildAccessorySvgDataUrl(accessoryId) {
    if (typeof accessoryId !== 'string')
        return null;
    const normalized = accessoryId.trim().toLowerCase();
    if (!ACCESSORY_IDS.includes(normalized))
        return null;
    if (ACCESSORY_SVG_CACHE.has(normalized))
        return ACCESSORY_SVG_CACHE.get(normalized);

    const inner = buildAccessoryInnerSvg(normalized);
    if (!inner)
        return null;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${inner}</svg>`;
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    ACCESSORY_SVG_CACHE.set(normalized, url);
    return url;
}

export class PetSprite {
    constructor(id, {
        size = 104,
        joints = null,
        assetBase = `app://local/assets/${id}`,
        skin = null,
        locale = 'zh-CN',
        spriteMode = null,
        accessory = null,
    } = {}) {
        this.id = id;
        this._meta = PROVIDER_META[id] ?? null;
        this._locale = resolveLocale(locale);
        this._skin = skin ?? null;
        this._character = mergeSkinCharacter(id, this._skin, this._locale);

        const isPngCapable = (id === 'codex' || id === 'antigravity') && Boolean(joints);
        this._isSvgCompanion = spriteMode === 'svg-companion' ||
            this._meta?.spriteMode === 'svg-companion' ||
            !isPngCapable;
        this._flies = id === 'codex' && !this._isSvgCompanion;
        this._size = size;
        this._assetBase = assetBase.replace(/\/+$/, '');
        this._x = 0;
        this._y = 0;
        this._tx = 0;
        this._ty = 0;

        this._urls = {};
        this._preloaded = [];
        this._parts = new Map();

        if (this._isSvgCompanion) {
            this._rebuildSvgUrls(this._skin?.theme);
        } else {
            const frames = this._flies ? FRAMES : [...FRAMES, ...WALK_FRAMES, ...LOW_WALK_FRAMES];
            const idleParts = Object.keys(this._character.parts);
            const parts = [...idleParts, ...idleParts.map(name => `low_${name}`)];
            this._urls = Object.fromEntries([...frames, ...parts].map(frame => [frame, `${this._assetBase}/${frame}.png`]));
            if (typeof Image === 'function') {
                for (const url of Object.values(this._urls)) {
                    const img = new Image();
                    img.src = url;
                    this._preloaded.push(img);
                }
            }
        }

        // Root element stays stationary in layout; position/passing translation moves it cleanly.
        this.element = document.createElement('div');
        this.element.className = `ai-pet-sprite ai-pet-sprite-${id}${this._isSvgCompanion ? ' is-svg-companion' : ''}`;
        this.element.tabIndex = 0;
        this.element.setAttribute('role', 'button');
        this.element.dataset.petId = id;
        this.element.dataset.spriteMode = this._isSvgCompanion ? 'svg-companion' : 'png-rig';
        this.element.style.width = `${size}px`;
        this.element.style.height = `${size}px`;

        // Separate activity pulse wrapper so energetic working pulse never fights shiver or breathing.
        this._pulseEl = document.createElement('div');
        this._pulseEl.className = 'ai-pet-rig';
        this._pulseEl.style.transformOrigin = '50% 100%';

        // Separate shiver wrapper so horizontal micro-shiver never cancels breathing loops.
        this._shiverEl = document.createElement('div');
        this._shiverEl.className = 'ai-pet-rig';
        this._shiverEl.style.transformOrigin = '50% 100%';

        this._rig = document.createElement('div');
        this._rig.className = 'ai-pet-rig';
        this._rig.style.transformOrigin = '50% 100%';

        // Separate cursor-look wrapper so gentle cursor tilt/lean never fights breathing, drag, or reactions.
        this._lookEl = document.createElement('div');
        this._lookEl.className = 'ai-pet-rig';
        this._lookEl.style.transformOrigin = '50% 65%';

        // Separate nudge wrapper so horizontal nudge never fights facing flip.
        this._nudgeEl = document.createElement('div');
        this._nudgeEl.className = 'ai-pet-flip';
        this._nudgeEl.style.transformOrigin = '50% 50%';

        this._flip = document.createElement('div');
        this._flip.className = 'ai-pet-flip';
        this._flip.style.transformOrigin = '50% 50%';
        this._flipScaleX = 1;

        this.element.appendChild(this._pulseEl);
        this._pulseEl.appendChild(this._shiverEl);
        this._shiverEl.appendChild(this._rig);
        this._rig.appendChild(this._lookEl);
        this._lookEl.appendChild(this._nudgeEl);
        this._nudgeEl.appendChild(this._flip);

        // Floating live agent activity badge above the pet.
        this._activityBadgeEl = document.createElement('div');
        this._activityBadgeEl.className = 'ai-pet-activity-badge is-hidden';
        this._activityBadgeEl.style.pointerEvents = 'none';
        this._activityBadgeEl.setAttribute('aria-hidden', 'true');
        this.element.appendChild(this._activityBadgeEl);

        const makeLayer = (frame, opacity, zIndex) => {
            const img = document.createElement('img');
            img.className = 'ai-pet-layer';
            img.src = this._urls[frame] ?? '';
            img.alt = '';
            img.draggable = false;
            img.decoding = 'async';
            img.style.opacity = String(opacity);
            img.style.zIndex = String(zIndex);
            return img;
        };

        this._bodyBase = {el: makeLayer('error', 1, 3), frame: 'error', scaleX: 1, opacity: 1};
        this._bodyOverlay = {el: makeLayer('body_idle', 0, 2), frame: 'body_idle', scaleX: 1, opacity: 0};
        this._bodyBase.el.style.transformOrigin = '50% 50%';
        this._bodyOverlay.el.style.transformOrigin = '50% 50%';

        if (!this._isSvgCompanion) {
            const idleParts = Object.keys(this._character.parts);
            const parts = [...idleParts, ...idleParts.map(name => `low_${name}`)];
            for (const name of parts) {
                const joint = joints?.[name];
                if (!joint || ![joint.pivotX, joint.pivotY].every(
                    value => Number.isFinite(value) && value >= 0 && value <= 1))
                    throw new Error(`Invalid rig pivot for ${id}/${name}`);
                const isFrontAhoge = name === 'ahoge';
                const el = makeLayer(name, 0, isFrontAhoge ? 4 : 1);
                el.style.transformOrigin = `${joint.pivotX * 100}% ${joint.pivotY * 100}%`;
                this._parts.set(name, el);
                if (!isFrontAhoge)
                    this._flip.appendChild(el);
            }
        }

        this._flip.appendChild(this._bodyBase.el);
        this._flip.appendChild(this._bodyOverlay.el);
        const frontAhoge = this._parts.get('ahoge');
        if (frontAhoge)
            this._flip.appendChild(frontAhoge);

        // Optional wearable head accessory layer inside _flip so it breathes, hops, tilts, flips, and dances with the pet.
        this._accessoryId = null;
        this._accessoryEl = null;
        if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
            try {
                const accEl = document.createElement('img');
                accEl.className = 'ai-pet-accessory';
                accEl.alt = '';
                accEl.draggable = false;
                accEl.decoding = 'async';
                accEl.setAttribute?.('aria-hidden', 'true');
                if (accEl.style) {
                    accEl.style.position = 'absolute';
                    accEl.style.inset = '0';
                    accEl.style.width = '100%';
                    accEl.style.height = '100%';
                    accEl.style.objectFit = 'contain';
                    accEl.style.pointerEvents = 'none';
                    accEl.style.zIndex = '8';
                    accEl.style.display = 'none';
                }
                accEl.classList?.add?.('is-hidden');
                this._flip.appendChild(accEl);
                this._accessoryEl = accEl;
            } catch {
                this._accessoryEl = null;
            }
        }

        this._timers = new Map();
        this._anims = new Map();
        this._animGen = new Map();
        this._action = null;
        this._resetWalking();
        this._direction = -1;
        this._mood = 'error';
        this._visible = true;
        this._line = 0;
        this._stride = 0;
        this._activityState = 'idle';
        this._activityDetail = '';
        this._lookOffset = {x: 0, y: 0};

        this._applySkinStyling();
        this._applyTransform();
        if (accessory)
            this.setAccessory(accessory);
    }

    _rebuildSvgUrls(themeColors = {}) {
        const moodCache = new Map();
        const getUrl = mood => {
            if (!moodCache.has(mood))
                moodCache.set(mood, buildCompanionSvgDataUrl(this.id, mood, themeColors));
            return moodCache.get(mood);
        };
        const urls = {};
        for (const [frame, svgMood] of Object.entries(SVG_FRAME_TO_MOOD))
            urls[frame] = getUrl(svgMood);
        this._urls = urls;
    }

    _applySkinStyling() {
        const theme = this._skin?.theme ?? {};
        const accent = theme.accentColor ?? this._meta?.accent ?? '';
        const rawSpriteFilter = this._character?.spriteFilter ?? theme.spriteFilter ?? '';
        const rawGlowFilter = this._character?.glowFilter ?? theme.glowFilter ?? '';
        const spritePart = rawSpriteFilter && rawSpriteFilter !== 'none' ? rawSpriteFilter : '';
        const glowPart = rawGlowFilter && rawGlowFilter !== 'none' ? rawGlowFilter : '';
        const combinedFilter = [spritePart, glowPart].filter(Boolean).join(' ');

        setCssVar(this.element, '--pet-sprite-filter', combinedFilter || 'none');
        setCssVar(this.element, '--pet-glow-filter', glowPart);
        setCssVar(this.element, '--pet-aura-color', theme.auraColor ?? '');
        setCssVar(this.element, '--pet-accent-color', accent);

        if (this._flip?.style) {
            this._flip.style.filter = combinedFilter;
            this._flip.style.imageRendering = this._character?.pixelated ? 'pixelated' : '';
        }
        if (this.element.dataset)
            this.element.dataset.skin = this._skin?.id ?? 'classic';
    }

    applySkin(skinManifest, locale = this._locale) {
        this._skin = skinManifest ?? null;
        this._locale = resolveLocale(locale ?? this._locale);
        this._character = mergeSkinCharacter(this.id, this._skin, this._locale);
        this._applySkinStyling();

        if (this._isSvgCompanion) {
            this._rebuildSvgUrls(this._skin?.theme);
            if (this._bodyBase && this._urls[this._bodyBase.frame])
                this._bodyBase.el.src = this._urls[this._bodyBase.frame];
            if (this._bodyOverlay && this._urls[this._bodyOverlay.frame])
                this._bodyOverlay.el.src = this._urls[this._bodyOverlay.frame];
        }

        if (this._activityState !== 'idle')
            this._renderActivityBadge();

        if (this._visible && !this._action && !this._walking) {
            this._moveRig();
            this._moveParts(this._mood, false);
        }
    }

    setLocale(locale) {
        this.applySkin(this._skin, locale);
    }

    get mood() {
        return this._mood;
    }

    get size() {
        return this._size;
    }

    getSize() {
        return this._size;
    }

    get visible() {
        return this._visible;
    }

    get activity() {
        return {state: this._activityState, detail: this._activityDetail};
    }

    get accessory() {
        return this._accessoryId;
    }

    setAccessory(accessoryId) {
        const normalized = typeof accessoryId === 'string'
            ? accessoryId.trim().toLowerCase()
            : '';
        const url = normalized && normalized !== 'none'
            ? buildAccessorySvgDataUrl(normalized)
            : null;

        if (!url) {
            this._accessoryId = null;
            if (this._accessoryEl) {
                this._accessoryEl.src = '';
                if (this._accessoryEl.style)
                    this._accessoryEl.style.display = 'none';
                this._accessoryEl.classList?.add?.('is-hidden');
                if (this._accessoryEl.dataset)
                    this._accessoryEl.dataset.accessory = '';
            }
            if (this.element?.dataset)
                this.element.dataset.accessory = '';
            return null;
        }

        this._accessoryId = normalized;
        if (this._accessoryEl) {
            this._accessoryEl.src = url;
            if (this._accessoryEl.style) {
                this._accessoryEl.style.display = 'block';
                this._accessoryEl.style.transformOrigin = '50% 28%';
                this._accessoryEl.style.transform = getAccessoryFitTransform(this.id, normalized);
            }
            this._accessoryEl.classList?.remove?.('is-hidden');
            if (this._accessoryEl.dataset)
                this._accessoryEl.dataset.accessory = normalized;
        }
        if (this.element?.dataset)
            this.element.dataset.accessory = normalized;
        return normalized;
    }

    lookAtOffset(dx = 0, dy = 0) {
        if (!this._visible || !this._lookEl)
            return;
        const nx = Number.isFinite(Number(dx)) ? Number(dx) : 0;
        const ny = Number.isFinite(Number(dy)) ? Number(dy) : 0;

        if (Math.abs(nx) < 1 && Math.abs(ny) < 1) {
            this._lookOffset = {x: 0, y: 0};
            this._easeTransform('look', this._lookEl, 'translate3d(0px, 0px, 0px) rotate(0deg)', 140, EASE_OUT_QUAD);
            return;
        }

        // Never fight active drag, reactions, dancing, or walking animations.
        if (this._action || this._dancing || this._walking)
            return;

        this._lookOffset = {x: nx, y: ny};
        const dist = Math.hypot(nx, ny);
        const ux = nx / Math.max(dist, 1);
        const uy = ny / Math.max(dist, 1);
        const strength = Math.min(1, dist / 220);

        const tilt = Math.round(Math.max(-7, Math.min(7, ux * 6.5 * strength)) * 100) / 100;
        const leanX = Math.round(ux * 3.5 * strength * 10) / 10;
        const leanY = Math.round(uy * 2.2 * strength * 10) / 10;

        this._easeTransform(
            'look',
            this._lookEl,
            `translate3d(${leanX}px, ${leanY}px, 0px) rotate(${tilt}deg)`,
            110,
            EASE_OUT_QUAD,
        );

        if (Math.abs(nx) >= 24) {
            const targetDir = nx > 0 ? 1 : -1;
            if (targetDir !== this._direction)
                this._direction = targetDir;
            if (!this._flies)
                this._setFlipScale(-this._direction);
        }
    }

    _resetLook() {
        this._lookOffset = {x: 0, y: 0};
        this._cancelAnim('look');
        if (this._lookEl?.style)
            this._lookEl.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
    }

    getPosition() {
        return {x: this._x, y: this._y};
    }

    setPosition(x, y) {
        this._x = x;
        this._y = y;
        this._applyTransform();
    }

    getTranslation() {
        return {x: this._tx, y: this._ty};
    }

    setTranslation(tx, ty) {
        this._tx = tx;
        this._ty = ty;
        this._applyTransform();
    }

    _applyTransform() {
        const px = this._x + this._tx;
        const py = this._y + this._ty;
        this.element.style.transform = `translate3d(${px}px, ${py}px, 0px)`;
    }

    setSize(size) {
        this._size = size;
        this.element.style.width = `${size}px`;
        this.element.style.height = `${size}px`;
    }

    setActivity(state, detail = '') {
        const normalized = typeof state === 'string' && state.trim()
            ? state.trim().toLowerCase()
            : 'idle';
        const nextDetail = typeof detail === 'string' ? detail.trim() : '';

        this._cancelTimer('activityClear');
        this._activityState = normalized;
        this._activityDetail = normalized === 'idle' ? '' : nextDetail;

        const isWorking = ACTIVITY_WORKING_STATES.has(normalized);
        const isApproval = normalized === 'waiting_approval';
        const isCompleted = normalized === 'completed';
        const isError = normalized === 'error';

        this.element.classList.toggle('is-activity-working', isWorking);
        this.element.classList.toggle('is-activity-approval', isApproval);
        this.element.classList.toggle('is-activity-completed', isCompleted);
        this.element.classList.toggle('is-activity-error', isError);
        if (this.element.dataset)
            this.element.dataset.activity = normalized === 'idle' ? '' : normalized;

        this._renderActivityBadge();
        this._updateActivityPulse(isWorking, isApproval);

        if (this._isSvgCompanion && this._visible && !this._action && !this._walking)
            this._showBody(this._restBodyFrame(), true);

        if (isCompleted) {
            this._after('activityClear', COMPLETED_BADGE_MS, () => {
                if (this._activityState === 'completed')
                    this.setActivity('idle', '');
            });
        }
    }

    _renderActivityBadge() {
        const badges = ACTIVITY_BADGES[this._locale] ?? ACTIVITY_BADGES['zh-CN'];
        const label = badges[this._activityState] ?? '';
        this._activityBadgeEl.textContent = label;
        this._activityBadgeEl.classList.toggle('is-hidden', !label);
        this._activityBadgeEl.classList.toggle('is-working', ACTIVITY_WORKING_STATES.has(this._activityState));
        this._activityBadgeEl.classList.toggle('is-approval', this._activityState === 'waiting_approval');
        this._activityBadgeEl.classList.toggle('is-completed', this._activityState === 'completed');
        this._activityBadgeEl.classList.toggle('is-error', this._activityState === 'error');
        if (this._activityBadgeEl.dataset) {
            this._activityBadgeEl.dataset.state = this._activityState;
            this._activityBadgeEl.dataset.detail = this._activityDetail;
        }
    }

    _updateActivityPulse(isWorking, isApproval) {
        if (!this._visible || (!isWorking && !isApproval)) {
            this._cancelAnim('activityPulse');
            this._pulseEl.style.transform = rigTransform(REST);
            return;
        }
        const lift = isApproval ? -3.5 : -2;
        const scale = isApproval ? 1.045 : 1.028;
        const duration = isApproval ? 420 : 760;
        this._loopTransform(
            'activityPulse',
            this._pulseEl,
            rigTransform(REST),
            rigTransform({scaleX: scale, scaleY: scale, ty: lift}),
            duration,
        );
    }

    _restBodyFrame() {
        if (this._isSvgCompanion &&
            ACTIVITY_WORKING_STATES.has(this._activityState) &&
            (this._mood === 'idle' || this._mood === 'low')) {
            return 'body_working';
        }
        return BODY_FRAMES[this._mood] ?? 'body_idle';
    }

    setFacing(direction) {
        if (!direction || direction === this._direction)
            return;
        this._direction = direction;
        if (!this._walking)
            return;
        if (this._flies)
            this._tilt();
        else if (!this._passing)
            this._setFlipScale(-direction);
    }

    setWalking(active, facing = 0, lowSpeed = false) {
        const slow = typeof facing === 'boolean' ? facing : Boolean(lowSpeed);
        const dir = typeof facing === 'number' ? facing : 0;

        if (!active) {
            if (this._walking)
                this._resumeMood();
            return;
        }
        if (!this._visible || this._mood === 'depleted' || this._action)
            return;

        if (dir && dir !== this._direction)
            this._direction = dir;

        if (this._walking && this._slow === slow) {
            if (this._flies)
                this._tilt();
            else if (!this._passing)
                this._setFlipScale(-this._direction);
            return;
        }

        const starting = !this._walking;
        this._walking = true;
        this._slow = slow;
        this._resetLook();
        if (this._flies)
            this._fly();
        else if (starting)
            this._startStride();
        else if (!this._passing)
            this._setFlipScale(-this._direction);
    }

    _resetWalking() {
        this._walking = false;
        this._passing = false;
        this._slow = false;
    }

    _setFlipScale(scaleX) {
        this._flipScaleX = scaleX;
        this._flip.style.transform = `scaleX(${scaleX})`;
    }

    _tilt() {
        this._bob();
    }

    _flightAltitude() {
        return this._passing ? -16 : this._slow ? -5 : -9;
    }

    _fly() {
        this._clearMoodTimers();
        this._cancelAnim('rig');
        const low = this._mood === 'low';
        this._showBody(low ? 'body_low' : 'body_idle');
        this._moveParts('flight');
        this._scheduleBlink(low);
        this._bob();
    }

    _bob() {
        const height = this._flightAltitude();
        const rot = this._direction * (this._slow ? 3.5 : 5.5);
        this._loopTransform(
            'rig',
            this._rig,
            rigTransform({ty: height - 2.5, rot}),
            rigTransform({ty: height + 2.5, rot}),
            this._slow ? 880 : 680,
        );
    }

    setPassing(active) {
        if (!this._walking || this._passing === active)
            return;
        this._passing = active;
        if (this._flies) {
            this._bob();
        } else if (active) {
            this._cancelTimer('stride');
            this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE);
            this._showBody('body_drag', false);
            this._moveParts('drag');
        } else {
            this._startStride();
        }
    }

    _startStride() {
        this._clearMoodTimers();
        this._cancelAnim('rig');
        this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE);
        this._moveParts('walk', false);
        this._stride = 0;
        this._step(true);
    }

    _step(animate = false) {
        const low = this._mood === 'low' || this._slow;
        const frames = low ? LOW_WALK_FRAMES : WALK_FRAMES;
        const interval = low ? 225 : 155;
        const lift = low ? -1 : -1.5;
        this._showBody(frames[this._stride], animate, -this._direction);
        this._easeTransform(
            'rig',
            this._rig,
            rigTransform({ty: this._stride % 2 ? lift : 0}),
            Math.round(interval * 0.55),
            EASE_IN_OUT_SINE,
        );
        this._stride = (this._stride + 1) % frames.length;
        this._after('stride', interval, () => this._step());
    }

    setMood(mood) {
        if (this._mood === mood)
            return;
        this._mood = mood;
        if (this._walking) {
            if (mood === 'depleted') {
                this.setWalking(false);
            } else {
                this._slow = mood === 'low';
                if (this._flies)
                    this._fly();
            }
        } else if (this._visible && !this._action) {
            this._resumeMood();
        }
    }

    setVisible(visible) {
        if (this._visible === visible)
            return;
        this._visible = visible;
        this.element.classList.toggle('is-hidden', !visible);
        if (visible) {
            this._resumeMood(false);
            this._updateActivityPulse(
                ACTIVITY_WORKING_STATES.has(this._activityState),
                this._activityState === 'waiting_approval',
            );
            return;
        }

        this._clearTimers();
        this._action = null;
        this._resetWalking();
        this.element.classList.remove('is-dragging');
        this._cancelAllAnims();
        this._setFlipScale(1);
        this._pulseEl.style.transform = rigTransform(REST);
        this._resetLook();
        this._nudgeEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this._shiverEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this._rig.style.transform = rigTransform(REST);
        for (const part of this._parts.values())
            part.style.transform = partTransform({});
    }

    headpat(remaining) {
        this.setReaction('happy', 2400);
        const {quota, lines} = this._character;
        const index = this._line;
        this._line = (index + 1) % (lines.length + 1);
        const quotaFn = quota[this._mood] ?? quota.idle;
        return index === 0 ? quotaFn(remaining) : lines[index - 1];
    }

    setDragging(active) {
        if (!this._visible)
            return;
        this.element.classList.toggle('is-dragging', Boolean(active));
        if (active)
            this._startAction('drag', 'body_drag');
        else if (this._action === 'drag')
            this._resumeMood();
    }

    setDragTilt(degrees) {
        if (this._action === 'drag')
            this._easeTransform('rig', this._rig, rigTransform({rot: degrees}), 75, EASE_OUT_QUAD);
    }

    setReaction(kind, durationMs, inward = this._character.inward) {
        if (!this._visible)
            return;
        const normalizedKind = typeof kind === 'string' ? kind.trim().toLowerCase() : '';
        const motion = REACTION_NORMALIZE_MAP[normalizedKind] ?? 'nod';
        const frame = motion === 'nod' ? this._restBodyFrame() : `body_${motion}`;
        this._startAction(motion, frame);
        if (motion === 'happy') {
            this._hop({
                squash: [1.09, 0.90],
                stretch: [0.96, 1.08],
                lift: -8,
                riseTime: 155,
                settleTime: 255,
            });
        } else if (motion === 'jealous') {
            this._easeTransform(
                'rig',
                this._rig,
                rigTransform({rot: -2 * this._character.inward}),
                FADE_MS,
                EASE_IN_OUT_SINE,
            );
            this._shiver();
        } else {
            const dir = inward || this._character.inward;
            const angles = [3, 6, 2, 6, 0];
            const next = index => {
                if (index >= angles.length || this._action !== motion)
                    return;
                this._easeTransform(
                    'rig',
                    this._rig,
                    rigTransform({
                        rot: angles[index] * dir,
                        ty: index === 1 || index === 3 ? 2 : 0,
                    }),
                    145,
                    EASE_IN_OUT_SINE,
                    () => next(index + 1),
                );
            };
            next(0);
        }
        this._after('reaction', durationMs, () => this._resumeMood());
    }

    nudge(dx, durationMs) {
        if (!this._visible)
            return;
        this._cancelTimer('nudge');
        const travel = Math.min(220, Math.floor(durationMs / 2));
        this._easeTransform(
            'nudge',
            this._nudgeEl,
            `translate3d(${dx}px, 0px, 0px)`,
            travel,
            EASE_IN_OUT_SINE,
        );
        this._after('nudge', Math.max(0, durationMs - travel), () => {
            this._easeTransform(
                'nudge',
                this._nudgeEl,
                'translate3d(0px, 0px, 0px)',
                travel,
                EASE_IN_OUT_SINE,
            );
        });
    }

    clearAction() {
        this._cancelTimer('nudge');
        this._cancelAnim('nudge');
        this._nudgeEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this.element.classList.remove('is-dragging');
        if (this._action)
            this._resumeMood();
    }

    land() {
        if (!this._visible)
            return;
        this._startAction('land', this._restBodyFrame());
        this._hop({
            squash: [1.06, 0.94],
            stretch: [0.99, 1.025],
            lift: -3,
            riseTime: 120,
            settleTime: 150,
        });
        this._after('reaction', 355, () => this._resumeMood());
    }

    _startAction(motion, frame) {
        this._clearMoodTimers();
        this._resetWalking();
        this._resetLook();
        this._action = motion;
        this._cancelAnim('rig');
        this._cancelAnim('shiver');
        this._shiverEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this._rig.style.transform = rigTransform(REST);
        this._showBody(frame, motion !== 'drag');
        this._moveParts(motion === 'land' ? this._mood : motion);
    }

    _hop({squash, stretch, lift, riseTime, settleTime}) {
        this._easeTransform(
            'rig',
            this._rig,
            rigTransform({scaleX: squash[0], scaleY: squash[1]}),
            85,
            EASE_OUT_QUAD,
            () => this._easeTransform(
                'rig',
                this._rig,
                rigTransform({scaleX: stretch[0], scaleY: stretch[1], ty: lift}),
                riseTime,
                EASE_OUT_QUAD,
                () => this._easeTransform(
                    'rig',
                    this._rig,
                    rigTransform(REST),
                    settleTime,
                    EASE_IN_OUT_SINE,
                ),
            ),
        );
    }

    get _bodyFadeMs() {
        return this._walking && !this._flies ? WALK_FADE_MS : FADE_MS;
    }

    _showBody(frame, animate = true, facing = 1) {
        const url = this._urls[frame];
        if (!url)
            return;
        const current = this._bodyBase;
        const other = this._bodyOverlay;
        const previous = this._flipScaleX;
        this._setFlipScale(facing);

        if (animate && current.frame === frame)
            return;

        this._cancelAnim('bodyBase');
        this._cancelAnim('bodyOverlay');

        if (!animate) {
            current.scaleX = 1;
            current.frame = frame;
            current.opacity = 1;
            current.el.src = url;
            current.el.style.transform = 'scaleX(1)';
            current.el.style.opacity = '1';
            current.el.style.zIndex = '3';
            other.opacity = 0;
            other.el.style.opacity = '0';
            other.el.style.zIndex = '2';
            return;
        }

        const currentOp = currentOpacity(current.el);
        const otherOp = currentOpacity(other.el);
        const useOther = other.frame === frame || currentOp >= otherOp;
        const [incoming, outgoing] = useOther ? [other, current] : [current, other];

        if (incoming.frame !== frame) {
            incoming.opacity = 0;
            incoming.el.style.opacity = '0';
            incoming.frame = frame;
            incoming.el.src = url;
        }

        outgoing.scaleX *= previous * facing;
        outgoing.el.style.transform = `scaleX(${outgoing.scaleX})`;
        incoming.scaleX = 1;
        incoming.el.style.transform = 'scaleX(1)';
        incoming.el.style.zIndex = '3';
        outgoing.el.style.zIndex = '2';

        this._bodyBase = incoming;
        this._bodyOverlay = outgoing;

        const duration = this._bodyFadeMs;
        this._easeOpacity('bodyOverlay', outgoing.el, 0, duration, () => {
            outgoing.opacity = 0;
        });
        this._easeOpacity('bodyBase', incoming.el, 1, duration, () => {
            incoming.opacity = 1;
        });
    }

    _moveParts(motion, animate = true) {
        if (!this._parts.size)
            return;
        const excited = ['happy', 'drag', 'jealous'].includes(motion);
        const flustered = motion === 'fluster';
        const flying = motion === 'flight';
        const mood = flying || motion === 'nod' ? this._mood : motion;
        const low = mood === 'low' || flustered;
        const fadeMs = motion === 'low' ? this._bodyFadeMs : FADE_MS;

        for (const [frame, part] of this._parts) {
            const opKey = `partOp:${frame}`;
            const trKey = `partTr:${frame}`;
            this._cancelAnim(opKey);
            this._cancelAnim(trKey);

            const lowPart = frame.startsWith('low_');
            const active = lowPart ? low : excited || mood === 'idle' || (flying && !low);
            const opacity = active ? 1 : 0;

            if (animate)
                this._easeOpacity(opKey, part, opacity, fadeMs);
            else
                part.style.opacity = String(opacity);

            if (!active)
                continue;

            const name = lowPart ? frame.slice(4) : frame;
            if (lowPart && !flying) {
                const lowSpec = LOW_PARTS[name];
                if (!lowSpec)
                    continue;
                const {angle, halfCycle} = lowSpec;
                const amplitude = flustered ? angle * 1.35 : angle;
                this._loopTransform(
                    trKey,
                    part,
                    partTransform({rot: -amplitude, scaleX: 1}),
                    partTransform({rot: amplitude, scaleX: 1}),
                    flustered ? Math.round(halfCycle * 0.58) : halfCycle,
                );
                continue;
            }

            const spec = flying ? FLIGHT_PARTS[name] : this._character.parts[name];
            if (!spec)
                continue;
            const {angle, halfCycle, excitedAngle, excitedHalfCycle, wing} = spec;
            const glide = flying && this._slow;
            const amplitude = glide ? angle * 0.65 : excited ? excitedAngle : angle;
            const protest = motion === 'jealous';
            const from = {rot: protest ? -amplitude * 0.35 : -amplitude};
            const to = {rot: amplitude};
            if (wing) {
                from.scaleX = flying ? 0.92 : 0.96;
                to.scaleX = flying ? 1.03 : 1.02;
            } else if (name === 'ahoge') {
                from.scaleY = excited ? 0.97 : 1;
                to.scaleY = excited ? 1.025 : 1;
            }
            const duration = motion === 'nod'
                ? 145
                : excited
                    ? excitedHalfCycle
                    : glide
                        ? Math.round(halfCycle * 1.5)
                        : halfCycle;
            this._loopTransform(
                trKey,
                part,
                partTransform(from),
                partTransform(to),
                protest ? Math.round(duration * 0.75) : duration,
            );
        }
    }

    _moveRig() {
        this._cancelAnim('rig');
        this._cancelAnim('shiver');
        this._shiverEl.style.transform = 'translate3d(0px, 0px, 0px)';

        if (this._mood === 'idle') {
            const {sway, inhale, lift, stretch} = this._character;
            this._loopTransform(
                'rig',
                this._rig,
                rigTransform({...REST, rot: -sway}),
                rigTransform({scaleX: 1.01, scaleY: stretch, ty: -lift, rot: sway}),
                inhale,
            );
        } else if (this._mood === 'depleted') {
            this._loopTransform(
                'rig',
                this._rig,
                rigTransform(REST),
                rigTransform({...REST, scaleX: 1.008, scaleY: 1.035}),
                this._character.sleepInhale,
            );
        } else if (this._mood === 'low') {
            this._loopTransform(
                'rig',
                this._rig,
                rigTransform({...REST, rot: -0.35}),
                rigTransform({scaleX: 1.007, scaleY: 1.018, ty: -1.2, rot: 0.35}),
                Math.round(this._character.inhale * 0.68),
            );
        } else {
            this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE);
        }
    }

    _resumeMood(animate = true) {
        this._clearMoodTimers();
        const wasFlying = this._walking && this._flies;
        this._action = null;
        this.element.classList.remove('is-dragging');
        this._showBody(this._restBodyFrame(), animate);
        this._moveParts(this._mood, animate);
        this._resetWalking();

        if (wasFlying) {
            this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE, () => {
                if (!this._action && !this._walking && this._visible)
                    this._moveRig();
            });
        } else {
            this._moveRig();
        }

        if (this._mood === 'idle' || this._mood === 'low')
            this._scheduleBlink(this._mood === 'low');
        if (this._mood === 'low') {
            this._scheduleFluster();
            this._scheduleShiver();
        }
    }

    _scheduleBlink(low) {
        this._after('blink', low ? randomDelay(2600, 5200) : randomDelay(2800, 5800), () => this._blink(low));
    }

    _blink(low) {
        if (this._timers.has('flusterEnd'))
            this._moveParts('low');
        this._showBody(low ? 'body_low_blink' : 'body_blink', false);
        this._scheduleBlink(low);
        this._after('blinkEnd', BLINK_DURATION, () => {
            if (this._timers.has('flusterEnd')) {
                this._showBody('body_low_fluster', false);
                this._moveParts('fluster');
            } else {
                this._showBody(this._walking ? (low ? 'body_low' : 'body_idle') : this._restBodyFrame(), false);
                if (low && !this._walking && !this._timers.has('fluster'))
                    this._fluster();
            }
        });
    }

    _scheduleFluster() {
        this._after('fluster', randomDelay(7000, 13000), () => {
            if (!this._timers.has('blinkEnd'))
                this._fluster();
        });
    }

    _fluster() {
        this._showBody('body_low_fluster');
        this._moveParts('fluster');
        this._shiver();
        this._scheduleFluster();
        this._after('flusterEnd', randomDelay(1350, 1500), () => {
            if (!this._timers.has('blinkEnd')) {
                this._showBody(this._restBodyFrame());
                this._moveParts('low');
            }
        });
    }

    _scheduleShiver() {
        this._after('shiver', randomDelay(2900, 4800), () => {
            if (!this._timers.has('flusterEnd'))
                this._shiver();
            this._scheduleShiver();
        });
    }

    _shiver() {
        const left = 'translate3d(-0.65px, 0px, 0px)';
        const right = 'translate3d(0.65px, 0px, 0px)';
        const center = 'translate3d(0px, 0px, 0px)';
        this._easeTransform('shiver', this._shiverEl, left, 45, EASE_IN_OUT_SINE, () => {
            this._runAnim(
                'shiver',
                this._shiverEl,
                [{transform: left}, {transform: right}],
                {duration: 55, easing: EASE_IN_OUT_SINE, direction: 'alternate', iterations: 4, fill: 'forwards'},
                () => this._easeTransform('shiver', this._shiverEl, center, 65, EASE_IN_OUT_SINE),
            );
        });
    }

    _easeTransform(key, el, toTransform, duration, easing, onComplete = null) {
        const fromTransform = currentTransform(el, toTransform);
        this._runAnim(
            key,
            el,
            [{transform: fromTransform}, {transform: toTransform}],
            {duration, easing, fill: 'forwards'},
            () => {
                el.style.transform = toTransform;
                onComplete?.();
            },
        );
    }

    _loopTransform(key, el, fromTransform, toTransform, duration) {
        this._easeTransform(key, el, fromTransform, FADE_MS, EASE_IN_OUT_SINE, () => {
            this._runAnim(
                key,
                el,
                [{transform: fromTransform}, {transform: toTransform}],
                {duration, easing: EASE_IN_OUT_SINE, direction: 'alternate', iterations: Infinity},
            );
        });
    }

    _easeOpacity(key, el, toOpacity, duration, onComplete = null) {
        const fromOpacity = currentOpacity(el);
        this._runAnim(
            key,
            el,
            [{opacity: fromOpacity}, {opacity: toOpacity}],
            {duration, easing: EASE_IN_OUT_SINE, fill: 'forwards'},
            () => {
                el.style.opacity = String(toOpacity);
                onComplete?.();
            },
        );
    }

    _runAnim(key, el, keyframes, options, onComplete = null) {
        this._cancelAnim(key);
        const gen = (this._animGen.get(key) ?? 0) + 1;
        this._animGen.set(key, gen);

        if (typeof el.animate !== 'function') {
            const last = keyframes[keyframes.length - 1];
            if (last?.transform !== undefined)
                el.style.transform = last.transform;
            if (last?.opacity !== undefined)
                el.style.opacity = String(last.opacity);
            if (onComplete && options.iterations !== Infinity)
                onComplete();
            return;
        }

        const anim = el.animate(keyframes, options);
        this._anims.set(key, anim);
        if (options.iterations !== Infinity) {
            anim.onfinish = () => {
                if (this._animGen.get(key) !== gen)
                    return;
                this._anims.delete(key);
                const last = keyframes[keyframes.length - 1];
                if (last?.transform !== undefined)
                    el.style.transform = last.transform;
                if (last?.opacity !== undefined)
                    el.style.opacity = String(last.opacity);
                anim.cancel();
                onComplete?.();
            };
        }
    }

    _cancelAnim(key) {
        this._animGen.set(key, (this._animGen.get(key) ?? 0) + 1);
        const anim = this._anims.get(key);
        if (anim) {
            anim.onfinish = null;
            anim.cancel();
            this._anims.delete(key);
        }
    }

    _cancelAllAnims() {
        for (const key of [...this._anims.keys()])
            this._cancelAnim(key);
    }

    _clearTimers() {
        for (const id of this._timers.values())
            clearTimeout(id);
        this._timers.clear();
    }

    _clearMoodTimers() {
        for (const name of [...this._timers.keys()]) {
            if (name !== 'nudge' && name !== 'activityClear')
                this._cancelTimer(name);
        }
    }

    _cancelTimer(name) {
        if (this._timers.has(name)) {
            clearTimeout(this._timers.get(name));
            this._timers.delete(name);
        }
    }

    _after(name, duration, callback) {
        this._cancelTimer(name);
        this._timers.set(name, setTimeout(() => {
            this._timers.delete(name);
            callback();
        }, duration));
    }

    setDancing(active) {
        const next = Boolean(active);
        if (this._dancing === next)
            return;
        this._dancing = next;
        this.element.classList?.toggle?.('is-dancing', next);
        if (!this._visible)
            return;
        if (next) {
            this._startAction('happy', 'body_happy');
            this._runAnim(
                'rig',
                this._rig,
                [
                    { transform: 'translate3d(0px, 0px, 0px) rotate(-6deg) scale(1.04, 0.96)' },
                    { transform: 'translate3d(0px, -10px, 0px) rotate(0deg) scale(0.97, 1.07)' },
                    { transform: 'translate3d(0px, 0px, 0px) rotate(6deg) scale(1.04, 0.96)' },
                    { transform: 'translate3d(0px, -10px, 0px) rotate(0deg) scale(0.97, 1.07)' },
                ],
                { duration: 920, easing: EASE_IN_OUT_SINE, iterations: Infinity },
            );
            this.spawnParticle('🎵');
        } else {
            this._resumeMood();
        }
    }

    get dancing() {
        return Boolean(this._dancing);
    }

    beatBounce() {
        if (!this._visible || !this._rig)
            return;
        this._runAnim(
            'rig',
            this._rig,
            [
                { transform: 'translate3d(0px, 0px, 0px) scale(1.07, 0.92)' },
                { transform: 'translate3d(0px, -6px, 0px) scale(0.97, 1.05)' },
                { transform: 'translate3d(0px, 0px, 0px) scale(1, 1)' },
            ],
            { duration: 150, easing: EASE_OUT_QUAD },
            () => {
                if (this._visible && !this._action && !this._walking && !this._dancing)
                    this._moveRig();
            },
        );
    }

    spawnParticle(symbol = '💕') {
        if (typeof document === 'undefined' || !this.element || typeof document.createElement !== 'function')
            return;
        try {
            const p = document.createElement('span');
            p.className = 'ai-pet-particle';
            p.textContent = String(symbol);
            const offset = Math.round((Math.random() - 0.5) * 44);
            p.style.left = `calc(50% + ${offset}px)`;
            this.element.appendChild(p);
            setTimeout(() => {
                try {
                    p.remove?.();
                } catch {
                    // Ignore stub removal errors.
                }
            }, 950);
        } catch {
            // Ignore in minimal DOM stubs.
        }
    }

    destroy() {
        this._dancing = false;
        this.setVisible(false);
        this.element.remove();
        this._preloaded.length = 0;
    }
}
