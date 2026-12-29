import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    app,
    BrowserWindow,
    ipcMain,
    Menu,
    nativeImage,
    protocol,
    screen,
    shell,
    Tray,
} from 'electron';

import { CollectorService } from '../src/collector/index.js';
import { resolveFlavor } from '../src/shared/flavors.js';
import { summary } from '../src/shared/quotaLogic.js';
import { visibleEvents } from '../src/shared/resetLines.js';
import {
    buildManualResetMenuItems,
    buildPreviewProviders,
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
    : path.resolve(APP_ROOT, '..', 'extension', 'ai-pet@local', 'assets');
const OVERLAY_ENTRY_URL = 'app://local/src/renderer/index.html';
const PREVIEW_RESET_DELAY_MS = 750;
const TRAY_TICK_INTERVAL_MS = 30_000;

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

const flavor = resolveRuntimeFlavor({
    argv: process.argv,
    env: process.env,
    appRoot: APP_ROOT,
    extraDirs: extraFlavorDirs,
    resolveFlavor,
});

// Configure per-flavor identity and userData path before acquiring the single-instance lock
// so separate flavors (e.g. gpt and gemini) can run side-by-side without blocking each other.
app.setName(flavor.productName);
if (process.platform === 'win32' && typeof app.setAppUserModelId === 'function') {
    app.setAppUserModelId(flavor.appId);
}
try {
    const baseAppData = app.getPath('appData');
    app.setPath('userData', path.join(baseAppData, flavor.cacheDirName));
} catch {
    // Fall back to default userData directory if appData is unavailable.
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
    app.quit();
}

let overlayWindow = null;
let tray = null;
let collector = null;
let rigCache = null;
let isRefreshing = false;
let liveQuotaProviders = [];
let previewProviders = null;
let previewResetTimer = null;
let trayTickTimer = null;
let isQuitting = false;

const menuState = {
    visible: true,
    wanderMode: true,
    size: 104,
    autoSkit: true,
    quietSkit: false,
    previewName: null,
};

function getWorkArea() {
    const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
    return { x, y, width, height };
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

function getResetAnnouncements() {
    return collector ? collector.getResetProviders() : {};
}

function formatSummaryText() {
    const activeProviders = previewProviders ?? liveQuotaProviders;
    const announcements = getResetAnnouncements();
    if (Array.isArray(activeProviders) && activeProviders.length > 0) {
        try {
            return summary(activeProviders, announcements);
        } catch {
            // Fall through to default label if provider data is incomplete.
        }
    }
    const fallbackProviders = flavor.providers.map((id) => ({
        id,
        label: id === 'codex' ? 'Codex' : 'Antigravity',
        status: 'unavailable',
        windows: [],
    }));
    try {
        return summary(fallbackProviders, announcements);
    } catch {
        const fallbackLabels = flavor.providers.map((id) => (id === 'codex' ? 'GPT —' : 'Gemini —'));
        return fallbackLabels.join('  ·  ');
    }
}

async function handleManualResetAction(providerId, undo = false) {
    if (!collector) {
        return;
    }
    try {
        await collector.confirmReset(providerId, Boolean(undo));
        updateTray();
    } catch (error) {
        console.error('[shell] Failed to update manual reset confirmation:', error);
    }
}

function canToggleAutoStart() {
    return process.platform === 'win32' && app.isPackaged;
}

function isAutoStartEnabled() {
    if (!canToggleAutoStart()) {
        return false;
    }
    try {
        return Boolean(app.getLoginItemSettings().openAtLogin);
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

    if (preset === 'live') {
        previewProviders = null;
        menuState.previewName = null;
    } else if (preset === 'test-reset') {
        previewProviders = buildPreviewProviders(flavor, 'depleted');
        menuState.previewName = name;
        previewResetTimer = setTimeout(() => {
            previewResetTimer = null;
            if (menuState.previewName === name) {
                previewProviders = buildPreviewProviders(flavor, 'idle');
                updateTray();
            }
        }, PREVIEW_RESET_DELAY_MS);
    } else {
        previewProviders = buildPreviewProviders(flavor, preset);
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

function syncMenuStateFromPatch(patch) {
    if (!patch || typeof patch !== 'object') {
        return;
    }
    if (typeof patch.visible === 'boolean') {
        menuState.visible = patch.visible;
    }
    if (typeof patch.wanderMode === 'boolean') {
        menuState.wanderMode = patch.wanderMode;
    }
    if (typeof patch.size === 'number' && Number.isFinite(patch.size)) {
        menuState.size = Math.round(patch.size);
    }
    if (typeof patch.autoSkit === 'boolean') {
        menuState.autoSkit = patch.autoSkit;
    }
    if (typeof patch.quietSkit === 'boolean') {
        menuState.quietSkit = patch.quietSkit;
    }
    if (patch.previewName === null || typeof patch.previewName === 'string') {
        menuState.previewName = patch.previewName;
        if (patch.previewName === null) {
            cancelPreviewTimer();
            previewProviders = null;
        }
    }
}

function buildTrayMenu() {
    const summaryText = formatSummaryText();
    const headerLabel = menuState.previewName ? `${summaryText} (Preview)` : summaryText;
    const previewPresets = getPreviewPresets(flavor);
    const previewSubmenuLabel = menuState.previewName
        ? `Preview · ${menuState.previewName}`
        : 'Preview States (Temp)';
    const autoStartSupported = canToggleAutoStart();
    const manualResetItems = buildManualResetMenuItems(flavor, getResetAnnouncements(), {
        visibleEvents,
        onConfirm: (id, undo) => {
            void handleManualResetAction(id, undo);
        },
    });

    return Menu.buildFromTemplate([
        { label: headerLabel, enabled: false },
        {
            label: '打开额度详情',
            click: () => sendCommand({ type: 'open-quota-panel' }),
        },
        { type: 'separator' },
        ...manualResetItems,
        { type: 'separator' },
        {
            label: menuState.visible ? 'Hide Pet' : 'Show Pet',
            click: () => sendCommand({ type: 'toggle-visible' }),
        },
        {
            label: 'Wander Mode',
            type: 'checkbox',
            checked: Boolean(menuState.wanderMode),
            click: (item) => {
                menuState.wanderMode = Boolean(item.checked);
                sendCommand({ type: 'set-wander-mode', enabled: menuState.wanderMode });
            },
        },
        {
            label: `Pet Size · ${menuState.size}px`,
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
            label: isRefreshing ? 'Refreshing…' : 'Refresh Now',
            enabled: !isRefreshing,
            click: () => {
                void triggerRefresh();
            },
        },
        {
            label: 'Auto Skit',
            type: 'checkbox',
            checked: Boolean(menuState.autoSkit),
            click: (item) => {
                menuState.autoSkit = Boolean(item.checked);
                sendCommand({ type: 'set-auto-skit', enabled: menuState.autoSkit });
            },
        },
        {
            label: 'Quiet Skit',
            type: 'checkbox',
            checked: Boolean(menuState.quietSkit),
            click: (item) => {
                menuState.quietSkit = Boolean(item.checked);
                sendCommand({ type: 'set-quiet-skit', enabled: menuState.quietSkit });
            },
        },
        {
            label: 'Play Skit',
            enabled: Boolean(menuState.visible),
            click: () => sendCommand({ type: 'play-skit' }),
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
            label: autoStartSupported ? '开机自启动' : '开机自启动（仅打包后可用）',
            type: 'checkbox',
            checked: isAutoStartEnabled(),
            enabled: autoStartSupported,
            click: (item) => {
                if (!autoStartSupported) {
                    return;
                }
                try {
                    app.setLoginItemSettings({ openAtLogin: Boolean(item.checked) });
                } catch {
                    // Ignore OS errors when updating login item settings.
                }
                updateTray();
            },
        },
        {
            label: 'Quit',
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
        transparent: true,
        backgroundColor: '#00000000',
        frame: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        hasShadow: false,
        focusable: true,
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

    win.setAlwaysOnTop(true, getAlwaysOnTopLevel());
    try {
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    } catch {
        // Some desktop environments do not support visibleOnFullScreen.
    }
    win.setIgnoreMouseEvents(true, { forward: true });

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, targetUrl) => {
        if (!targetUrl.startsWith('app://local/')) {
            event.preventDefault();
        }
    });

    win.once('ready-to-show', () => {
        if (!win.isDestroyed()) {
            win.showInactive();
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
    sendToRenderer('overlay:workarea', nextWorkArea);
}

function registerIpcHandlers() {
    ipcMain.handle('app:bootstrap', async () => {
        const uiState = collector ? collector.getUiState() : { ...menuState };
        const quotaProviders = collector ? collector.getQuotaProviders() : [];
        const resetProviders = collector ? collector.getResetProviders() : {};
        return {
            flavor,
            uiState,
            quotaProviders,
            resetProviders,
            workArea: getWorkArea(),
            rig: loadRig(),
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

    ipcMain.handle('ui:save-state', async (_event, patch) => {
        if (!collector) {
            return menuState;
        }
        const saved = await collector.saveUiState(patch);
        syncMenuStateFromPatch(saved);
        updateTray();
        return saved;
    });

    ipcMain.handle('resets:confirm', async (_event, payload) => {
        if (!collector) {
            throw new Error('Collector service not initialized');
        }
        const providerId = typeof payload?.providerId === 'string' ? payload.providerId : '';
        if (!providerId) {
            throw new Error('Missing providerId');
        }
        return collector.confirmReset(providerId, Boolean(payload?.undo));
    });

    ipcMain.handle('collector:refresh', async () => triggerRefresh());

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
    collector = new CollectorService({ flavor });

    collector.on('quota', (providers) => {
        liveQuotaProviders = Array.isArray(providers) ? providers : [];
        if (!previewProviders) {
            updateTray();
        }
        sendToRenderer('collector:quota', liveQuotaProviders);
    });

    collector.on('resets', (payload) => {
        updateTray();
        sendToRenderer('collector:resets', payload);
    });

    await collector.start();
    syncMenuStateFromPatch(collector.getUiState());
    liveQuotaProviders = collector.getQuotaProviders();
}

function setupTray() {
    tray = new Tray(loadTrayIcon());
    tray.on('click', () => {
        sendCommand({ type: 'open-quota-panel' });
    });
    updateTray();
    if (trayTickTimer === null) {
        trayTickTimer = setInterval(() => {
            updateTray();
        }, TRAY_TICK_INTERVAL_MS);
        trayTickTimer.unref?.();
    }
}

if (gotSingleInstanceLock) {
    app.on('second-instance', () => {
        if (!overlayWindow || overlayWindow.isDestroyed()) {
            return;
        }
        if (!menuState.visible) {
            sendCommand({ type: 'toggle-visible' });
        }
        overlayWindow.show();
        overlayWindow.setAlwaysOnTop(true, getAlwaysOnTopLevel());
        if (typeof overlayWindow.moveTop === 'function') {
            overlayWindow.moveTop();
        }
    });

    app.on('before-quit', () => {
        isQuitting = true;
        cancelPreviewTimer();
        if (trayTickTimer !== null) {
            clearInterval(trayTickTimer);
            trayTickTimer = null;
        }
        screen.removeListener('display-metrics-changed', handleDisplayChange);
        screen.removeListener('display-added', handleDisplayChange);
        screen.removeListener('display-removed', handleDisplayChange);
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
    });
}
