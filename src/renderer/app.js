import { PetDirector } from '../behavior/petDirector.js';
import { computeActivityZoneBounds, DEFAULT_ACTIVITY_ZONE, MARGIN, PetWalker } from '../behavior/petWalker.js';
import {
    DEFAULT_LOW_QUOTA_THRESHOLD,
    DEFAULT_PET_SIZE,
    PET_SIZE_MAX,
    PET_SIZE_MIN,
    PET_SIZE_STEP,
} from '../shared/constants.js';
import { getActiveProviderIds, resolveFlavor } from '../shared/flavors.js';
import { resolveLocale, t } from '../shared/i18n.js';
import {
    buildPreviewProviders,
    fiveHourRemaining,
    lowRemaining,
    petMood,
    quotaCardProvider,
    unavailableProviders,
} from '../shared/quotaLogic.js';
import { getDefaultSkinIdForPet } from '../shared/skinCatalog.js';
import {
    BUILTIN_SKINS,
    DEFAULT_SKIN_ID,
    applySkinTheme,
    buildSkinCatalog,
    resolveSkin,
} from '../shared/skinLoader.js';
import { ChatDrawer } from './chatDrawer.js';
import { PetFeatureDrawer } from './hubPanels.js';
import { MiniGamesView } from './miniGames.js';
import { PetActionHub } from './petActionHub.js';
import { PetSprite } from './petSprite.js';
import { QuotaDetails } from './quotaView.js';
import { SettingsPanel } from './settingsPanel.js';
import { SoundEngine } from './soundEngine.js';
import { SpotlightBar } from './spotlightBar.js';
import { WardrobeStudioView } from './wardrobeView.js';

export const MIN_PET_SIZE = PET_SIZE_MIN;
export const MAX_PET_SIZE = PET_SIZE_MAX;
export { PET_SIZE_STEP };

const SNAP_DISTANCE = 24;
const DRAG_THRESHOLD = 6;
const CARD_WIDTH = 300;
const CARD_HIDE_DELAY_MS = 120;
const PET_HOVER_PROXIMITY_PX = 24;
const BUBBLE_WIDTH = 230;
const BUBBLE_GAP = 7;
const TICK_INTERVAL_MS = 30_000;
const PREVIEW_RESET_DELAY_MS = 750;
const WELLNESS_CHECK_INTERVAL_MS = 60_000;
const STRETCH_NUDGE_INTERVAL_MS = 45 * 60_000;

const PARTICLE_EMOJI_MAP = Object.freeze({
    heart: '💕',
    hearts: '💕',
    sparkle: '✨',
    sparkles: '✨',
    confetti: '🎉',
    coin: '🪙',
    coins: '🪙',
    star: '⭐',
    stars: '⭐',
    note: '🎵',
    music: '🎵',
    zzz: '💤',
    sleep: '💤',
    food: '🍰',
    cake: '🍰',
    trophy: '🏆',
    fire: '🔥',
    paw: '🐾',
});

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

function normalizeParticleSymbol(token) {
    if (token === null || token === undefined)
        return '';
    const str = String(token).trim();
    if (!str)
        return '';
    const lower = str.toLowerCase();
    if (lower === 'none')
        return '';
    return PARTICLE_EMOJI_MAP[lower] ?? str;
}

function normalizeReaction(kind) {
    if (typeof kind !== 'string')
        return null;
    const lower = kind.trim().toLowerCase();
    if (!lower)
        return null;
    return REACTION_NORMALIZE_MAP[lower] ?? 'nod';
}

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

function arraysEqual(a, b) {
    if (a === b)
        return true;
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
        return false;
    for (let i = 0; i < a.length; i += 1) {
        if (a[i] !== b[i])
            return false;
    }
    return true;
}

function pointInRect(x, y, rect, pad = 0) {
    return rect.width > 0 && rect.height > 0 &&
        x >= rect.left - pad && x <= rect.right + pad &&
        y >= rect.top - pad && y <= rect.bottom + pad;
}

function moodAriaLabel(mood, locale) {
    const map = {
        idle: 'quota.statusOk',
        low: 'quota.statusLow',
        depleted: 'quota.statusDepleted',
        error: 'quota.statusError',
    };
    return t(map[mood] ?? 'quota.statusError', {}, locale);
}

class PetOverlayApp {
    constructor(stage, api) {
        this._stage = stage;
        this._api = api;

        this._flavor = null;
        this._rig = {};
        this._petIds = [];
        this._primaryId = 'codex';
        this._workArea = { x: 0, y: 0, width: window.innerWidth || 1280, height: window.innerHeight || 720 };

        this._uiState = {};
        this._visible = true;
        this._size = DEFAULT_PET_SIZE;
        this._autoSkit = true;
        this._quietSkit = false;
        this._wanderMode = true;
        this._activityZone = DEFAULT_ACTIVITY_ZONE;
        this._stealFocus = false;
        this._locale = 'auto';
        this._timeZone = 'auto';
        this._lowQuotaThreshold = DEFAULT_LOW_QUOTA_THRESHOLD;
        this._skinId = DEFAULT_SKIN_ID;
        this._skinByPet = {};
        this._skins = [...BUILTIN_SKINS];
        this._activeSkin = resolveSkin(DEFAULT_SKIN_ID, this._skins);
        this._savedPosition = null;
        this._savedPositions = {};
        this._cardReminders = new Set();

        this._sprites = new Map();
        this._bubbles = new Map();
        this._providers = new Map();
        this._liveProviders = [];
        this._lastResets = {};
        this._activityStates = {};
        this._previewPreset = null;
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
        this._settingsPanel = null;
        this._actionHub = null;
        this._featureDrawer = null;
        this._spotlight = null;
        this._soundEngine = new SoundEngine();
        this._chatView = null;
        this._gamesView = null;
        this._studioView = null;
        this._rpgState = null;
        this._achievementsState = null;
        this._cursorChase = false;
        this._chaseRafId = null;
        this._chaseLastCatchAt = 0;
        this._lastPetClick = { id: null, at: 0 };
        this._cardEl = null;
        this._panelEl = null;
        this._panelTitleEl = null;
        this._settingsBtn = null;
        this._refreshBtn = null;
        this._closePanelBtn = null;

        this._tickTimer = null;
        this._wellnessTimer = null;
        this._hourlyChimeEnabled = false;
        this._stretchNudgeEnabled = false;
        this._lastChimeHour = -1;
        this._lastStretchNudgeAt = Date.now();
        this._globalAbort = null;
        this._unsubs = [];
    }

    async init() {
        const bootstrap = await this._api.getBootstrap();
        this._flavor = resolveFlavor(bootstrap?.flavor);
        this._rig = bootstrap?.rig ?? {};
        this._workArea = this._toLocalArea(bootstrap?.workArea);

        const ui = bootstrap?.uiState ?? {};
        this._uiState = { ...ui };
        this._size = normalizeSize(ui.size);
        this._visible = typeof ui.visible === 'boolean' ? ui.visible : true;
        this._autoSkit = typeof ui.autoSkit === 'boolean' ? ui.autoSkit : true;
        this._quietSkit = typeof ui.quietSkit === 'boolean' ? ui.quietSkit : false;
        this._wanderMode = typeof ui.wanderMode === 'boolean' ? ui.wanderMode : true;
        this._activityZone = typeof ui.activityZone === 'string' ? ui.activityZone : DEFAULT_ACTIVITY_ZONE;
        this._stealFocus = Boolean(ui.stealFocus);
        this._locale = ui.locale ?? 'auto';
        this._timeZone = ui.timeZone ?? 'auto';
        this._lowQuotaThreshold = Number.isFinite(ui.lowQuotaThreshold)
            ? ui.lowQuotaThreshold
            : DEFAULT_LOW_QUOTA_THRESHOLD;
        this._skinId = ui.skinId ?? DEFAULT_SKIN_ID;
        this._skinByPet = ui.skinByPet && typeof ui.skinByPet === 'object' && !Array.isArray(ui.skinByPet)
            ? { ...ui.skinByPet }
            : {};
        this._savedPosition = ui.position && Number.isFinite(ui.position.x) && Number.isFinite(ui.position.y)
            ? { x: Math.round(ui.position.x), y: Math.round(ui.position.y) }
            : null;
        this._savedPositions = {};
        if (ui.positions && typeof ui.positions === 'object' && !Array.isArray(ui.positions)) {
            for (const [k, v] of Object.entries(ui.positions)) {
                if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) {
                    this._savedPositions[k] = { x: Math.round(v.x), y: Math.round(v.y) };
                }
            }
        }
        this._cardReminders = normalizeCardReminders(ui.cardReminders);

        this._applyAudioAndWellnessFromUi(ui);

        this._skins = buildSkinCatalog(bootstrap?.skins ?? []);
        this._activeSkin = resolveSkin(this._skinId, this._skins);
        this._applySkinToDocument(this._activeSkin);

        this._petIds = getActiveProviderIds(this._flavor, ui.enabledProviders);
        this._primaryId = this._petIds[0] ?? this._flavor.primaryPet;

        document.title = '';
        document.documentElement.lang = resolveLocale(this._locale);

        if (bootstrap?.activityStates && typeof bootstrap.activityStates === 'object') {
            this._activityStates = { ...bootstrap.activityStates };
        }

        this._buildSprites(this._rig);
        this._buildCardAndPanel();
        this._buildSettingsPanel(bootstrap);
        this._buildActionHubAndDrawer(bootstrap);
        this._buildBubbles();
        this._buildWalkerAndDirector();
        this._applyAllPetSkins();

        this._bindGlobalEvents();
        this._bindIpcEvents();

        for (const sprite of this._sprites.values())
            sprite.setVisible(this._visible);

        this._restorePosition(false);

        const initialQuota = Array.isArray(bootstrap?.quotaProviders) && bootstrap.quotaProviders.length
            ? bootstrap.quotaProviders
            : unavailableProviders(this._petIds);
        this._liveProviders = initialQuota;
        this._applyQuotaProviders(initialQuota);

        if (bootstrap?.resetProviders)
            this._applyResets(bootstrap.resetProviders, false);

        this._applyAllActivities();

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
        return { x: 0, y: 0, width, height };
    }

    _applySkinToDocument(skin) {
        const resolved = skin ?? resolveSkin(DEFAULT_SKIN_ID, this._skins);
        applySkinTheme(resolved, document.documentElement);
        const theme = resolved?.theme ?? {};
        const style = document.documentElement?.style;
        if (style && typeof style.setProperty === 'function') {
            if (theme.cardBg) style.setProperty('--ai-pet-card-bg', theme.cardBg);
            if (theme.cardBorder) style.setProperty('--ai-pet-card-border', theme.cardBorder);
            if (theme.accentColor) style.setProperty('--ai-pet-accent', theme.accentColor);
            if (theme.glowFilter) style.setProperty('--ai-pet-glow-filter', theme.glowFilter);
            if (theme.bubbleBg) style.setProperty('--ai-pet-bubble-bg', theme.bubbleBg);
            if (theme.spriteFilter) style.setProperty('--ai-pet-sprite-filter', theme.spriteFilter);
            if (theme.auraColor) style.setProperty('--ai-pet-aura-color', theme.auraColor);
        }
    }

    _resolveSkinForPet(petId) {
        const chosenId = this._skinByPet?.[petId] || getDefaultSkinIdForPet(petId, this._skinId);
        return resolveSkin(chosenId, this._skins);
    }

    _applySkin(skinId, targetPetId = null) {
        if (targetPetId && typeof targetPetId === 'string') {
            const manifest = resolveSkin(skinId, this._skins);
            this._skinByPet = { ...this._skinByPet, [targetPetId]: manifest.id };
            const sprite = this._sprites.get(targetPetId);
            sprite?.applySkin?.(manifest, this._locale);
            this._director?.setPetSkin?.(targetPetId, manifest);
            if (targetPetId === this._primaryId) {
                this._activeSkin = manifest;
                this._applySkinToDocument(manifest);
            }
            return;
        }

        const manifest = resolveSkin(skinId, this._skins);
        this._skinId = manifest.id;
        this._activeSkin = manifest;
        this._applySkinToDocument(manifest);
        const nextByPet = { ...this._skinByPet };
        for (const [id, sprite] of this._sprites.entries()) {
            nextByPet[id] = manifest.id;
            sprite.applySkin?.(manifest, this._locale);
            this._director?.setPetSkin?.(id, manifest);
        }
        this._skinByPet = nextByPet;
        this._director?.setSkin?.(manifest);
    }

    _applyAllPetSkins() {
        const primarySkin = this._resolveSkinForPet(this._primaryId);
        this._activeSkin = primarySkin;
        this._applySkinToDocument(primarySkin);
        this._director?.setSkin?.(primarySkin);
        for (const [id, sprite] of this._sprites.entries()) {
            const petSkin = this._resolveSkinForPet(id);
            sprite.applySkin?.(petSkin, this._locale);
            this._director?.setPetSkin?.(id, petSkin);
        }
    }

    _applyLocale(locale) {
        this._locale = locale ?? 'auto';
        const resolved = resolveLocale(this._locale);
        document.documentElement.lang = resolved;

        this._updatePanelLocaleStrings();
        this._cardDetails?.setLocale(this._locale);
        this._panelDetails?.setLocale(this._locale);
        this._director?.setLocale?.(this._locale);
        for (const sprite of this._sprites.values())
            sprite.setLocale?.(this._locale);
        this._settingsPanel?.setLocale(this._locale);
        this._actionHub?.setLocale?.(this._locale);
        this._featureDrawer?.setLocale?.(this._locale);
        this._spotlight?.setLocale?.(this._locale);
        this._refreshSpriteAriaLabels();
    }

    _applyTimeZone(timeZone) {
        this._timeZone = timeZone ?? 'auto';
        this._cardDetails?.setTimeZone(this._timeZone);
        this._panelDetails?.setTimeZone(this._timeZone);
        this._director?.setTimeZone?.(this._timeZone);
    }

    _applyLowQuotaThreshold(threshold) {
        if (!Number.isFinite(threshold))
            return;
        this._lowQuotaThreshold = clamp(Math.round(threshold), 5, 50);
        this._cardDetails?.setLowQuotaThreshold(this._lowQuotaThreshold);
        this._panelDetails?.setLowQuotaThreshold(this._lowQuotaThreshold);

        if (this._previewPreset) {
            const providers = buildPreviewProviders(this._petIds, this._previewPreset, this._lowQuotaThreshold);
            if (providers)
                this._applyQuotaProviders(providers);
        } else {
            this._applyQuotaProviders(this._liveProviders);
        }
    }

    _updatePanelLocaleStrings() {
        const resolved = resolveLocale(this._locale);
        const isEn = resolved === 'en-US';
        const titlePrefix = isEn ? (this._flavor?.productName || 'AI Pet') : (this._flavor?.title || 'AI 桌宠');
        if (this._panelEl)
            this._panelEl.setAttribute('aria-label', t('quota.title', {}, resolved));
        if (this._panelTitleEl)
            this._panelTitleEl.textContent = `${titlePrefix} · ${t('quota.title', {}, resolved)}`;
        if (this._refreshBtn) {
            this._refreshBtn.textContent = this._refreshing
                ? t('quota.refreshing', {}, resolved)
                : t('quota.refreshNow', {}, resolved);
        }
        if (this._settingsBtn) {
            const label = t('settings.title', {}, resolved);
            this._settingsBtn.title = label;
            this._settingsBtn.setAttribute('aria-label', label);
        }
        if (this._closePanelBtn) {
            const label = t('settings.close', {}, resolved);
            this._closePanelBtn.title = label;
            this._closePanelBtn.setAttribute('aria-label', label);
        }
    }

    _refreshSpriteAriaLabels() {
        const resolved = resolveLocale(this._locale);
        for (const [id, sprite] of this._sprites.entries()) {
            const provider = this._providers.get(id);
            const label = provider?.label ?? id;
            sprite.element.setAttribute('aria-label', `${label} (${moodAriaLabel(sprite.mood, resolved)})`);
        }
    }

    _buildSprites(rig) {
        for (const id of this._petIds) {
            const petSkin = this._resolveSkinForPet(id);
            let sprite;
            try {
                sprite = new PetSprite(id, {
                    size: this._size,
                    joints: rig[id],
                    assetBase: `app://local/assets/${id}`,
                    skin: petSkin,
                    locale: this._locale,
                });
            } catch (error) {
                console.warn(`[renderer] Skipping unsupported pet sprite "${id}":`, error);
                continue;
            }

            sprite.applySkin?.(petSkin, this._locale);
            sprite.setLocale?.(this._locale);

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
            el.addEventListener('wheel', event => this._onPetWheel(event), { passive: false });
            el.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    this._onInteract('headpat', id);
                }
            });

            this._stage.appendChild(el);
            this._sprites.set(id, sprite);
        }

        const builtIds = [...this._sprites.keys()];
        if (builtIds.length > 0) {
            this._petIds = builtIds;
            this._primaryId = builtIds[0];
        }
    }

    _buildWalkerAndDirector() {
        const orderedSprites = this._petIds.map(id => this._sprites.get(id)).filter(Boolean);
        const spritesObj = Object.fromEntries(orderedSprites.map(sprite => [sprite.id, sprite]));

        this._walker = new PetWalker(orderedSprites, () => this._director?.onMeet(), {
            zone: this._activityZone,
        });
        this._director = new PetDirector(spritesObj, {
            autoSkit: this._autoSkit,
            quietSkit: this._quietSkit,
            locale: this._locale,
            skin: this._activeSkin,
            timeZone: this._timeZone,
            cardReminders: this._cardReminders,
            saveReminders: () => this._persistUiState({
                cardReminders: [...this._cardReminders],
            }),
            say: (id, line, duration) => this._showBubble(id, line, duration),
            hideBubbles: () => this._hideBubbles(),
            onActivityChanged: () => this._syncWalker(),
        });
        this._director.setSkin?.(this._activeSkin);
        for (const id of this._petIds)
            this._director.setPetSkin?.(id, this._resolveSkinForPet(id));
        this._director.setLocale?.(this._locale);
    }

    _rebuildPets(nextPetIds) {
        const ids = Array.isArray(nextPetIds) && nextPetIds.length > 0
            ? [...nextPetIds]
            : [...this._flavor.providers];
        if (arraysEqual(ids, this._petIds))
            return;

        this._walker?.destroy();
        this._director?.destroy();
        this._cancelPointer(true);
        this._hideCard();
        this._hideBubbles();

        for (const sprite of this._sprites.values())
            sprite.destroy();
        this._sprites.clear();

        for (const bubble of this._bubbles.values()) {
            this._hideBubble(bubble);
            bubble.el.remove();
        }
        this._bubbles.clear();

        this._hoveredPetId = null;
        this._pinnedProvider = null;
        this._cardProvider = null;

        this._petIds = ids;
        this._primaryId = ids[0] ?? this._flavor.primaryPet;

        this._buildSprites(this._rig);
        const equipped = this._achievementsState?.equippedByPet ?? {};
        for (const [petId, accId] of Object.entries(equipped)) {
            this._sprites.get(petId)?.setAccessory?.(accId);
        }
        this._featureDrawer?.setPetIds?.(this._petIds);
        this._buildBubbles();
        this._buildWalkerAndDirector();

        for (const sprite of this._sprites.values())
            sprite.setVisible(this._visible);

        this._restorePosition(false);

        if (this._previewPreset) {
            const providers = buildPreviewProviders(this._petIds, this._previewPreset, this._lowQuotaThreshold);
            if (providers)
                this._applyQuotaProviders(providers);
        } else {
            const byId = new Map(this._liveProviders.map(p => [p.id, p]));
            const merged = this._petIds.map(id => byId.get(id) ?? unavailableProviders([id])[0]);
            this._applyQuotaProviders(merged);
        }

        if (this._lastResets)
            this._applyResets(this._lastResets, false);

        this._applyAllActivities();

        if (this._visible)
            this._director.start();

        this._syncWalker();
        this._notifyMenuState();
        this._refreshHitTest();
    }

    _buildCardAndPanel() {
        const confirmReset = async (providerId, eventId) => {
            try {
                await this._api.confirmReset(providerId, eventId);
            } catch (error) {
                console.error('[renderer] Failed to confirm reset:', error);
            }
        };
        const openExternal = url => {
            this._api.openExternal(url).catch(error => {
                console.error('[renderer] Failed to open external URL:', error);
            });
        };

        const detailsOpts = {
            confirmReset,
            openExternal,
            loginProvider: id => this._api.loginProvider?.(id),
            refreshNow: () => this._triggerRefresh(),
            locale: this._locale,
            timeZone: this._timeZone,
            lowQuotaThreshold: this._lowQuotaThreshold,
        };

        this._cardDetails = new QuotaDetails(detailsOpts);
        this._cardEl = document.createElement('div');
        this._cardEl.className = 'ai-pet-quota-card is-hidden';
        this._cardEl.appendChild(this._cardDetails.element);
        this._cardEl.addEventListener('mouseenter', () => {
            if (!this._isCardInteractive())
                return;
            this._cardHovered = true;
            this._syncCard();
        });
        this._cardEl.addEventListener('mouseleave', () => {
            if (this._cardHovered) {
                this._cardHovered = false;
                this._syncCard();
            }
        });
        this._stage.appendChild(this._cardEl);

        this._panelDetails = new QuotaDetails(detailsOpts);
        this._panelEl = document.createElement('div');
        this._panelEl.className = 'ai-pet-quota-panel is-hidden';
        this._panelEl.setAttribute('role', 'dialog');

        const header = document.createElement('div');
        header.className = 'ai-pet-quota-panel-header';

        this._panelTitleEl = document.createElement('div');
        this._panelTitleEl.className = 'ai-pet-quota-panel-title';

        const actions = document.createElement('div');
        actions.className = 'ai-pet-quota-panel-actions';

        this._settingsBtn = document.createElement('button');
        this._settingsBtn.type = 'button';
        this._settingsBtn.className = 'ai-pet-panel-btn ai-pet-panel-gear';
        this._settingsBtn.textContent = '⚙';
        this._settingsBtn.addEventListener('click', () => this._openSettings());

        this._refreshBtn = document.createElement('button');
        this._refreshBtn.type = 'button';
        this._refreshBtn.className = 'ai-pet-panel-btn';
        this._refreshBtn.addEventListener('click', () => this._triggerRefresh());

        this._closePanelBtn = document.createElement('button');
        this._closePanelBtn.type = 'button';
        this._closePanelBtn.className = 'ai-pet-panel-btn ai-pet-panel-close';
        this._closePanelBtn.textContent = '×';
        this._closePanelBtn.addEventListener('click', () => this._setPanelOpen(false));

        actions.appendChild(this._settingsBtn);
        actions.appendChild(this._refreshBtn);
        actions.appendChild(this._closePanelBtn);
        header.appendChild(this._panelTitleEl);
        header.appendChild(actions);

        const body = document.createElement('div');
        body.className = 'ai-pet-quota-panel-body';
        body.appendChild(this._panelDetails.element);

        this._panelEl.appendChild(header);
        this._panelEl.appendChild(body);
        this._stage.appendChild(this._panelEl);

        this._updatePanelLocaleStrings();
    }

    _buildSettingsPanel(bootstrap) {
        this._settingsPanel = new SettingsPanel({
            api: this._api,
            locale: this._locale,
            uiState: this._uiState,
            flavor: this._flavor,
            displays: bootstrap?.displays ?? [],
            skins: this._skins,
            cliDetection: bootstrap?.cliDetection ?? [],
            hookPort: bootstrap?.hookPort ?? null,
            hookSnippets: bootstrap?.hookSnippets ?? null,
            appVersion: bootstrap?.appVersion ?? '1.0.0',
            onClose: () => {
                this._updateWindowFocusability();
                this._positionBubbles();
                this._refreshHitTest();
            },
            onSavePatch: async patch => {
                this._applyUiPatchLocally(patch, false);
                const saved = await this._api.saveUiState(patch);
                if (saved && typeof saved === 'object') {
                    this._uiState = { ...this._uiState, ...saved };
                    this._settingsPanel?.updateState({ uiState: this._uiState });
                }
                return saved;
            },
            onSelectSkin: (skinId, targetPetId = null) => {
                this._applySkin(skinId, targetPetId);
            },
            onSkinsReloaded: skins => {
                this._skins = buildSkinCatalog(skins);
                this._applyAllPetSkins();
            },
        });
        this._stage.appendChild(this._settingsPanel.element);
    }

    _updateWindowFocusability() {
        const needsFocus = Boolean(
            this._settingsPanel?.isOpen ||
            this._featureDrawer?.isOpen ||
            this._spotlight?.isOpen ||
            this._stealFocus,
        );
        this._api.setWindowFocusable?.(needsFocus);
    }

    _buildActionHubAndDrawer(bootstrap) {
        this._rpgState = bootstrap?.rpgState ?? null;
        this._achievementsState = bootstrap?.achievementsState ?? null;

        const equipped = this._achievementsState?.equippedByPet ?? {};
        for (const [petId, accId] of Object.entries(equipped)) {
            this._sprites.get(petId)?.setAccessory?.(accId);
        }

        this._spotlight = new SpotlightBar({
            api: this._api,
            locale: this._locale,
            onClose: () => {
                this._updateWindowFocusability();
                this._refreshHitTest();
            },
            onCommand: (command, payload) => void this._handleSpotlightCommand(command, payload),
            onAskAi: (petId, text, opts = {}) => {
                this._openFeatureDrawer('chat', petId);
                setTimeout(() => {
                    this._chatView?.sendExternalPrompt?.(text, opts);
                }, 40);
            },
            onCaptureAsk: (petId, imageOrSnap, prompt = '') => {
                const dataUrl = typeof imageOrSnap === 'string'
                    ? imageOrSnap
                    : (imageOrSnap?.dataUrl || imageOrSnap?.imageDataUrl || '');
                if (!dataUrl)
                    return;
                const defaultPrompt = resolveLocale(this._locale) === 'en-US'
                    ? 'Please check this screenshot!'
                    : '帮我看看这张屏幕截图！';
                this._openFeatureDrawer('chat', petId);
                setTimeout(() => {
                    this._chatView?.sendExternalPrompt?.(prompt || defaultPrompt, { imageDataUrl: dataUrl });
                }, 40);
            },
        });
        this._stage.appendChild(this._spotlight.element);

        this._actionHub = new PetActionHub({
            locale: this._locale,
            onAction: (actionId, petId) => void this._handleHubAction(actionId, petId),
            onClose: () => {
                this._syncWalker();
                this._syncCard(false);
                this._refreshHitTest();
            },
        });
        this._stage.appendChild(this._actionHub.element);

        this._featureDrawer = new PetFeatureDrawer({
            api: this._api,
            locale: this._locale,
            onClose: () => {
                this._gamesView?.setActive?.(false);
                this._updateWindowFocusability();
                this._positionBubbles();
                this._refreshHitTest();
            },
            onPetEffect: (petId, fx) => this._applyPetEffect(petId, fx),
            onReward: (payload) => {
                if (!payload || typeof payload !== 'object')
                    return;
                this._soundEngine.playCoin();
                const syncHub = (rpgState) => {
                    if (this._actionHub?.isOpen && rpgState) {
                        const targetPet = this._actionHub._petId || this._primaryId;
                        this._actionHub.updateStats({
                            rpgPet: rpgState.pets?.[targetPet],
                            coins: rpgState.coins,
                            mood: this._sprites.get(targetPet)?.mood,
                        });
                    }
                };
                const candidate = (payload.state?.pets && typeof payload.state.pets === 'object')
                    ? payload.state
                    : ((payload.pets && typeof payload.pets === 'object') ? payload : null);
                if (candidate) {
                    this._rpgState = candidate;
                    syncHub(this._rpgState);
                } else if (typeof this._api.getRpgState === 'function') {
                    this._api.getRpgState().then(latest => {
                        if (latest?.pets && typeof latest.pets === 'object') {
                            this._rpgState = latest;
                            syncHub(this._rpgState);
                        }
                    }).catch(() => {});
                }
            },
            onOpenSettings: () => {
                this._featureDrawer?.close();
                this._openSettings();
            },
            onOpenQuota: () => {
                this._featureDrawer?.close();
                this._setPanelOpen(true);
            },
            onQuickAction: (actionId, petId) => void this._handleHubAction(actionId, petId),
            chatViewFactory: ({ api, petId, locale }) => {
                this._chatView = new ChatDrawer({
                    api,
                    petId,
                    locale,
                    onPetReply: (id, replyText) => {
                        const sprite = this._sprites.get(id);
                        sprite?.setReaction?.('nod', 900);
                        sprite?.spawnParticle?.('💬');
                        this._soundEngine.speak(replyText, { petId: id, locale: this._locale });
                        if (replyText && this._visible) {
                            const short = replyText.length > 48 ? `${replyText.slice(0, 48)}…` : replyText;
                            this._showBubble(id, short, 3200);
                        }
                    },
                });
                return this._chatView;
            },
            gamesViewFactory: ({ api, petId, locale }) => {
                this._gamesView = new MiniGamesView({
                    api,
                    petId,
                    locale,
                    onGameEvent: (id, ev) => {
                        if (ev?.coins) this._soundEngine.playCoin();
                        this._applyPetEffect(id, {
                            reaction: ev?.reaction || 'happy',
                            bubble: ev?.bubble,
                            particles: ev?.particles || (ev?.coins ? '🪙' : '🎮'),
                        });
                    },
                    onKeyBeat: (id) => {
                        this._sprites.get(id)?.beatBounce?.();
                        this._soundEngine.playKeyBeat();
                    },
                });
                return this._gamesView;
            },
            studioViewFactory: ({ api, petId, locale }) => {
                this._studioView = new WardrobeStudioView({
                    api,
                    soundEngine: this._soundEngine,
                    petId,
                    locale,
                    onAccessoryChanged: (id, accessoryId) => {
                        if (!this._achievementsState || typeof this._achievementsState !== 'object')
                            this._achievementsState = { equippedByPet: {} };
                        if (!this._achievementsState.equippedByPet || typeof this._achievementsState.equippedByPet !== 'object')
                            this._achievementsState.equippedByPet = {};
                        this._achievementsState.equippedByPet[id] = accessoryId ?? null;
                        this._sprites.get(id)?.setAccessory?.(accessoryId);
                        this._soundEngine.playClick();
                        this._sprites.get(id)?.spawnParticle?.('✨');
                    },
                    onCoinsChanged: (coins) => {
                        if (this._rpgState && Number.isFinite(coins)) {
                            this._rpgState = { ...this._rpgState, coins };
                            this._featureDrawer?.updateContext({ rpgState: this._rpgState });
                        }
                    },
                    onEffect: (id, typeOrFx, data = null) => {
                        if (typeof typeOrFx === 'string') {
                            switch (typeOrFx) {
                            case 'checkin': {
                                this._soundEngine.playLevelUp();
                                const coins = Number(data?.coins ?? 0);
                                const streak = Number(data?.streak ?? 1);
                                const bubble = coins > 0
                                    ? (resolveLocale(this._locale) === 'en-US'
                                        ? `✨ Checked in! +${coins} 🪙 (${streak}-day streak)`
                                        : `✨ 签到成功！+${coins} 🪙（连续 ${streak} 天）`)
                                    : undefined;
                                this._applyPetEffect(id, {
                                    reaction: 'celebrate',
                                    particles: ['✨', '🪙'],
                                    bubble,
                                });
                                break;
                            }
                            case 'equip':
                                this._applyPetEffect(id, {
                                    reaction: 'happy',
                                    particles: ['✨'],
                                });
                                break;
                            case 'wellness-toggle':
                                if (typeof data?.hourlyChime === 'boolean')
                                    this._hourlyChimeEnabled = data.hourlyChime;
                                if (typeof data?.stretchNudge === 'boolean')
                                    this._stretchNudgeEnabled = data.stretchNudge;
                                this._syncWellnessTimer();
                                break;
                            default:
                                break;
                            }
                            return;
                        }
                        this._applyPetEffect(id, typeOrFx);
                    },
                });
                return this._studioView;
            },
        });
        this._featureDrawer.setPetIds(this._petIds);
        this._stage.appendChild(this._featureDrawer.element);
    }

    _toggleSpotlight(petId = null) {
        if (!this._spotlight) return;
        const id = petId && this._sprites.has(petId) ? petId : this._primaryId;
        if (this._spotlight.isOpen) {
            this._spotlight.close();
        } else {
            this._actionHub?.close();
            this._spotlight.open(id);
            this._updateWindowFocusability();
            this._refreshHitTest();
        }
    }

    _toggleCursorChase(enable = null) {
        const next = enable === null ? !this._cursorChase : Boolean(enable);
        this._cursorChase = next;
        if (!next) {
            if (this._chaseRafId !== null) {
                cancelAnimationFrame(this._chaseRafId);
                this._chaseRafId = null;
            }
            for (const s of this._sprites.values()) s.lookAtOffset?.(0, 0);
            this._syncWalker();
            return;
        }
        const primary = this._sprites.get(this._primaryId);
        if (primary) {
            this._showBubble(
                this._primaryId,
                resolveLocale(this._locale) === 'en-US'
                    ? 'Cursor chase ON! Catch me if you can! 🐾'
                    : '追鼠标模式开启！看我抓到你的光标🐾',
                2600,
            );
        }
        this._syncWalker();
        const step = () => {
            if (!this._cursorChase || !this._visible) {
                this._chaseRafId = null;
                return;
            }
            const sprite = this._sprites.get(this._primaryId);
            if (sprite && this._lastMouse && !this._pointer) {
                const pos = sprite.getPosition();
                const cx = pos.x + this._size / 2;
                const cy = pos.y + this._size / 2;
                const dx = this._lastMouse.x - cx;
                const dy = this._lastMouse.y - cy;
                const dist = Math.hypot(dx, dy);
                sprite.lookAtOffset?.(dx, dy);
                if (dist > 36) {
                    const speed = Math.min(7, dist * 0.08);
                    const area = this._workArea;
                    const nx = clamp(pos.x + (dx / dist) * speed, area.x + MARGIN, area.x + area.width - this._size - MARGIN);
                    const ny = clamp(pos.y + (dy / dist) * speed, area.y + MARGIN, area.y + area.height - this._size - MARGIN);
                    sprite.setPosition(nx, ny);
                    sprite.setFacing?.(dx >= 0 ? 1 : -1);
                    this._repositionActionHub();
                } else if (performance.now() - this._chaseLastCatchAt > 5000) {
                    this._chaseLastCatchAt = performance.now();
                    sprite.setReaction?.('happy', 1100);
                    sprite.spawnParticle?.('🐾');
                    this._soundEngine.playPat();
                    this._showBubble(
                        this._primaryId,
                        resolveLocale(this._locale) === 'en-US' ? 'Caught your cursor! 🐾' : '抓到鼠标啦！🐾',
                        2000,
                    );
                }
            }
            this._chaseRafId = requestAnimationFrame(step);
        };
        if (typeof requestAnimationFrame === 'function') {
            this._chaseRafId = requestAnimationFrame(step);
        }
    }

    async _handleSpotlightCommand(command, payload = {}) {
        if (!command)
            return;
        const action = typeof command === 'string' ? command : (command?.action || command?.type);
        if (!action)
            return;
        const meta = (typeof command === 'object' && command)
            ? command
            : (payload && typeof payload === 'object' ? payload : {});
        const petId = meta.petId || this._primaryId;
        switch (action) {
        case 'dance':
            await this._handleHubAction('quick-dance', petId);
            break;
        case 'pat':
            await this._handleHubAction('quick-pat', petId);
            break;
        case 'feed':
            await this._handleHubAction('quick-feed', petId);
            break;
        case 'pomodoro':
            this._openFeatureDrawer('pomodoro', petId);
            break;
        case '2048':
        case 'rps':
        case 'typing':
        case 'games':
            this._openFeatureDrawer('games', petId);
            break;
        case 'chat':
            this._openFeatureDrawer('chat', petId);
            break;
        case 'wardrobe':
        case 'studio':
            this._openFeatureDrawer('studio', petId);
            break;
        case 'checkin':
            if (meta.result) {
                if (meta.result.rpgState && typeof meta.result.rpgState === 'object') {
                    this._rpgState = meta.result.rpgState;
                    this._featureDrawer?.updateContext?.({ rpgState: this._rpgState });
                } else if (typeof this._api.getRpgState === 'function') {
                    this._api.getRpgState().then(latest => {
                        if (latest?.pets && typeof latest.pets === 'object') {
                            this._rpgState = latest;
                            this._featureDrawer?.updateContext?.({ rpgState: this._rpgState });
                        }
                    }).catch(() => {});
                }
                this._soundEngine.playLevelUp();
                const reward = Number(meta.reward ?? meta.result.rewardCoins ?? 15);
                const streak = Number(meta.streak ?? meta.result.streak ?? 1);
                const msg = resolveLocale(this._locale) === 'en-US'
                    ? `✨ Checked in! +${reward} 🪙 (${streak}-day streak)`
                    : `✨ 签到成功！+${reward} 🪙（连续 ${streak} 天）`;
                this._applyPetEffect(petId, {
                    reaction: 'celebrate',
                    particles: ['✨', '🪙'],
                    bubble: msg,
                });
                this._studioView?.refresh?.();
            } else {
                this._openFeatureDrawer('studio', petId);
            }
            break;
        case 'settings':
            this._openSettings();
            break;
        case 'chase':
            this._toggleCursorChase();
            break;
        case 'capture':
            await this._handleHubAction('quick-capture', petId);
            break;
        case 'skin':
            if (meta.skinId) {
                this._applySkin(meta.skinId);
                this._uiState.skinId = this._skinId;
                this._persistUiState({ skinId: this._skinId });
                this._settingsPanel?.updateState({ uiState: this._uiState });
                this._soundEngine.playClick();
            }
            break;
        default:
            break;
        }
    }

    _applyAudioAndWellnessFromUi(ui) {
        if (!ui || typeof ui !== 'object')
            return;
        const soundPatch = {};
        if (typeof ui.sfxEnabled === 'boolean')
            soundPatch.sfxEnabled = ui.sfxEnabled;
        if (typeof ui.ttsEnabled === 'boolean')
            soundPatch.ttsEnabled = ui.ttsEnabled;
        if (Number.isFinite(ui.soundVolume))
            soundPatch.volume = ui.soundVolume;
        if (Number.isFinite(ui.ambientVolume))
            soundPatch.ambientVolume = ui.ambientVolume;
        if (Object.keys(soundPatch).length > 0)
            this._soundEngine.setConfig(soundPatch);

        let wellnessChanged = false;
        if (typeof ui.hourlyChimeEnabled === 'boolean') {
            this._hourlyChimeEnabled = ui.hourlyChimeEnabled;
            wellnessChanged = true;
        }
        if (typeof ui.stretchNudgeEnabled === 'boolean') {
            this._stretchNudgeEnabled = ui.stretchNudgeEnabled;
            wellnessChanged = true;
        }
        if (wellnessChanged)
            this._syncWellnessTimer();
    }

    _syncWellnessTimer() {
        const active = Boolean(this._hourlyChimeEnabled || this._stretchNudgeEnabled);
        if (!active) {
            if (this._wellnessTimer !== null) {
                clearInterval(this._wellnessTimer);
                this._wellnessTimer = null;
            }
            return;
        }
        if (this._wellnessTimer === null) {
            this._lastStretchNudgeAt = Date.now();
            this._lastChimeHour = new Date().getHours();
            this._wellnessTimer = setInterval(() => this._checkWellnessTick(), WELLNESS_CHECK_INTERVAL_MS);
        }
    }

    _checkWellnessTick() {
        if (!this._visible)
            return;
        const now = new Date();
        const nowMs = now.getTime();
        const isEn = resolveLocale(this._locale) === 'en-US';

        if (this._hourlyChimeEnabled && now.getMinutes() === 0 && now.getHours() !== this._lastChimeHour) {
            this._lastChimeHour = now.getHours();
            const hh = String(now.getHours()).padStart(2, '0');
            this._soundEngine.playPomodoroDone?.();
            this._applyPetEffect(this._primaryId, {
                reaction: 'nod',
                particles: ['✨', '🎵'],
                bubble: isEn ? `🔔 It's ${hh}:00! Time for a quick check-in.` : `🔔 整点报时：现在是 ${hh}:00 啦！`,
                bubbleDuration: 4200,
            });
            return;
        }

        if (this._stretchNudgeEnabled && nowMs - this._lastStretchNudgeAt >= STRETCH_NUDGE_INTERVAL_MS) {
            this._lastStretchNudgeAt = nowMs;
            this._applyPetEffect(this._primaryId, {
                reaction: 'happy',
                particles: ['💕', '✨'],
                bubble: isEn
                    ? '🧘 45 minutes up! Stand up, stretch & sip some water~'
                    : '🧘 已经坐了 45 分钟啦！起来伸个懒腰、喝口水吧～',
                bubbleDuration: 4800,
            });
        }
    }

    _applyPetEffect(petId, fx = {}) {
        const id = this._sprites.has(petId) ? petId : this._primaryId;
        const sprite = this._sprites.get(id);
        if (!sprite || !fx) return;

        if (typeof fx.dancing === 'boolean') {
            sprite.setDancing?.(fx.dancing);
        }
        if (fx.activityState) {
            sprite.setActivity?.(fx.activityState, fx.activityDetail || '');
        }
        if (fx.reaction && !fx.dancing) {
            const normalized = normalizeReaction(fx.reaction);
            if (normalized)
                sprite.setReaction?.(normalized, fx.durationMs || 1600);
        }
        if (fx.particles) {
            const list = Array.isArray(fx.particles) ? fx.particles : [fx.particles];
            for (const p of list) {
                const sym = normalizeParticleSymbol(p);
                if (sym)
                    sprite.spawnParticle?.(sym);
            }
        }
        if (fx.bubble && this._visible) {
            this._showBubble(id, fx.bubble, fx.bubbleDuration || 3600);
        }
    }

    async _openActionHub(petId) {
        if (!this._actionHub) return;
        const id = this._sprites.has(petId) ? petId : this._primaryId;
        const sprite = this._sprites.get(id);
        if (!sprite || !this._visible) return;

        // Toggle off if already open on the same pet
        if (this._actionHub.isOpen && this._actionHub._petId === id) {
            this._actionHub.close();
            return;
        }

        this._hideCard();
        try {
            const latest = await this._api.getRpgState?.();
            if (latest && typeof latest === 'object') this._rpgState = latest;
        } catch {
            // Use cached RPG state.
        }

        const pos = sprite.getPosition();
        const trans = sprite.getTranslation();
        const petRect = {
            left: pos.x + trans.x,
            top: pos.y + trans.y,
            width: this._size,
            height: this._size,
        };
        sprite.setReaction?.('nod', 650);
        this._actionHub.open({
            petId: id,
            petRect,
            workArea: this._workArea,
            rpgPet: this._rpgState?.pets?.[id],
            coins: this._rpgState?.coins ?? 100,
            mood: sprite.mood,
            locale: this._locale,
        });
        this._syncWalker();
        this._setMouseInteractive(true);
        this._syncCursorTracking();
        this._refreshHitTest();
    }

    _repositionActionHub() {
        if (!this._actionHub?.isOpen || !this._workArea)
            return;
        const id = this._actionHub._petId;
        const sprite = this._sprites.get(id);
        if (!sprite || !sprite.visible) {
            this._actionHub.close();
            return;
        }
        const pos = sprite.getPosition();
        const trans = sprite.getTranslation();
        this._actionHub.reposition(
            {
                left: pos.x + trans.x,
                top: pos.y + trans.y,
                width: this._size,
                height: this._size,
            },
            this._workArea,
        );
    }

    _openFeatureDrawer(tab = 'care', petId = null) {
        if (!this._featureDrawer) return;
        this._actionHub?.close();
        if (this._settingsPanel?.isOpen) this._settingsPanel.close();
        if (this._panelOpen) this._setPanelOpen(false);

        const id = petId && this._sprites.has(petId) ? petId : this._primaryId;
        this._featureDrawer.setPetIds(this._petIds);
        this._featureDrawer.updateContext({
            quotaProviders: [...this._providers.values()],
            rpgState: this._rpgState,
        });
        this._featureDrawer.open(tab, id);
        this._gamesView?.setActive?.(tab === 'games');
        this._updateWindowFocusability();
        this._positionBubbles();
        this._refreshHitTest();
    }

    async _handleHubAction(actionId, petId) {
        const id = petId && this._sprites.has(petId) ? petId : this._primaryId;
        const sprite = this._sprites.get(id);
        switch (actionId) {
        case 'care':
        case 'chat':
        case 'launcher':
        case 'pomodoro':
        case 'notes':
        case 'games':
        case 'studio':
        case 'wardrobe':
        case 'tools':
        case 'actions':
            this._soundEngine.playClick();
            this._openFeatureDrawer(actionId === 'actions' ? 'tools' : actionId, id);
            break;
        case 'quick-spotlight':
            this._actionHub?.close();
            this._toggleSpotlight(id);
            break;
        case 'quick-capture': {
            this._actionHub?.close();
            try {
                const snap = await this._api.captureScreen?.();
                if (snap?.ok && snap.dataUrl) {
                    this._soundEngine.playClick();
                    this._openFeatureDrawer('chat', id);
                    setTimeout(() => {
                        this._chatView?.sendExternalPrompt?.(
                            resolveLocale(this._locale) === 'en-US'
                                ? 'Please check this screenshot!'
                                : '帮我看看这张屏幕截图！',
                            { imageDataUrl: snap.dataUrl },
                        );
                    }, 40);
                }
            } catch {
                // Ignore capture error.
            }
            break;
        }
        case 'quick-chase':
            this._actionHub?.close();
            this._toggleCursorChase();
            break;
        case 'quick-pat': {
            this._actionHub?.close();
            this._onInteract('headpat', id);
            this._soundEngine.playPat();
            sprite?.spawnParticle?.('💕');
            try {
                const res = await this._api.rpgInteract?.(id, 'pat');
                if (res?.state) this._rpgState = res.state;
                if (res?.leveledUp) {
                    this._soundEngine.playLevelUp();
                    sprite?.spawnParticle?.('⭐');
                    this._showBubble(id, res.message || '升级啦！', 3800);
                }
            } catch {
                // Ignore RPG errors.
            }
            break;
        }
        case 'quick-feed': {
            this._actionHub?.close();
            try {
                const res = await this._api.rpgInteract?.(id, 'feed', { foodId: 'dried-fish' });
                if (res?.state) this._rpgState = res.state;
                if (res?.ok) this._soundEngine.playFeed();
                const msg = resolveLocale(this._locale) === 'en-US'
                    ? (res?.messageEn || res?.message)
                    : res?.message;
                this._applyPetEffect(id, {
                    reaction: res?.ok ? 'happy' : 'nod',
                    particles: res?.ok ? ['🍰', '✨'] : ['🪙'],
                    bubble: msg || '好吃！',
                });
            } catch {
                this._openFeatureDrawer('care', id);
            }
            break;
        }
        case 'quick-dance': {
            this._actionHub?.close();
            const next = !sprite?.dancing;
            sprite?.setDancing?.(next);
            if (next) {
                const line = resolveLocale(this._locale) === 'en-US'
                    ? 'Dance party mode! ♪'
                    : '音乐起！跟着节奏摇摆起来♪';
                this._showBubble(id, line, 2600);
            }
            break;
        }
        case 'skit':
        case 'quick-skit':
            this._actionHub?.close();
            if (this._visible) this._director?.playSkit();
            break;
        case 'quick-quota':
            this._actionHub?.close();
            this._setPanelOpen(true);
            break;
        case 'quick-settings':
            this._actionHub?.close();
            this._openSettings();
            break;
        case 'toggle-wander':
            this._setWanderMode(!this._wanderMode);
            break;
        case 'hide-pet':
        case 'toggle-visible':
            this._actionHub?.close();
            this._featureDrawer?.close();
            this._setVisible(!this._visible);
            break;
        default:
            break;
        }
    }

    _openSettings(tab = null) {
        if (!this._settingsPanel)
            return;
        this._actionHub?.close();
        this._spotlight?.close();
        this._featureDrawer?.close();
        this._settingsPanel.updateState({
            uiState: this._uiState,
            skins: this._skins,
        });
        this._settingsPanel.open(tab);
        this._updateWindowFocusability();
        this._positionBubbles();
        this._refreshHitTest();
    }

    _closeSettings() {
        if (!this._settingsPanel?.isOpen)
            return;
        this._settingsPanel.close();
    }

    _buildBubbles() {
        for (const id of this._petIds) {
            const el = document.createElement('div');
            el.className = `ai-pet-speech-bubble ai-pet-speech-${id} is-hidden`;
            this._stage.appendChild(el);
            this._bubbles.set(id, { el, hideTimer: null, fadeTimer: null, active: false });
        }
    }

    _bindGlobalEvents() {
        this._globalAbort?.abort();
        this._globalAbort = new AbortController();
        const { signal } = this._globalAbort;

        const handleMove = event => {
            this._lastMouse = { x: event.clientX, y: event.clientY };
            this._updateHoverFromPoint(event.clientX, event.clientY);
            this._setMouseInteractive(this._isPointInteractive(event.clientX, event.clientY));
        };

        window.addEventListener('mousemove', handleMove, { passive: true, signal });
        window.addEventListener('pointermove', event => {
            handleMove(event);
            if (this._pointer)
                this._onPointerMove(event);
        }, { signal });
        window.addEventListener('pointerup', event => {
            if (this._pointer)
                this._onPointerUp(event);
        }, { signal });
        window.addEventListener('pointercancel', () => {
            if (this._pointer) {
                this._cancelPointer(true);
                this._restorePosition(false);
                this._syncCard();
                this._refreshHitTest();
            }
        }, { signal });
        document.addEventListener('mouseleave', () => {
            if (this._pointer)
                return;
            this._lastMouse = null;
            if (this._hoveredPetId !== null || this._cardHovered) {
                this._hoveredPetId = null;
                this._cardHovered = false;
                this._syncCard();
            }
            if (!this._settingsPanel?.isOpen && !this._featureDrawer?.isOpen && !this._actionHub?.isOpen && !this._spotlight?.isOpen)
                this._setMouseInteractive(false);
        }, { signal });
        window.addEventListener('blur', () => {
            if (this._pointer) {
                this._cancelPointer(true);
                this._restorePosition(false);
                this._syncCard();
            }
            this._hoveredPetId = null;
            this._cardHovered = false;
            this._syncCard();
            if (!this._settingsPanel?.isOpen && !this._featureDrawer?.isOpen && !this._spotlight?.isOpen)
                this._setMouseInteractive(false);
        }, { signal });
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
            if (this._spotlight?.isOpen) {
                event.preventDefault();
                this._spotlight.close();
                return;
            }
            if (this._actionHub?.isOpen) {
                event.preventDefault();
                this._actionHub.close();
                return;
            }
            if (this._featureDrawer?.isOpen) {
                event.preventDefault();
                this._featureDrawer.close();
                return;
            }
            if (this._settingsPanel?.isOpen) {
                event.preventDefault();
                this._closeSettings();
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
        }, { signal });
        window.addEventListener('resize', () => {
            this._handleWorkAreaChanged({
                x: 0,
                y: 0,
                width: window.innerWidth,
                height: window.innerHeight,
            });
        }, { signal });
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

        if (typeof this._api.onCursorPos === 'function') {
            this._unsubs.push(this._api.onCursorPos(pt => {
                if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y))
                    return;
                this._lastMouse = { x: pt.x, y: pt.y };
                this._updateHoverFromPoint(pt.x, pt.y);
                this._setMouseInteractive(this._isPointInteractive(pt.x, pt.y));
            }));
        }

        if (typeof this._api.onAgentActivity === 'function') {
            this._unsubs.push(this._api.onAgentActivity(event => {
                this._handleAgentActivity(event);
            }));
        }

        if (typeof this._api.onSkinsUpdated === 'function') {
            this._unsubs.push(this._api.onSkinsUpdated(skins => {
                if (!Array.isArray(skins))
                    return;
                this._skins = buildSkinCatalog(skins);
                this._applyAllPetSkins();
                this._settingsPanel?.updateState({ skins: this._skins });
            }));
        }

        if (typeof this._api.onAchievementUnlocked === 'function') {
            this._unsubs.push(this._api.onAchievementUnlocked(payload => {
                if (!payload?.newlyUnlocked?.length) return;
                this._achievementsState = payload.state ?? this._achievementsState;
                if (payload.rpgState) this._rpgState = payload.rpgState;
                this._soundEngine.playLevelUp();
                const first = payload.newlyUnlocked[0];
                const title = resolveLocale(this._locale) === 'en-US'
                    ? `🏆 Achievement: ${first.en} (+${payload.bonusCoins || first.rewardCoins} coins)`
                    : `🏆 解锁成就：${first.zh}（+${payload.bonusCoins || first.rewardCoins} 金币）`;
                this._applyPetEffect(this._primaryId, {
                    reaction: 'celebrate',
                    particles: ['🏆', '✨', '🪙'],
                    bubble: title,
                    bubbleDuration: 4500,
                });
                this._studioView?.refresh?.();
            }));
        }

        if (typeof this._api.onUiStateSynced === 'function') {
            this._unsubs.push(this._api.onUiStateSynced(nextUi => {
                if (!nextUi || typeof nextUi !== 'object')
                    return;
                this._applyUiPatchLocally(nextUi, false);
                this._settingsPanel?.updateState({ uiState: this._uiState });
            }));
        }
    }

    _applyUiPatchLocally(patch, persist = true) {
        if (!patch || typeof patch !== 'object')
            return;

        this._uiState = { ...this._uiState, ...patch };

        if (Object.hasOwn(patch, 'visible') && typeof patch.visible === 'boolean')
            this._setVisible(patch.visible, persist);
        if (Object.hasOwn(patch, 'autoSkit') && typeof patch.autoSkit === 'boolean')
            this._setAutoSkit(patch.autoSkit, persist);
        if (Object.hasOwn(patch, 'quietSkit') && typeof patch.quietSkit === 'boolean')
            this._setQuietSkit(patch.quietSkit, persist);
        if (Object.hasOwn(patch, 'wanderMode') && typeof patch.wanderMode === 'boolean')
            this._setWanderMode(patch.wanderMode, persist);
        if (Object.hasOwn(patch, 'activityZone') && typeof patch.activityZone === 'string')
            this._setActivityZone(patch.activityZone);
        if (Object.hasOwn(patch, 'size') && Number.isFinite(patch.size))
            this._setSize(patch.size, persist);
        if (Object.hasOwn(patch, 'stealFocus') && typeof patch.stealFocus === 'boolean') {
            this._stealFocus = patch.stealFocus;
            this._updateWindowFocusability();
        }
        if (Object.hasOwn(patch, 'locale') && typeof patch.locale === 'string')
            this._applyLocale(patch.locale);
        if (Object.hasOwn(patch, 'timeZone') && typeof patch.timeZone === 'string')
            this._applyTimeZone(patch.timeZone);
        if (Object.hasOwn(patch, 'lowQuotaThreshold') && Number.isFinite(patch.lowQuotaThreshold))
            this._applyLowQuotaThreshold(patch.lowQuotaThreshold);
        if (Object.hasOwn(patch, 'skinByPet') && patch.skinByPet && typeof patch.skinByPet === 'object') {
            this._skinByPet = { ...this._skinByPet, ...patch.skinByPet };
            this._applyAllPetSkins();
        } else if (Object.hasOwn(patch, 'skinId') && typeof patch.skinId === 'string') {
            this._applySkin(patch.skinId);
        }
        if (Object.hasOwn(patch, 'enabledProviders')) {
            const nextIds = getActiveProviderIds(this._flavor, patch.enabledProviders);
            this._rebuildPets(nextIds);
        }
        this._applyAudioAndWellnessFromUi(patch);
    }

    _handleAgentActivity(event) {
        if (!event || typeof event.agent !== 'string')
            return;
        const agent = event.agent.toLowerCase();
        this._activityStates[agent] = event;

        const sprite = this._sprites.get(agent);
        sprite?.setActivity?.(event.state, event.detail || event.task || '');
        this._director?.handleAgentActivity?.(event);
        this._cardDetails?.updateActivities(this._activityStates);
        this._panelDetails?.updateActivities(this._activityStates);
    }

    _applyAllActivities() {
        for (const [agent, event] of Object.entries(this._activityStates)) {
            if (!event || typeof event !== 'object')
                continue;
            const sprite = this._sprites.get(agent);
            sprite?.setActivity?.(event.state, event.detail || event.task || '');
        }
        this._cardDetails?.updateActivities(this._activityStates);
        this._panelDetails?.updateActivities(this._activityStates);
    }

    _handleWorkAreaChanged(workArea) {
        this._workArea = this._toLocalArea(workArea);
        if (Array.isArray(workArea?.displays)) {
            this._settingsPanel?.updateState({ displays: workArea.displays });
        }
        this._walker?.pause();
        const cancelledDrag = this._cancelPointer(true);
        this._restorePosition(!cancelledDrag);
        this._refreshHitTest();
    }

    _handleCommand(command) {
        if (!command || typeof command !== 'object')
            return;
        switch (command.type) {
        case 'toggle-spotlight':
            if (!this._visible) this._setVisible(true);
            this._toggleSpotlight(command.petId || this._primaryId);
            break;
        case 'toggle-action-hub':
            if (!this._visible) this._setVisible(true);
            void this._openActionHub(command.petId || this._primaryId);
            break;
        case 'open-chat':
            if (!this._visible) this._setVisible(true);
            this._openFeatureDrawer('chat', command.petId || this._primaryId);
            break;
        case 'open-quota-panel':
            this._setPanelOpen(!this._panelOpen);
            break;
        case 'open-settings':
            this._openSettings(command.tab ?? null);
            break;
        case 'open-diagnostics':
            this._openSettings('hooks');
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
        case 'set-skin':
            if (typeof command.skinId === 'string') {
                this._applySkin(command.skinId);
                this._uiState.skinId = this._skinId;
                this._persistUiState({ skinId: this._skinId });
                this._settingsPanel?.updateState({ uiState: this._uiState });
            }
            break;
        case 'set-locale':
            if (typeof command.locale === 'string') {
                this._applyLocale(command.locale);
                this._uiState.locale = command.locale;
                this._persistUiState({ locale: command.locale });
                this._settingsPanel?.updateState({ uiState: this._uiState });
            }
            break;
        case 'set-providers':
            if (Array.isArray(command.providers) || command.providers === null) {
                const nextIds = getActiveProviderIds(this._flavor, command.providers);
                this._uiState.enabledProviders = command.providers;
                this._rebuildPets(nextIds);
                this._persistUiState({ enabledProviders: command.providers });
                this._settingsPanel?.updateState({ uiState: this._uiState });
            }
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
        this._previewPreset = isLive ? null : preset;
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
            const depleted = buildPreviewProviders(this._petIds, 'depleted', this._lowQuotaThreshold);
            this._applyQuotaProviders(depleted);
            this._previewResetTimer = setTimeout(() => {
                this._previewResetTimer = null;
                if (this._previewName === (name ?? preset)) {
                    const idle = buildPreviewProviders(this._petIds, 'idle', this._lowQuotaThreshold);
                    this._applyQuotaProviders(idle);
                }
            }, PREVIEW_RESET_DELAY_MS);
        } else {
            const providers = buildPreviewProviders(this._petIds, preset, this._lowQuotaThreshold);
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
        this._providers.clear();
        const moods = {};
        const resolvedLocale = resolveLocale(this._locale);

        for (const provider of list) {
            if (!provider?.id)
                continue;
            this._providers.set(provider.id, provider);
            const sprite = this._sprites.get(provider.id);
            if (!sprite)
                continue;
            const mood = petMood(provider, this._lowQuotaThreshold);
            moods[provider.id] = mood;
            sprite.setMood(mood);
            sprite.element.setAttribute('aria-label', `${provider.label} (${moodAriaLabel(mood, resolvedLocale)})`);
        }

        this._panelDetails.render(list);
        this._syncCard();
        this._director.updateQuotaData?.(list, this._lowQuotaThreshold);
        this._director.updateMoods(moods, this._providers.get('codex')?.resetCards ?? null);
    }

    _applyResets(providers, announce) {
        const map = providers && typeof providers === 'object' ? providers : {};
        this._lastResets = map;
        this._cardDetails.updateResets(map);
        this._panelDetails.updateResets(map);
        this._director.updateResets(map, announce);
        if (!this._cardEl.classList.contains('is-hidden'))
            this._positionCard();
    }

    _tick() {
        this._cardDetails.tick();
        this._panelDetails.tick();
    }

    async _triggerRefresh() {
        if (this._refreshing)
            return;
        this._refreshing = true;
        if (this._refreshBtn) {
            this._refreshBtn.disabled = true;
            this._refreshBtn.textContent = t('quota.refreshing', {}, this._locale);
        }
        try {
            await this._api.refreshNow();
        } catch (error) {
            console.error('[renderer] Refresh failed:', error);
        } finally {
            this._refreshing = false;
            if (this._refreshBtn) {
                this._refreshBtn.disabled = false;
                this._refreshBtn.textContent = t('quota.refreshNow', {}, this._locale);
            }
        }
    }

    _setPanelOpen(open) {
        this._panelOpen = Boolean(open);
        this._panelEl.classList.toggle('is-hidden', !this._panelOpen);
        if (this._panelOpen)
            this._panelDetails.tick();
        this._positionBubbles();
        this._refreshHitTest();
    }

    _setVisible(visible, persist = true) {
        if (this._visible === visible)
            return;
        this._visible = visible;
        this._uiState.visible = visible;
        if (!visible) {
            this._toggleCursorChase(false);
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
        if (persist)
            this._persistUiState({ visible });
        this._notifyMenuState();
        this._refreshHitTest();
    }

    _setAutoSkit(enabled, persist = true) {
        if (this._autoSkit === enabled)
            return;
        this._autoSkit = enabled;
        this._uiState.autoSkit = enabled;
        this._director.setAutoSkit(enabled);
        if (persist)
            this._persistUiState({ autoSkit: enabled });
        this._notifyMenuState();
    }

    _setQuietSkit(enabled, persist = true) {
        if (this._quietSkit === enabled)
            return;
        this._quietSkit = enabled;
        this._uiState.quietSkit = enabled;
        this._director.setQuietSkit(enabled);
        if (persist)
            this._persistUiState({ quietSkit: enabled });
        this._notifyMenuState();
    }

    _setWanderMode(enabled, persist = true) {
        if (this._wanderMode === enabled)
            return;
        this._wanderMode = enabled;
        this._uiState.wanderMode = enabled;
        this._syncWalker();
        if (persist)
            this._persistUiState({ wanderMode: enabled });
        this._notifyMenuState();
    }

    _setSize(rawSize, persist = true) {
        const size = normalizeSize(rawSize);
        const previous = this._size;
        if (size === previous)
            return;

        this._walker.pause();
        if (this._cancelPointer(true))
            this._restorePosition(false);

        const primary = this._sprites.get(this._primaryId);
        if (!primary)
            return;

        const primaryPos = primary.getPosition();
        const area = this._workArea;
        const count = this._petIds.length;
        this._size = size;
        this._uiState.size = size;

        for (const sprite of this._sprites.values())
            sprite.setSize(size);

        if (area) {
            const leftEdge = area.x + MARGIN;
            const topEdge = area.y + MARGIN;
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

            if (count === 1) {
                primary.setPosition(
                    clamp(anchoredGroupX(primaryPos.x), leftEdge, Math.max(leftEdge, right - size)),
                    clamp(anchoredY(primaryPos.y), topEdge, Math.max(topEdge, bottom - size)),
                );
            } else {
                const ordered = this._petIds.map(id => this._sprites.get(id)).filter(Boolean);
                const sorted = [...ordered].sort((a, b) => a.getPosition().x - b.getPosition().x);
                const rowY = sorted[0].getPosition().y;
                const isSideBySideRow = sorted.every((sp, idx) => {
                    const pos = sp.getPosition();
                    if (pos.y !== rowY)
                        return false;
                    return idx === 0 || Math.abs(pos.x - sorted[idx - 1].getPosition().x - previous) <= 2;
                });

                if (isSideBySideRow) {
                    const groupLeft = clamp(
                        anchoredGroupX(sorted[0].getPosition().x),
                        leftEdge,
                        Math.max(leftEdge, right - count * size),
                    );
                    const nextY = clamp(anchoredY(rowY), topEdge, Math.max(topEdge, bottom - size));
                    sorted.forEach((sp, idx) => {
                        sp.setPosition(
                            clamp(groupLeft + idx * size, leftEdge, Math.max(leftEdge, right - size)),
                            nextY,
                        );
                    });
                } else {
                    for (const sprite of ordered) {
                        const pos = sprite.getPosition();
                        sprite.setPosition(
                            clamp(pos.x + previous >= right ? right - size : pos.x, leftEdge, Math.max(leftEdge, right - size)),
                            clamp(anchoredY(pos.y), topEdge, Math.max(topEdge, bottom - size)),
                        );
                    }
                }
            }
        }

        this._walker.setArea(area, primary.getPosition().x, size, { zone: this._activityZone });
        this._repositionActionHub();
        this._syncCard();
        this._positionBubbles();
        if (persist) {
            this._persistUiState({
                position: this._savedPosition,
                size,
            });
        }
        this._notifyMenuState();
        this._refreshHitTest();
    }

    _setActivityZone(zone) {
        if (!zone || zone === this._activityZone)
            return;
        this._activityZone = zone;
        this._uiState.activityZone = zone;
        this._walker?.setZone?.(zone);
        if (this._workArea) {
            const bounds = computeActivityZoneBounds(this._workArea, this._size, zone, this._petIds.length);
            if (bounds) {
                for (const id of this._petIds) {
                    const sprite = this._sprites.get(id);
                    if (!sprite)
                        continue;
                    const pos = sprite.getPosition();
                    const nx = clamp(pos.x, bounds.left, bounds.right);
                    const ny = bounds.lockBottom ? bounds.bottom : clamp(pos.y, bounds.top, bounds.bottom);
                    sprite.setPosition(Math.round(nx), Math.round(ny));
                    this._savedPositions[id] = { x: Math.round(nx), y: Math.round(ny) };
                }
                const primaryPos = this._sprites.get(this._primaryId)?.getPosition();
                if (primaryPos) {
                    this._savedPosition = { x: Math.round(primaryPos.x), y: Math.round(primaryPos.y) };
                }
            }
        }
        this._restorePosition(true);
        this._syncWalker();
        this._setMouseInteractive(true);
        this._syncCursorTracking();
        this._refreshHitTest();
    }

    _zoneClampedArea(area) {
        if (!area)
            return null;
        const bounds = computeActivityZoneBounds(area, this._size, this._activityZone, this._petIds.length);
        if (!bounds)
            return area;
        return {
            x: bounds.left - MARGIN,
            y: bounds.top - MARGIN,
            width: (bounds.right - bounds.left) + this._size + MARGIN * 2,
            height: (bounds.bottom - bounds.top) + this._size + MARGIN * 2,
        };
    }

    _fitPosition(x, y, area, snap = false) {
        const count = Math.max(1, this._petIds.length);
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
        return { x: Math.round(x), y: Math.round(y) };
    }

    _place(x, y, area, snap = false) {
        const pos = this._fitPosition(x, y, area, snap);
        const left = area.x + MARGIN;
        const maxSingleX = Math.max(left, area.x + area.width - this._size - MARGIN);
        for (let i = 0; i < this._petIds.length; i += 1) {
            const sprite = this._sprites.get(this._petIds[i]);
            if (!sprite)
                continue;
            sprite.setTranslation(0, 0);
            sprite.setPosition(clamp(pos.x + i * this._size, left, maxSingleX), pos.y);
        }
        this._repositionActionHub();
    }

    _fitSinglePosition(x, y, area, snap = false) {
        const left = area.x + MARGIN;
        const top = area.y + MARGIN;
        const right = Math.max(left, area.x + area.width - this._size - MARGIN);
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
        return { x: Math.round(x), y: Math.round(y) };
    }

    _placeSingle(petId, x, y, area, snap = false) {
        const sprite = this._sprites.get(petId);
        if (!sprite || !area)
            return null;
        const pos = this._fitSinglePosition(x, y, area, snap);
        sprite.setTranslation(0, 0);
        sprite.setPosition(pos.x, pos.y);
        this._repositionActionHub();
        return pos;
    }

    _restorePosition(keepCurrent = false) {
        const area = this._workArea;
        if (!area) {
            this._walker.setArea(null, 0, this._size);
            this._syncCard();
            return;
        }
        const count = Math.max(1, this._petIds.length);
        const fallback = {
            x: area.x + area.width - count * this._size - MARGIN,
            y: area.y + area.height - this._size - MARGIN,
        };
        const baseTarget = this._savedPosition ?? fallback;
        const primary = this._sprites.get(this._primaryId);
        if (!primary)
            return;
        const zoneArea = this._zoneClampedArea(area) ?? area;

        if (!keepCurrent) {
            const hasIndividual = this._petIds.some(id => Boolean(this._savedPositions[id]));
            if (hasIndividual) {
                const defaultBase = this._fitPosition(baseTarget.x, baseTarget.y, zoneArea);
                for (let i = 0; i < this._petIds.length; i += 1) {
                    const id = this._petIds[i];
                    const saved = this._savedPositions[id] ?? {
                        x: defaultBase.x + i * this._size,
                        y: defaultBase.y,
                    };
                    this._placeSingle(id, saved.x, saved.y, zoneArea, false);
                }
            } else {
                this._place(baseTarget.x, baseTarget.y, zoneArea);
            }
        } else {
            const bounds = computeActivityZoneBounds(area, this._size, this._activityZone, this._petIds.length);
            if (bounds) {
                for (const sprite of this._sprites.values()) {
                    const pos = sprite.getPosition();
                    sprite.setPosition(
                        clamp(pos.x, bounds.left, bounds.right),
                        bounds.lockBottom ? bounds.bottom : clamp(pos.y, bounds.top, bounds.bottom),
                    );
                }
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
        }

        this._walker.setArea(area, primary.getPosition().x, this._size, { zone: this._activityZone });
        this._repositionActionHub();
        this._syncCard();
        this._positionBubbles();
    }

    _onInteract(kind, providerId) {
        if (kind === 'pin') {
            this._pinnedProvider = null;
            this._dismissed = true;
            this._hideCard();
        } else if (kind === 'headpat') {
            const provider = this._providers.get(providerId);
            const remaining = provider
                ? (petMood(provider, this._lowQuotaThreshold) === 'low'
                    ? lowRemaining(provider)
                    : fiveHourRemaining(provider))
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
            sprite.element.focus({ preventScroll: true });
            this._onInteract('pin', providerId);
            return;
        }

        if (event.button !== 0)
            return;

        event.preventDefault();
        event.stopPropagation();

        const pos = sprite.getPosition();
        const trans = sprite.getTranslation();
        this._pointer = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: pos.x + trans.x,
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
        sprite.element.focus({ preventScroll: true });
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
            this._sprites.get(pointer.providerId)?.setTranslation(0, 0);
            this._director.beginDrag(pointer.providerId);
            this._syncCard();
        }

        if (!pointer.dragged)
            return;

        const area = this._workArea;
        if (area) {
            const movedPos = this._placeSingle(pointer.providerId, pointer.originX + dx, pointer.originY + dy, area, false);
            if (movedPos) {
                pointer.distance = Math.max(
                    pointer.distance,
                    Math.hypot(movedPos.x - pointer.originX, movedPos.y - pointer.originY),
                );
            }
        }

        const time = event.timeStamp || performance.now();
        const velocity = (event.clientX - pointer.lastX) / Math.max(1, time - pointer.lastTime);
        this._director.dragTilt(clamp(velocity * 10, -15, 15), pointer.providerId);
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
        let finalPos = null;
        if (pointer.dragged && area) {
            finalPos = this._placeSingle(pointer.providerId, pointer.originX + dx, pointer.originY + dy, area, true);
            if (finalPos) {
                pointer.distance = Math.max(
                    pointer.distance,
                    Math.hypot(finalPos.x - pointer.originX, finalPos.y - pointer.originY),
                );
            }
        }

        this._cancelPointer(false);

        if (!pointer.dragged) {
            const now = performance.now();
            const isDouble = this._lastPetClick.id === pointer.providerId &&
                now - this._lastPetClick.at < 340;
            this._lastPetClick = { id: pointer.providerId, at: now };
            if (isDouble) {
                this._actionHub?.close();
                this._onInteract('headpat', pointer.providerId);
                this._sprites.get(pointer.providerId)?.spawnParticle?.('💕');
                this._api.rpgInteract?.(pointer.providerId, 'pat')
                    ?.then?.(res => { if (res?.state) this._rpgState = res.state; })
                    ?.catch?.(() => {});
            } else {
                void this._openActionHub(pointer.providerId);
            }
        } else {
            const draggedSprite = this._sprites.get(pointer.providerId);
            const bounds = computeActivityZoneBounds(area, this._size, this._activityZone, this._petIds.length);
            const rawPos = finalPos ?? draggedSprite?.getPosition();
            if (rawPos && draggedSprite) {
                const clampedX = bounds ? clamp(rawPos.x, bounds.left, bounds.right) : rawPos.x;
                const clampedY = bounds
                    ? (bounds.lockBottom ? bounds.bottom : clamp(rawPos.y, bounds.top, bounds.bottom))
                    : rawPos.y;
                draggedSprite.setPosition(Math.round(clampedX), Math.round(clampedY));
                this._savedPositions[pointer.providerId] = { x: Math.round(clampedX), y: Math.round(clampedY) };
            }
            const primaryPos = this._sprites.get(this._primaryId)?.getPosition();
            if (primaryPos) {
                this._walker.setArea(area, primaryPos.x, this._size, { zone: this._activityZone });
                this._savedPosition = { x: Math.round(primaryPos.x), y: Math.round(primaryPos.y) };
            }
            this._persistUiState({
                position: this._savedPosition,
                positions: this._savedPositions,
            });
            this._director.endDrag(pointer.distance, false, pointer.providerId);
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
            this._pointer !== null || this._director.busy ||
            Boolean(this._actionHub?.isOpen) || this._cursorChase;
        const pinnedSprite = this._pinnedProvider ? this._sprites.get(this._pinnedProvider) : null;
        const cardVisible = !this._cardEl.classList.contains('is-hidden');
        const cardSprite = cardVisible && this._cardProvider
            ? this._sprites.get(this._cardProvider.id)
            : null;
        this._walker.sync(
            blocked,
            sprite => sprite.id === this._hoveredPetId || sprite === pinnedSprite || sprite === cardSprite || sprite.dancing,
        );
    }

    _syncCard(waitForHover = true) {
        this._syncWalker();
        if (this._cardHideTimer !== null) {
            clearTimeout(this._cardHideTimer);
            this._cardHideTimer = null;
        }

        if (!this._visible || this._pointer || this._dismissed || !this._providers.size || this._actionHub?.isOpen) {
            this._hideCard();
            return;
        }

        const cardVisible = !this._cardEl.classList.contains('is-hidden');
        const hovered = this._hoveredPetId;
        const cardHovered = this._cardHovered && cardVisible && this._isCardInteractive();

        if (waitForHover && !hovered && !cardHovered && cardVisible) {
            this._cardHideTimer = setTimeout(() => {
                this._cardHideTimer = null;
                this._syncCard(false);
            }, CARD_HIDE_DELAY_MS);
            this._syncCursorTracking();
            return;
        }

        const providerId = hovered ?? (cardHovered ? this._cardProvider?.id : null);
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
        this._syncCursorTracking();
        this._refreshHitTest();
    }

    _isCardInteractive() {
        return Boolean(this._cardEl && this._cardEl.querySelector('button, a'));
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
        const { el } = bubble;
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
            obstacles.push({ x: rect.left, y: rect.top, width: rect.width, height: rect.height });
        }
        if (this._panelOpen && !this._panelEl.classList.contains('is-hidden')) {
            const rect = this._panelEl.getBoundingClientRect();
            obstacles.push({ x: rect.left, y: rect.top, width: rect.width, height: rect.height });
        }
        if (this._spotlight?.isOpen && !this._spotlight.element.classList.contains('is-hidden')) {
            const rect = this._spotlight.element.getBoundingClientRect();
            obstacles.push({ x: rect.left, y: rect.top, width: rect.width, height: rect.height });
        }

        if (this._settingsPanel?.isOpen && !this._settingsPanel.element.classList.contains('is-hidden')) {
            const rect = this._settingsPanel.element.getBoundingClientRect();
            obstacles.push({ x: rect.left, y: rect.top, width: rect.width, height: rect.height });
        }

        const pets = [...this._sprites.values()]
            .filter(sprite => sprite.visible)
            .map(sprite => {
                const p = sprite.getPosition();
                const tr = sprite.getTranslation();
                return { x: p.x + tr.x, y: p.y + tr.y, width: size, height: size };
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
                            best = { x, y, width, height };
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

        if (this._spotlight?.isOpen &&
            pointInRect(clientX, clientY, this._spotlight.element.getBoundingClientRect())) {
            if (this._hoveredPetId !== null || this._cardHovered) {
                this._hoveredPetId = null;
                this._cardHovered = false;
                this._syncCard();
            }
            return;
        }

        if (this._settingsPanel?.isOpen &&
            pointInRect(clientX, clientY, this._settingsPanel.element.getBoundingClientRect())) {
            if (this._hoveredPetId !== null || this._cardHovered) {
                this._hoveredPetId = null;
                this._cardHovered = false;
                this._syncCard();
            }
            return;
        }

        if ((this._featureDrawer?.isOpen &&
            pointInRect(clientX, clientY, this._featureDrawer.element.getBoundingClientRect())) ||
            (this._actionHub?.isOpen &&
                pointInRect(clientX, clientY, this._actionHub.element.getBoundingClientRect()))) {
            if (this._hoveredPetId !== null || this._cardHovered) {
                this._hoveredPetId = null;
                this._cardHovered = false;
                this._syncCard();
            }
            return;
        }

        let hoveredPet = null;
        if (this._visible && !this._spotlight?.isOpen) {
            for (const [id, sprite] of this._sprites) {
                if (sprite.visible && pointInRect(clientX, clientY, sprite.element.getBoundingClientRect(), PET_HOVER_PROXIMITY_PX)) {
                    hoveredPet = id;
                    break;
                }
            }
        }

        const cardVisible = !this._cardEl.classList.contains('is-hidden');
        const overCard = cardVisible && this._isCardInteractive() &&
            pointInRect(clientX, clientY, this._cardEl.getBoundingClientRect());

        if (hoveredPet !== this._hoveredPetId || overCard !== this._cardHovered) {
            if (hoveredPet)
                this._dismissed = false;
            this._hoveredPetId = hoveredPet;
            this._cardHovered = overCard;
            this._syncCard();
        } else if (cardVisible && !hoveredPet && !overCard && this._cardHideTimer === null) {
            this._syncCard(false);
        }
    }

    _isPointInteractive(clientX, clientY) {
        if (this._pointer !== null)
            return true;

        if (this._spotlight?.isOpen && !this._spotlight.element.classList.contains('is-hidden')) {
            if (pointInRect(clientX, clientY, this._spotlight.element.getBoundingClientRect()))
                return true;
        }

        if (this._settingsPanel?.isOpen && !this._settingsPanel.element.classList.contains('is-hidden')) {
            if (pointInRect(clientX, clientY, this._settingsPanel.element.getBoundingClientRect()))
                return true;
        }

        if (this._featureDrawer?.isOpen && !this._featureDrawer.element.classList.contains('is-hidden')) {
            if (pointInRect(clientX, clientY, this._featureDrawer.element.getBoundingClientRect()))
                return true;
        }

        if (this._actionHub?.isOpen && !this._actionHub.element.classList.contains('is-hidden')) {
            if (pointInRect(clientX, clientY, this._actionHub.element.getBoundingClientRect()))
                return true;
        }

        if (this._panelOpen && !this._panelEl.classList.contains('is-hidden')) {
            if (pointInRect(clientX, clientY, this._panelEl.getBoundingClientRect()))
                return true;
        }

        if (!this._cardEl.classList.contains('is-hidden') && this._isCardInteractive()) {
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

    _hasOpenInteractivePopup() {
        return Boolean(
            this._actionHub?.isOpen ||
            this._featureDrawer?.isOpen ||
            this._settingsPanel?.isOpen ||
            this._spotlight?.isOpen ||
            this._panelOpen,
        );
    }

    _syncCursorTracking() {
        const cardVisible = Boolean(this._cardEl && !this._cardEl.classList.contains('is-hidden'));
        const shouldTrack = this._hasOpenInteractivePopup() || cardVisible || this._hoveredPetId !== null;
        if (shouldTrack === this._cursorTrackingActive)
            return;
        this._cursorTrackingActive = shouldTrack;
        this._api.setCursorTracking?.(shouldTrack);
    }

    _refreshHitTest() {
        this._syncCursorTracking();
        if (this._pointer !== null) {
            this._setMouseInteractive(true);
            return;
        }
        if (!this._lastMouse) {
            this._setMouseInteractive(this._hasOpenInteractivePopup());
            return;
        }
        this._setMouseInteractive(this._isPointInteractive(this._lastMouse.x, this._lastMouse.y));
    }

    _setMouseInteractive(interactive) {
        const nextIgnore = !interactive;
        if (nextIgnore === this._ignoreMouse)
            return;
        this._ignoreMouse = nextIgnore;
        this._api.setIgnoreMouseEvents(nextIgnore, { forward: true });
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
            locale: this._locale,
            skinId: this._skinId,
            enabledProviders: this._uiState.enabledProviders ?? null,
        });
    }

    destroy() {
        this._cancelPreviewReset();
        if (this._tickTimer !== null) {
            clearInterval(this._tickTimer);
            this._tickTimer = null;
        }
        if (this._wellnessTimer !== null) {
            clearInterval(this._wellnessTimer);
            this._wellnessTimer = null;
        }
        if (this._cardHideTimer !== null) {
            clearTimeout(this._cardHideTimer);
            this._cardHideTimer = null;
        }
        this._globalAbort?.abort();
        this._globalAbort = null;
        for (const unsub of this._unsubs)
            unsub?.();
        this._unsubs.length = 0;
        this._walker?.destroy();
        this._director?.destroy();
        for (const sprite of this._sprites.values())
            sprite.destroy();
        this._cardDetails?.destroy();
        this._panelDetails?.destroy();
        this._settingsPanel?.destroy();
        this._actionHub?.destroy();
        this._featureDrawer?.destroy();
        this._spotlight?.destroy();
        this._soundEngine?.destroy();
        if (this._chaseRafId !== null) {
            cancelAnimationFrame(this._chaseRafId);
            this._chaseRafId = null;
        }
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
        document.addEventListener('DOMContentLoaded', () => void bootstrapRenderer(), { once: true });
    else
        void bootstrapRenderer();
}
