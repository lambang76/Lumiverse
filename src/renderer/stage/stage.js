(() => {
  const $ = (id) => document.getElementById(id);

  const stageCanvasEl = $('stageCanvas');
  const stageRimCanvasEl = $('stageRimCanvas');
  const peakConstCanvasEl = $('peakConstellationCanvas');
  const peakConstCtx = peakConstCanvasEl.getContext('2d');
  const stageLyricsEl = $('stageLyrics');

  const stageCanvas = new window.LumiStageCanvas(stageCanvasEl);
  const stageRim = new window.LumiRimRenderer(stageRimCanvasEl);
  const peakConstellation = new window.LumiConstellationCanvas();
  const lyricsRenderer = new window.LumiLyricsRenderer(stageLyricsEl);

  const REEL_AMBER = ['#ff9e2c', '#ffd166', '#e85d04', '#fff0c2'];

  let settings = null;
  let catalogs = null;
  let mediaState = { hasSession: false, status: 'Closed', positionMs: 0, durationMs: 0, lastUpdatedUnixMs: 0, playbackRate: 1 };
  let latestLyricsPayload = { source: 'none', syncType: 'none', lines: [] };
  let albumPalette = [...REEL_AMBER];
  let hasRealAlbumArt = false;

  function resizePeakConstCanvas() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    peakConstCanvasEl.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    peakConstCanvasEl.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    peakConstCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizePeakConstCanvas();
  let lastArtworkKey = '';
  let lastAudio = { active: false, bass: 0, mid: 0, treble: 0, energy: 0, beat: 0, bins: [] };
  let isSeeking = false;
  let vinylAngle = 0;
  let hudTimer = null;

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function computeEffectivePlaybackMs() {
    if (!mediaState || !mediaState.hasSession) return 0;
    let pos = Number(mediaState.positionMs) || 0;
    if (mediaState.status === 'Playing' && mediaState.lastUpdatedUnixMs > 0) {
      const elapsed = Math.max(0, Date.now() - mediaState.lastUpdatedUnixMs);
      pos += elapsed * (Number(mediaState.playbackRate) || 1);
    }
    if (mediaState.durationMs > 0) pos = Math.min(pos, mediaState.durationMs);
    return Math.max(0, pos);
  }

  function wakeHud() {
    document.body.classList.remove('hud-hidden');
    if (hudTimer) clearTimeout(hudTimer);
    hudTimer = setTimeout(() => {
      document.body.classList.add('hud-hidden');
    }, 3000);
  }

  function getActiveTheme() {
    const id = settings?.theme?.activeId || 'album-adaptive';
    return catalogs?.themes?.find((t) => t.id === id) || catalogs?.themes?.[0];
  }

  function getEffectivePalette() {
    const sceneId = settings?.stage?.scene || 'liquid-mesh';
    if (sceneId === 'peak-constellation') {
      if (settings?.stage?.peakColorLock === 'amber' || !hasRealAlbumArt) {
        return REEL_AMBER;
      }
      return albumPalette;
    }
    const theme = getActiveTheme();
    if (theme && !theme.adaptive && Array.isArray(theme.previewColors)) {
      return theme.previewColors;
    }
    if (settings?.rim?.colorSource === 'custom' && Array.isArray(settings.rim.customColors)) {
      return settings.rim.customColors;
    }
    return albumPalette;
  }

  function renderHudSelectors() {
    if (!catalogs) return;

    const pillsWrap = $('scenePills');
    pillsWrap.innerHTML = '';
    for (const sc of catalogs.stageScenes || []) {
      const btn = document.createElement('button');
      btn.className = `scene-pill ${settings?.stage?.scene === sc.id ? 'active' : ''}`;
      btn.textContent = sc.name;
      btn.title = sc.desc;
      btn.addEventListener('click', () => window.lumiverse.updateSettings({ stage: { scene: sc.id } }));
      pillsWrap.appendChild(btn);
    }

    const selTheme = $('selStageTheme');
    if (selTheme.options.length === 0) {
      for (const th of catalogs.themes || []) {
        const opt = document.createElement('option');
        opt.value = th.id;
        opt.textContent = `Theme: ${th.name}`;
        selTheme.appendChild(opt);
      }
    }
    selTheme.value = settings?.theme?.activeId || 'album-adaptive';

    const selLayout = $('selStageLayout');
    if (selLayout.options.length === 0) {
      for (const lay of catalogs.stageLayouts || []) {
        const opt = document.createElement('option');
        opt.value = lay.id;
        opt.textContent = `Layout: ${lay.name}`;
        selLayout.appendChild(opt);
      }
    }
    selLayout.value = settings?.stage?.layout || 'split';

    const selStyle = $('selStageLyricStyle');
    if (selStyle.options.length === 0) {
      for (const st of catalogs.lyricStyles || []) {
        const opt = document.createElement('option');
        opt.value = st.id;
        opt.textContent = `Lyrics: ${st.name}`;
        selStyle.appendChild(opt);
      }
    }
    selStyle.value = settings?.lyrics?.style || 'kinetic';
  }

  function applySettingsToStage() {
    if (!settings) return;
    const st = settings.stage || {};
    const theme = getActiveTheme();
    const palette = getEffectivePalette();

    document.body.dataset.layout = st.layout || 'split';
    document.body.dataset.scene = st.scene || 'liquid-mesh';
    document.body.dataset.peakView = st.peakView || 'constellation';
    document.body.dataset.themeMode = theme?.mode === 'light' ? 'light' : 'dark';

    $('artworkPane').classList.toggle('hidden', st.showArtwork === false);
    $('lyricsPane').classList.toggle('hidden', st.showLyrics === false);

    stageCanvas.setTargetPalette(palette);
    stageRim.setTargetPalette(palette);
    lyricsRenderer.setPalette(palette);

    const p0 = palette[0] || '#ff9e2c';
    const p1 = palette[1] || '#ffd166';
    $('artAura').style.background = `radial-gradient(circle, ${p0}, ${p1})`;
    $('peakCardHalo').style.background = `radial-gradient(circle, ${p0}78, ${p1}28 55%, transparent 75%)`;
    $('peakArtFrame').style.borderColor = `${p1}99`;

    document.querySelectorAll('#peakDock .dock-btn').forEach((btn) => {
      const act = btn.dataset.peakAction;
      const active =
        act === (st.peakView || 'constellation') ||
        (act === 'rim' && settings.rim?.enabled !== false) ||
        (act === 'color' && st.peakColorLock === 'amber');
      btn.classList.toggle('active', active);
    });

    if (st.scene !== 'vinyl-lounge') {
      $('vinylDisc').style.transform = '';
    }

    renderHudSelectors();
  }

  async function handleMediaChange(nextState) {
    mediaState = nextState;

    if (!mediaState || !mediaState.hasSession) {
      $('stageSourceBadge').textContent = 'No Active Player';
      $('stageTitle').textContent = 'Play music on Spotify, AIMP, Apple Music, or Browser';
      $('stageArtist').textContent = 'Windows 11 GSMTC + Native AIMP + Free Open-Source Synced Lyrics';
      $('stageArt').classList.remove('visible');
      $('stageArtFallback').style.display = 'flex';
      $('stPlay').textContent = '▶';
      $('peakTitle').textContent = 'Nothing Playing';
      $('peakArtist').textContent = 'Play music on Spotify, AIMP, Apple Music, or Browser';
      $('peakPlayerArt').classList.remove('visible');
      $('peakPlayerArtFallback').style.display = 'flex';
      $('peakWallpaperImg').classList.remove('visible');
      $('pwTrackLabel').textContent = 'Nothing Playing';
      $('pkPlayBtn').textContent = '▶';
      $('pwPlay').textContent = '▶';
      return;
    }

    const cleanApp = (mediaState.appId || 'Media').replace(/\.exe$/i, '');
    $('stageSourceBadge').textContent = `${cleanApp} • ${mediaState.status}`;
    $('stageTitle').textContent = mediaState.title || 'Unknown Title';
    $('stageArtist').textContent = [mediaState.artist, mediaState.album].filter(Boolean).join(' — ');
    $('stPlay').textContent = mediaState.status === 'Playing' ? '⏸' : '▶';

    $('peakTitle').textContent = mediaState.title || 'Unknown Title';
    $('peakArtist').textContent = mediaState.artist || cleanApp;
    $('pwTrackLabel').textContent = [mediaState.title, mediaState.artist].filter(Boolean).join(' — ');
    $('pkPlayBtn').textContent = mediaState.status === 'Playing' ? '⏸' : '▶';
    $('pwPlay').textContent = mediaState.status === 'Playing' ? '⏸' : '▶';

    const artKey = mediaState.artworkDataUrl
      ? `${mediaState.title}|${mediaState.artist}|${mediaState.artworkDataUrl.slice(0, 64)}`
      : 'none';

    if (artKey !== lastArtworkKey) {
      lastArtworkKey = artKey;
      if (mediaState.artworkDataUrl) {
        hasRealAlbumArt = true;
        $('stageArt').src = mediaState.artworkDataUrl;
        $('stageArt').classList.add('visible');
        $('stageArtFallback').style.display = 'none';

        $('peakPlayerArt').src = mediaState.artworkDataUrl;
        $('peakPlayerArt').classList.add('visible');
        $('peakPlayerArtFallback').style.display = 'none';

        $('peakWallpaperImg').src = mediaState.artworkDataUrl;
        $('peakWallpaperImg').classList.add('visible');

        albumPalette = await window.LumiColor.extractPaletteFromDataUrl(mediaState.artworkDataUrl);
      } else {
        hasRealAlbumArt = false;
        $('stageArt').classList.remove('visible');
        $('stageArt').removeAttribute('src');
        $('stageArtFallback').style.display = 'flex';

        $('peakPlayerArt').classList.remove('visible');
        $('peakPlayerArt').removeAttribute('src');
        $('peakPlayerArtFallback').style.display = 'flex';

        $('peakWallpaperImg').classList.remove('visible');
        $('peakWallpaperImg').removeAttribute('src');

        albumPalette = [...REEL_AMBER];
      }
      applySettingsToStage();
    }
  }

  function bindEvents() {
    window.addEventListener('mousemove', wakeHud);
    window.addEventListener('mousedown', wakeHud);
    window.addEventListener('resize', () => {
      stageCanvas.resize();
      stageRim.resize();
      resizePeakConstCanvas();
    });

    window.addEventListener('keydown', (e) => {
      wakeHud();
      const targetTag = e.target?.tagName;
      const isTextInput = targetTag === 'INPUT' || targetTag === 'SELECT' || targetTag === 'TEXTAREA';
      const hasModifier = e.ctrlKey || e.altKey || e.metaKey;

      if (e.key === 'Escape') {
        window.lumiverse.closeStage();
      } else if (e.key === 'F11') {
        e.preventDefault();
        window.lumiverse.toggleStageFullscreen();
      } else if (hasModifier || isTextInput) {
        return;
      } else if (e.code === 'Space') {
        e.preventDefault();
        window.lumiverse.sendMediaCommand('togglePlayPause');
      } else if (e.key === 'ArrowRight') {
        window.lumiverse.sendMediaCommand('next');
      } else if (e.key === 'ArrowLeft') {
        window.lumiverse.sendMediaCommand('previous');
      } else if (e.key === '1') {
        window.lumiverse.updateSettings({ stage: { scene: 'peak-constellation', peakView: 'player' } });
      } else if (e.key === '2') {
        window.lumiverse.updateSettings({ stage: { scene: 'peak-constellation', peakView: 'constellation' } });
      } else if (e.key === '3') {
        window.lumiverse.updateSettings({ stage: { scene: 'peak-constellation', peakView: 'wallpaper' } });
      } else if (e.key.toLowerCase() === 'c') {
        const nextLock = settings?.stage?.peakColorLock === 'amber' ? 'album' : 'amber';
        window.lumiverse.updateSettings({ stage: { peakColorLock: nextLock } });
      }
    });

    // Peak Reel Player & Dock Controls
    $('pkPlayBtn').addEventListener('click', () => window.lumiverse.sendMediaCommand('togglePlayPause'));
    $('pkPrevBtn').addEventListener('click', () => window.lumiverse.sendMediaCommand('previous'));
    $('pkNextBtn').addEventListener('click', () => window.lumiverse.sendMediaCommand('next'));
    $('pkLyricsPill').addEventListener('click', () => window.lumiverse.updateSettings({ stage: { peakView: 'constellation' } }));
    $('pkWallBtn').addEventListener('click', () => window.lumiverse.updateSettings({ stage: { peakView: 'wallpaper' } }));
    $('pkColorBtn').addEventListener('click', () => {
      const nextLock = settings?.stage?.peakColorLock === 'amber' ? 'album' : 'amber';
      window.lumiverse.updateSettings({ stage: { peakColorLock: nextLock } });
    });

    $('pwPlay').addEventListener('click', () => window.lumiverse.sendMediaCommand('togglePlayPause'));
    $('pwPrev').addEventListener('click', () => window.lumiverse.sendMediaCommand('previous'));
    $('pwNext').addEventListener('click', () => window.lumiverse.sendMediaCommand('next'));
    $('pwLyrics').addEventListener('click', () => window.lumiverse.updateSettings({ stage: { peakView: 'constellation' } }));

    document.querySelectorAll('#peakDock .dock-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.peakAction;
        if (act === 'player' || act === 'constellation' || act === 'wallpaper') {
          window.lumiverse.updateSettings({ stage: { peakView: act } });
        } else if (act === 'rim') {
          window.lumiverse.updateSettings({ rim: { enabled: !(settings?.rim?.enabled !== false) } });
        } else if (act === 'color') {
          const nextLock = settings?.stage?.peakColorLock === 'amber' ? 'album' : 'amber';
          window.lumiverse.updateSettings({ stage: { peakColorLock: nextLock } });
        } else if (act === 'exit') {
          window.lumiverse.closeStage();
        }
      });
    });

    $('selStageTheme').addEventListener('change', (e) => window.lumiverse.applyTheme(e.target.value));
    $('selStageLayout').addEventListener('change', (e) => window.lumiverse.updateSettings({ stage: { layout: e.target.value } }));
    $('selStageLyricStyle').addEventListener('change', (e) => window.lumiverse.updateSettings({ lyrics: { style: e.target.value } }));
    $('btnStageFullscreen').addEventListener('click', () => window.lumiverse.toggleStageFullscreen());
    $('btnStageClose').addEventListener('click', () => window.lumiverse.closeStage());

    $('stPlay').addEventListener('click', () => window.lumiverse.sendMediaCommand('togglePlayPause'));
    $('stPrev').addEventListener('click', () => window.lumiverse.sendMediaCommand('previous'));
    $('stNext').addEventListener('click', () => window.lumiverse.sendMediaCommand('next'));

    const seek = $('stSeek');
    const clearStageSeek = () => { isSeeking = false; };
    seek.addEventListener('mousedown', () => { isSeeking = true; });
    seek.addEventListener('pointerdown', () => { isSeeking = true; });
    window.addEventListener('mouseup', clearStageSeek);
    window.addEventListener('pointerup', clearStageSeek);
    window.addEventListener('blur', clearStageSeek);
    seek.addEventListener('input', () => {
      const dur = mediaState?.durationMs || 0;
      if (dur > 0) {
        $('stCur').textContent = formatTime((Number(seek.value) / 1000) * dur);
      }
    });
    seek.addEventListener('change', () => {
      const dur = mediaState?.durationMs || 0;
      if (dur > 0) {
        window.lumiverse.sendMediaCommand('seek', { positionMs: (Number(seek.value) / 1000) * dur });
      }
      isSeeking = false;
    });
  }

  let lastFrame = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;

    const isPlaying = mediaState?.status === 'Playing';
    const rawPosMs = computeEffectivePlaybackMs();
    const totalOffset = (settings?.lyrics?.globalOffsetMs || 0) + (mediaState?.trackOffsetMs || 0);
    const syncedPosMs = Math.max(0, rawPosMs + totalOffset);

    const sceneId = settings?.stage?.scene || 'liquid-mesh';
    const theme = getActiveTheme();
    const lightMode = theme?.mode === 'light';
    const audioReactive = settings?.stage?.audioReactive !== false;

    stageCanvas.render(dt, sceneId, isPlaying, lightMode, audioReactive);

    if (sceneId === 'peak-constellation') {
      const peakRimSettings = {
        ...(settings?.rim || {}),
        enabled: settings?.rim?.enabled !== false,
        mode: 'filament',
        thickness: Math.max(36, settings?.rim?.thickness || 48)
      };
      stageRim.render(dt, peakRimSettings, lastAudio, isPlaying);

      if ((settings?.stage?.peakView || 'constellation') === 'constellation' && settings?.stage?.showLyrics !== false) {
        const pal = getEffectivePalette();
        peakConstellation.render(
          peakConstCtx,
          window.innerWidth,
          window.innerHeight,
          syncedPosMs,
          latestLyricsPayload,
          pal,
          lastAudio,
          {
            baseFontSize: Math.round((settings?.lyrics?.fontSize || 34) * 1.15),
            fontFamily: settings?.lyrics?.fontFamily || 'Segoe UI Variable',
            opacity: settings?.lyrics?.opacity ?? 0.96,
            centerYRatio: 0.5,
            accentHex: pal[0] || '#ff9e2c',
            highlightHex: pal[1] || '#ffd166',
            showPrevious: settings?.lyrics?.showPrevious !== false
          }
        );
      } else {
        peakConstCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    } else {
      stageRim.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      peakConstCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      if (sceneId === 'vinyl-lounge' && isPlaying) {
        vinylAngle = (vinylAngle + dt * 36) % 360;
        $('vinylDisc').style.transform = `rotate(${vinylAngle.toFixed(2)}deg)`;
      }

      if (settings && settings.stage?.showLyrics !== false) {
        const layout = settings.stage?.layout || 'split';
        const baseSize = Number(settings.lyrics?.fontSize) || 36;
        const stageFontSize = Math.round(baseSize * (layout === 'cinema' ? 1.55 : 1.32));
        const stageLyricsSettings = {
          ...settings.lyrics,
          enabled: true,
          fontSize: stageFontSize,
          align: layout === 'split' ? 'left' : 'center'
        };
        lyricsRenderer.render(syncedPosMs, stageLyricsSettings, mediaState, lastAudio);
      }
    }

    if (mediaState?.hasSession && !isSeeking) {
      const dur = mediaState.durationMs || 0;
      $('stCur').textContent = formatTime(rawPosMs);
      $('stEnd').textContent = formatTime(dur);
      $('stSeek').value = dur > 0 ? Math.round((rawPosMs / dur) * 1000) : 0;
    }

    requestAnimationFrame(frame);
  }

  async function init() {
    bindEvents();
    wakeHud();

    const boot = await window.lumiverse.getBootstrap();
    settings = boot.settings;
    catalogs = boot.catalogs;
    if (Array.isArray(boot.palette) && boot.palette.length > 0) {
      albumPalette = boot.palette;
    }
    latestLyricsPayload = boot.lyrics || latestLyricsPayload;
    lyricsRenderer.setLyrics(boot.lyrics);

    await handleMediaChange(boot.media);
    applySettingsToStage();

    window.lumiverse.onSettingsUpdated((s) => {
      settings = s;
      applySettingsToStage();
    });
    window.lumiverse.onMediaState((m) => handleMediaChange(m));
    window.lumiverse.onLyricsData((l) => {
      latestLyricsPayload = l || { source: 'none', syncType: 'none', lines: [] };
      lyricsRenderer.setLyrics(l);
    });
    window.lumiverse.onPaletteUpdated((pal) => {
      if (Array.isArray(pal) && pal.length > 0) {
        albumPalette = pal;
        applySettingsToStage();
      }
    });
    window.lumiverse.onAudioLevels((lv) => {
      lastAudio = lv || lastAudio;
      stageCanvas.setAudioLevels(lv);
      $('stMeterBass').style.height = `${Math.round((lv.bass || 0) * 100)}%`;
      $('stMeterMid').style.height = `${Math.round((lv.mid || 0) * 100)}%`;
      $('stMeterTreble').style.height = `${Math.round((lv.treble || 0) * 100)}%`;
    });

    requestAnimationFrame(frame);
  }

  init();
})();
