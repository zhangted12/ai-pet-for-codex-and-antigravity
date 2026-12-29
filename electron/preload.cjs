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
    saveUiState: (patch) => ipcRenderer.invoke('ui:save-state', patch),
    confirmReset: (providerId, undo = false) => ipcRenderer.invoke('resets:confirm', {
        providerId,
        undo: Boolean(undo),
    }),
    refreshNow: () => ipcRenderer.invoke('collector:refresh'),
    openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
    notifyMenuState: (state) => ipcRenderer.send('tray:sync-state', state),
    onQuotaUpdate: (cb) => subscribe('collector:quota', cb),
    onResetsUpdate: (cb) => subscribe('collector:resets', cb),
    onWorkAreaChanged: (cb) => subscribe('overlay:workarea', cb),
    onCommand: (cb) => subscribe('app:command', cb),
}));
