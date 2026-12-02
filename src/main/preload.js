const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, handler) {
  const wrapped = (_event, payload) => handler(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

contextBridge.exposeInMainWorld('lumiverse', {
  getBootstrap: () => ipcRenderer.invoke('app:get-bootstrap'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  applyPreset: (presetId) => ipcRenderer.invoke('settings:apply-preset', presetId),
  applyTheme: (themeId, opts) => ipcRenderer.invoke('theme:apply', themeId, opts),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),

  openStage: () => ipcRenderer.invoke('stage:open'),
  closeStage: () => ipcRenderer.invoke('stage:close'),
  toggleStage: () => ipcRenderer.invoke('stage:toggle'),
  toggleStageFullscreen: () => ipcRenderer.invoke('stage:toggle-fullscreen'),

  sendMediaCommand: (cmd, payload) => ipcRenderer.invoke('media:command', cmd, payload),
  setTrackOffset: (offsetMs) => ipcRenderer.invoke('lyrics:set-track-offset', offsetMs),
  searchLyricsManual: (query) => ipcRenderer.invoke('lyrics:search-manual', query),
  applyManualLyrics: (record) => ipcRenderer.invoke('lyrics:apply-manual', record),
  refreshCurrentLyrics: () => ipcRenderer.invoke('lyrics:refresh-current'),
  clearLyricsCache: () => ipcRenderer.invoke('lyrics:clear-cache'),

  toggleDragMode: (forceVal) => ipcRenderer.invoke('overlay:toggle-drag-mode', forceVal),
  setIgnoreMouse: (ignore) => ipcRenderer.send('overlay:set-ignore-mouse', ignore),
  restartAudio: () => ipcMainInvokeSafe('audio:restart'),
  setAutoStart: (enabled) => ipcRenderer.invoke('system:set-autostart', enabled),

  sendAudioLevels: (levels) => ipcRenderer.send('overlay:audio-levels', levels),
  sendAudioStatus: (status) => ipcRenderer.send('overlay:audio-status', status),
  sendPaletteExtracted: (palette) => ipcRenderer.send('overlay:palette-extracted', palette),
  windowControl: (action) => ipcRenderer.send('window:control', action),

  getSystemAudioStream: () =>
    navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true
    }),

  onMediaState: (cb) => subscribe('media:state', cb),
  onLyricsData: (cb) => subscribe('lyrics:data', cb),
  onSettingsUpdated: (cb) => subscribe('settings:updated', cb),
  onDragMode: (cb) => subscribe('overlay:drag-mode', cb),
  onAudioLevels: (cb) => subscribe('audio:levels', cb),
  onAudioStatus: (cb) => subscribe('audio:status', cb),
  onAudioRestart: (cb) => subscribe('audio:restart', cb),
  onPaletteUpdated: (cb) => subscribe('palette:updated', cb),
  onDisplaysUpdated: (cb) => subscribe('system:displays', cb),
  onStageStatus: (cb) => subscribe('stage:status', cb)
});

function ipcMainInvokeSafe(channel, ...args) {
  return ipcRenderer.invoke(channel, ...args);
}
