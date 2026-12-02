const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  screen,
  globalShortcut,
  desktopCapturer,
  session
} = require('electron');
const path = require('path');

const {
  PRESETS,
  CURATED_COLOR_PALETTES,
  LYRIC_STYLES,
  RIM_MODES,
  FULL_THEMES,
  STAGE_SCENES,
  STAGE_LAYOUTS,
  MINI_PLAYER_SKINS,
  getThemeById
} = require('../shared/defaultSettings');
const SettingsService = require('./services/settingsService');
const MediaBridgeService = require('./services/mediaBridgeService');
const LyricsService = require('./services/lyricsService');
const ArtworkService = require('./services/artworkService');
const { createAppIcon } = require('./utils/trayIcon');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.lumiverse.desktop');
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let settingsService;
let mediaBridge;
let lyricsService;
let artworkService;

let overlayWin = null;
let dashboardWin = null;
let stageWin = null;
let tray = null;
let isQuitting = false;
let dragMode = false;

let lastTrackSignature = '';
let currentLyricsPayload = {
  source: 'none',
  syncType: 'none',
  lines: [],
  trackName: '',
  artistName: ''
};
let currentArtworkDataUrl = null;
let currentTrackOffsetMs = 0;
let lastAudioStatus = { active: false, message: 'Initializing WASAPI loopback...' };
let lastExtractedPalette = ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'];

function getTargetDisplay() {
  const settings = settingsService.getSettings();
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  if (settings.general.displayId === 'primary') return primary;
  const found = displays.find((d) => String(d.id) === String(settings.general.displayId));
  return found || primary;
}

function getDisplayOptions() {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, idx) => ({
    id: String(d.id),
    label: `${d.id === primary.id ? 'Primary' : `Display ${idx + 1}`} (${d.bounds.width}×${d.bounds.height})`,
    isPrimary: d.id === primary.id,
    bounds: d.bounds
  }));
}

function getOverlayHwndNumber() {
  if (!overlayWin || overlayWin.isDestroyed()) return 0;
  try {
    const buf = overlayWin.getNativeWindowHandle();
    if (!buf || buf.length === 0) return 0;
    return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0);
  } catch {
    return 0;
  }
}

function enforceOverlayFrameless() {
  const hwnd = getOverlayHwndNumber();
  if (hwnd > 0 && mediaBridge) {
    mediaBridge.fixOverlayWindow(hwnd);
  }
}

function syncOverlayBounds() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const settings = settingsService.getSettings();
  const disp = getTargetDisplay();
  const area = settings.general.coverTaskbar ? disp.bounds : disp.workArea;
  const heightBoost = settings.general.coverTaskbar ? 1 : 0;
  overlayWin.setBounds({
    x: Math.round(area.x),
    y: Math.round(area.y),
    width: Math.round(area.width),
    height: Math.round(area.height) + heightBoost
  });
  enforceOverlayFrameless();
}

function applyOverlayInteractivity() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  if (dragMode) {
    overlayWin.setIgnoreMouseEvents(false);
  } else {
    overlayWin.setIgnoreMouseEvents(true, { forward: true });
  }
  enforceOverlayFrameless();
}

function createOverlayWindow() {
  const disp = getTargetDisplay();
  const settings = settingsService.getSettings();
  const area = settings.general.coverTaskbar ? disp.bounds : disp.workArea;
  const heightBoost = settings.general.coverTaskbar ? 1 : 0;

  overlayWin = new BrowserWindow({
    x: Math.round(area.x),
    y: Math.round(area.y),
    width: Math.round(area.width),
    height: Math.round(area.height) + heightBoost,
    title: '',
    transparent: true,
    frame: false,
    thickFrame: false,
    autoHideMenuBar: true,
    fullscreenable: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    show: false,
    backgroundMaterial: 'none',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  overlayWin.setMenuBarVisibility(false);
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.setIgnoreMouseEvents(true, { forward: true });
  enforceOverlayFrameless();

  overlayWin.loadFile(path.join(__dirname, '..', 'renderer', 'overlay', 'overlay.html'));

  overlayWin.once('ready-to-show', () => {
    if (settings.general.overlayEnabled) {
      overlayWin.showInactive();
    }
    enforceOverlayFrameless();
    setTimeout(() => enforceOverlayFrameless(), 300);
    setTimeout(() => enforceOverlayFrameless(), 1000);
    pushFullSnapshotToWindow(overlayWin);
  });

  overlayWin.on('show', () => enforceOverlayFrameless());
  overlayWin.on('focus', () => enforceOverlayFrameless());
  overlayWin.on('blur', () => enforceOverlayFrameless());

  overlayWin.on('closed', () => {
    overlayWin = null;
  });
}

function createDashboardWindow() {
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    if (dashboardWin.isMinimized()) dashboardWin.restore();
    dashboardWin.show();
    dashboardWin.focus();
    return;
  }

  const icon = createAppIcon(64);
  dashboardWin = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    show: false,
    backgroundColor: '#090a10',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  dashboardWin.loadFile(path.join(__dirname, '..', 'renderer', 'dashboard', 'dashboard.html'));

  dashboardWin.once('ready-to-show', () => {
    dashboardWin.show();
    pushFullSnapshotToWindow(dashboardWin);
  });

  dashboardWin.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      dashboardWin.hide();
    }
  });

  dashboardWin.on('closed', () => {
    dashboardWin = null;
  });
}

function notifyStageStatus() {
  const open = Boolean(stageWin && !stageWin.isDestroyed());
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    dashboardWin.webContents.send('stage:status', { open });
  }
}

function createStageWindow() {
  if (stageWin && !stageWin.isDestroyed()) {
    if (stageWin.isMinimized()) stageWin.restore();
    stageWin.show();
    stageWin.focus();
    return;
  }

  const settings = settingsService.getSettings();
  const disp = getTargetDisplay();
  const area = disp.bounds;
  const isFs = settings.stage?.fullscreen !== false;

  stageWin = new BrowserWindow({
    x: Math.round(area.x),
    y: Math.round(area.y),
    width: isFs ? Math.round(area.width) : Math.min(1280, Math.round(area.width * 0.85)),
    height: isFs ? Math.round(area.height) : Math.min(800, Math.round(area.height * 0.85)),
    fullscreen: isFs,
    frame: false,
    show: false,
    backgroundColor: '#05060a',
    icon: createAppIcon(64),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  stageWin.loadFile(path.join(__dirname, '..', 'renderer', 'stage', 'stage.html'));

  stageWin.once('ready-to-show', () => {
    if (!stageWin || stageWin.isDestroyed()) return;
    stageWin.show();
    stageWin.focus();
    pushFullSnapshotToWindow(stageWin);
    notifyStageStatus();
  });

  stageWin.on('closed', () => {
    stageWin = null;
    notifyStageStatus();
  });
}

function closeStageWindow() {
  if (stageWin && !stageWin.isDestroyed()) {
    stageWin.close();
  }
}

function toggleStageWindow() {
  if (stageWin && !stageWin.isDestroyed()) {
    closeStageWindow();
  } else {
    createStageWindow();
  }
}

function broadcast(channel, payload) {
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.webContents.send(channel, payload);
  }
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    dashboardWin.webContents.send(channel, payload);
  }
  if (stageWin && !stageWin.isDestroyed()) {
    stageWin.webContents.send(channel, payload);
  }
}

function buildEffectiveMediaState() {
  const base = mediaBridge ? mediaBridge.currentState : {};
  return {
    ...base,
    artworkDataUrl: currentArtworkDataUrl || base.artworkDataUrl || null,
    trackOffsetMs: currentTrackOffsetMs
  };
}

function pushFullSnapshotToWindow(win) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('settings:updated', settingsService.getSettings());
  win.webContents.send('media:state', buildEffectiveMediaState());
  win.webContents.send('lyrics:data', currentLyricsPayload);
  win.webContents.send('overlay:drag-mode', dragMode);
  win.webContents.send('audio:status', lastAudioStatus);
  win.webContents.send('palette:updated', lastExtractedPalette);
  win.webContents.send('system:displays', getDisplayOptions());
}

async function handleMediaStateChange(state) {
  const trackSig = `${state.title || ''}|${state.artist || ''}|${state.album || ''}`;
  const isNewTrack = trackSig !== lastTrackSignature;

  if (!state.hasSession || !state.title) {
    currentArtworkDataUrl = state.artworkDataUrl || null;
  } else if (isNewTrack) {
    currentArtworkDataUrl = state.artworkDataUrl || null;
  } else if (state.artworkDataUrl) {
    currentArtworkDataUrl = state.artworkDataUrl;
  }

  currentTrackOffsetMs = settingsService.getTrackOffset(state.title, state.artist);

  broadcast('media:state', buildEffectiveMediaState());

  if (!state.hasSession || !state.title) {
    if (lastTrackSignature !== '') {
      lastTrackSignature = '';
      currentLyricsPayload = { source: 'none', syncType: 'none', lines: [], trackName: '', artistName: '' };
      broadcast('lyrics:data', currentLyricsPayload);
    }
    return;
  }

  if (!isNewTrack) return;
  lastTrackSignature = trackSig;

  // Fetch fallback artwork if GSMTC didn't provide thumbnail
  if (!state.artworkDataUrl) {
    artworkService.resolveArtwork(state.title, state.artist, null).then((resolvedUrl) => {
      if (resolvedUrl && lastTrackSignature === trackSig) {
        currentArtworkDataUrl = resolvedUrl;
        broadcast('media:state', buildEffectiveMediaState());
      }
    }).catch(() => {});
  }

  // Fetch free open-source synced lyrics (LyricsPlus -> LRCLIB)
  currentLyricsPayload = {
    source: 'loading',
    syncType: 'loading',
    lines: [],
    trackName: state.title,
    artistName: state.artist
  };
  broadcast('lyrics:data', currentLyricsPayload);

  try {
    let resolvedDurationMs = Number(state.durationMs) || 0;
    if (resolvedDurationMs <= 0) {
      for (let attempt = 0; attempt < 5; attempt++) {
        await new Promise((r) => setTimeout(r, 90));
        if (lastTrackSignature !== trackSig) return;
        const latestDur = Number(mediaBridge?.currentState?.durationMs) || 0;
        if (latestDur > 0) {
          resolvedDurationMs = latestDur;
          break;
        }
      }
    }

    const lyrics = await lyricsService.fetchLyrics({
      title: state.title,
      artist: state.artist,
      album: state.album,
      durationMs: resolvedDurationMs
    });
    if (lastTrackSignature === trackSig) {
      currentLyricsPayload = lyrics;
      broadcast('lyrics:data', currentLyricsPayload);
    }
  } catch (err) {
    console.error('[Lyrics] Error fetching lyrics:', err.message);
    if (lastTrackSignature === trackSig) {
      currentLyricsPayload = { source: 'none', syncType: 'none', lines: [], trackName: state.title, artistName: state.artist };
      broadcast('lyrics:data', currentLyricsPayload);
    }
  }
}

function toggleDragMode(forceVal) {
  dragMode = typeof forceVal === 'boolean' ? forceVal : !dragMode;
  applyOverlayInteractivity();
  broadcast('overlay:drag-mode', dragMode);
  rebuildTrayMenu();
}

function getLoginItemArgs() {
  return app.isPackaged ? ['--autostart'] : [PROJECT_ROOT, '--autostart'];
}

function getAutoStartStatus() {
  if (process.platform !== 'win32') return false;
  try {
    const info = app.getLoginItemSettings({
      path: process.execPath,
      args: getLoginItemArgs()
    });
    return Boolean(info.openAtLogin);
  } catch {
    return false;
  }
}

function setAutoStart(enabled) {
  const target = Boolean(enabled);
  if (process.platform === 'win32') {
    try {
      app.setLoginItemSettings({
        openAtLogin: target,
        path: process.execPath,
        args: getLoginItemArgs()
      });
    } catch (err) {
      console.error('[AutoStart] Failed to update login item:', err.message);
    }
  }
  const actual = getAutoStartStatus();
  const next = settingsService.updateSettings({ general: { launchAtStartup: actual } });
  broadcast('settings:updated', next);
  rebuildTrayMenu();
  return next;
}

function updateSettingsAndBroadcast(patch) {
  const prev = settingsService.getSettings();
  const next = settingsService.updateSettings(patch);

  if (patch?.general?.launchAtStartup !== undefined && patch.general.launchAtStartup !== getAutoStartStatus()) {
    return setAutoStart(patch.general.launchAtStartup);
  }

  if (overlayWin && !overlayWin.isDestroyed()) {
    if (next.general.overlayEnabled && !prev.general.overlayEnabled) {
      overlayWin.showInactive();
    } else if (!next.general.overlayEnabled && prev.general.overlayEnabled) {
      overlayWin.hide();
    }
    if (
      next.general.displayId !== prev.general.displayId ||
      next.general.coverTaskbar !== prev.general.coverTaskbar
    ) {
      syncOverlayBounds();
    }
  }

  if (next.general.selectedSession !== prev.general.selectedSession) {
    mediaBridge.selectSession(next.general.selectedSession);
  }

  broadcast('settings:updated', next);
  rebuildTrayMenu();
  return next;
}

function rebuildTrayMenu() {
  if (!tray) return;
  const s = settingsService.getSettings();
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open LumiVerse Dashboard',
      click: () => createDashboardWindow()
    },
    {
      label: stageWin && !stageWin.isDestroyed() ? 'Close Fullscreen Stage' : 'Open Fullscreen Visual Stage',
      accelerator: 'Ctrl+Shift+F',
      click: () => toggleStageWindow()
    },
    {
      label: 'Full Themes',
      submenu: FULL_THEMES.map((theme) => ({
        label: theme.name,
        type: 'radio',
        checked: s.theme?.activeId === theme.id,
        click: () => applyFullTheme(theme.id)
      }))
    },
    { type: 'separator' },
    {
      label: 'Overlay Active',
      type: 'checkbox',
      checked: s.general.overlayEnabled,
      accelerator: 'Ctrl+Shift+O',
      click: (item) => updateSettingsAndBroadcast({ general: { overlayEnabled: item.checked } })
    },
    {
      label: 'Lumn Rim Lighting',
      type: 'checkbox',
      checked: s.rim.enabled,
      accelerator: 'Ctrl+Shift+R',
      click: (item) => updateSettingsAndBroadcast({ rim: { enabled: item.checked } })
    },
    {
      label: 'Verci Desktop Lyrics',
      type: 'checkbox',
      checked: s.lyrics.enabled,
      accelerator: 'Ctrl+Shift+Y',
      click: (item) => updateSettingsAndBroadcast({ lyrics: { enabled: item.checked } })
    },
    {
      label: 'Mini Player Widget',
      type: 'checkbox',
      checked: s.miniPlayer.enabled,
      click: (item) => updateSettingsAndBroadcast({ miniPlayer: { enabled: item.checked } })
    },
    {
      label: dragMode ? 'Exit Reposition Mode' : 'Reposition Lyrics / Player',
      type: 'checkbox',
      checked: dragMode,
      accelerator: 'Ctrl+Shift+L',
      click: () => toggleDragMode()
    },
    { type: 'separator' },
    {
      label: 'Start with Windows 11',
      type: 'checkbox',
      checked: Boolean(s.general.launchAtStartup),
      click: (item) => setAutoStart(item.checked)
    },
    {
      label: 'Quit LumiVerse',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(contextMenu);
}

function createTray() {
  tray = new Tray(createAppIcon(32));
  tray.setToolTip('LumiVerse — Desktop Lyrics & Ambient Rim Light');
  tray.on('double-click', () => createDashboardWindow());
  rebuildTrayMenu();
}

function registerShortcuts() {
  const mappings = [
    ['CommandOrControl+Shift+O', () => {
      const cur = settingsService.getSettings().general.overlayEnabled;
      updateSettingsAndBroadcast({ general: { overlayEnabled: !cur } });
    }],
    ['CommandOrControl+Shift+R', () => {
      const cur = settingsService.getSettings().rim.enabled;
      updateSettingsAndBroadcast({ rim: { enabled: !cur } });
    }],
    ['CommandOrControl+Shift+Y', () => {
      const cur = settingsService.getSettings().lyrics.enabled;
      updateSettingsAndBroadcast({ lyrics: { enabled: !cur } });
    }],
    ['CommandOrControl+Shift+L', () => toggleDragMode()],
    ['CommandOrControl+Shift+M', () => createDashboardWindow()],
    ['CommandOrControl+Shift+F', () => toggleStageWindow()]
  ];

  for (const [accel, fn] of mappings) {
    try {
      globalShortcut.register(accel, fn);
    } catch (err) {
      console.warn(`[Shortcut] Could not register ${accel}:`, err.message);
    }
  }
}

function setupDisplayMediaLoopback() {
  session.defaultSession.setDisplayMediaRequestHandler(
    (_request, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          if (!sources || sources.length === 0) {
            callback({});
            return;
          }
          callback({
            video: sources[0],
            audio: 'loopback'
          });
        })
        .catch(() => callback({}));
    },
    { useSystemPicker: false }
  );
}

function applyFullTheme(themeId, opts = {}) {
  const theme = getThemeById(themeId);
  const current = settingsService.getSettings();
  const applyToOverlay = opts.applyToOverlay !== undefined
    ? Boolean(opts.applyToOverlay)
    : current.theme?.applyToOverlay !== false;

  const patch = {
    theme: { activeId: theme.id },
    stage: { scene: theme.stageScene },
    miniPlayer: { skin: theme.miniPlayerSkin }
  };

  if (applyToOverlay) {
    patch.rim = { ...theme.rimPatch };
    patch.lyrics = { ...theme.lyricsPatch };
  }

  return updateSettingsAndBroadcast(patch);
}

function setupIpc() {
  ipcMain.handle('app:get-bootstrap', () => ({
    settings: settingsService.getSettings(),
    media: buildEffectiveMediaState(),
    lyrics: currentLyricsPayload,
    dragMode,
    audioStatus: lastAudioStatus,
    palette: lastExtractedPalette,
    stageOpen: Boolean(stageWin && !stageWin.isDestroyed()),
    displays: getDisplayOptions(),
    catalogs: {
      presets: PRESETS,
      palettes: CURATED_COLOR_PALETTES,
      lyricStyles: LYRIC_STYLES,
      rimModes: RIM_MODES,
      themes: FULL_THEMES,
      stageScenes: STAGE_SCENES,
      stageLayouts: STAGE_LAYOUTS,
      miniPlayerSkins: MINI_PLAYER_SKINS
    }
  }));

  ipcMain.handle('settings:update', (_e, patch) => updateSettingsAndBroadcast(patch));

  ipcMain.handle('settings:apply-preset', (_e, presetId) => {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return settingsService.getSettings();
    return updateSettingsAndBroadcast(preset.patch);
  });

  ipcMain.handle('theme:apply', (_e, themeId, opts) => applyFullTheme(themeId, opts));

  ipcMain.handle('stage:open', () => {
    createStageWindow();
    return true;
  });

  ipcMain.handle('stage:close', () => {
    closeStageWindow();
    return false;
  });

  ipcMain.handle('stage:toggle', () => {
    toggleStageWindow();
    return Boolean(stageWin && !stageWin.isDestroyed());
  });

  ipcMain.handle('stage:toggle-fullscreen', () => {
    if (!stageWin || stageWin.isDestroyed()) return false;
    const nextFs = !stageWin.isFullScreen();
    stageWin.setFullScreen(nextFs);
    updateSettingsAndBroadcast({ stage: { fullscreen: nextFs } });
    return nextFs;
  });

  ipcMain.handle('settings:reset', () => {
    const reset = settingsService.resetSettings();
    syncOverlayBounds();
    if (overlayWin && !overlayWin.isDestroyed()) {
      if (reset.general.overlayEnabled) {
        overlayWin.showInactive();
      } else {
        overlayWin.hide();
      }
    }
    mediaBridge.selectSession(reset.general.selectedSession || 'auto');
    return setAutoStart(Boolean(reset.general.launchAtStartup));
  });

  ipcMain.handle('media:command', (_e, cmd, payload) => {
    if (!mediaBridge) return false;
    switch (cmd) {
      case 'togglePlayPause': return mediaBridge.togglePlayPause();
      case 'next': return mediaBridge.next();
      case 'previous': return mediaBridge.previous();
      case 'seek': return mediaBridge.seek(payload?.positionMs || 0);
      case 'selectSession': return updateSettingsAndBroadcast({ general: { selectedSession: payload?.appId || 'auto' } });
      case 'refresh': return mediaBridge.refresh();
      default: return false;
    }
  });

  ipcMain.handle('lyrics:set-track-offset', (_e, offsetMs) => {
    const state = mediaBridge?.currentState;
    if (!state || !state.title) return 0;
    currentTrackOffsetMs = settingsService.setTrackOffset(state.title, state.artist, offsetMs);
    broadcast('media:state', buildEffectiveMediaState());
    return currentTrackOffsetMs;
  });

  ipcMain.handle('lyrics:search-manual', (_e, query) => lyricsService.searchManual(query));

  ipcMain.handle('lyrics:apply-manual', (_e, record) => {
    const state = mediaBridge?.currentState;
    if (!state || !state.title) return null;
    const applied = lyricsService.applyManualSelection(state.title, state.artist, record);
    if (applied) {
      currentLyricsPayload = applied;
      broadcast('lyrics:data', currentLyricsPayload);
    }
    return applied;
  });

  ipcMain.handle('lyrics:refresh-current', async () => {
    const state = mediaBridge?.currentState;
    if (!state || !state.title) return null;
    const reqSig = `${state.title || ''}|${state.artist || ''}|${state.album || ''}`;
    const lyrics = await lyricsService.fetchLyrics({
      title: state.title,
      artist: state.artist,
      album: state.album,
      durationMs: state.durationMs,
      forceRefresh: true
    });
    if (lastTrackSignature === reqSig) {
      currentLyricsPayload = lyrics;
      broadcast('lyrics:data', currentLyricsPayload);
    }
    return lyrics;
  });

  ipcMain.handle('lyrics:clear-cache', () => {
    lyricsService.clearCache();
    return true;
  });

  ipcMain.handle('overlay:toggle-drag-mode', (_e, forceVal) => {
    toggleDragMode(forceVal);
    return dragMode;
  });

  ipcMain.on('overlay:set-ignore-mouse', (_e, ignore) => {
    if (!overlayWin || overlayWin.isDestroyed() || dragMode) return;
    if (ignore) {
      overlayWin.setIgnoreMouseEvents(true, { forward: true });
    } else {
      overlayWin.setIgnoreMouseEvents(false);
    }
    enforceOverlayFrameless();
  });

  ipcMain.on('overlay:audio-levels', (_e, levels) => {
    if (dashboardWin && !dashboardWin.isDestroyed()) {
      dashboardWin.webContents.send('audio:levels', levels);
    }
    if (stageWin && !stageWin.isDestroyed()) {
      stageWin.webContents.send('audio:levels', levels);
    }
  });

  ipcMain.on('overlay:audio-status', (_e, status) => {
    lastAudioStatus = status;
    if (dashboardWin && !dashboardWin.isDestroyed()) {
      dashboardWin.webContents.send('audio:status', status);
    }
    if (stageWin && !stageWin.isDestroyed()) {
      stageWin.webContents.send('audio:status', status);
    }
  });

  ipcMain.on('overlay:palette-extracted', (_e, palette) => {
    if (Array.isArray(palette) && palette.length > 0) {
      lastExtractedPalette = palette;
    }
    if (dashboardWin && !dashboardWin.isDestroyed()) {
      dashboardWin.webContents.send('palette:updated', palette);
    }
    if (stageWin && !stageWin.isDestroyed()) {
      stageWin.webContents.send('palette:updated', palette);
    }
  });

  ipcMain.handle('audio:restart', () => {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.webContents.send('audio:restart');
    }
    return true;
  });

  ipcMain.handle('system:set-autostart', (_e, enabled) => setAutoStart(enabled));

  ipcMain.on('window:control', (e, action) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win || win.isDestroyed()) return;
    if (action === 'minimize') win.minimize();
    else if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    } else if (action === 'close') {
      win.hide();
    }
  });
}

app.whenReady().then(() => {
  const userDataPath = path.join(app.getPath('appData'), 'lumiverse');
  settingsService = new SettingsService(userDataPath);
  lyricsService = new LyricsService(userDataPath);
  artworkService = new ArtworkService();
  mediaBridge = new MediaBridgeService(PROJECT_ROOT);

  setupDisplayMediaLoopback();
  setupIpc();

  mediaBridge.on('state', (state) => {
    handleMediaStateChange(state);
  });
  mediaBridge.on('error', (err) => {
    console.error('[MediaBridge Fatal]', err.message);
  });
  mediaBridge.on('bridgeError', (err) => {
    console.warn('[MediaBridge Warn]', err.code, err.message);
  });

  const savedSession = settingsService.getSettings().general.selectedSession;
  const actualAutoStart = getAutoStartStatus();
  if (settingsService.getSettings().general.launchAtStartup !== actualAutoStart) {
    settingsService.updateSettings({ general: { launchAtStartup: actualAutoStart } });
  }

  mediaBridge.start();
  if (savedSession && savedSession !== 'auto') {
    setTimeout(() => mediaBridge.selectSession(savedSession), 350);
  }

  createOverlayWindow();
  const isAutoStartLaunch = process.argv.includes('--autostart');
  const sGen = settingsService.getSettings().general;
  if (sGen.launchDashboardOnStart && !(isAutoStartLaunch && sGen.startMinimizedToTray)) {
    createDashboardWindow();
  }
  createTray();
  registerShortcuts();

  screen.on('display-metrics-changed', syncOverlayBounds);
  screen.on('display-added', () => {
    syncOverlayBounds();
    if (dashboardWin && !dashboardWin.isDestroyed()) {
      dashboardWin.webContents.send('system:displays', getDisplayOptions());
    }
  });
  screen.on('display-removed', () => {
    syncOverlayBounds();
    if (dashboardWin && !dashboardWin.isDestroyed()) {
      dashboardWin.webContents.send('system:displays', getDisplayOptions());
    }
  });
});

app.on('second-instance', () => {
  createDashboardWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  if (mediaBridge) mediaBridge.stop();
});

app.on('window-all-closed', () => {
  // Keep running in tray on Windows
});
