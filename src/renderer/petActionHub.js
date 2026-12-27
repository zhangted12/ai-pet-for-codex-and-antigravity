/**
 * Floating orbital Action Hub menu that pops open centered around the clicked pet.
 * Pure browser ESM module with zero runtime dependencies.
 */

import { PROVIDER_META } from '../shared/constants.js';
import { resolveLocale } from '../shared/i18n.js';

export const HUB_ACTIONS = Object.freeze([
    Object.freeze({ id: 'care', icon: '💕', zh: '互动养成', en: 'Care & RPG', slot: 0 }),
    Object.freeze({ id: 'chat', icon: '💬', zh: '对话聊天', en: 'AI Chat', slot: 1 }),
    Object.freeze({ id: 'launcher', icon: '🚀', zh: '快捷跳转', en: 'Web & Apps', slot: 2 }),
    Object.freeze({ id: 'pomodoro', icon: '🍅', zh: '番茄专注', en: 'Pomodoro', slot: 3 }),
    Object.freeze({ id: 'notes', icon: '📝', zh: '便签待办', en: 'Notes & Todo', slot: 4 }),
    Object.freeze({ id: 'games', icon: '🎮', zh: '摸鱼游戏', en: 'Mini Games', slot: 5 }),
    Object.freeze({ id: 'tools', icon: '🛠️', zh: '效率工具', en: 'Dev Tools', slot: 6 }),
    Object.freeze({ id: 'studio', icon: '👒', zh: '衣橱音效', en: 'Wardrobe & SFX', slot: 7 }),
]);

export const QUICK_ACTIONS = Object.freeze([
    Object.freeze({ id: 'quick-pat', icon: '✋', zh: '摸头', en: 'Pat' }),
    Object.freeze({ id: 'quick-feed', icon: '🍰', zh: '喂食', en: 'Feed' }),
    Object.freeze({ id: 'quick-dance', icon: '🎵', zh: '跳舞', en: 'Dance' }),
    Object.freeze({ id: 'quick-spotlight', icon: '⚡', zh: '指令', en: 'Cmd' }),
    Object.freeze({ id: 'quick-capture', icon: '📸', zh: '截屏', en: 'Snap' }),
    Object.freeze({ id: 'quick-settings', icon: '⚙️', zh: '设置', en: 'More' }),
]);

/**
 * 8 non-overlapping orbital coordinates (center of each 108x36 pill button)
 * inside a 376x214 orbital arena, leaving an unobstructed center halo for the pet.
 * Order: left arc (top->bottom) interleaved with right arc (top->bottom) so tab order
 * reads naturally left-to-right, top-to-bottom.
 */
const ORBIT_COORDS = Object.freeze([
    Object.freeze({ x: 84, y: 24 }),
    Object.freeze({ x: 292, y: 24 }),
    Object.freeze({ x: 58, y: 78 }),
    Object.freeze({ x: 318, y: 78 }),
    Object.freeze({ x: 58, y: 134 }),
    Object.freeze({ x: 318, y: 134 }),
    Object.freeze({ x: 84, y: 188 }),
    Object.freeze({ x: 292, y: 188 }),
]);

const HUB_WIDTH = 376;
const ORBIT_HEIGHT = 214;
const VIEWPORT_PADDING = 14;
const STYLE_ELEMENT_ID = 'ai-pet-action-hub-fallback-styles';

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function isEnglish(locale) {
    return resolveLocale(locale) === 'en-US';
}

function pick(zh, en, locale) {
    return isEnglish(locale) ? en : zh;
}

function resolvePetDisplayName(petId, locale) {
    const meta = PROVIDER_META[petId];
    if (!meta)
        return String(petId || 'Pet');
    return isEnglish(locale) ? (meta.petNameEn || meta.label) : (meta.petName || meta.label);
}

function resolveMoodPercent(rpgPet, mood) {
    if (Number.isFinite(rpgPet?.mood))
        return Math.round(clamp(rpgPet.mood, 0, 100));
    if (Number.isFinite(mood))
        return Math.round(clamp(mood, 0, 100));
    switch (mood) {
        case 'idle':
        case 'happy':
            return 100;
        case 'low':
            return 55;
        case 'depleted':
            return 20;
        default:
            return 88;
    }
}

function ensureHubFallbackStyles() {
    if (typeof document === 'undefined' || !document.head)
        return;
    if (document.getElementById(STYLE_ELEMENT_ID))
        return;

    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = `
.ai-pet-action-hub {
    position: fixed;
    left: 0;
    top: 0;
    z-index: 36;
    width: ${HUB_WIDTH}px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    pointer-events: none;
    transform-origin: center center;
    animation: ai-pet-hub-pop 160ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ai-pet-action-hub.is-hidden {
    display: none;
}
@keyframes ai-pet-hub-pop {
    from { opacity: 0; transform: scale(0.92); }
    to { opacity: 1; transform: scale(1); }
}
.ai-pet-hub-header {
    pointer-events: auto;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    padding: 5px 8px 5px 11px;
    border-radius: 999px;
    background: var(--ai-pet-card-bg, rgba(22, 20, 34, 0.94));
    border: 1px solid var(--ai-pet-card-border, rgba(195, 185, 245, 0.32));
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.46), 0 0 0 1px rgba(255, 255, 255, 0.06) inset;
    backdrop-filter: blur(16px);
    color: #f6f5f4;
    font-size: 12px;
    white-space: nowrap;
}
.ai-pet-hub-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    flex-shrink: 0;
    background: var(--hub-accent, var(--ai-pet-accent, #62a0ea));
    box-shadow: 0 0 8px var(--hub-accent, var(--ai-pet-accent, #62a0ea));
}
.ai-pet-hub-name {
    font-weight: 700;
    color: #ffffff;
}
.ai-pet-hub-level {
    font-size: 11px;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--hub-accent, #62a0ea) 26%, rgba(255, 255, 255, 0.08));
    border: 1px solid color-mix(in srgb, var(--hub-accent, #62a0ea) 55%, transparent);
    color: #ffffff;
    font-variant-numeric: tabular-nums;
}
.ai-pet-hub-stat {
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.88);
    font-variant-numeric: tabular-nums;
}
.ai-pet-hub-close {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.08);
    color: rgba(246, 245, 244, 0.88);
    width: 22px;
    height: 22px;
    border-radius: 999px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
}
.ai-pet-hub-close:hover {
    background: rgba(246, 97, 81, 0.34);
    border-color: rgba(246, 97, 81, 0.6);
    color: #ffffff;
}
.ai-pet-hub-orbit {
    position: relative;
    width: ${HUB_WIDTH}px;
    height: ${ORBIT_HEIGHT}px;
    pointer-events: none;
}
.ai-pet-hub-ring {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 146px;
    height: 146px;
    transform: translate(-50%, -50%);
    border-radius: 999px;
    border: 1px dashed color-mix(in srgb, var(--hub-accent, #c3b9f5) 45%, rgba(255, 255, 255, 0.18));
    box-shadow: 0 0 28px color-mix(in srgb, var(--hub-accent, #c3b9f5) 18%, transparent) inset;
    pointer-events: none;
}
.ai-pet-hub-btn {
    position: absolute;
    transform: translate(-50%, -50%);
    pointer-events: auto;
    appearance: none;
    min-width: 108px;
    height: 36px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid var(--ai-pet-card-border, rgba(195, 185, 245, 0.32));
    background: var(--ai-pet-card-bg, rgba(22, 20, 34, 0.92));
    color: #f6f5f4;
    font-family: inherit;
    font-size: 12px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    white-space: nowrap;
    cursor: pointer;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
    backdrop-filter: blur(14px);
    transition: transform 130ms ease, border-color 130ms ease, background-color 130ms ease, box-shadow 130ms ease;
}
.ai-pet-hub-btn:hover {
    transform: translate(-50%, -50%) scale(1.06);
    border-color: var(--hub-accent, var(--ai-pet-accent, #62a0ea));
    background: color-mix(in srgb, var(--hub-accent, #62a0ea) 22%, rgba(24, 22, 38, 0.96));
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.5), 0 0 12px color-mix(in srgb, var(--hub-accent, #62a0ea) 35%, transparent);
    color: #ffffff;
}
.ai-pet-hub-btn:active {
    transform: translate(-50%, -50%) scale(0.97);
}
.ai-pet-hub-btn-icon {
    font-size: 14px;
    line-height: 1;
}
.ai-pet-hub-dock {
    pointer-events: auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 5px 7px;
    border-radius: 999px;
    background: var(--ai-pet-card-bg, rgba(22, 20, 34, 0.94));
    border: 1px solid var(--ai-pet-card-border, rgba(195, 185, 245, 0.28));
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
    backdrop-filter: blur(16px);
}
.ai-pet-hub-quick-btn {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.06);
    color: #f6f5f4;
    border-radius: 999px;
    padding: 4px 9px;
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
    cursor: pointer;
    transition: transform 110ms ease, background-color 110ms ease, border-color 110ms ease;
}
.ai-pet-hub-quick-btn:hover {
    transform: translateY(-1px);
    background: color-mix(in srgb, var(--hub-accent, #62a0ea) 26%, rgba(255, 255, 255, 0.1));
    border-color: var(--hub-accent, var(--ai-pet-accent, #62a0ea));
    color: #ffffff;
}
.ai-pet-hub-quick-btn:active {
    transform: scale(0.95);
}
`;
    // Insert at top of <head> so styles.css always overrides fallback rules when present.
    document.head.insertBefore(style, document.head.firstChild);
}

export class PetActionHub {
    constructor({ onAction = () => {}, onClose = () => {}, locale = 'zh-CN' } = {}) {
        this._onAction = typeof onAction === 'function' ? onAction : () => {};
        this._onClose = typeof onClose === 'function' ? onClose : () => {};
        this._locale = resolveLocale(locale);

        this._open = false;
        this._petId = 'codex';
        this._rpgPet = null;
        this._coins = 0;
        this._mood = 'idle';
        this._lastPetRect = null;
        this._lastWorkArea = null;

        this._orbitButtons = new Map();
        this._quickButtons = new Map();

        ensureHubFallbackStyles();
        this.element = this._buildDom();
        this._refreshLabels();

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

    _buildDom() {
        const root = document.createElement('div');
        root.className = 'ai-pet-action-hub is-hidden';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'false');

        // 1. Floating badge header
        const header = document.createElement('div');
        header.className = 'ai-pet-hub-header';

        const dot = document.createElement('span');
        dot.className = 'ai-pet-hub-dot';
        this._dotEl = dot;

        const nameEl = document.createElement('span');
        nameEl.className = 'ai-pet-hub-name';
        this._nameEl = nameEl;

        const levelEl = document.createElement('span');
        levelEl.className = 'ai-pet-hub-level';
        this._levelEl = levelEl;

        const moodEl = document.createElement('span');
        moodEl.className = 'ai-pet-hub-stat ai-pet-hub-mood';
        this._moodEl = moodEl;

        const coinsEl = document.createElement('span');
        coinsEl.className = 'ai-pet-hub-stat ai-pet-hub-coins';
        this._coinsEl = coinsEl;

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'ai-pet-hub-close';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', event => {
            event.stopPropagation();
            this.close();
        });
        this._closeBtn = closeBtn;

        header.append(dot, nameEl, levelEl, moodEl, coinsEl, closeBtn);
        this._headerEl = header;

        // 2. Orbital ring arena with 8 action buttons
        const orbit = document.createElement('div');
        orbit.className = 'ai-pet-hub-orbit';
        orbit.style.pointerEvents = 'auto';
        orbit.addEventListener('click', event => {
            if (event.target === orbit || event.target === ring) {
                event.stopPropagation();
                this.close();
            }
        });
        orbit.addEventListener('contextmenu', event => {
            event.preventDefault();
            event.stopPropagation();
            this.close();
        });
        this._orbitEl = orbit;

        const ring = document.createElement('div');
        ring.className = 'ai-pet-hub-ring';
        orbit.appendChild(ring);

        for (let i = 0; i < HUB_ACTIONS.length; i += 1) {
            const action = HUB_ACTIONS[i];
            const coord = ORBIT_COORDS[i];
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ai-pet-hub-btn';
            btn.dataset.action = action.id;
            btn.style.left = `${coord.x}px`;
            btn.style.top = `${coord.y}px`;

            const iconSpan = document.createElement('span');
            iconSpan.className = 'ai-pet-hub-btn-icon';
            iconSpan.textContent = action.icon;

            const labelSpan = document.createElement('span');
            labelSpan.className = 'ai-pet-hub-btn-label';

            btn.append(iconSpan, labelSpan);
            btn.addEventListener('click', event => {
                event.stopPropagation();
                this._onAction(action.id, this._petId);
            });

            this._orbitButtons.set(action.id, { btn, labelSpan, action });
            orbit.appendChild(btn);
        }

        // 3. Quick Action Dock underneath the wheel
        const dock = document.createElement('div');
        dock.className = 'ai-pet-hub-dock';
        this._dockEl = dock;

        for (const quick of QUICK_ACTIONS) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ai-pet-hub-quick-btn';
            btn.dataset.action = quick.id;

            const iconSpan = document.createElement('span');
            iconSpan.className = 'ai-pet-hub-quick-icon';
            iconSpan.textContent = quick.icon;

            const labelSpan = document.createElement('span');
            labelSpan.className = 'ai-pet-hub-quick-label';

            btn.append(iconSpan, labelSpan);
            btn.addEventListener('click', event => {
                event.stopPropagation();
                this._onAction(quick.id, this._petId);
            });

            this._quickButtons.set(quick.id, { btn, labelSpan, quick });
            dock.appendChild(btn);
        }

        root.append(header, orbit, dock);
        return root;
    }

    _refreshLabels() {
        const loc = this._locale;
        this.element?.setAttribute('aria-label', pick('桌宠快捷菜单', 'Pet Action Hub', loc));
        this._closeBtn.title = pick('关闭 (Esc)', 'Close (Esc)', loc);
        this._closeBtn.setAttribute('aria-label', pick('关闭', 'Close', loc));

        for (const { labelSpan, action } of this._orbitButtons.values()) {
            labelSpan.textContent = pick(action.zh, action.en, loc);
        }
        for (const { labelSpan, quick } of this._quickButtons.values()) {
            labelSpan.textContent = pick(quick.zh, quick.en, loc);
        }

        this._renderHeader();
    }

    _renderHeader() {
        const petId = this._petId;
        const meta = PROVIDER_META[petId];
        const accent = meta?.accent || '#c3b9f5';
        this.element.style.setProperty('--hub-accent', accent);
        this.element.dataset.petId = petId;

        const name = resolvePetDisplayName(petId, this._locale);
        const level = Math.max(1, Math.floor(Number(this._rpgPet?.level) || 1));
        const moodPct = resolveMoodPercent(this._rpgPet, this._mood);
        const coins = Math.max(0, Math.floor(Number(this._coins ?? this._rpgPet?.coins) || 0));

        this._nameEl.textContent = name;
        this._levelEl.textContent = `Lv.${level}`;
        this._moodEl.textContent = moodPct === null ? '❤️ --' : `❤️ ${moodPct}%`;
        this._coinsEl.textContent = `🪙 ${coins}`;
    }

    open({ petId, petRect, workArea, rpgPet, coins, mood, locale } = {}) {
        if (locale)
            this._locale = resolveLocale(locale);
        if (petId)
            this._petId = petId;
        this._rpgPet = rpgPet ?? null;
        this._coins = Number.isFinite(coins) ? coins : (Number.isFinite(rpgPet?.coins) ? rpgPet.coins : 0);
        this._mood = mood ?? rpgPet?.mood ?? 'idle';

        this._refreshLabels();
        this._open = true;
        this.element.classList.remove('is-hidden');

        this.reposition(petRect ?? this._lastPetRect, workArea ?? this._lastWorkArea);
    }

    updateStats({ rpgPet, coins, mood } = {}) {
        if (rpgPet !== undefined)
            this._rpgPet = rpgPet;
        if (Number.isFinite(coins))
            this._coins = coins;
        if (mood !== undefined)
            this._mood = mood;
        if (this._open)
            this._renderHeader();
    }

    reposition(petRect, workArea) {
        if (petRect)
            this._lastPetRect = petRect;
        if (workArea)
            this._lastWorkArea = workArea;

        const areaX = Number.isFinite(workArea?.x) ? workArea.x : 0;
        const areaY = Number.isFinite(workArea?.y) ? workArea.y : 0;
        const areaW = Number.isFinite(workArea?.width) && workArea.width > 0
            ? workArea.width
            : (typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280);
        const areaH = Number.isFinite(workArea?.height) && workArea.height > 0
            ? workArea.height
            : (typeof window !== 'undefined' ? window.innerHeight || 720 : 720);

        // Use offsetWidth/offsetHeight so CSS scale(0.92) open animation never under-measures height and clips the bottom dock.
        const hubW = this.element.offsetWidth > 0 ? Math.ceil(this.element.offsetWidth) : HUB_WIDTH;
        const hubH = this.element.offsetHeight > 0 ? Math.ceil(this.element.offsetHeight) : (ORBIT_HEIGHT + 96);

        const orbitTop = this._orbitEl?.offsetTop || 42;
        const orbitH = this._orbitEl?.offsetHeight || ORBIT_HEIGHT;
        const orbitCenterOffsetY = orbitTop + orbitH / 2;

        let targetLeft;
        let targetTop;
        if (petRect && Number.isFinite(petRect.left ?? petRect.x) && Number.isFinite(petRect.top ?? petRect.y)) {
            const pLeft = petRect.left ?? petRect.x;
            const pTop = petRect.top ?? petRect.y;
            const pW = Number.isFinite(petRect.width) && petRect.width > 0 ? petRect.width : 104;
            const pH = Number.isFinite(petRect.height) && petRect.height > 0 ? petRect.height : 104;
            const centerX = pLeft + pW / 2;
            const centerY = pTop + pH / 2;
            targetLeft = centerX - hubW / 2;
            targetTop = centerY - orbitCenterOffsetY;
        } else {
            targetLeft = areaX + (areaW - hubW) / 2;
            targetTop = areaY + (areaH - hubH) / 2;
        }

        const minX = areaX + VIEWPORT_PADDING;
        const maxX = Math.max(minX, areaX + areaW - hubW - VIEWPORT_PADDING);
        const minY = areaY + VIEWPORT_PADDING;
        const maxY = Math.max(minY, areaY + areaH - hubH - VIEWPORT_PADDING);

        const x = Math.round(clamp(targetLeft, minX, maxX));
        const y = Math.round(clamp(targetTop, minY, maxY));

        this.element.style.left = `${x}px`;
        this.element.style.top = `${y}px`;
    }

    close() {
        if (!this._open)
            return;
        this._open = false;
        this.element.classList.add('is-hidden');
        this._onClose();
    }

    setLocale(locale) {
        this._locale = resolveLocale(locale);
        this._refreshLabels();
    }

    destroy() {
        this._open = false;
        if (typeof window !== 'undefined') {
            window.removeEventListener('keydown', this._handleKeyDown);
        }
        this.element?.remove();
    }
}
