import {PetDirector} from '../behavior/petDirector.js';
import {MARGIN, PetWalker} from '../behavior/petWalker.js';
import {resolveFlavor} from '../shared/flavors.js';
import {
    fiveHourRemaining,
    lowRemaining,
    percentText,
    petMood,
    quotaCardProvider,
    resetDots,
    summary,
    unavailableProviders,
} from '../shared/quotaLogic.js';
import {PetSprite} from './petSprite.js';
import {QuotaDetails} from './quotaView.js';

const DEFAULT_PET_SIZE = 104;
export const MIN_PET_SIZE = 64;
export const MAX_PET_SIZE = 192;
export const PET_SIZE_STEP = 8;

const SNAP_DISTANCE = 24;
const DRAG_THRESHOLD = 6;
const CARD_WIDTH = 300;
const CARD_HIDE_DELAY_MS = 120;
const BUBBLE_WIDTH = 230;
const BUBBLE_GAP = 7;
const TICK_INTERVAL_MS = 30_000;
const PREVIEW_RESET_DELAY_MS = 750;

const MOOD_LABELS = {
    idle: 'Ready',
    low: 'Low quota',
    depleted: 'Quota depleted',
    error: 'Quota error',
};

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function normalizeSize(rawSize) {
    const num = Number.isFinite(rawSize) ? rawSize : DEFAULT_PET_SIZE;
    const clamped = clamp(num, MIN_PET_SIZE, MAX_PET_SIZE);
    return MIN_PET_SIZE + Math.round((clamped - MIN_PET_SIZE) / PET_SIZE_STEP) * PET_SIZE_STEP;
}

function normalizeCardReminders(raw) {
    const nowSec = Date.now() / 1000;
    const set = new Set();
    if (!Array.isArray(raw))
        return set;
    for (const item of raw) {
        const value = typeof item === 'string' ? Number(item) : item;
        if (Number.isSafeInteger(value) && value > nowSec)
            set.add(value);
    }
    return set;
}

function makeQuotaWindow(label, windowDurationMins, remainingPercent) {
    return {label, windowDurationMins, remainingPercent, resetsAt: null};
}

function makePreviewProvider(id, fiveHour, weekly) {
    const isCodex = id === 'codex';
    return {
        id,
        label: isCodex ? 'Codex' : 'Antigravity',
        status: 'ok',
        error: null,
        planType: null,
        windows: [
            makeQuotaWindow(isCodex ? 'Primary' : 'Gemini 5h', 300, fiveHour),
            makeQuotaWindow(isCodex ? 'Weekly' : 'Gemini Weekly', 10080, weekly),
        ],
    };
}

function buildPreviewProviders(providerIds, preset) {
    if (preset === 'error') {
        return providerIds.map(id => ({
            id,
            label: id === 'codex' ? 'Codex' : 'Antigravity',
            status: 'error',
            error: 'Mock quota error',
            planType: null,
            windows: [],
        }));
    }
    const specs = {
        idle: {codex: [85, 80], antigravity: [82, 88]},
        low: {codex: [15, 60], antigravity: [18, 65]},
        depleted: {codex: [0, 0], antigravity: [0, 0]},
        'dragon-idle-cat-low': {codex: [85, 80], antigravity: [18, 65]},
        'dragon-low-cat-idle': {codex: [15, 60], antigravity: [82, 88]},
        'dragon-sleep-cat-idle': {codex: [0, 0], antigravity: [82, 88]},
        'dragon-idle-cat-sleep': {codex: [85, 80], antigravity: [0, 0]},
    };
    const spec = specs[preset];
    if (!spec)
        return null;
    return providerIds.map(id => {
        const [fiveHour, weekly] = spec[id] ?? [85, 80];
        return makePreviewProvider(id, fiveHour, weekly);
    });
}

function pointInRect(x, y, rect) {
    return rect.width > 0 && rect.height > 0 &&
        x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

class PetOverlayApp {
    constructor(stage, api) {
        this._stage = stage;
        this._api = api;

        this._flavor = null;
        this._petIds = [];
        this._primaryId = 'codex';
        this._workArea = {x: 0, y: 0, width: window.innerWidth || 1280, height: window.innerHeight || 720};

        this._visible = true;
        this._size = DEFAULT_PET_SIZE;
        this._autoSkit = true;
        this._quietSkit = false;
        this._wanderMode = true;
        this._savedPosition = null;
        this._cardReminders = new Set();

        this._sprites = new Map();
        this._bubbles = new Map();
        this._providers = new Map();
        this._displayedProviders = [];
        this._announcements = {};
        this._liveProviders = [];
        this._previewName = null;
        this._previewResetTimer = null;

        this._hoveredPetId = null;
        this._cardHovered = false;
        this._pinnedProvider = null;
        this._cardProvider = null;
        this._cardHideTimer = null;
        this._dismissed = false;
        this._panelOpen = false;
        this._refreshing = false;

        this._pointer = null;
        this._scrollDelta = 0;
        this._ignoreMouse = true;
        this._lastMouse = null;

        this._walker = null;
        this._director = null;
        this._cardDetails = null;
        this._panelDetails = null;
        this._cardEl = null;
        this._panelEl = null;
        this._panelSummaryEl = null;
        this._refreshBtn = null;

        this._tickTimer = null;
        this._unsubs = [];
    }

    async init() {
        const bootstrap = await this._api.getBootstrap();
        this._flavor = resolveFlavor(bootstrap?.flavor);
        this._petIds = [...this._flavor.pets];
        this._primaryId = this._flavor.primaryPet;
        this._workArea = this._toLocalArea(bootstrap?.workArea);

        document.title = this._flavor.productName || 'AI Pet';

        const ui = bootstrap?.uiState ?? {};
        this._size = normalizeSize(ui.size);
        this._visible = typeof ui.visible === 'boolean' ? ui.visible : true;
        this._autoSkit = typeof ui.autoSkit === 'boolean' ? ui.autoSkit : true;
        this._quietSkit = typeof ui.quietSkit === 'boolean' ? ui.quietSkit : false;
        this._wanderMode = typeof ui.wanderMode === 'boolean' ? ui.wanderMode : true;
        this._savedPosition = ui.position && Number.isFinite(ui.position.x) && Number.isFinite(ui.position.y)
            ? {x: Math.round(ui.position.x), y: Math.round(ui.position.y)}
            : null;
        this._cardReminders = normalizeCardReminders(ui.cardReminders);

        this._buildSprites(bootstrap?.rig ?? {});
        this._buildCardAndPanel();
        this._buildBubbles();

        const orderedSprites = this._petIds.map(id => this._sprites.get(id));
        const spritesObj = Object.fromEntries(this._petIds.map(id => [id, this._sprites.get(id)]));

        this._walker = new PetWalker(orderedSprites, () => this._director.onMeet());
        this._director = new PetDirector(spritesObj, {
            autoSkit: this._autoSkit,
            quietSkit: this._quietSkit,
            cardReminders: this._cardReminders,
            saveReminders: () => this._persistUiState({
                cardReminders: [...this._cardReminders],
            }),
            say: (id, line, duration) => this._showBubble(id, line, duration),
            hideBubbles: () => this._hideBubbles(),
            onActivityChanged: () => this._syncWalker(),
        });

        this._bindGlobalEvents();
        this._bindIpcEvents();

        for (const sprite of orderedSprites)
            sprite.setVisible(this._visible);

        this._restorePosition(false);

        const initialQuota = Array.isArray(bootstrap?.quotaProviders) && bootstrap.quotaProviders.length
            ? bootstrap.quotaProviders
            : unavailableProviders(this._flavor.providers);
        this._liveProviders = initialQuota;
        this._applyQuotaProviders(initialQuota);

        if (bootstrap?.resetProviders)
            this._applyResets(bootstrap.resetProviders, false);

        if (this._visible)
            this._director.start();

        this._notifyMenuState();
        this._tickTimer = setInterval(() => this._tick(), TICK_INTERVAL_MS);
    }

    _toLocalArea(workArea) {
        const width = Number.isFinite(workArea?.width) && workArea.width > 0
            ? workArea.width
            : (window.innerWidth || 1280);
        const height = Number.isFinite(workArea?.height) && workArea.height > 0
            ? workArea.height
            : (window.innerHeight || 720);
        return {x: 0, y: 0, width, height};
    }

    _buildSprites(rig) {
        for (const id of this._petIds) {
            const sprite = new PetSprite(id, {
                size: this._size,
                joints: rig[id],
                assetBase: `app://local/assets/${id}`,
            });
            const el = sprite.element;

            el.addEventListener('mouseenter', () => {
                this._hoveredPetId = id;
                this._dismissed = false;
                this._syncCard();
            });
            el.addEventListener('mouseleave', () => {
                if (this._hoveredPetId === id) {
                    this._hoveredPetId = null;
                    this._syncCard();
                }
            });
            el.addEventListener('pointerdown', event => this._onPetPointerDown(id, event));
            el.addEventListener('contextmenu', event => {
                event.preventDefault();
                event.stopPropagation();
            });
            el.addEventListener('auxclick', event => {
                if (event.button === 1) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            });
            el.addEventListener('wheel', event => this._onPetWheel(event), {passive: false});
            el.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    this._onInteract('headpat', id);
                }
            });

            this._stage.appendChild(el);
            this._sprites.set(id, sprite);
        }
    }

    _buildCardAndPanel() {
        const confirmReset = async (providerId, undo = false) => {
            try {
                await this._api.confirmReset(providerId, Boolean(undo));
            } catch (error) {
                console.error('[renderer] Failed to update manual reset state:', error);
            }
        };
        const openExternal = url => {
            this._api.openExternal(url).catch(error => {
                console.error('[renderer] Failed to open external URL:', error);
            });
        };

        this._cardDetails = new QuotaDetails({confirmReset, openExternal});
        this._cardEl = document.createElement('div');
        this._cardEl.className = 'ai-pet-quota-card is-hidden';
        this._cardEl.appendChild(this._cardDetails.element);
        this._cardEl.addEventListener('mouseenter', () => {
            this._cardHovered = true;
            this._syncCard();
        });
        this._cardEl.addEventListener('mouseleave', () => {
            this._cardHovered = false;
            this._syncCard();
        });
        this._stage.appendChild(this._cardEl);

        this._panelDetails = new QuotaDetails({confirmReset, openExternal});
        this._panelEl = document.createElement('div');
        this._panelEl.className = 'ai-pet-quota-panel is-hidden';
        this._panelEl.setAttribute('role', 'dialog');
        this._panelEl.setAttribute('aria-label', `${this._flavor.title}额度详情`);

        const header = document.createElement('div');
        header.className = 'ai-pet-quota-panel-header';

        const title = document.createElement('div');
        title.className = 'ai-pet-quota-panel-title';
        title.textContent = `${this._flavor.title} · 额度详情`;

        const actions = document.createElement('div');
        actions.className = 'ai-pet-quota-panel-actions';

        this._refreshBtn = document.createElement('button');
        this._refreshBtn.type = 'button';
        this._refreshBtn.className = 'ai-pet-panel-btn';
        this._refreshBtn.textContent = '立即刷新';
        this._refreshBtn.addEventListener('click', () => this._triggerRefresh());

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'ai-pet-panel-btn ai-pet-panel-close';
        closeBtn.title = '关闭';
        closeBtn.setAttribute('aria-label', '关闭额度详情');
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => this._setPanelOpen(false));

        actions.appendChild(this._refreshBtn);
        actions.appendChild(closeBtn);
        header.appendChild(title);
        header.appendChild(actions);

        this._panelSummaryEl = document.createElement('div');
        this._panelSummaryEl.className = 'ai-pet-quota-panel-summary ai-pet-panel-label is-hidden';

        const body = document.createElement('div');
        body.className = 'ai-pet-quota-panel-body';
        body.appendChild(this._panelDetails.element);

        this._panelEl.appendChild(header);
        this._panelEl.appendChild(this._panelSummaryEl);
        this._panelEl.appendChild(body);
        this._stage.appendChild(this._panelEl);
    }

    _buildBubbles() {
        for (const id of this._petIds) {
            const el = document.createElement('div');
            el.className = `ai-pet-speech-bubble ai-pet-speech-${id} is-hidden`;
            this._stage.appendChild(el);
            this._bubbles.set(id, {el, hideTimer: null, fadeTimer: null, active: false});
        }
    }

    _bindGlobalEvents() {
        const handleMove = event => {
            this._lastMouse = {x: event.clientX, y: event.clientY};
            this._updateHoverFromPoint(event.clientX, event.clientY);
            this._setMouseInteractive(this._isPointInteractive(event.clientX, event.clientY));
        };

        window.addEventListener('mousemove', handleMove, {passive: true});
        window.addEventListener('pointermove', event => {
            handleMove(event);
            if (this._pointer)
                this._onPointerMove(event);
        });
        window.addEventListener('pointerup', event => {
            if (this._pointer)
                this._onPointerUp(event);
        });
        window.addEventListener('pointercancel', () => {
            if (this._pointer) {
                this._cancelPointer(true);
                this._restorePosition(false);
                this._syncCard();
                this._refreshHitTest();
            }
        });
        document.addEventListener('mouseleave', () => {
            if (this._pointer)
                return;
            this._lastMouse = null;
            if (this._hoveredPetId !== null || this._cardHovered) {
                this._hoveredPetId = null;
                this._cardHovered = false;
                this._syncCard();
            }
            this._setMouseInteractive(false);
        });
        window.addEventListener('blur', () => {
            if (this._pointer) {
                this._cancelPointer(true);
                this._restorePosition(false);
                this._syncCard();
            }
            this._hoveredPetId = null;
            this._cardHovered = false;
            this._syncCard();
            this._setMouseInteractive(false);
        });
        window.addEventListener('keydown', event => {
            if (event.key !== 'Escape')
                return;
            if (this._pointer) {
                event.preventDefault();
                this._cancelPointer(true);
                this._pinnedProvider = null;
                this._dismissed = true;
                this._director.dismiss();
                this._restorePosition(false);
                this._syncCard();
                this._refreshHitTest();
                return;
            }
            const anyBubble = [...this._bubbles.values()].some(b => b.active);
            const cardVisible = !this._cardEl.classList.contains('is-hidden');
            if (this._panelOpen || cardVisible || anyBubble) {
                event.preventDefault();
                this._setPanelOpen(false);
                this._pinnedProvider = null;
                this._dismissed = true;
                this._director.dismiss();
                this._syncCard();
                this._refreshHitTest();
            }
        });
        window.addEventListener('resize', () => {
            this._handleWorkAreaChanged({
                x: 0,
                y: 0,
                width: window.innerWidth,
                height: window.innerHeight,
            });
        });
    }

    _bindIpcEvents() {
        this._unsubs.push(
            this._api.onQuotaUpdate(providers => {
                if (!Array.isArray(providers))
                    return;
                this._liveProviders = providers;
                if (!this._previewName)
                    this._applyQuotaProviders(providers);
            }),
            this._api.onResetsUpdate(payload => {
                if (!payload)
                    return;
                const providers = payload.providers ?? payload;
                const announce = Boolean(payload.announce);
                this._applyResets(providers, announce);
            }),
            this._api.onWorkAreaChanged(workArea => {
                this._handleWorkAreaChanged(workArea);
            }),
            this._api.onCommand(command => {
                this._handleCommand(command);
            }),
        );
    }

    _handleWorkAreaChanged(workArea) {
        this._workArea = this._toLocalArea(workArea);
        this._walker.pause();
        const cancelledDrag = this._cancelPointer(true);
        this._restorePosition(!cancelledDrag);
        this._refreshHitTest();
    }

    _handleCommand(command) {
        if (!command || typeof command !== 'object')
            return;
        switch (command.type) {
        case 'open-quota-panel':
            this._setPanelOpen(!this._panelOpen);
            break;
        case 'toggle-visible':
            this._setVisible(!this._visible);
            break;
        case 'set-wander-mode':
            this._setWanderMode(Boolean(command.enabled));
            break;
        case 'set-size':
            if (Number.isFinite(command.size))
                this._setSize(command.size);
            break;
        case 'set-auto-skit':
            this._setAutoSkit(Boolean(command.enabled));
            break;
        case 'set-quiet-skit':
            this._setQuietSkit(Boolean(command.enabled));
            break;
        case 'play-skit':
            if (this._visible)
                this._director.playSkit();
            break;
        case 'preview-state':
            this._selectPreview(command.preset, command.name ?? null);
            break;
        default:
            break;
        }
    }

    _selectPreview(preset, name) {
        this._cancelPreviewReset();
        const isLive = !preset || preset === 'live';
        this._previewName = isLive ? null : (name ?? preset);

        // Reset director state without triggering a false quota-reset celebration.
        this._director.stop();
        const idleMoods = Object.fromEntries(this._petIds.map(id => [id, 'idle']));
        this._director.updateMoods(idleMoods, null);
        if (this._visible)
            this._director.start();

        if (isLive) {
            this._applyQuotaProviders(this._liveProviders);
        } else if (preset === 'test-reset') {
            const depleted = buildPreviewProviders(this._flavor.providers, 'depleted');
            this._applyQuotaProviders(depleted);
            this._previewResetTimer = setTimeout(() => {
                this._previewResetTimer = null;
                if (this._previewName === (name ?? preset)) {
                    const idle = buildPreviewProviders(this._flavor.providers, 'idle');
                    this._applyQuotaProviders(idle);
                }
            }, PREVIEW_RESET_DELAY_MS);
        } else {
            const providers = buildPreviewProviders(this._flavor.providers, preset);
            if (providers)
                this._applyQuotaProviders(providers);
        }

        this._notifyMenuState();
    }

    _cancelPreviewReset() {
        if (this._previewResetTimer !== null) {
            clearTimeout(this._previewResetTimer);
            this._previewResetTimer = null;
        }
    }

    _applyQuotaProviders(providers) {
        const list = Array.isArray(providers) ? providers : [];
        this._displayedProviders = list;
        this._providers.clear();
        const moods = {};

        for (const provider of list) {
            if (!provider?.id)
                continue;
            this._providers.set(provider.id, provider);
            const sprite = this._sprites.get(provider.id);
            if (!sprite)
                continue;
            const mood = petMood(provider);
            moods[provider.id] = mood;
            sprite.setMood(mood);
            sprite.element.setAttribute('aria-label', `${provider.label} (${MOOD_LABELS[mood]})`);
        }

        this._panelDetails.render(list);
        this._refreshPanelSummary();
        this._syncCard();
        this._director.updateMoods(moods, this._providers.get('codex')?.resetCards ?? null);
    }

    _applyResets(providers, announce) {
        const map = providers && typeof providers === 'object' ? providers : {};
        this._announcements = map;
        this._cardDetails.updateResets(map);
        this._panelDetails.updateResets(map);
        this._refreshPanelSummary();
        this._director.updateResets(map, announce);
        if (!this._cardEl.classList.contains('is-hidden'))
            this._positionCard();
    }

    _tick() {
        const nowMs = Date.now();
        this._cardDetails.tick(nowMs);
        this._panelDetails.tick(nowMs);
        this._refreshPanelSummary(nowMs);
        if (!this._cardEl.classList.contains('is-hidden'))
            this._positionCard();
    }

    _refreshPanelSummary(nowMs = Date.now()) {
        if (!this._panelSummaryEl)
            return;
        const providers = this._displayedProviders.filter(Boolean);
        if (!providers.length) {
            this._panelSummaryEl.classList.add('is-hidden');
            this._panelSummaryEl.replaceChildren();
            return;
        }

        this._panelSummaryEl.classList.remove('is-hidden');
        this._panelSummaryEl.setAttribute(
            'aria-label',
            summary(providers, this._announcements, nowMs),
        );

        const nodes = [];
        providers.forEach((provider, index) => {
            if (index > 0) {
                const sep = document.createElement('span');
                sep.className = 'ai-pet-summary-sep';
                sep.textContent = '·';
                nodes.push(sep);
            }

            const item = document.createElement('span');
            item.className = 'ai-pet-summary-item';

            const shortLabel = provider.id === 'codex'
                ? 'GPT'
                : provider.id === 'antigravity'
                    ? 'Gemini'
                    : (provider.label ?? provider.id);
            const text = document.createElement('span');
            text.textContent = `${shortLabel} ${percentText(fiveHourRemaining(provider))}`;
            item.appendChild(text);

            const dots = resetDots(this._announcements?.[provider.id], nowMs);
            if (dots?.red) {
                const dot = document.createElement('span');
                dot.className = 'ai-pet-status-dot ai-pet-status-dot-red';
                dot.title = '有待核对的公共重置信号';
                item.appendChild(dot);
            }
            if (dots?.yellow) {
                const dot = document.createElement('span');
                dot.className = 'ai-pet-status-dot ai-pet-status-dot-yellow';
                dot.title = '7 天内有官方重置预告';
                item.appendChild(dot);
            }

            nodes.push(item);
        });

        if (this._previewName) {
            const tag = document.createElement('span');
            tag.className = 'ai-pet-summary-preview';
            tag.textContent = '(Preview)';
            nodes.push(tag);
        }

        this._panelSummaryEl.replaceChildren(...nodes);
    }

    async _triggerRefresh() {
        if (this._refreshing)
            return;
        this._refreshing = true;
        if (this._refreshBtn) {
            this._refreshBtn.disabled = true;
            this._refreshBtn.textContent = '刷新中…';
        }
        try {
            await this._api.refreshNow();
        } catch (error) {
            console.error('[renderer] Refresh failed:', error);
        } finally {
            this._refreshing = false;
            if (this._refreshBtn) {
                this._refreshBtn.disabled = false;
                this._refreshBtn.textContent = '立即刷新';
            }
        }
    }

    _setPanelOpen(open) {
        this._panelOpen = Boolean(open);
        this._panelEl.classList.toggle('is-hidden', !this._panelOpen);
        if (this._panelOpen) {
            const nowMs = Date.now();
            this._panelDetails.tick(nowMs);
            this._refreshPanelSummary(nowMs);
        }
        this._positionBubbles();
        this._refreshHitTest();
    }

    _setVisible(visible) {
        if (this._visible === visible)
            return;
        this._visible = visible;
        if (!visible) {
            this._walker.pause();
            this._director.stop();
        }
        if (this._cancelPointer(true))
            this._restorePosition(false);
        this._scrollDelta = 0;
        this._pinnedProvider = null;
        this._hoveredPetId = null;

        for (const sprite of this._sprites.values())
            sprite.setVisible(visible);

        if (visible)
            this._director.start();

        this._syncCard();
        this._persistUiState({visible});
        this._notifyMenuState();
        this._refreshHitTest();
    }

    _setAutoSkit(enabled) {
        this._autoSkit = enabled;
        this._director.setAutoSkit(enabled);
        this._persistUiState({autoSkit: enabled});
        this._notifyMenuState();
    }

    _setQuietSkit(enabled) {
        this._quietSkit = enabled;
        this._director.setQuietSkit(enabled);
        this._persistUiState({quietSkit: enabled});
        this._notifyMenuState();
    }

    _setWanderMode(enabled) {
        this._wanderMode = enabled;
        this._syncWalker();
        this._persistUiState({wanderMode: enabled});
        this._notifyMenuState();
    }

    _setSize(rawSize) {
        const size = normalizeSize(rawSize);
        const previous = this._size;
        if (size === previous)
            return;

        this._walker.pause();
        if (this._cancelPointer(true))
            this._restorePosition(false);

        const primary = this._sprites.get(this._primaryId);
        const primaryPos = primary.getPosition();
        const area = this._workArea;
        const count = this._petIds.length;
        this._size = size;

        for (const sprite of this._sprites.values())
            sprite.setSize(size);

        if (area) {
            const right = area.x + area.width - MARGIN;
            const bottom = area.y + area.height - MARGIN;
            const anchoredGroupX = px => px + count * previous >= right ? right - count * size : px;
            const anchoredY = py => py + previous >= bottom ? bottom - size : py;

            if (this._savedPosition) {
                this._savedPosition = this._fitPosition(
                    anchoredGroupX(this._savedPosition.x),
                    anchoredY(this._savedPosition.y),
                    area,
                );
            }

            if (count === 2) {
                const second = this._sprites.get(this._petIds[1]);
                const secondPos = second.getPosition();
                if (secondPos.y === primaryPos.y && Math.abs(secondPos.x - primaryPos.x) === previous) {
                    const left = anchoredGroupX(Math.min(primaryPos.x, secondPos.x));
                    const secondFirst = secondPos.x < primaryPos.x;
                    primary.setPosition(secondFirst ? left + size : left, anchoredY(primaryPos.y));
                    second.setPosition(secondFirst ? left : left + size, anchoredY(primaryPos.y));
                } else {
                    for (const sprite of this._sprites.values()) {
                        const pos = sprite.getPosition();
                        sprite.setPosition(pos.x + previous >= right ? right - size : pos.x, anchoredY(pos.y));
                    }
                }
            } else {
                primary.setPosition(
                    clamp(anchoredGroupX(primaryPos.x), area.x + MARGIN, Math.max(area.x + MARGIN, right - size)),
                    clamp(anchoredY(primaryPos.y), area.y + MARGIN, Math.max(area.y + MARGIN, bottom - size)),
                );
            }
        }

        this._walker.setArea(area, primary.getPosition().x, size);
        this._syncCard();
        this._positionBubbles();
        this._persistUiState({
            position: this._savedPosition,
            size,
        });
        this._notifyMenuState();
        this._refreshHitTest();
    }

    _fitPosition(x, y, area, snap = false) {
        const count = this._petIds.length;
        const left = area.x + MARGIN;
        const top = area.y + MARGIN;
        const right = Math.max(left, area.x + area.width - count * this._size - MARGIN);
        const bottom = Math.max(top, area.y + area.height - this._size - MARGIN);
        x = clamp(x, left, right);
        y = clamp(y, top, bottom);
        if (snap) {
            if (x - left < SNAP_DISTANCE)
                x = left;
            else if (right - x < SNAP_DISTANCE)
                x = right;
            if (y - top < SNAP_DISTANCE)
                y = top;
            else if (bottom - y < SNAP_DISTANCE)
                y = bottom;
        }
        return {x: Math.round(x), y: Math.round(y)};
    }

    _place(x, y, area, snap = false) {
        const pos = this._fitPosition(x, y, area, snap);
        for (let i = 0; i < this._petIds.length; i += 1) {
            const sprite = this._sprites.get(this._petIds[i]);
            sprite.setTranslation(0, 0);
            sprite.setPosition(pos.x + i * this._size, pos.y);
        }
    }

    _restorePosition(keepCurrent = false) {
        const area = this._workArea;
        if (!area) {
            this._walker.setArea(null, 0, this._size);
            this._syncCard();
            return;
        }
        const count = this._petIds.length;
        const fallback = {
            x: area.x + area.width - count * this._size - MARGIN,
            y: area.y + area.height - this._size - MARGIN,
        };
        const target = this._savedPosition ?? fallback;
        const primary = this._sprites.get(this._primaryId);

        if (!keepCurrent) {
            this._place(target.x, target.y, area);
        } else if (this._walker.atBottom) {
            const bottom = area.y + area.height - this._size - MARGIN;
            for (const sprite of this._sprites.values()) {
                const pos = sprite.getPosition();
                sprite.setPosition(
                    clamp(pos.x, area.x + MARGIN, Math.max(area.x + MARGIN, area.x + area.width - this._size - MARGIN)),
                    bottom,
                );
            }
        }

        this._walker.setArea(area, primary.getPosition().x, this._size);
        this._syncCard();
        this._positionBubbles();
    }

    _onInteract(kind, providerId) {
        if (kind === 'pin') {
            this._pinnedProvider = this._pinnedProvider === providerId ? null : providerId;
            this._dismissed = false;
            this._syncCard();
        } else if (kind === 'headpat') {
            const provider = this._providers.get(providerId);
            const remaining = provider
                ? (petMood(provider) === 'low' ? lowRemaining(provider) : fiveHourRemaining(provider))
                : null;
            this._syncCard();
            this._director.headpat(providerId, remaining);
        }
    }

    _onPetPointerDown(providerId, event) {
        if (this._pointer)
            return;

        if (event.button === 1) {
            event.preventDefault();
            event.stopPropagation();
            if (this._visible)
                this._director.playSkit();
            return;
        }

        const sprite = this._sprites.get(providerId);
        if (!sprite)
            return;

        if (event.button === 2) {
            event.preventDefault();
            event.stopPropagation();
            sprite.element.focus({preventScroll: true});
            this._onInteract('pin', providerId);
            return;
        }

        if (event.button !== 0)
            return;

        event.preventDefault();
        event.stopPropagation();

        const index = this._petIds.indexOf(providerId);
        const pos = sprite.getPosition();
        const trans = sprite.getTranslation();
        this._pointer = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: pos.x + trans.x - index * this._size,
            originY: pos.y + trans.y,
            providerId,
            dragged: false,
            lastX: event.clientX,
            lastTime: event.timeStamp || performance.now(),
            distance: 0,
        };
        try {
            sprite.element.setPointerCapture(event.pointerId);
        } catch {
            // Pointer capture can fail in synthetic event tests.
        }
        sprite.element.focus({preventScroll: true});
        this._setMouseInteractive(true);
        this._syncCard();
    }

    _onPointerMove(event) {
        const pointer = this._pointer;
        if (!pointer || event.pointerId !== pointer.pointerId)
            return;

        const dx = event.clientX - pointer.startX;
        const dy = event.clientY - pointer.startY;
        if (!pointer.dragged && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
            pointer.dragged = true;
            for (const sprite of this._sprites.values())
                sprite.setTranslation(0, 0);
            this._director.beginDrag();
            this._syncCard();
        }

        if (!pointer.dragged)
            return;

        const area = this._workArea;
        if (area) {
            this._place(pointer.originX + dx, pointer.originY + dy, area, false);
            const primaryPos = this._sprites.get(this._primaryId).getPosition();
            pointer.distance = Math.max(
                pointer.distance,
                Math.hypot(primaryPos.x - pointer.originX, primaryPos.y - pointer.originY),
            );
        }

        const time = event.timeStamp || performance.now();
        const velocity = (event.clientX - pointer.lastX) / Math.max(1, time - pointer.lastTime);
        this._director.dragTilt(clamp(velocity * 10, -15, 15));
        pointer.lastX = event.clientX;
        pointer.lastTime = time;
    }

    _onPointerUp(event) {
        const pointer = this._pointer;
        if (!pointer || event.pointerId !== pointer.pointerId)
            return;

        const dx = event.clientX - pointer.startX;
        const dy = event.clientY - pointer.startY;
        const area = this._workArea;
        if (pointer.dragged && area) {
            this._place(pointer.originX + dx, pointer.originY + dy, area, true);
            const primaryPos = this._sprites.get(this._primaryId).getPosition();
            pointer.distance = Math.max(
                pointer.distance,
                Math.hypot(primaryPos.x - pointer.originX, primaryPos.y - pointer.originY),
            );
        }

        this._cancelPointer(false);

        if (!pointer.dragged) {
            this._onInteract('headpat', pointer.providerId);
        } else {
            const primaryPos = this._sprites.get(this._primaryId).getPosition();
            this._walker.setArea(area, primaryPos.x, this._size);
            this._savedPosition = {x: primaryPos.x, y: primaryPos.y};
            this._persistUiState({position: this._savedPosition});
            this._director.endDrag(pointer.distance, false);
            this._syncCard();
        }
        this._refreshHitTest();
    }

    _cancelPointer(cancelDrag = true) {
        const pointer = this._pointer;
        this._pointer = null;
        if (pointer) {
            const sprite = this._sprites.get(pointer.providerId);
            try {
                if (sprite?.element.hasPointerCapture?.(pointer.pointerId))
                    sprite.element.releasePointerCapture(pointer.pointerId);
            } catch {
                // Ignore pointer release errors.
            }
        }
        const cancelledDrag = cancelDrag && pointer !== null && pointer.dragged;
        if (cancelledDrag)
            this._director.endDrag(0, true);
        return cancelledDrag;
    }

    _onPetWheel(event) {
        if (this._pointer || !event.ctrlKey) {
            this._scrollDelta = 0;
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const delta = event.deltaMode === 1 ? event.deltaY : event.deltaY / 100;
        this._scrollDelta += delta;
        const steps = Math.trunc(this._scrollDelta);
        if (!steps)
            return;
        this._scrollDelta -= steps;
        this._setSize(this._size - steps * PET_SIZE_STEP);
    }

    _syncWalker() {
        const blocked = !this._visible || !this._wanderMode ||
            this._pointer !== null || this._director.busy;
        const pinnedSprite = this._pinnedProvider ? this._sprites.get(this._pinnedProvider) : null;
        const cardVisible = !this._cardEl.classList.contains('is-hidden');
        const cardSprite = cardVisible && this._cardProvider
            ? this._sprites.get(this._cardProvider.id)
            : null;
        this._walker.sync(
            blocked,
            sprite => sprite.id === this._hoveredPetId || sprite === pinnedSprite || sprite === cardSprite,
        );
    }

    _syncCard(waitForHover = true) {
        this._syncWalker();
        if (this._cardHideTimer !== null) {
            clearTimeout(this._cardHideTimer);
            this._cardHideTimer = null;
        }

        if (!this._visible || this._pointer || this._dismissed || !this._providers.size) {
            this._hideCard();
            return;
        }

        const cardVisible = !this._cardEl.classList.contains('is-hidden');
        const hovered = this._hoveredPetId;
        const cardHovered = this._cardHovered && cardVisible;

        if (waitForHover && !hovered && !cardHovered && cardVisible &&
            this._cardProvider?.id !== this._pinnedProvider) {
            this._cardHideTimer = setTimeout(() => {
                this._cardHideTimer = null;
                this._syncCard(false);
            }, CARD_HIDE_DELAY_MS);
            this._positionCard();
            this._positionBubbles();
            return;
        }

        const providerId = hovered ?? (cardHovered ? this._cardProvider?.id : this._pinnedProvider);
        if (!providerId) {
            this._hideCard();
            return;
        }

        const provider = this._providers.get(providerId);
        if (!provider) {
            this._hideCard();
            return;
        }

        if (provider !== this._cardProvider) {
            this._cardDetails.render([quotaCardProvider(provider)]);
            this._cardProvider = provider;
        }
        this._positionCard();
        this._positionBubbles();
    }

    _positionCard() {
        if (!this._cardProvider)
            return;
        const sprite = this._sprites.get(this._cardProvider.id);
        if (!sprite)
            return;

        const pos = sprite.getPosition();
        const trans = sprite.getTranslation();
        const petLeft = pos.x + trans.x;
        const petTop = pos.y + trans.y;
        const size = this._size;
        const petBottom = petTop + size;
        const area = this._workArea;
        if (!area)
            return;

        const left = area.x + MARGIN;
        const right = area.x + area.width - MARGIN;
        const top = area.y + MARGIN;
        const bottom = area.y + area.height - MARGIN;
        const width = Math.min(CARD_WIDTH, Math.max(120, right - left));

        this._cardEl.style.width = `${width}px`;
        this._cardEl.style.maxHeight = '';
        this._cardEl.style.height = 'auto';
        this._cardEl.classList.remove('is-hidden');

        const naturalHeight = Math.ceil(this._cardEl.scrollHeight || this._cardEl.getBoundingClientRect().height);
        const above = Math.max(0, petTop - top);
        const below = Math.max(0, bottom - petBottom);
        const maxAvailable = Math.max(above, below);
        const height = Math.min(naturalHeight, maxAvailable);
        const x = clamp(petLeft + size / 2 - width / 2, left, Math.max(left, right - width));
        const y = clamp(above >= below ? petTop - height : petBottom, top, Math.max(top, bottom - height));

        this._cardEl.style.left = `${Math.round(x)}px`;
        this._cardEl.style.top = `${Math.round(y)}px`;
        this._cardEl.style.maxHeight = `${Math.max(40, Math.floor(maxAvailable))}px`;
        this._syncWalker();
        this._refreshHitTest();
    }

    _hideCard() {
        this._cardEl.classList.add('is-hidden');
        this._cardHovered = false;
        this._syncWalker();
        this._positionBubbles();
        this._refreshHitTest();
    }

    _showBubble(providerId, line, duration) {
        const bubble = this._bubbles.get(providerId);
        if (!bubble)
            return;
        this._hideBubble(bubble);
        const {el} = bubble;
        el.textContent = line;
        bubble.active = true;
        this._positionBubbles();

        el.classList.remove('is-hiding');
        // Force style flush so opacity transition fades cleanly from 0 -> 1.
        void el.offsetWidth;
        el.classList.add('is-visible');

        bubble.hideTimer = setTimeout(() => {
            bubble.hideTimer = null;
            el.classList.remove('is-visible');
            el.classList.add('is-hiding');
            bubble.fadeTimer = setTimeout(() => {
                bubble.fadeTimer = null;
                this._hideBubble(bubble);
                this._positionBubbles();
            }, 210);
        }, duration);
    }

    _positionBubbles() {
        const size = this._size;
        const area = this._workArea;
        if (!area)
            return;

        const obstacles = [];
        if (!this._cardEl.classList.contains('is-hidden')) {
            const rect = this._cardEl.getBoundingClientRect();
            obstacles.push({x: rect.left, y: rect.top, width: rect.width, height: rect.height});
        }
        if (this._panelOpen && !this._panelEl.classList.contains('is-hidden')) {
            const rect = this._panelEl.getBoundingClientRect();
            obstacles.push({x: rect.left, y: rect.top, width: rect.width, height: rect.height});
        }

        const pets = [...this._sprites.values()]
            .filter(sprite => sprite.visible)
            .map(sprite => {
                const p = sprite.getPosition();
                const t = sprite.getTranslation();
                return {x: p.x + t.x, y: p.y + t.y, width: size, height: size};
            });

        const left = area.x + MARGIN;
        const top = area.y + MARGIN;
        const right = area.x + area.width - MARGIN;
        const bottom = area.y + area.height - MARGIN;

        for (const [id, bubble] of this._bubbles) {
            if (!bubble.active)
                continue;
            const sprite = this._sprites.get(id);
            if (!sprite || !sprite.visible) {
                bubble.el.classList.add('is-hidden');
                continue;
            }
            const pos = sprite.getPosition();
            const trans = sprite.getTranslation();
            const petX = pos.x + trans.x;
            const petY = pos.y + trans.y;

            const el = bubble.el;
            el.classList.remove('is-hidden');
            el.style.width = 'auto';
            el.style.maxWidth = `${Math.min(BUBBLE_WIDTH, Math.max(80, right - left))}px`;
            const rect = el.getBoundingClientRect();
            const width = Math.ceil(rect.width);
            const height = Math.ceil(rect.height);

            const isDragon = id === 'codex';
            const anchorX = petX + size / 2 - (isDragon ? 0.65 : 0.35) * width;
            const anchorY = petY - height - BUBBLE_GAP;

            const place = blockers => {
                const xs = [anchorX, left, right - width];
                const ys = [anchorY, petY + size + BUBBLE_GAP, top, bottom - height];
                for (const block of blockers) {
                    xs.push(block.x - width - BUBBLE_GAP, block.x + block.width + BUBBLE_GAP);
                    ys.push(block.y - height - BUBBLE_GAP, block.y + block.height + BUBBLE_GAP);
                }
                let best = null;
                let distance = Infinity;
                for (const px of xs) {
                    for (const py of ys) {
                        const x = Math.round(clamp(px, left, Math.max(left, right - width)));
                        const y = Math.round(clamp(py, top, Math.max(top, bottom - height)));
                        if (x + width > right || y + height > bottom || blockers.some(block =>
                            x < block.x + block.width + BUBBLE_GAP && x + width + BUBBLE_GAP > block.x &&
                            y < block.y + block.height + BUBBLE_GAP && y + height + BUBBLE_GAP > block.y))
                            continue;
                        const offset = Math.hypot(x - anchorX, y - anchorY);
                        if (offset < distance) {
                            distance = offset;
                            best = {x, y, width, height};
                        }
                    }
                }
                return best;
            };

            const position = place([...pets, ...obstacles]) ?? place(obstacles);
            if (position) {
                el.style.left = `${position.x}px`;
                el.style.top = `${position.y}px`;
                obstacles.push(position);
            } else {
                el.classList.add('is-hidden');
            }
        }
    }

    _hideBubble(bubble) {
        if (bubble.hideTimer !== null) {
            clearTimeout(bubble.hideTimer);
            bubble.hideTimer = null;
        }
        if (bubble.fadeTimer !== null) {
            clearTimeout(bubble.fadeTimer);
            bubble.fadeTimer = null;
        }
        bubble.active = false;
        bubble.el.classList.remove('is-visible', 'is-hiding');
        bubble.el.classList.add('is-hidden');
    }

    _hideBubbles() {
        for (const bubble of this._bubbles.values())
            this._hideBubble(bubble);
    }

    _updateHoverFromPoint(clientX, clientY) {
        if (this._pointer)
            return;

        let hoveredPet = null;
        if (this._visible) {
            for (const [id, sprite] of this._sprites) {
                if (sprite.visible && pointInRect(clientX, clientY, sprite.element.getBoundingClientRect())) {
                    hoveredPet = id;
                    break;
                }
            }
        }

        const cardVisible = !this._cardEl.classList.contains('is-hidden');
        const overCard = cardVisible && pointInRect(clientX, clientY, this._cardEl.getBoundingClientRect());

        if (hoveredPet !== this._hoveredPetId || overCard !== this._cardHovered) {
            if (hoveredPet)
                this._dismissed = false;
            this._hoveredPetId = hoveredPet;
            this._cardHovered = overCard;
            this._syncCard();
        }
    }

    _isPointInteractive(clientX, clientY) {
        if (this._pointer !== null)
            return true;

        if (this._panelOpen && !this._panelEl.classList.contains('is-hidden')) {
            if (pointInRect(clientX, clientY, this._panelEl.getBoundingClientRect()))
                return true;
        }

        if (!this._cardEl.classList.contains('is-hidden')) {
            if (pointInRect(clientX, clientY, this._cardEl.getBoundingClientRect()))
                return true;
        }

        if (this._visible) {
            for (const sprite of this._sprites.values()) {
                if (sprite.visible && pointInRect(clientX, clientY, sprite.element.getBoundingClientRect()))
                    return true;
            }
        }

        return false;
    }

    _refreshHitTest() {
        if (this._pointer !== null) {
            this._setMouseInteractive(true);
            return;
        }
        if (!this._lastMouse) {
            this._setMouseInteractive(false);
            return;
        }
        this._setMouseInteractive(this._isPointInteractive(this._lastMouse.x, this._lastMouse.y));
    }

    _setMouseInteractive(interactive) {
        const nextIgnore = !interactive;
        if (nextIgnore === this._ignoreMouse)
            return;
        this._ignoreMouse = nextIgnore;
        this._api.setIgnoreMouseEvents(nextIgnore, {forward: true});
    }

    _persistUiState(patch) {
        this._api.saveUiState(patch).catch(error => {
            console.error('[renderer] Failed to save UI state:', error);
        });
    }

    _notifyMenuState() {
        this._api.notifyMenuState({
            visible: this._visible,
            wanderMode: this._wanderMode,
            size: this._size,
            autoSkit: this._autoSkit,
            quietSkit: this._quietSkit,
            previewName: this._previewName,
        });
    }

    destroy() {
        this._cancelPreviewReset();
        if (this._tickTimer !== null) {
            clearInterval(this._tickTimer);
            this._tickTimer = null;
        }
        if (this._cardHideTimer !== null) {
            clearTimeout(this._cardHideTimer);
            this._cardHideTimer = null;
        }
        for (const unsub of this._unsubs)
            unsub?.();
        this._unsubs.length = 0;
        this._walker?.destroy();
        this._director?.destroy();
        for (const sprite of this._sprites.values())
            sprite.destroy();
        this._cardDetails?.destroy();
        this._panelDetails?.destroy();
    }
}

async function bootstrapRenderer() {
    const stage = document.getElementById('stage');
    if (!stage || !window.aiPet)
        return;

    const app = new PetOverlayApp(stage, window.aiPet);
    window.__aiPetApp = app;
    try {
        await app.init();
    } catch (error) {
        console.error('[renderer] Failed to initialize AI Pet overlay:', error);
    }
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading')
        document.addEventListener('DOMContentLoaded', () => void bootstrapRenderer(), {once: true});
    else
        void bootstrapRenderer();
}
