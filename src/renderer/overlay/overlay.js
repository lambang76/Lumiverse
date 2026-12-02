(() => {
  const rimCanvas = document.getElementById('rimCanvas');
  const constellationCanvasEl = document.getElementById('constellationCanvas');
  const constellationCtx = constellationCanvasEl.getContext('2d');
  const lyricsAnchor = document.getElementById('lyricsAnchor');
  const lyricsStage = document.getElementById('lyricsStage');
  const miniPlayer = document.getElementById('miniPlayer');
  const mpArt = document.getElementById('mpArt');
  const mpArtFallback = document.getElementById('mpArtFallback');
  const mpTitle = document.getElementById('mpTitle');
  const mpArtist = document.getElementById('mpArtist');
  const mpProgressFill = document.getElementById('mpProgressFill');
  const mpControls = document.getElementById('mpControls');
  const mpPlay = document.getElementById('mpPlay');
  const mpPlayIcon = document.getElementById('mpPlayIcon');
  const mpPrev = document.getElementById('mpPrev');
  const mpNext = document.getElementById('mpNext');
  const dragHud = document.getElementById('dragHud');
  const exitDragBtn = document.getElementById('exitDragBtn');

  const rimRenderer = new window.LumiRimRenderer(rimCanvas);
  const lyricsRenderer = new window.LumiLyricsRenderer(lyricsStage);
  const constellationRenderer = new window.LumiConstellationCanvas();
  const audioEngine = new window.LumiAudioEngine({
    onLevels: (levels) => window.lumiverse.sendAudioLevels(levels),
    onStatus: (status) => window.lumiverse.sendAudioStatus(status)
  });

  let settings = null;
  let mediaState = { hasSession: false, status: 'Closed', positionMs: 0, durationMs: 0, lastUpdatedUnixMs: 0, playbackRate: 1 };
  let latestLyricsPayload = { source: 'none', syncType: 'none', lines: [] };
  let albumPalette = [...window.LumiColor.DEFAULT_PALETTE];

  function resizeConstellationCanvas() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    constellationCanvasEl.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    constellationCanvasEl.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    constellationCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeConstellationCanvas();
  let lastArtworkKey = '';
  let isDragMode = false;
  let showingDragPlaceholder = false;
  let lastMpTitle = '';
  let lastMpArtist = '';
  let lastMpPlaying = null;

  function computeEffectivePlaybackMs() {
    if (!mediaState || !mediaState.hasSession) return 0;
    let pos = Number(mediaState.positionMs) || 0;
    if (mediaState.status === 'Playing' && mediaState.lastUpdatedUnixMs > 0) {
      let elapsed = Math.max(0, Date.now() - mediaState.lastUpdatedUnixMs);
      if (!(mediaState.durationMs > 0)) {
        elapsed = Math.min(elapsed, 15000);
      }
      pos += elapsed * (Number(mediaState.playbackRate) || 1);
    }
    if (mediaState.durationMs > 0) {
      pos = Math.min(pos, mediaState.durationMs);
    }
    return Math.max(0, pos);
  }

  function applyLayoutFromSettings() {
    if (!settings) return;

    // Lyrics positioning & width
    const lyr = settings.lyrics;
    lyricsAnchor.style.maxWidth = `${lyr.maxWidth || 820}px`;
    let yPct = 78;
    let xPct = 50;
    if (lyr.positionPreset === 'top') yPct = 15;
    else if (lyr.positionPreset === 'center') yPct = 50;
    else if (lyr.positionPreset === 'bottom') yPct = 78;
    else if (lyr.positionPreset === 'custom') {
      xPct = Math.max(10, Math.min(90, (lyr.customX ?? 0.5) * 100));
      yPct = Math.max(10, Math.min(90, (lyr.customY ?? 0.78) * 100));
    }
    lyricsAnchor.style.left = `${xPct}%`;
    lyricsAnchor.style.top = `${yPct}%`;

    // Rim palette source
    const rim = settings.rim;
    if (rim.colorSource === 'custom' && Array.isArray(rim.customColors)) {
      rimRenderer.setTargetPalette(rim.customColors);
    } else {
      rimRenderer.setTargetPalette(albumPalette);
    }

    // Mini Player styling & placement
    const mp = settings.miniPlayer;
    if (!mp.enabled || !mediaState.hasSession) {
      miniPlayer.classList.add('hidden');
    } else {
      miniPlayer.classList.remove('hidden');
    }
    miniPlayer.classList.toggle('compact', Boolean(mp.compact));
    miniPlayer.dataset.skin = mp.skin || 'glass';
    miniPlayer.classList.toggle('playing', mediaState.status === 'Playing');
    const mpColors = rim.colorSource === 'custom' && Array.isArray(rim.customColors)
      ? rim.customColors
      : albumPalette;
    miniPlayer.style.setProperty('--mp-accent', mpColors[1] || mpColors[0] || '#06b6d4');
    miniPlayer.style.setProperty('--mp-accent-2', mpColors[2] || mpColors[0] || '#ec4899');
    mpControls.classList.toggle('hidden', mp.showControls === false);
    miniPlayer.style.opacity = String(mp.opacity ?? 0.92);

    miniPlayer.style.top = '';
    miniPlayer.style.bottom = '';
    miniPlayer.style.left = '';
    miniPlayer.style.right = '';

    if (mp.position === 'custom' && mp.customX !== null && mp.customY !== null) {
      miniPlayer.style.left = `${mp.customX}px`;
      miniPlayer.style.top = `${mp.customY}px`;
    } else if (mp.position === 'top-left') {
      miniPlayer.style.left = '28px';
      miniPlayer.style.top = '28px';
    } else if (mp.position === 'top-right') {
      miniPlayer.style.right = '28px';
      miniPlayer.style.top = '28px';
    } else if (mp.position === 'bottom-right') {
      miniPlayer.style.right = '28px';
      miniPlayer.style.bottom = '28px';
    } else {
      miniPlayer.style.left = '28px';
      miniPlayer.style.bottom = '28px';
    }
  }

  function updateMiniPlayerContent(posMs) {
    if (!mediaState || !mediaState.hasSession) return;
    const nextTitle = mediaState.title || 'Unknown Track';
    const nextArtist = mediaState.artist || mediaState.appId || '';
    const isPlaying = mediaState.status === 'Playing';

    if (nextTitle !== lastMpTitle) {
      lastMpTitle = nextTitle;
      mpTitle.textContent = nextTitle;
    }
    if (nextArtist !== lastMpArtist) {
      lastMpArtist = nextArtist;
      mpArtist.textContent = nextArtist;
    }

    const dur = Math.max(1, mediaState.durationMs || 0);
    const pct = mediaState.durationMs > 0 ? Math.min(100, (posMs / dur) * 100) : 0;
    mpProgressFill.style.width = `${pct.toFixed(1)}%`;

    if (isPlaying !== lastMpPlaying) {
      lastMpPlaying = isPlaying;
      mpPlayIcon.innerHTML = isPlaying
        ? '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>'
        : '<path d="M8 5v14l11-7z"/>';
    }
  }

  async function handleArtworkChange(state) {
    const artKey = state.artworkDataUrl
      ? `${state.title}|${state.artist}|${state.artworkDataUrl.slice(0, 64)}`
      : 'none';
    if (artKey === lastArtworkKey) return;
    lastArtworkKey = artKey;

    if (state.artworkDataUrl) {
      mpArt.src = state.artworkDataUrl;
      mpArt.classList.add('visible');
      mpArtFallback.style.display = 'none';
      const extracted = await window.LumiColor.extractPaletteFromDataUrl(state.artworkDataUrl);
      albumPalette = extracted;
    } else {
      mpArt.classList.remove('visible');
      mpArt.removeAttribute('src');
      mpArtFallback.style.display = 'flex';
      albumPalette = [...window.LumiColor.DEFAULT_PALETTE];
    }

    lyricsRenderer.setPalette(albumPalette);
    window.lumiverse.sendPaletteExtracted(albumPalette);
    if (settings?.rim?.colorSource !== 'custom') {
      rimRenderer.setTargetPalette(albumPalette);
    }
  }

  // Interactive hover hit-testing for mini-player while keeping rest of desktop click-through
  let lastIgnoreMouse = true;
  function updateHitTest(clientX, clientY) {
    if (isDragMode) return;
    const hitTarget = (el) => {
      if (!el || el.classList.contains('hidden')) return false;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      return (
        clientX >= r.left - 4 &&
        clientX <= r.right + 4 &&
        clientY >= r.top - 4 &&
        clientY <= r.bottom + 4
      );
    };
    const overInteractive = hitTarget(miniPlayer) || hitTarget(dragHud);
    const nextIgnore = !overInteractive;
    if (nextIgnore !== lastIgnoreMouse) {
      lastIgnoreMouse = nextIgnore;
      window.lumiverse.setIgnoreMouse(nextIgnore);
    }
  }

  window.addEventListener('mousemove', (e) => updateHitTest(e.clientX, e.clientY));
  window.addEventListener('mouseleave', () => {
    if (!isDragMode && !lastIgnoreMouse) {
      lastIgnoreMouse = true;
      window.lumiverse.setIgnoreMouse(true);
    }
  });

  mpPlay.addEventListener('click', () => window.lumiverse.sendMediaCommand('togglePlayPause'));
  mpPrev.addEventListener('click', () => window.lumiverse.sendMediaCommand('previous'));
  mpNext.addEventListener('click', () => window.lumiverse.sendMediaCommand('next'));
  exitDragBtn.addEventListener('click', () => window.lumiverse.toggleDragMode(false));

  // Dragging logic in Drag Mode
  function setupDraggable(el, onDrop) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    el.addEventListener('mousedown', (e) => {
      if (!isDragMode) return;
      if (e.target.closest('button')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = el.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (el === lyricsAnchor) {
        const cx = origLeft + el.offsetWidth / 2 + dx;
        const cy = origTop + el.offsetHeight / 2 + dy;
        el.style.left = `${(cx / window.innerWidth) * 100}%`;
        el.style.top = `${(cy / window.innerHeight) * 100}%`;
      } else {
        el.style.right = '';
        el.style.bottom = '';
        el.style.left = `${Math.max(8, Math.min(window.innerWidth - el.offsetWidth - 8, origLeft + dx))}px`;
        el.style.top = `${Math.max(8, Math.min(window.innerHeight - el.offsetHeight - 8, origTop + dy))}px`;
      }
    });

    window.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      onDrop();
    });
  }

  setupDraggable(lyricsAnchor, () => {
    const rect = lyricsAnchor.getBoundingClientRect();
    const cx = (rect.left + rect.width / 2) / window.innerWidth;
    const cy = (rect.top + rect.height / 2) / window.innerHeight;
    window.lumiverse.updateSettings({
      lyrics: {
        positionPreset: 'custom',
        customX: Number(cx.toFixed(4)),
        customY: Number(cy.toFixed(4))
      }
    });
  });

  setupDraggable(miniPlayer, () => {
    const rect = miniPlayer.getBoundingClientRect();
    window.lumiverse.updateSettings({
      miniPlayer: {
        position: 'custom',
        customX: Math.round(rect.left),
        customY: Math.round(rect.top)
      }
    });
  });

  window.addEventListener('resize', () => {
    rimRenderer.resize();
    resizeConstellationCanvas();
  });

  // 60fps Master Render Loop
  let lastFrameTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    const audio = audioEngine.sample(now);
    const isPlaying = mediaState?.status === 'Playing';
    const rawPosMs = computeEffectivePlaybackMs();
    const totalOffset = (settings?.lyrics?.globalOffsetMs || 0) + (mediaState?.trackOffsetMs || 0);
    const syncedPosMs = Math.max(0, rawPosMs + totalOffset);

    if (settings) {
      rimRenderer.render(dt, settings.rim, audio, isPlaying);

      const useCanvasConstellation = Boolean(settings.lyrics?.enabled && settings.lyrics?.style === 'constellation');
      if (useCanvasConstellation) {
        if (isDragMode) {
          if (!showingDragPlaceholder) {
            lyricsStage.innerHTML = '<div class="lyric-status-title" style="padding:10px 18px;font-size:15px;">✦ Constellation Lyrics Area — Drag to Reposition</div>';
            showingDragPlaceholder = true;
          }
        } else if (showingDragPlaceholder || lyricsStage.childElementCount > 0) {
          lyricsStage.innerHTML = '';
          showingDragPlaceholder = false;
        }

        if (mediaState?.hasSession && mediaState?.title) {
          const lyr = settings.lyrics;
          const centerYRatio =
            lyr.positionPreset === 'top' ? 0.24
              : lyr.positionPreset === 'center' ? 0.5
                : lyr.positionPreset === 'custom' ? Math.max(0.2, Math.min(0.84, lyr.customY ?? 0.72))
                  : 0.72;
          const effectivePal = settings.rim?.colorSource === 'custom' && Array.isArray(settings.rim.customColors)
            ? settings.rim.customColors
            : albumPalette;
          const accentHex = lyr.colorMode === 'white'
            ? '#ffffff'
            : lyr.colorMode === 'custom'
              ? lyr.customColor
              : (effectivePal[0] || '#ff9e2c');
          const highlightHex = lyr.colorMode === 'white'
            ? '#ffffff'
            : (effectivePal[1] || accentHex);

          constellationRenderer.render(
            constellationCtx,
            window.innerWidth,
            window.innerHeight,
            syncedPosMs,
            latestLyricsPayload,
            effectivePal,
            audio,
            {
              baseFontSize: lyr.fontSize || 34,
              fontFamily: lyr.fontFamily || 'Segoe UI Variable',
              opacity: lyr.opacity ?? 0.96,
              centerYRatio,
              accentHex,
              highlightHex,
              showPrevious: lyr.showPrevious !== false
            }
          );
        } else {
          constellationCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        }
      } else {
        showingDragPlaceholder = false;
        constellationCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        lyricsRenderer.render(syncedPosMs, settings.lyrics, mediaState, audio);
      }
      updateMiniPlayerContent(rawPosMs);
    }

    requestAnimationFrame(frame);
  }

  async function init() {
    const boot = await window.lumiverse.getBootstrap();
    settings = boot.settings;
    mediaState = boot.media;
    latestLyricsPayload = boot.lyrics || latestLyricsPayload;
    lyricsRenderer.setLyrics(boot.lyrics);
    isDragMode = Boolean(boot.dragMode);
    document.body.classList.toggle('drag-mode', isDragMode);
    dragHud.classList.toggle('hidden', !isDragMode);

    await handleArtworkChange(mediaState);
    applyLayoutFromSettings();

    window.lumiverse.onSettingsUpdated((nextSettings) => {
      settings = nextSettings;
      applyLayoutFromSettings();
    });

    window.lumiverse.onMediaState((nextState) => {
      mediaState = nextState;
      handleArtworkChange(nextState);
      applyLayoutFromSettings();
    });

    window.lumiverse.onLyricsData((payload) => {
      latestLyricsPayload = payload || { source: 'none', syncType: 'none', lines: [] };
      lyricsRenderer.setLyrics(payload);
    });

    window.lumiverse.onDragMode((val) => {
      isDragMode = Boolean(val);
      lastIgnoreMouse = !isDragMode;
      document.body.classList.toggle('drag-mode', isDragMode);
      dragHud.classList.toggle('hidden', !isDragMode);
    });

    window.lumiverse.onAudioRestart(() => {
      audioEngine.start();
    });

    // Start WASAPI Loopback capture
    audioEngine.start();
    requestAnimationFrame(frame);
  }

  init();
})();
