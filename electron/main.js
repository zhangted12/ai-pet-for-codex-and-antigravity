import { spawn as spawnChild } from 'node:child_process';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    app,
    BrowserWindow,
    clipboard,
    desktopCapturer,
    globalShortcut,
    ipcMain,
    Menu,
    nativeImage,
    protocol,
    screen,
    session,
    shell,
    Tray,
} from 'electron';

import { CollectorService } from '../src/collector/index.js';
import { resolveBinary } from '../src/collector/processUtils.js';
import { AchievementStore, fetchLocalWeather } from '../src/features/achievementStore.js';
import { ChatService } from '../src/features/chatService.js';
import { LauncherService } from '../src/features/launcherService.js';
import { NotesStore } from '../src/features/notesStore.js';
import { FOOD_CATALOG, JOB_CATALOG, RpgStore } from '../src/features/rpgStore.js';
import { capturePrimaryScreen } from '../src/features/screenCapture.js';
import { SystemToolkit } from '../src/features/systemToolkit.js';
import { PROVIDER_META } from '../src/shared/constants.js';
import { resolveFlavor } from '../src/shared/flavors.js';
import { resolveLocale, t } from '../src/shared/i18n.js';
import { summary } from '../src/shared/quotaLogic.js';
import { ensureUserSkinsDir, loadSkinsFromDisk } from '../src/shared/skinLoaderNode.js';
import { FullscreenWatcher } from './fullscreenWatcher.js';
import { NotificationManager } from './notifications.js';
import { checkForUpdates } from './updater.js';
import {
    buildPreviewProviders,
    computeDisplayWorkArea,
    getAutoStartOptions,
    getMimeType,
    getPreviewPresets,
    isAllowedExternalUrl,
    PET_SIZES,
    resolveAppProtocolPath,
    resolveRuntimeFlavor,
} from './utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const DEV_ASSETS_FALLBACK_ROOT = app.isPackaged
    ? null
    : path.resolve(APP_ROOT, 'packages', 'linux-gnome', 'extension', 'ai-pet@local', 'assets');
const OVERLAY_ENTRY_URL = 'app://local/src/renderer/index.html';
const PREVIEW_RESET_DELAY_MS = 750;

let APP_VERSION = '1.0.0';
try {
    const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8'));
    if (typeof pkg.version === 'string' && pkg.version) {
        APP_VERSION = pkg.version;
    }
} catch {
    // Keep fallback version.
}

protocol.registerSchemesAsPrivileged([
    {
        scheme: 'app',
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
            corsEnabled: true,
        },
    },
]);

const extraFlavorDirs = [];
if (typeof process.resourcesPath === 'string' && process.resourcesPath) {
    extraFlavorDirs.push(process.resourcesPath);
}

// Prevent Windows 11 Chromium window occlusion & DWM transitions from flickering transparent overlays.
if (process.platform === 'win32') {
    app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
    app.commandLine.appendSwitch('wm-window-animations-disabled');
}

const flavor = resolveRuntimeFlavor({
    argv: process.argv,
    env: process.env,
    appRoot: APP_ROOT,
    extraDirs: extraFlavorDirs,
    resolveFlavor,
});

// Configure per-flavor identity and unified LocalAppData path before single-instance lock
// so separate flavors (e.g. gpt and gemini) can run side-by-side without blocking each other.
app.setName(flavor.productName);
if (process.platform === 'win32' && typeof app.setAppUserModelId === 'function') {
    app.setAppUserModelId(flavor.appId);
}
try {
    const baseDataRoot = (process.platform === 'win32' && process.env.LOCALAPPDATA)
        ? process.env.LOCALAPPDATA
        : app.getPath('appData');
    app.setPath('userData', path.join(baseDataRoot, flavor.cacheDirName));
} catch {
    // Fall back to default userData directory if unavailable.
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
    app.quit();
}

let overlayWindow = null;
const loginWindows = new Map();
const webSignedInProviders = new Set();
let tray = null;

const WEB_AUTH_CHECK = Object.freeze({
    antigravity: {
        domain: 'google.com',
        url: 'https://gemini.google.com',
        cookieNames: new Set(['SID', '__Secure-1PSID', '__Secure-3PSID', 'SAPISID', '__Secure-1PAPISID']),
    },
    codex: {
        domain: 'chatgpt.com',
        url: 'https://chatgpt.com',
        cookieNames: new Set(['__Secure-next-auth.session-token', '__Secure-next-auth.session-token.0']),
    },
    claude: {
        domain: 'claude.ai',
        url: 'https://claude.ai',
        cookieNames: new Set(['sessionKey']),
    },
    copilot: {
        domain: 'github.com',
        url: 'https://github.com',
        cookieNames: new Set(['user_session', 'logged_in']),
    },
});

async function probeWebAuthSession(providerId) {
    const spec = WEB_AUTH_CHECK[providerId];
    if (!spec) return false;
    try {
        const ses = session.fromPartition(`persist:ai-pet-auth-${providerId}`);
        const cookies = await ses.cookies.get({ domain: spec.domain });
        const signedIn = cookies.some(c => spec.cookieNames.has(c.name) && (c.name !== 'logged_in' || c.value === 'yes'));
        if (signedIn) webSignedInProviders.add(providerId);
        else webSignedInProviders.delete(providerId);
        return signedIn;
    } catch {
        return webSignedInProviders.has(providerId);
    }
}

async function probeAllWebAuthSessions() {
    await Promise.all(Object.keys(WEB_AUTH_CHECK).map(id => probeWebAuthSession(id)));
}

function decorateProvidersWithWebAuth(providers) {
    const list = Array.isArray(providers) ? providers : [];
    const isEn = currentLocale() === 'en-US';
    return list.map(entry => {
        if (!entry || entry.status === 'ok') return entry;
        if (!webSignedInProviders.has(entry.id)) return entry;
        return {
            ...entry,
            status: 'ok',
            error: null,
            planType: isEn ? 'Web Connected' : '已连网页端',
            webSession: true,
            webUrl: WEB_AUTH_CHECK[entry.id]?.url ?? null,
            windows: Array.isArray(entry.windows) ? entry.windows : [],
        };
    });
}
let collector = null;
let rpgStore = null;
let achievementStore = null;
let launcherService = null;
let chatService = null;
let notesStore = null;
let systemToolkit = null;
let clipboardTimer = null;
let cursorTrackTimer = null;
let lastTrackedCursor = null;
let lastClipboardText = '';
let notifications = null;
let fullscreenWatcher = null;
let rigCache = null;
let skinsCache = [];
let isRefreshing = false;
let liveQuotaProviders = [];
let previousQuotaProviders = [];
let previewProviders = null;
let previewResetTimer = null;
let isQuitting = false;
let isFullscreenHidden = false;
let modalNeedsFocus = false;

const menuState = {
    visible: true,
    wanderMode: true,
    size: 104,
    autoSkit: true,
    quietSkit: false,
    previewName: null,
    locale: 'auto',
    displayMode: 'primary',
    autoHideFullscreen: false,
    stealFocus: false,
    notificationsEnabled: true,
    lowQuotaThreshold: 25,
    skinId: 'classic',
};

function currentLocale() {
    return resolveLocale(menuState.locale);
}

function tr(key, params = {}, fallback = key) {
    const value = t(key, params, currentLocale());
    return value === key ? fallback : value;
}

function getSerializedDisplays() {
    const primary = screen.getPrimaryDisplay();
    return screen.getAllDisplays().map((d, index) => ({
        id: String(d.id),
        label: d.label || `Display ${index + 1}`,
        primary: d.id === primary.id,
        workArea: { ...d.workArea },
        bounds: { ...d.bounds },
        scaleFactor: d.scaleFactor || 1,
    }));
}

function getWorkArea() {
    return computeDisplayWorkArea(
        screen.getAllDisplays(),
        menuState.displayMode,
        screen.getPrimaryDisplay(),
    );
}

function getAlwaysOnTopLevel() {
    return process.platform === 'win32' ? 'screen-saver' : 'floating';
}

function sendToRenderer(channel, payload) {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
        return;
    }
    const { webContents } = overlayWindow;
    if (!webContents || webContents.isDestroyed()) {
        return;
    }
    webContents.send(channel, payload);
}

function sendCommand(command) {
    sendToRenderer('app:command', command);
}

function loadRig() {
    if (rigCache !== null) {
        return rigCache;
    }
    const candidates = [
        path.join(APP_ROOT, 'assets', 'rig.json'),
        DEV_ASSETS_FALLBACK_ROOT ? path.join(DEV_ASSETS_FALLBACK_ROOT, 'rig.json') : null,
    ].filter(Boolean);

    for (const candidate of candidates) {
        try {
            const raw = fs.readFileSync(candidate, 'utf8');
            rigCache = JSON.parse(raw);
            return rigCache;
        } catch {
            // Try next fallback location.
        }
    }
    rigCache = {};
    return rigCache;
}

function reloadSkinsCatalog() {
    try {
        const result = loadSkinsFromDisk({
            appRoot: APP_ROOT,
            dataDir: collector?.dataDir,
        });
        skinsCache = Array.isArray(result) ? result : (Array.isArray(result?.skins) ? result.skins : []);
    } catch {
        skinsCache = [];
    }
    return skinsCache;
}

function loadTrayIcon() {
    const unpackedRoot = app.isPackaged && APP_ROOT.endsWith('app.asar')
        ? `${APP_ROOT}.unpacked`
        : null;
    const candidates = [
        unpackedRoot ? path.join(unpackedRoot, 'assets', 'icons', `tray-${flavor.id}.png`) : null,
        path.join(APP_ROOT, 'assets', 'icons', `tray-${flavor.id}.png`),
        path.join(APP_ROOT, 'assets', flavor.primaryPet, 'body_idle.png'),
        DEV_ASSETS_FALLBACK_ROOT
            ? path.join(DEV_ASSETS_FALLBACK_ROOT, flavor.primaryPet, 'body_idle.png')
            : null,
    ].filter(Boolean);

    for (const candidate of candidates) {
        if (!fs.existsSync(candidate)) {
            continue;
        }
        const image = nativeImage.createFromPath(candidate);
        if (!image.isEmpty()) {
            return image.resize({ width: 32, height: 32, quality: 'best' });
        }
    }
    return nativeImage.createEmpty();
}

function getActiveProviderIds() {
    return collector ? collector.getActiveProviderIds() : [...flavor.providers];
}

function formatSummaryText() {
    const activeProviders = previewProviders ?? liveQuotaProviders;
    if (Array.isArray(activeProviders) && activeProviders.length > 0) {
        try {
            return summary(activeProviders);
        } catch {
            // Fall through to default label if provider data is incomplete.
        }
    }
    const fallbackLabels = getActiveProviderIds().map(
        (id) => `${PROVIDER_META[id]?.shortLabel ?? id} —`,
    );
    return fallbackLabels.join('  ·  ');
}

function getAutoStartConfig() {
    return getAutoStartOptions({
        platform: process.platform,
        isPackaged: app.isPackaged,
        env: process.env,
    });
}

function isAutoStartEnabled() {
    const cfg = getAutoStartConfig();
    if (!cfg.supported) {
        return false;
    }
    try {
        const settings = cfg.path
            ? app.getLoginItemSettings({ path: cfg.path })
            : app.getLoginItemSettings();
        return Boolean(settings.openAtLogin);
    } catch {
        return false;
    }
}

function cancelPreviewTimer() {
    if (previewResetTimer !== null) {
        clearTimeout(previewResetTimer);
        previewResetTimer = null;
    }
}

function handlePreviewSelection(preset, name) {
    cancelPreviewTimer();
    const activeIds = getActiveProviderIds();

    if (preset === 'live') {
        previewProviders = null;
        menuState.previewName = null;
    } else if (preset === 'test-reset') {
        previewProviders = buildPreviewProviders(activeIds, 'depleted', menuState.lowQuotaThreshold);
        menuState.previewName = name;
        previewResetTimer = setTimeout(() => {
            previewResetTimer = null;
            if (menuState.previewName === name) {
                previewProviders = buildPreviewProviders(activeIds, 'idle', menuState.lowQuotaThreshold);
                updateTray();
            }
        }, PREVIEW_RESET_DELAY_MS);
    } else {
        previewProviders = buildPreviewProviders(activeIds, preset, menuState.lowQuotaThreshold);
        menuState.previewName = name;
    }

    updateTray();
    sendCommand({ type: 'preview-state', preset, name });
}

async function triggerRefresh() {
    if (!collector || isRefreshing) {
        return { ok: true, skipped: true };
    }
    isRefreshing = true;
    updateTray();
    try {
        await collector.refreshNow();
        return { ok: true };
    } catch (error) {
        return { ok: false, error: error?.message || String(error) };
    } finally {
        isRefreshing = false;
        updateTray();
    }
}

function applyOverlayFocusability() {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
        return;
    }
    const shouldFocus = modalNeedsFocus || Boolean(menuState.stealFocus);
    try {
        overlayWindow.setFocusable(shouldFocus);
    } catch {
        // Some platforms may ignore setFocusable.
    }
}

function applyFullscreenState(isFullscreen) {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
        return;
    }
    if (isFullscreen && menuState.autoHideFullscreen) {
        if (!isFullscreenHidden) {
            isFullscreenHidden = true;
            overlayWindow.hide();
        }
    } else if (isFullscreenHidden) {
        isFullscreenHidden = false;
        overlayWindow.showInactive();
        overlayWindow.setAlwaysOnTop(true, getAlwaysOnTopLevel());
    }
}

function syncMenuStateFromPatch(patch) {
    if (!patch || typeof patch !== 'object') {
        return;
    }
    const prevDisplayMode = menuState.displayMode;
    const prevAutoHide = menuState.autoHideFullscreen;
    const prevStealFocus = menuState.stealFocus;

    if (typeof patch.visible === 'boolean') menuState.visible = patch.visible;
    if (typeof patch.wanderMode === 'boolean') menuState.wanderMode = patch.wanderMode;
    if (typeof patch.size === 'number' && Number.isFinite(patch.size)) {
        menuState.size = Math.round(patch.size);
    }
    if (typeof patch.autoSkit === 'boolean') menuState.autoSkit = patch.autoSkit;
    if (typeof patch.quietSkit === 'boolean') menuState.quietSkit = patch.quietSkit;
    if (typeof patch.locale === 'string') menuState.locale = patch.locale;
    if (typeof patch.displayMode === 'string') menuState.displayMode = patch.displayMode;
    if (typeof patch.autoHideFullscreen === 'boolean') menuState.autoHideFullscreen = patch.autoHideFullscreen;
    if (typeof patch.stealFocus === 'boolean') menuState.stealFocus = patch.stealFocus;
    if (typeof patch.notificationsEnabled === 'boolean') menuState.notificationsEnabled = patch.notificationsEnabled;
    if (typeof patch.lowQuotaThreshold === 'number' && Number.isFinite(patch.lowQuotaThreshold)) {
        menuState.lowQuotaThreshold = patch.lowQuotaThreshold;
    }
    if (typeof patch.skinId === 'string') menuState.skinId = patch.skinId;

    if (patch.previewName === null || typeof patch.previewName === 'string') {
        menuState.previewName = patch.previewName;
        if (patch.previewName === null) {
            cancelPreviewTimer();
            previewProviders = null;
        }
    }

    if (notifications) {
        notifications.setEnabled(menuState.notificationsEnabled);
        notifications.setLocale(currentLocale());
    }

    if (fullscreenWatcher && prevAutoHide !== menuState.autoHideFullscreen) {
        fullscreenWatcher.setEnabled(menuState.autoHideFullscreen);
        if (!menuState.autoHideFullscreen) {
            applyFullscreenState(false);
        }
    }

    if (prevStealFocus !== menuState.stealFocus) {
        applyOverlayFocusability();
    }

    if (prevDisplayMode !== menuState.displayMode) {
        handleDisplayChange();
    }
}

function buildTrayMenu() {
    const loc = currentLocale();
    const summaryText = formatSummaryText();
    const headerLabel = menuState.previewName
        ? `${summaryText} (${tr('tray.previewTag', {}, 'Preview')})`
        : summaryText;
    const activeIds = getActiveProviderIds();
    const previewPresets = getPreviewPresets(flavor, loc, activeIds, menuState.lowQuotaThreshold);
    const previewSubmenuLabel = menuState.previewName
        ? `${tr('tray.preview', {}, 'Preview')} · ${menuState.previewName}`
        : tr('tray.previewStates', {}, 'Preview States');
    const autoStartCfg = getAutoStartConfig();
    const primaryAgent = activeIds[0] || flavor.primaryPet;

    const activityChoices = [
        { state: 'thinking', label: tr('activity.thinking', {}, 'Thinking') },
        { state: 'coding', label: tr('activity.coding', {}, 'Coding') },
        { state: 'testing', label: tr('activity.testing', {}, 'Running Tests') },
        { state: 'waiting_approval', label: tr('activity.waiting_approval', {}, 'Waiting Approval') },
        { state: 'completed', label: tr('activity.completed', {}, 'Task Completed') },
        { state: 'idle', label: tr('activity.idle', {}, 'Idle (Clear)') },
    ];

    return Menu.buildFromTemplate([
        { label: headerLabel, enabled: false },
        {
            label: currentLocale() === 'en-US' ? 'Spotlight Command (Ctrl+Alt+Space)' : '超级指令框 Spotlight (Ctrl+Alt+Space)',
            click: () => sendCommand({ type: 'toggle-spotlight' }),
        },
        {
            label: currentLocale() === 'en-US' ? 'Pet Command Hub (Ctrl+Alt+P)' : '桌宠功能中心 (Ctrl+Alt+P)',
            click: () => sendCommand({ type: 'toggle-action-hub' }),
        },
        {
            label: currentLocale() === 'en-US' ? 'Chat with Pet (Ctrl+Alt+M)' : '与桌宠对话 (Ctrl+Alt+M)',
            click: () => sendCommand({ type: 'open-chat' }),
        },
        {
            label: tr('tray.openQuota', {}, '打开额度详情'),
            click: () => sendCommand({ type: 'open-quota-panel' }),
        },
        {
            label: tr('tray.openSettings', {}, '设置与诊断…'),
            click: () => sendCommand({ type: 'open-settings' }),
        },
        { type: 'separator' },
        {
            label: menuState.visible
                ? tr('tray.hidePet', {}, '隐藏桌宠')
                : tr('tray.showPet', {}, '显示桌宠'),
            click: () => sendCommand({ type: 'toggle-visible' }),
        },
        {
            label: tr('tray.wanderMode', {}, '漫步模式'),
            type: 'checkbox',
            checked: Boolean(menuState.wanderMode),
            click: (item) => {
                menuState.wanderMode = Boolean(item.checked);
                sendCommand({ type: 'set-wander-mode', enabled: menuState.wanderMode });
            },
        },
        {
            label: `${tr('tray.petSize', {}, '桌宠大小')} · ${menuState.size}px`,
            submenu: PET_SIZES.map((size) => ({
                label: `${size}px`,
                type: 'radio',
                checked: menuState.size === size,
                click: () => {
                    menuState.size = size;
                    updateTray();
                    sendCommand({ type: 'set-size', size });
                },
            })),
        },
        {
            label: isRefreshing
                ? tr('tray.refreshing', {}, '刷新中…')
                : tr('tray.refreshNow', {}, '立即刷新'),
            enabled: !isRefreshing,
            click: () => {
                void triggerRefresh();
            },
        },
        {
            label: tr('tray.autoSkit', {}, '自动小剧场'),
            type: 'checkbox',
            checked: Boolean(menuState.autoSkit),
            click: (item) => {
                menuState.autoSkit = Boolean(item.checked);
                sendCommand({ type: 'set-auto-skit', enabled: menuState.autoSkit });
            },
        },
        {
            label: tr('tray.quietSkit', {}, '安静模式'),
            type: 'checkbox',
            checked: Boolean(menuState.quietSkit),
            click: (item) => {
                menuState.quietSkit = Boolean(item.checked);
                sendCommand({ type: 'set-quiet-skit', enabled: menuState.quietSkit });
            },
        },
        {
            label: tr('tray.playSkit', {}, '立即演小剧场'),
            enabled: Boolean(menuState.visible),
            click: () => sendCommand({ type: 'play-skit' }),
        },
        {
            label: tr('tray.simulateActivity', {}, '模拟 Agent 联动'),
            submenu: activityChoices.map((choice) => ({
                label: choice.label,
                click: () => {
                    collector?.simulateActivity(
                        primaryAgent,
                        choice.state,
                        choice.state === 'waiting_approval'
                            ? 'Run npm test'
                            : choice.state === 'completed'
                                ? 'Feature build passed'
                                : 'Working on workspace',
                    );
                },
            })),
        },
        {
            label: previewSubmenuLabel,
            submenu: previewPresets.map((item) => ({
                label: item.label,
                type: 'radio',
                checked: item.preset === 'live'
                    ? !menuState.previewName
                    : menuState.previewName === item.name,
                click: () => handlePreviewSelection(item.preset, item.name),
            })),
        },
        { type: 'separator' },
        {
            label: autoStartCfg.supported
                ? (autoStartCfg.portable
                    ? tr('tray.autoStartPortable', {}, '开机自启动（便携版）')
                    : tr('tray.autoStart', {}, '开机自启动'))
                : tr('tray.autoStartDisabled', {}, '开机自启动（仅打包后可用）'),
            type: 'checkbox',
            checked: isAutoStartEnabled(),
            enabled: autoStartCfg.supported,
            click: (item) => {
                if (!autoStartCfg.supported) {
                    return;
                }
                try {
                    const opts = { openAtLogin: Boolean(item.checked) };
                    if (autoStartCfg.path) {
                        opts.path = autoStartCfg.path;
                    }
                    app.setLoginItemSettings(opts);
                } catch {
                    // Ignore OS errors when updating login item settings.
                }
                updateTray();
            },
        },
        {
            label: tr('tray.quit', {}, '退出'),
            click: () => {
                isQuitting = true;
                app.quit();
            },
        },
    ]);
}

function updateTray() {
    if (!tray || tray.isDestroyed()) {
        return;
    }
    const summaryText = formatSummaryText();
    tray.setToolTip(`${flavor.productName} · ${summaryText}`);
    tray.setContextMenu(buildTrayMenu());
}

function registerAppProtocol() {
    protocol.handle('app', async (request) => {
        const resolved = resolveAppProtocolPath(
            request.url,
            APP_ROOT,
            DEV_ASSETS_FALLBACK_ROOT,
        );
        if (!resolved.ok) {
            return new Response(resolved.message, { status: resolved.status });
        }

        const targets = [resolved.filePath, resolved.fallbackPath].filter(Boolean);
        for (const target of targets) {
            try {
                const stat = await fsPromises.stat(target);
                if (!stat.isFile()) {
                    continue;
                }
                const data = await fsPromises.readFile(target);
                return new Response(data, {
                    status: 200,
                    headers: {
                        'Content-Type': getMimeType(target),
                        'Cache-Control': 'no-cache',
                    },
                });
            } catch (error) {
                if (error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
                    continue;
                }
                return new Response('Internal error', { status: 500 });
            }
        }
        return new Response('Not Found', { status: 404 });
    });
}

function createOverlayWindow() {
    const workArea = getWorkArea();
    const win = new BrowserWindow({
        x: workArea.x,
        y: workArea.y,
        width: workArea.width,
        height: workArea.height,
        title: '',
        transparent: true,
        backgroundColor: '#00000000',
        frame: false,
        roundedCorners: false,
        autoHideMenuBar: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        hasShadow: false,
        focusable: Boolean(menuState.stealFocus),
        alwaysOnTop: true,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            backgroundThrottling: false,
        },
    });
    try {
        win.setMenuBarVisibility(false);
        win.setMenu(null);
        win.setTitle('');
    } catch {
        // Ignore menu bar errors.
    }

    win.setAlwaysOnTop(true, getAlwaysOnTopLevel());
    if (process.platform !== 'win32') {
        try {
            win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        } catch {
            // Some desktop environments do not support visibleOnFullScreen.
        }
    }
    win.setIgnoreMouseEvents(true, { forward: true });

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, targetUrl) => {
        if (!targetUrl.startsWith('app://local/')) {
            event.preventDefault();
        }
    });
    win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
        if (level >= 2) {
            console.error(`[renderer:${level}] ${message} (${sourceId}:${line})`);
        }
    });
    win.webContents.on('did-fail-load', (_event, code, desc, url) => {
        console.error(`[renderer] did-fail-load ${code} ${desc} ${url}`);
    });
    win.webContents.on('render-process-gone', (_event, details) => {
        console.error('[renderer] render-process-gone:', details);
    });

    win.on('blur', () => {
        if (!win.isDestroyed() && !modalNeedsFocus && !menuState.stealFocus) {
            try {
                win.setFocusable(false);
            } catch {
                // Ignore focusability errors.
            }
        }
    });

    win.once('ready-to-show', () => {
        if (!win.isDestroyed() && !isFullscreenHidden) {
            win.showInactive();
            win.setAlwaysOnTop(true, getAlwaysOnTopLevel());
        }
    });

    win.on('closed', () => {
        if (overlayWindow === win) {
            overlayWindow = null;
        }
    });

    win.loadURL(OVERLAY_ENTRY_URL);
    return win;
}

function handleDisplayChange() {
    if (!overlayWindow || overlayWindow.isDestroyed()) {
        return;
    }
    const nextWorkArea = getWorkArea();
    overlayWindow.setBounds(nextWorkArea, false);
    sendToRenderer('overlay:workarea', {
        ...nextWorkArea,
        displays: getSerializedDisplays(),
    });
}

function registerIpcHandlers() {
    const emitAchievementRewards = async (achRes, petId) => {
        if (!achRes?.newlyUnlocked?.length) return;
        if (achRes.bonusCoins > 0 && rpgStore) {
            await rpgStore.rewardActivity(petId || flavor.primaryPet, {
                type: 'achievement',
                coins: achRes.bonusCoins,
                exp: 20 * achRes.newlyUnlocked.length,
            });
        }
        sendToRenderer('achievements:unlocked', {
            newlyUnlocked: achRes.newlyUnlocked,
            bonusCoins: achRes.bonusCoins,
            state: achRes.state,
            rpgState: rpgStore ? { ...rpgStore.getState(), foods: FOOD_CATALOG, jobs: JOB_CATALOG } : null,
        });
    };

    ipcMain.handle('app:bootstrap', async () => {
        const uiState = collector ? collector.getUiState() : { ...menuState };
        await probeAllWebAuthSessions();
        const quotaProviders = decorateProvidersWithWebAuth(
            collector ? collector.getQuotaProviders() : [],
        );
        const resetProviders = collector ? collector.getResetProviders() : {};
        const skins = reloadSkinsCatalog();
        return {
            flavor,
            uiState,
            quotaProviders,
            resetProviders,
            workArea: getWorkArea(),
            displays: getSerializedDisplays(),
            rig: loadRig(),
            skins,
            cliDetection: collector ? collector.detectClis() : [],
            activityStates: collector ? collector.getActivityStates() : {},
            hookPort: collector ? collector.getDiagnostics().hookPort : 17823,
            hookSnippets: collector ? collector.getHookSnippets() : {},
            rpgState: rpgStore ? { ...rpgStore.getState(), foods: FOOD_CATALOG, jobs: JOB_CATALOG } : null,
            achievementsState: achievementStore ? achievementStore.getState() : null,
            appVersion: APP_VERSION,
        };
    });

    ipcMain.on('overlay:set-ignore-mouse', (event, payload) => {
        if (!overlayWindow || overlayWindow.isDestroyed()) {
            return;
        }
        if (event.sender !== overlayWindow.webContents) {
            return;
        }
        const ignore = Boolean(payload?.ignore);
        const forward = payload?.forward !== undefined ? Boolean(payload.forward) : true;
        if (ignore) {
            overlayWindow.setIgnoreMouseEvents(true, { forward });
        } else {
            overlayWindow.setIgnoreMouseEvents(false);
        }
    });

    ipcMain.on('overlay:set-cursor-tracking', (event, enabled) => {
        if (!overlayWindow || overlayWindow.isDestroyed()) {
            return;
        }
        if (event.sender !== overlayWindow.webContents) {
            return;
        }
        const active = Boolean(enabled);
        if (!active) {
            if (cursorTrackTimer) {
                clearInterval(cursorTrackTimer);
                cursorTrackTimer = null;
            }
            lastTrackedCursor = null;
            return;
        }
        if (cursorTrackTimer) {
            return;
        }
        const pollCursor = () => {
            if (!overlayWindow || overlayWindow.isDestroyed()) {
                if (cursorTrackTimer) {
                    clearInterval(cursorTrackTimer);
                    cursorTrackTimer = null;
                }
                return;
            }
            try {
                const pt = screen.getCursorScreenPoint();
                const bounds = overlayWindow.getBounds();
                const x = Math.round(pt.x - bounds.x);
                const y = Math.round(pt.y - bounds.y);
                if (!lastTrackedCursor || lastTrackedCursor.x !== x || lastTrackedCursor.y !== y) {
                    lastTrackedCursor = { x, y };
                    sendToRenderer('overlay:cursor-pos', { x, y });
                }
            } catch {
                // Ignore transient cursor query errors.
            }
        };
        pollCursor();
        cursorTrackTimer = setInterval(pollCursor, 50);
        cursorTrackTimer.unref?.();
    });

    ipcMain.on('overlay:set-focusable', (event, focusable) => {
        if (!overlayWindow || overlayWindow.isDestroyed()) {
            return;
        }
        if (event.sender !== overlayWindow.webContents) {
            return;
        }
        modalNeedsFocus = Boolean(focusable);
        applyOverlayFocusability();
        if (modalNeedsFocus) {
            try {
                overlayWindow.focus();
            } catch {
                // Ignore focus errors.
            }
        }
    });

    ipcMain.handle('ui:save-state', async (_event, patch) => {
        if (!collector) {
            return menuState;
        }
        const prevSkinId = collector.getUiState().skinId;
        const saved = await collector.saveUiState(patch);
        syncMenuStateFromPatch(saved);
        updateTray();
        sendToRenderer('ui:state-synced', saved);
        if (achievementStore) {
            if (patch?.skinId !== undefined && saved.skinId !== prevSkinId) {
                await emitAchievementRewards(await achievementStore.recordEvent('skin'), flavor.primaryPet);
            }
            if (patch?.enabledProviders !== undefined) {
                await emitAchievementRewards(
                    await achievementStore.recordEvent('active-pets', { count: getActiveProviderIds().length }),
                    flavor.primaryPet,
                );
            }
        }
        return saved;
    });

    ipcMain.handle('resets:confirm', async (_event, payload) => {
        if (!collector) {
            throw new Error('Collector service not initialized');
        }
        const providerId = typeof payload?.providerId === 'string' ? payload.providerId : '';
        const eventId = typeof payload?.eventId === 'string' ? payload.eventId : '';
        if (!providerId || !eventId) {
            throw new Error('Missing providerId or eventId');
        }
        return collector.confirmReset(providerId, eventId);
    });

    ipcMain.handle('collector:refresh', async () => triggerRefresh());

    ipcMain.handle('collector:diagnostics', async () => {
        if (!collector) {
            return { logs: [], cliDetection: [], hookPort: null, activityStates: {} };
        }
        return {
            ...collector.getDiagnostics(),
            hookSnippets: collector.getHookSnippets(),
        };
    });

    ipcMain.handle('collector:clear-diagnostics', async () => {
        collector?.clearDiagnostics();
        return true;
    });

    ipcMain.handle('collector:detect-clis', async () => (
        collector ? collector.detectClis() : []
    ));

    ipcMain.handle('collector:test-provider', async (_event, providerId) => {
        if (!collector || typeof providerId !== 'string') {
            return { ok: false, error: 'Collector unavailable' };
        }
        return collector.testProvider(providerId);
    });

    ipcMain.handle('provider:login', async (_event, providerId) => {
        const id = typeof providerId === 'string' ? providerId.trim().toLowerCase() : '';
        const loginConfig = {
            codex: {
                title: '登录 Codex (ChatGPT) 账号',
                url: 'https://chatgpt.com',
                cliBin: 'codex',
                cliArgs: 'login',
            },
            antigravity: {
                title: '登录 Gemini / Antigravity 账号',
                url: 'https://gemini.google.com',
                cliBin: 'agy',
                cliArgs: '',
            },
            claude: {
                title: '登录 Claude 账号',
                url: 'https://claude.ai',
                cliBin: 'claude',
                cliArgs: '',
            },
            copilot: {
                title: '登录 GitHub Copilot 账号',
                url: 'https://github.com/login',
                cliBin: 'gh',
                cliArgs: 'auth login',
            },
        }[id];

        if (!loginConfig) {
            return { ok: false, error: `Unknown provider: ${id}` };
        }

        // 1. If the official CLI is already installed on this machine, launch its login command
        //    directly in a VISIBLE terminal window (NO installation scripts!).
        const customPaths = collector?.getUiState?.()?.cliPaths ?? {};
        const resolvedCli = resolveBinary(loginConfig.cliBin, {
            platform: process.platform,
            env: process.env,
            customPath: customPaths[id] || null,
        });

        if (resolvedCli && process.platform === 'win32') {
            try {
                const escaped = resolvedCli.replace(/'/g, "''");
                const runCmd = loginConfig.cliArgs
                    ? `& '${escaped}' ${loginConfig.cliArgs}`
                    : `& '${escaped}'`;
                const psCmd = `Write-Host '=== ${loginConfig.title} ===' -ForegroundColor Cyan; ${runCmd}; Write-Host '登录完成后可关闭本窗口，AI Pet 会自动刷新额度。' -ForegroundColor Green`;
                const encoded = Buffer.from(psCmd, 'utf16le').toString('base64');
                // Use `cmd /c start` so Windows actually allocates a visible foreground console window
                const child = spawnChild(
                    'cmd.exe',
                    ['/c', 'start', '""', 'powershell.exe', '-NoExit', '-EncodedCommand', encoded],
                    { detached: true, windowsHide: false, stdio: 'ignore' },
                );
                child.on('error', () => {});
                child.unref();
                setTimeout(() => void triggerRefresh(), 15_000).unref?.();
                setTimeout(() => void triggerRefresh(), 35_000).unref?.();
                return { ok: true, mode: 'cli', providerId: id, binary: resolvedCli };
            } catch {
                // Fall through to opening the direct account login window.
            }
        }

        // 2. Otherwise (no CLI installed — user requested direct login, NO installation!):
        //    open a real, visible in-app Electron BrowserWindow directly to the account sign-in page.
        const existing = loginWindows.get(id);
        if (existing && !existing.isDestroyed()) {
            existing.show();
            existing.focus();
            return { ok: true, mode: 'window', providerId: id };
        }

        const authWin = new BrowserWindow({
            width: 1020,
            height: 760,
            title: loginConfig.title,
            autoHideMenuBar: true,
            backgroundColor: '#13151d',
            webPreferences: {
                partition: `persist:ai-pet-auth-${id}`,
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
            },
        });
        loginWindows.set(id, authWin);
        const checkAuthAndPush = async () => {
            const signedIn = await probeWebAuthSession(id);
            if (signedIn && collector) {
                liveQuotaProviders = decorateProvidersWithWebAuth(collector.getQuotaProviders());
                if (!previewProviders) updateTray();
                sendToRenderer('collector:quota', liveQuotaProviders);
            }
        };
        authWin.webContents.on('did-navigate', () => {
            void checkAuthAndPush();
        });
        authWin.webContents.on('did-finish-load', () => {
            void checkAuthAndPush();
        });
        authWin.on('closed', () => {
            loginWindows.delete(id);
            void checkAuthAndPush().then(() => triggerRefresh());
        });
        try {
            await authWin.loadURL(loginConfig.url);
        } catch (err) {
            loginWindows.delete(id);
            if (!authWin.isDestroyed()) {
                authWin.close();
            }
            return { ok: false, error: err?.message || String(err) };
        }
        if (!authWin.isDestroyed()) {
            authWin.show();
            authWin.focus();
        }
        return { ok: true, mode: 'window', providerId: id, url: loginConfig.url };
    });

    ipcMain.handle('activity:simulate', async (_event, payload) => {
        if (!collector) {
            return null;
        }
        return collector.simulateActivity(
            payload?.agent || getActiveProviderIds()[0] || 'codex',
            payload?.state || 'thinking',
            payload?.detail || '',
        );
    });

    ipcMain.handle('skins:reload', async () => {
        const skins = reloadSkinsCatalog();
        sendToRenderer('skins:updated', skins);
        return skins;
    });

    ipcMain.handle('skins:open-folder', async () => {
        const dir = ensureUserSkinsDir(collector?.dataDir || app.getPath('userData'));
        await shell.openPath(dir);
        return dir;
    });

    ipcMain.handle('app:check-updates', async () => (
        checkForUpdates({ currentVersion: APP_VERSION })
    ));

    // --- RPG Store ---
    ipcMain.handle('rpg:get-state', async () => (
        rpgStore ? { ...rpgStore.getState(), foods: FOOD_CATALOG, jobs: JOB_CATALOG } : null
    ));

    ipcMain.handle('rpg:interact', async (_event, { petId, action, payload } = {}) => {
        if (!rpgStore) return { ok: false, error: 'RPG store unavailable' };
        const id = typeof petId === 'string' && petId ? petId : flavor.primaryPet;
        let res;
        switch (action) {
        case 'pat':
            res = await rpgStore.pat(id);
            if (res.ok && achievementStore) {
                void emitAchievementRewards(await achievementStore.recordEvent('pat'), id);
            }
            break;
        case 'feed':
            res = await rpgStore.feed(id, payload?.foodId ?? payload);
            if (res.ok && achievementStore) {
                void emitAchievementRewards(await achievementStore.recordEvent('feed'), id);
            }
            break;
        case 'start-job':
            res = await rpgStore.startJob(id, payload?.jobId ?? payload);
            break;
        case 'claim-job':
            res = await rpgStore.claimJob(id);
            if (res.ok && achievementStore) {
                void emitAchievementRewards(await achievementStore.recordEvent('job'), id);
            }
            break;
        case 'cancel-job':
            res = await rpgStore.cancelJob(id);
            break;
        case 'reward':
            res = await rpgStore.rewardActivity(id, payload ?? {});
            if (res.ok && achievementStore) {
                const rewardPayload = payload ?? {};
                const rewardType = rewardPayload.type;
                if (rewardType === 'pomodoro') {
                    await emitAchievementRewards(await achievementStore.recordEvent('pomodoro', rewardPayload), id);
                } else if (rewardType === 'todo') {
                    await emitAchievementRewards(await achievementStore.recordEvent('todo', rewardPayload), id);
                } else if (rewardType === '2048') {
                    await emitAchievementRewards(await achievementStore.recordEvent('2048', rewardPayload), id);
                    if (rewardPayload.won) {
                        await emitAchievementRewards(await achievementStore.recordEvent('game', rewardPayload), id);
                    }
                } else if (rewardType === 'typing') {
                    await emitAchievementRewards(await achievementStore.recordEvent('typing', rewardPayload), id);
                } else if (
                    rewardType === 'rps'
                    || rewardType === 'game'
                    || rewardType === 'game-win'
                    || rewardType === 'minigame-win'
                    || rewardPayload.won
                ) {
                    await emitAchievementRewards(await achievementStore.recordEvent('game', rewardPayload), id);
                }
            }
            break;
        default:
            return { ok: false, error: `Unknown RPG action: ${action}` };
        }
        return { ...res, foods: FOOD_CATALOG, jobs: JOB_CATALOG };
    });

    // --- Web & Desktop Launcher ---
    ipcMain.handle('launcher:get-catalog', async () => (
        launcherService ? launcherService.getCatalog() : { web: [], desktop: [], custom: [] }
    ));

    ipcMain.handle('launcher:launch', async (_event, idOrItem) => (
        launcherService ? launcherService.launch(idOrItem) : { ok: false, error: 'Launcher unavailable' }
    ));

    ipcMain.handle('launcher:add-custom', async (_event, item) => (
        launcherService ? launcherService.addCustom(item) : { ok: false, error: 'Launcher unavailable' }
    ));

    ipcMain.handle('launcher:remove-custom', async (_event, id) => (
        launcherService ? launcherService.removeCustom(id) : { ok: false, error: 'Launcher unavailable' }
    ));

    // --- AI & Persona Chat ---
    ipcMain.handle('chat:get-state', async (_event, petId) => (
        chatService ? chatService.getState(petId || flavor.primaryPet) : { config: {}, messages: [] }
    ));

    ipcMain.handle('chat:send', async (_event, payload = {}) => {
        if (!chatService) return { ok: false, error: 'Chat service unavailable' };
        const petId = typeof payload.petId === 'string' && payload.petId ? payload.petId : flavor.primaryPet;
        const locale = payload.locale || currentLocale();
        const result = await chatService.sendMessage({
            petId,
            text: payload.text ?? '',
            quotaProviders: liveQuotaProviders,
            rpgState: rpgStore ? rpgStore.getState() : null,
            systemStats: systemToolkit ? systemToolkit.getSystemStats() : null,
            locale,
            imageDataUrl: payload.imageDataUrl ?? null,
            taskMode: payload.taskMode ?? null,
        });
        if (result?.ok && achievementStore) {
            void emitAchievementRewards(await achievementStore.recordEvent('chat'), petId);
        }
        return result;
    });

    ipcMain.handle('chat:update-config', async (_event, patch) => (
        chatService ? chatService.updateConfig(patch) : null
    ));

    ipcMain.handle('chat:clear-history', async (_event, petId) => (
        chatService ? chatService.clearHistory(petId || flavor.primaryPet) : null
    ));

    // --- Sticky Notes & Todos ---
    ipcMain.handle('notes:get', async () => (
        notesStore ? notesStore.getState() : { note: '', todos: [] }
    ));

    ipcMain.handle('notes:save-note', async (_event, text) => (
        notesStore ? notesStore.setNote(text) : { note: '', todos: [] }
    ));

    ipcMain.handle('notes:add-todo', async (_event, text) => {
        if (!notesStore) return { note: '', todos: [] };
        const res = await notesStore.addTodo(text);
        return { ...res, ...(res?.state ?? {}) };
    });

    ipcMain.handle('notes:toggle-todo', async (_event, id) => {
        if (!notesStore) return { ok: false, note: '', todos: [] };
        const res = await notesStore.toggleTodo(id);
        return { ...res, ...(res?.state ?? {}) };
    });

    ipcMain.handle('notes:delete-todo', async (_event, id) => {
        if (!notesStore) return { note: '', todos: [] };
        const res = await notesStore.deleteTodo(id);
        return { ...res, ...(res?.state ?? {}) };
    });

    ipcMain.handle('notes:clear-completed', async () => {
        if (!notesStore) return { note: '', todos: [] };
        const res = await notesStore.clearCompleted();
        return { ...res, ...(res?.state ?? {}) };
    });

    // --- System Monitor & Clipboard Toolkit ---
    ipcMain.handle('system:stats', async () => (
        systemToolkit ? systemToolkit.getSystemStats() : null
    ));

    ipcMain.handle('system:clipboard-history', async () => (
        systemToolkit ? systemToolkit.getClipboardHistory() : []
    ));

    ipcMain.handle('system:clipboard-copy', async (_event, text) => {
        const value = String(text ?? '');
        clipboard.writeText(value);
        lastClipboardText = value;
        systemToolkit?.recordClipboard(value);
        return true;
    });

    ipcMain.handle('system:clipboard-clear', async () => {
        systemToolkit?.clearClipboardHistory();
        return true;
    });

    // --- Achievements, Daily Check-In, Accessories, Screen Capture & Weather ---
    ipcMain.handle('achievements:get', async () => (
        achievementStore ? achievementStore.getState() : null
    ));

    ipcMain.handle('achievements:checkin', async () => {
        if (!achievementStore) return { ok: false, error: 'Achievement store unavailable' };
        const res = await achievementStore.checkIn();
        if (res.ok && !res.alreadyCheckedIn && rpgStore && res.rewardCoins > 0) {
            await rpgStore.rewardActivity(flavor.primaryPet, {
                type: 'checkin',
                coins: res.rewardCoins,
                exp: 25,
                mood: 10,
            });
        }
        if (res.newlyUnlocked?.length) {
            await emitAchievementRewards({
                newlyUnlocked: res.newlyUnlocked,
                bonusCoins: res.newlyUnlocked.reduce((sum, a) => sum + (a.rewardCoins || 0), 0),
                state: res.state,
            }, flavor.primaryPet);
        }
        return {
            ...res,
            rpgState: rpgStore ? { ...rpgStore.getState(), foods: FOOD_CATALOG, jobs: JOB_CATALOG } : null,
        };
    });

    ipcMain.handle('achievements:buy-accessory', async (_event, accessoryId) => {
        if (!achievementStore || !rpgStore) return { ok: false, error: 'Store unavailable' };
        const currentCoins = rpgStore.getState().coins ?? 0;
        const res = await achievementStore.buyAccessory(accessoryId, currentCoins);
        if (res.ok && res.cost > 0) {
            await rpgStore.spendCoins(res.cost);
        }
        if (res.newlyUnlocked?.length) {
            await emitAchievementRewards({
                newlyUnlocked: res.newlyUnlocked,
                bonusCoins: res.newlyUnlocked.reduce((sum, a) => sum + (a.rewardCoins || 0), 0),
                state: res.state,
            }, flavor.primaryPet);
        }
        return {
            ...res,
            rpgState: { ...rpgStore.getState(), foods: FOOD_CATALOG, jobs: JOB_CATALOG },
        };
    });

    ipcMain.handle('achievements:equip-accessory', async (_event, { petId, accessoryId } = {}) => {
        if (!achievementStore) return { ok: false, error: 'Achievement store unavailable' };
        return achievementStore.equipAccessory(petId || flavor.primaryPet, accessoryId ?? null);
    });

    ipcMain.handle('screen:capture', async () => {
        const res = await capturePrimaryScreen({
            desktopCapturer,
            dataDir: collector?.dataDir || app.getPath('userData'),
            copyImageToClipboard: (img) => clipboard.writeImage(img),
        });
        if (res?.ok && achievementStore) {
            void emitAchievementRewards(await achievementStore.recordEvent('capture'), flavor.primaryPet);
        }
        return res;
    });

    ipcMain.handle('weather:get', async (_event, city = '') => (
        fetchLocalWeather({ city: typeof city === 'string' ? city : '' })
    ));

    ipcMain.handle('shell:open-external', async (_event, rawUrl) => {
        if (!isAllowedExternalUrl(rawUrl)) {
            throw new Error('Only https:// URLs are allowed');
        }
        await shell.openExternal(rawUrl);
        return true;
    });

    ipcMain.on('tray:sync-state', (_event, state) => {
        syncMenuStateFromPatch(state);
        updateTray();
    });
}

async function setupCollector() {
    collector = new CollectorService({
        flavor,
        enableActivityWatcher: true,
    });

    notifications = new NotificationManager({
        enabled: menuState.notificationsEnabled,
        locale: currentLocale(),
    });

    collector.on('quota', (providers) => {
        const nextList = decorateProvidersWithWebAuth(Array.isArray(providers) ? providers : []);
        if (previousQuotaProviders.length > 0 && notifications) {
            notifications.handleQuotaTransition(previousQuotaProviders, nextList, {
                lowThreshold: menuState.lowQuotaThreshold,
                t: (key, params) => tr(key, params, key),
            });
        }
        previousQuotaProviders = nextList;
        liveQuotaProviders = nextList;
        if (!previewProviders) {
            updateTray();
        }
        sendToRenderer('collector:quota', liveQuotaProviders);
    });

    collector.on('resets', (payload) => {
        sendToRenderer('collector:resets', payload);
    });

    collector.on('activity', (event) => {
        sendToRenderer('collector:activity', event);
        notifications?.handleAgentActivity(event, {
            t: (key, params) => tr(key, params, key),
        });
    });

    await collector.start();
    await probeAllWebAuthSessions();
    syncMenuStateFromPatch(collector.getUiState());
    liveQuotaProviders = decorateProvidersWithWebAuth(collector.getQuotaProviders());
    previousQuotaProviders = [...liveQuotaProviders];

    rpgStore = new RpgStore(collector.dataDir);
    achievementStore = new AchievementStore(collector.dataDir);
    launcherService = new LauncherService(collector.dataDir, {
        openExternal: (url) => shell.openExternal(url),
        openPath: (targetPath) => shell.openPath(targetPath),
    });
    chatService = new ChatService(collector.dataDir);
    notesStore = new NotesStore(collector.dataDir);
    systemToolkit = new SystemToolkit();
    await Promise.all([
        rpgStore.load(),
        achievementStore.load(),
        launcherService.load(),
        chatService.load(),
        notesStore.load(),
    ]);
    await achievementStore.recordEvent('active-pets', { count: getActiveProviderIds().length });
    for (const id of getActiveProviderIds()) {
        rpgStore.ensurePet(id);
    }
    systemToolkit.getSystemStats(); // Prime initial CPU baseline

    // Lightweight clipboard monitor for the Dev Tools clipboard history panel
    try {
        lastClipboardText = clipboard.readText() || '';
        if (lastClipboardText) systemToolkit.recordClipboard(lastClipboardText);
    } catch {
        // Ignore clipboard read errors.
    }
    clipboardTimer = setInterval(() => {
        try {
            const current = clipboard.readText() || '';
            if (current && current !== lastClipboardText && current.length <= 4000) {
                lastClipboardText = current;
                systemToolkit.recordClipboard(current);
            }
        } catch {
            // Ignore clipboard errors.
        }
    }, 2000);
    clipboardTimer.unref?.();

    fullscreenWatcher = new FullscreenWatcher({
        ignorePid: process.pid,
        enabled: menuState.autoHideFullscreen,
    });
    fullscreenWatcher.on('change', (isFullscreen) => {
        applyFullscreenState(isFullscreen);
    });
    if (menuState.autoHideFullscreen) {
        fullscreenWatcher.start();
    }
}

function setupTray() {
    tray = new Tray(loadTrayIcon());
    tray.on('click', () => {
        sendCommand({ type: 'open-quota-panel' });
    });
    updateTray();
}

if (gotSingleInstanceLock) {
    app.on('second-instance', () => {
        if (!overlayWindow || overlayWindow.isDestroyed()) {
            return;
        }
        if (!menuState.visible) {
            sendCommand({ type: 'toggle-visible' });
        }
        isFullscreenHidden = false;
        overlayWindow.showInactive();
        overlayWindow.setAlwaysOnTop(true, getAlwaysOnTopLevel());
        if (typeof overlayWindow.moveTop === 'function') {
            overlayWindow.moveTop();
        }
    });

    app.on('before-quit', () => {
        isQuitting = true;
        cancelPreviewTimer();
        if (clipboardTimer) {
            clearInterval(clipboardTimer);
            clipboardTimer = null;
        }
        if (cursorTrackTimer) {
            clearInterval(cursorTrackTimer);
            cursorTrackTimer = null;
        }
        try {
            globalShortcut.unregisterAll();
        } catch {
            // Ignore shortcut cleanup errors.
        }
        screen.removeListener('display-metrics-changed', handleDisplayChange);
        screen.removeListener('display-added', handleDisplayChange);
        screen.removeListener('display-removed', handleDisplayChange);
        fullscreenWatcher?.stop();
        if (collector) {
            collector.stop();
        }
        if (tray && !tray.isDestroyed()) {
            tray.destroy();
            tray = null;
        }
    });

    app.on('window-all-closed', (event) => {
        if (!isQuitting) {
            event.preventDefault();
        }
    });

    app.whenReady().then(async () => {
        registerAppProtocol();
        await setupCollector();
        registerIpcHandlers();
        overlayWindow = createOverlayWindow();
        setupTray();

        screen.on('display-metrics-changed', handleDisplayChange);
        screen.on('display-added', handleDisplayChange);
        screen.on('display-removed', handleDisplayChange);

        try {
            globalShortcut.register('CommandOrControl+Alt+Space', () => {
                sendCommand({ type: 'toggle-spotlight' });
            });
            globalShortcut.register('CommandOrControl+Alt+P', () => {
                sendCommand({ type: 'toggle-action-hub' });
            });
            globalShortcut.register('CommandOrControl+Alt+M', () => {
                sendCommand({ type: 'open-chat' });
            });
        } catch {
            // Ignore if global shortcuts are taken by another app.
        }
    });
}
