'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
    if (typeof cb !== 'function') {
        return () => {};
    }
    const listener = (_event, payload) => {
        cb(payload);
    };
    ipcRenderer.on(channel, listener);
    return () => {
        ipcRenderer.removeListener(channel, listener);
    };
}

contextBridge.exposeInMainWorld('aiPet', Object.freeze({
    getBootstrap: () => ipcRenderer.invoke('app:bootstrap'),
    setIgnoreMouseEvents: (ignore, options) => {
        ipcRenderer.send('overlay:set-ignore-mouse', {
            ignore: Boolean(ignore),
            forward: Boolean(options?.forward ?? true),
        });
    },
    setWindowFocusable: (focusable) => {
        ipcRenderer.send('overlay:set-focusable', Boolean(focusable));
    },
    setCursorTracking: (enabled) => {
        ipcRenderer.send('overlay:set-cursor-tracking', Boolean(enabled));
    },
    saveUiState: (patch) => ipcRenderer.invoke('ui:save-state', patch),
    confirmReset: (providerId, eventId) => ipcRenderer.invoke('resets:confirm', { providerId, eventId }),
    refreshNow: () => ipcRenderer.invoke('collector:refresh'),
    openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
    notifyMenuState: (state) => ipcRenderer.send('tray:sync-state', state),
    getDiagnostics: () => ipcRenderer.invoke('collector:diagnostics'),
    clearDiagnostics: () => ipcRenderer.invoke('collector:clear-diagnostics'),
    detectClis: () => ipcRenderer.invoke('collector:detect-clis'),
    testProvider: (providerId) => ipcRenderer.invoke('collector:test-provider', providerId),
    loginProvider: (providerId) => ipcRenderer.invoke('provider:login', providerId),
    simulateActivity: (agent, state, detail) => ipcRenderer.invoke('activity:simulate', { agent, state, detail }),
    reloadSkins: () => ipcRenderer.invoke('skins:reload'),
    openSkinsFolder: () => ipcRenderer.invoke('skins:open-folder'),
    checkForUpdates: () => ipcRenderer.invoke('app:check-updates'),

    // RPG Care & Progression
    getRpgState: () => ipcRenderer.invoke('rpg:get-state'),
    rpgInteract: (petId, action, payload) => ipcRenderer.invoke('rpg:interact', { petId, action, payload }),

    // Web & Desktop Launcher
    getLaunchers: () => ipcRenderer.invoke('launcher:get-catalog'),
    launchItem: (idOrItem) => ipcRenderer.invoke('launcher:launch', idOrItem),
    addCustomLauncher: (item) => ipcRenderer.invoke('launcher:add-custom', item),
    removeCustomLauncher: (id) => ipcRenderer.invoke('launcher:remove-custom', id),

    // AI & Persona Chat
    getChatState: (petId) => ipcRenderer.invoke('chat:get-state', petId),
    sendChatMessage: (payload) => ipcRenderer.invoke('chat:send', payload),
    updateChatConfig: (patch) => ipcRenderer.invoke('chat:update-config', patch),
    clearChatHistory: (petId) => ipcRenderer.invoke('chat:clear-history', petId),

    // Sticky Notes & Todos
    getNotes: () => ipcRenderer.invoke('notes:get'),
    saveNote: (text) => ipcRenderer.invoke('notes:save-note', text),
    addTodo: (text) => ipcRenderer.invoke('notes:add-todo', text),
    toggleTodo: (id) => ipcRenderer.invoke('notes:toggle-todo', id),
    deleteTodo: (id) => ipcRenderer.invoke('notes:delete-todo', id),
    clearCompletedTodos: () => ipcRenderer.invoke('notes:clear-completed'),

    // System Monitor & Clipboard Toolkit
    getSystemStats: () => ipcRenderer.invoke('system:stats'),
    getClipboardHistory: () => ipcRenderer.invoke('system:clipboard-history'),
    copyToClipboard: (text) => ipcRenderer.invoke('system:clipboard-copy', text),
    clearClipboardHistory: () => ipcRenderer.invoke('system:clipboard-clear'),

    // Achievements, Daily Check-in, Wardrobe & Extras
    getAchievements: () => ipcRenderer.invoke('achievements:get'),
    dailyCheckIn: () => ipcRenderer.invoke('achievements:checkin'),
    buyAccessory: (accessoryId) => ipcRenderer.invoke('achievements:buy-accessory', accessoryId),
    equipAccessory: (petId, accessoryId) => ipcRenderer.invoke('achievements:equip-accessory', { petId, accessoryId }),
    captureScreen: () => ipcRenderer.invoke('screen:capture'),
    getWeather: (city) => ipcRenderer.invoke('weather:get', city),

    // Subscriptions
    onQuotaUpdate: (cb) => subscribe('collector:quota', cb),
    onResetsUpdate: (cb) => subscribe('collector:resets', cb),
    onAgentActivity: (cb) => subscribe('collector:activity', cb),
    onSkinsUpdated: (cb) => subscribe('skins:updated', cb),
    onUiStateSynced: (cb) => subscribe('ui:state-synced', cb),
    onAchievementUnlocked: (cb) => subscribe('achievements:unlocked', cb),
    onWorkAreaChanged: (cb) => subscribe('overlay:workarea', cb),
    onCursorPos: (cb) => subscribe('overlay:cursor-pos', cb),
    onCommand: (cb) => subscribe('app:command', cb),
}));
