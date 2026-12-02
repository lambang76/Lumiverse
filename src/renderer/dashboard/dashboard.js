(() => {
  let settings = null;
  let mediaState = null;
  let lyricsPayload = null;
  let catalogs = null;
  let dragMode = false;
  let isSeeking = false;
  let stageOpen = false;
  let livePalette = ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'];

  const $ = (id) => document.getElementById(id);

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function computeCurrentPositionMs() {
    if (!mediaState || !mediaState.hasSession) return 0;
    let pos = Number(mediaState.positionMs) || 0;
    if (mediaState.status === 'Playing' && mediaState.lastUpdatedUnixMs > 0) {
      const elapsed = Math.max(0, Date.now() - mediaState.lastUpdatedUnixMs);
      pos += elapsed * (Number(mediaState.playbackRate) || 1);
    }
    if (mediaState.durationMs > 0) pos = Math.min(pos, mediaState.durationMs);
    return Math.max(0, pos);
  }

  function setupTabs() {
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-item').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        $(`tab-${btn.dataset.tab}`).classList.add('active');
      });
    });
  }

  function applyDashboardTheme(themeId, paletteOverride) {
    if (!catalogs?.themes) return;
    const theme = catalogs.themes.find((t) => t.id === themeId) || catalogs.themes[0];
    if (!theme) return;

    const root = document.documentElement;
    root.dataset.themeMode = theme.mode || 'dark';
    const vars = { ...theme.uiVars };

    if (theme.adaptive && Array.isArray(paletteOverride) && paletteOverride.length >= 2) {
      vars.accent = paletteOverride[1] || paletteOverride[0];
      vars.accent2 = paletteOverride[0] || paletteOverride[2];
      vars.bgGlowA = `${vars.accent2}38`;
      vars.bgGlowB = `${vars.accent}2e`;
      vars.cardActiveBg = `linear-gradient(135deg, ${vars.accent2}42, ${vars.accent}2b)`;
    }

    const cssMap = {
      '--bg': vars.bg,
      '--bg-glow-a': vars.bgGlowA,
      '--bg-glow-b': vars.bgGlowB,
      '--panel': vars.panel,
      '--panel-border': vars.panelBorder,
      '--sidebar-bg': vars.sidebarBg,
      '--titlebar-bg': vars.titlebarBg,
      '--text': vars.text,
      '--muted': vars.muted,
      '--accent': vars.accent,
      '--accent-2': vars.accent2,
      '--input-bg': vars.inputBg,
      '--btn-ghost-bg': vars.btnGhostBg,
      '--btn-ghost-text': vars.btnGhostText,
      '--card-active-bg': vars.cardActiveBg,
      '--badge-bg': vars.badgeBg
    };
    for (const [k, v] of Object.entries(cssMap)) {
      if (v) root.style.setProperty(k, v);
    }
  }

  function updateStageButtons() {
    const titleBtn = $('btnLaunchStageTitle');
    const heroBtn = $('btnLaunchStageHero');
    if (titleBtn) titleBtn.textContent = stageOpen ? 'Close Stage' : 'Fullscreen Stage';
    if (heroBtn) heroBtn.textContent = stageOpen ? 'Close Fullscreen Stage' : 'Launch Fullscreen Stage';
  }

  function renderCatalogCards() {
    if (!catalogs) return;

    const presetsGrid = $('presetsGrid');
    presetsGrid.innerHTML = '';
    for (const p of catalogs.presets) {
      const card = document.createElement('button');
      card.className = `choice-card ${settings.general.activePreset === p.id ? 'active' : ''}`;
      card.innerHTML = `<h4>${p.name}</h4><p>${p.description}</p>`;
      card.addEventListener('click', () => window.lumiverse.applyPreset(p.id));
      presetsGrid.appendChild(card);
    }

    const rimGrid = $('rimModesGrid');
    rimGrid.innerHTML = '';
    for (const m of catalogs.rimModes) {
      const card = document.createElement('button');
      card.className = `choice-card ${settings.rim.mode === m.id ? 'active' : ''}`;
      card.innerHTML = `<h4>${m.name}</h4><p>${m.desc}</p>`;
      card.addEventListener('click', () => window.lumiverse.updateSettings({ rim: { mode: m.id } }));
      rimGrid.appendChild(card);
    }

    const lyrGrid = $('lyricStylesGrid');
    lyrGrid.innerHTML = '';
    for (const st of catalogs.lyricStyles) {
      const card = document.createElement('button');
      card.className = `choice-card ${settings.lyrics.style === st.id ? 'active' : ''}`;
      card.innerHTML = `<h4>${st.name}</h4><p>${st.desc}</p>`;
      card.addEventListener('click', () => window.lumiverse.updateSettings({ lyrics: { style: st.id } }));
      lyrGrid.appendChild(card);
    }

    const palRow = $('curatedPalettesRow');
    palRow.innerHTML = '';
    for (const pal of catalogs.palettes) {
      const chip = document.createElement('button');
      chip.className = 'palette-chip';
      const dots = pal.colors.map((c) => `<i style="background:${c}"></i>`).join('');
      chip.innerHTML = `<span class="chip-dots">${dots}</span><span>${pal.name}</span>`;
      chip.addEventListener('click', () => {
        window.lumiverse.updateSettings({
          rim: { colorSource: 'custom', customColors: [...pal.colors] }
        });
      });
      palRow.appendChild(chip);
    }

    // Full Themes Gallery
    const themesGrid = $('themesGrid');
    if (themesGrid && catalogs.themes) {
      themesGrid.innerHTML = '';
      const activeThemeId = settings?.theme?.activeId || 'album-adaptive';
      for (const th of catalogs.themes) {
        const card = document.createElement('button');
        card.className = `theme-card ${activeThemeId === th.id ? 'active' : ''}`;
        const cols = th.previewColors || ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'];
        const dots = cols.map((c) => `<i style="background:${c}"></i>`).join('');
        card.innerHTML = `
          <div class="theme-preview" style="background: linear-gradient(135deg, ${cols[0]}, ${cols[1]}, ${cols[2] || cols[0]})">
            <span class="theme-tag">${th.tag}</span>
            <span class="theme-dots">${dots}</span>
          </div>
          <h4>${th.name}</h4>
          <p>${th.description}</p>
        `;
        card.addEventListener('click', () => {
          window.lumiverse.applyTheme(th.id, {
            applyToOverlay: $('chkApplyThemeToOverlay').checked
          });
        });
        themesGrid.appendChild(card);
      }
    }

    // Stage Scenes
    const scenesGrid = $('stageScenesGrid');
    if (scenesGrid && catalogs.stageScenes) {
      scenesGrid.innerHTML = '';
      const activeScene = settings?.stage?.scene || 'liquid-mesh';
      for (const sc of catalogs.stageScenes) {
        const card = document.createElement('button');
        card.className = `choice-card ${activeScene === sc.id ? 'active' : ''}`;
        card.innerHTML = `<h4>${sc.name}</h4><p>${sc.desc}</p>`;
        card.addEventListener('click', () => window.lumiverse.updateSettings({ stage: { scene: sc.id } }));
        scenesGrid.appendChild(card);
      }
    }

    // Stage Layouts
    const layoutsGroup = $('stageLayoutsGroup');
    if (layoutsGroup && catalogs.stageLayouts) {
      layoutsGroup.innerHTML = '';
      const activeLayout = settings?.stage?.layout || 'split';
      for (const lay of catalogs.stageLayouts) {
        const btn = document.createElement('button');
        btn.className = `seg-btn ${activeLayout === lay.id ? 'active' : ''}`;
        btn.textContent = lay.name;
        btn.title = lay.desc;
        btn.addEventListener('click', () => window.lumiverse.updateSettings({ stage: { layout: lay.id } }));
        layoutsGroup.appendChild(btn);
      }
    }

    // Mini Player Skins
    const selSkin = $('selMiniSkin');
    if (selSkin && catalogs.miniPlayerSkins) {
      if (selSkin.options.length === 0) {
        for (const sk of catalogs.miniPlayerSkins) {
          const opt = document.createElement('option');
          opt.value = sk.id;
          opt.textContent = `${sk.name} — ${sk.desc}`;
          selSkin.appendChild(opt);
        }
      }
      selSkin.value = settings?.miniPlayer?.skin || 'glass';
    }
  }

  function syncControlsFromSettings() {
    if (!settings) return;

    const btnOverlay = $('btnToggleOverlayQuick');
    btnOverlay.textContent = settings.general.overlayEnabled ? 'Overlay: ON' : 'Overlay: OFF';
    btnOverlay.classList.toggle('off', !settings.general.overlayEnabled);

    $('chkOverlayEnabled').checked = settings.general.overlayEnabled;
    $('chkRimEnabled').checked = settings.rim.enabled;
    $('chkLyricsEnabled').checked = settings.lyrics.enabled;
    $('chkMiniPlayerEnabled').checked = settings.miniPlayer.enabled;

    // Rim controls
    $('rngRimThickness').value = settings.rim.thickness;
    $('valRimThickness').textContent = `${settings.rim.thickness}px`;
    $('rngRimIntensity').value = Math.round(settings.rim.intensity * 100);
    $('valRimIntensity').textContent = `${Math.round(settings.rim.intensity * 100)}%`;
    $('rngRimSoftness').value = Math.round(settings.rim.softness * 100);
    $('valRimSoftness').textContent = `${Math.round(settings.rim.softness * 100)}%`;
    $('rngRimSpeed').value = Math.round(settings.rim.speed * 100);
    $('valRimSpeed').textContent = `${settings.rim.speed.toFixed(1)}x`;
    $('rngRimReactivity').value = Math.round(settings.rim.reactivity * 100);
    $('valRimReactivity').textContent = `${Math.round(settings.rim.reactivity * 100)}%`;
    $('chkRimAudioReactive').checked = settings.rim.audioReactive;

    document.querySelectorAll('[data-rim-color]').forEach((b) => {
      b.classList.toggle('active', b.dataset.rimColor === settings.rim.colorSource);
    });
    $('customColorBox').classList.toggle('disabled', settings.rim.colorSource !== 'custom');
    (settings.rim.customColors || []).forEach((hex, idx) => {
      const inp = $(`colRim${idx}`);
      if (inp) inp.value = hex;
    });

    // Lyrics controls
    $('selLyricFont').value = settings.lyrics.fontFamily;
    $('rngLyricSize').value = settings.lyrics.fontSize;
    $('valLyricSize').textContent = `${settings.lyrics.fontSize}px`;
    $('rngLyricWidth').value = settings.lyrics.maxWidth;
    $('valLyricWidth').textContent = `${settings.lyrics.maxWidth}px`;
    $('rngLyricOpacity').value = Math.round(settings.lyrics.opacity * 100);
    $('valLyricOpacity').textContent = `${Math.round(settings.lyrics.opacity * 100)}%`;
    $('selLyricColorMode').value = settings.lyrics.colorMode;
    $('colLyricCustom').value = settings.lyrics.customColor || '#ffffff';
    $('selLyricBackdrop').value = settings.lyrics.backdrop;
    $('chkShowPrev').checked = settings.lyrics.showPrevious;
    $('chkShowUpcoming').checked = settings.lyrics.showUpcoming;

    document.querySelectorAll('[data-lyr-pos]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lyrPos === settings.lyrics.positionPreset);
    });

    // System & Mini Player
    $('selDisplay').value = settings.general.displayId;
    $('selMiniPos').value = settings.miniPlayer.position;
    $('rngMiniOpacity').value = Math.round(settings.miniPlayer.opacity * 100);
    $('valMiniOpacity').textContent = `${Math.round(settings.miniPlayer.opacity * 100)}%`;
    $('chkCoverTaskbar').checked = settings.general.coverTaskbar;
    $('chkMiniCompact').checked = settings.miniPlayer.compact;
    $('chkLaunchAtStartup').checked = Boolean(settings.general.launchAtStartup);
    $('chkStartMinimized').checked = settings.general.startMinimizedToTray !== false;

    // Themes & Stage
    $('chkApplyThemeToOverlay').checked = settings.theme?.applyToOverlay !== false;
    $('chkStageLyrics').checked = settings.stage?.showLyrics !== false;
    $('chkStageArtwork').checked = settings.stage?.showArtwork !== false;

    applyDashboardTheme(settings.theme?.activeId || 'album-adaptive', livePalette);
    renderCatalogCards();
  }

  function populateMediaSessionSelect() {
    const sel = $('selMediaSession');
    if (!sel) return;
    const currentSelection = settings?.general?.selectedSession || 'auto';
    const sessions = mediaState?.sessions || [];
    sel.innerHTML = '<option value="auto">Auto (Prefer Actively Playing App)</option>';
    let hasCurrent = currentSelection === 'auto';
    for (const s of sessions) {
      const opt = document.createElement('option');
      opt.value = s.appId;
      opt.textContent = `${s.appId} (${s.status})`;
      if (s.appId === currentSelection) hasCurrent = true;
      sel.appendChild(opt);
    }
    if (!hasCurrent && currentSelection) {
      const opt = document.createElement('option');
      opt.value = currentSelection;
      opt.textContent = `${currentSelection} (Offline / Pinned)`;
      sel.appendChild(opt);
    }
    sel.value = currentSelection;
  }

  function updateMediaUi() {
    populateMediaSessionSelect();

    if (!mediaState || !mediaState.hasSession) {
      $('npSourceApp').textContent = 'No Active Player';
      $('npTitle').textContent = 'Play music on Spotify, AIMP, Apple Music, or Browser';
      $('npArtist').textContent = 'Windows 11 GSMTC + Native AIMP detects playback automatically';
      $('npArt').classList.remove('visible');
      $('npArtFallback').style.display = 'flex';
      $('npPlay').textContent = '▶';
      $('valTrackOffset').textContent = '0 ms';
      return;
    }

    const cleanApp = (mediaState.appId || 'Media').replace(/\.exe$/i, '');
    $('npSourceApp').textContent = `${cleanApp} • ${mediaState.status}`;
    $('npTitle').textContent = mediaState.title || 'Unknown Title';
    $('npArtist').textContent = [mediaState.artist, mediaState.album].filter(Boolean).join(' — ');
    $('npPlay').textContent = mediaState.status === 'Playing' ? '⏸' : '▶';
    $('valTrackOffset').textContent = `${mediaState.trackOffsetMs || 0} ms`;

    if (mediaState.artworkDataUrl) {
      $('npArt').src = mediaState.artworkDataUrl;
      $('npArt').classList.add('visible');
      $('npArtFallback').style.display = 'none';
    } else {
      $('npArt').classList.remove('visible');
      $('npArtFallback').style.display = 'flex';
    }

    $('valTrackOffset').textContent = `${offset >= 0 ? '+' : ''}${offset} ms`;
  }

  function updateLyricsBadge() {
    const badge = $('npLyricsBadge');
    if (!lyricsPayload) return;
    const map = {
      word: `Word-Synced • ${lyricsPayload.source}`,
      line: `Line-Synced • ${lyricsPayload.source}`,
      plain: `Plain Text • ${lyricsPayload.source}`,
      instrumental: `Instrumental • ${lyricsPayload.source}`,
      loading: 'Fetching Open-Source Lyrics...',
      none: 'No Synced Lyrics Found'
    };
    badge.textContent = map[lyricsPayload.syncType] || 'Lyrics: Ready';
  }

  function updatePaletteSwatches(palette) {
    if (Array.isArray(palette) && palette.length > 0) {
      livePalette = palette;
      applyDashboardTheme(settings?.theme?.activeId || 'album-adaptive', livePalette);
    }
    const swatches = document.querySelectorAll('#paletteSwatches .swatch');
    if (!Array.isArray(palette)) return;
    swatches.forEach((el, i) => {
      if (palette[i]) el.style.background = palette[i];
    });
    if (palette[0] && palette[1]) {
      $('npGlow').style.background = `radial-gradient(circle at 15% 50%, ${palette[0]}, transparent 55%), radial-gradient(circle at 85% 30%, ${palette[1]}, transparent 50%)`;
    }
  }

  function updateDisplaysDropdown(displays) {
    const sel = $('selDisplay');
    sel.innerHTML = '<option value="primary">Primary Display</option>';
    for (const d of displays || []) {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = d.label;
      sel.appendChild(opt);
    }
    if (settings) sel.value = settings.general.displayId;
  }

  function bindEvents() {
    $('winMin').addEventListener('click', () => window.lumiverse.windowControl('minimize'));
    $('winMax').addEventListener('click', () => window.lumiverse.windowControl('maximize'));
    $('winClose').addEventListener('click', () => window.lumiverse.windowControl('close'));

    $('btnLaunchStageTitle').addEventListener('click', () => window.lumiverse.toggleStage());
    $('btnLaunchStageHero').addEventListener('click', () => window.lumiverse.toggleStage());
    $('btnOpenPeakReel').addEventListener('click', async () => {
      await window.lumiverse.applyTheme('peak-reel', { applyToOverlay: true });
      await window.lumiverse.updateSettings({ stage: { scene: 'peak-constellation', peakView: 'constellation' } });
      await window.lumiverse.openStage();
    });
    $('chkApplyThemeToOverlay').addEventListener('change', (e) => window.lumiverse.updateSettings({ theme: { applyToOverlay: e.target.checked } }));
    $('chkStageLyrics').addEventListener('change', (e) => window.lumiverse.updateSettings({ stage: { showLyrics: e.target.checked } }));
    $('chkStageArtwork').addEventListener('change', (e) => window.lumiverse.updateSettings({ stage: { showArtwork: e.target.checked } }));
    $('selMiniSkin').addEventListener('change', (e) => window.lumiverse.updateSettings({ miniPlayer: { skin: e.target.value } }));

    $('btnToggleOverlayQuick').addEventListener('click', () => {
      window.lumiverse.updateSettings({ general: { overlayEnabled: !settings.general.overlayEnabled } });
    });
    $('btnDragModeQuick').addEventListener('click', () => window.lumiverse.toggleDragMode());
    $('btnOpenDragFromLyrics').addEventListener('click', () => window.lumiverse.toggleDragMode(true));

    // Playback controls
    $('npPlay').addEventListener('click', () => window.lumiverse.sendMediaCommand('togglePlayPause'));
    $('npPrev').addEventListener('click', () => window.lumiverse.sendMediaCommand('previous'));
    $('npNext').addEventListener('click', () => window.lumiverse.sendMediaCommand('next'));

    const seek = $('npSeek');
    const clearDashboardSeek = () => { isSeeking = false; };
    seek.addEventListener('mousedown', () => { isSeeking = true; });
    seek.addEventListener('pointerdown', () => { isSeeking = true; });
    window.addEventListener('mouseup', clearDashboardSeek);
    window.addEventListener('pointerup', clearDashboardSeek);
    window.addEventListener('blur', clearDashboardSeek);
    seek.addEventListener('input', () => {
      const dur = mediaState?.durationMs || 0;
      if (dur > 0) {
        $('npTimeCur').textContent = formatTime((Number(seek.value) / 1000) * dur);
      }
    });
    seek.addEventListener('change', () => {
      const dur = mediaState?.durationMs || 0;
      if (dur > 0) {
        window.lumiverse.sendMediaCommand('seek', { positionMs: (Number(seek.value) / 1000) * dur });
      }
      isSeeking = false;
    });

    // Overview checkboxes
    $('chkOverlayEnabled').addEventListener('change', (e) => window.lumiverse.updateSettings({ general: { overlayEnabled: e.target.checked } }));
    $('chkRimEnabled').addEventListener('change', (e) => window.lumiverse.updateSettings({ rim: { enabled: e.target.checked } }));
    $('chkLyricsEnabled').addEventListener('change', (e) => window.lumiverse.updateSettings({ lyrics: { enabled: e.target.checked } }));
    $('chkMiniPlayerEnabled').addEventListener('change', (e) => window.lumiverse.updateSettings({ miniPlayer: { enabled: e.target.checked } }));

    // Rim sliders & toggles
    $('rngRimThickness').addEventListener('input', (e) => window.lumiverse.updateSettings({ rim: { thickness: Number(e.target.value) } }));
    $('rngRimIntensity').addEventListener('input', (e) => window.lumiverse.updateSettings({ rim: { intensity: Number(e.target.value) / 100 } }));
    $('rngRimSoftness').addEventListener('input', (e) => window.lumiverse.updateSettings({ rim: { softness: Number(e.target.value) / 100 } }));
    $('rngRimSpeed').addEventListener('input', (e) => window.lumiverse.updateSettings({ rim: { speed: Number(e.target.value) / 100 } }));
    $('rngRimReactivity').addEventListener('input', (e) => window.lumiverse.updateSettings({ rim: { reactivity: Number(e.target.value) / 100 } }));
    $('chkRimAudioReactive').addEventListener('change', (e) => window.lumiverse.updateSettings({ rim: { audioReactive: e.target.checked } }));

    document.querySelectorAll('[data-rim-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.lumiverse.updateSettings({ rim: { colorSource: btn.dataset.rimColor } });
      });
    });

    [0, 1, 2, 3].forEach((idx) => {
      $(`colRim${idx}`).addEventListener('input', (e) => {
        const nextColors = [...(settings.rim.customColors || ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'])];
        nextColors[idx] = e.target.value;
        window.lumiverse.updateSettings({ rim: { customColors: nextColors } });
      });
    });

    // Lyrics controls
    $('selLyricFont').addEventListener('change', (e) => window.lumiverse.updateSettings({ lyrics: { fontFamily: e.target.value } }));
    $('rngLyricSize').addEventListener('input', (e) => window.lumiverse.updateSettings({ lyrics: { fontSize: Number(e.target.value) } }));
    $('rngLyricWidth').addEventListener('input', (e) => window.lumiverse.updateSettings({ lyrics: { maxWidth: Number(e.target.value) } }));
    $('rngLyricOpacity').addEventListener('input', (e) => window.lumiverse.updateSettings({ lyrics: { opacity: Number(e.target.value) / 100 } }));
    $('selLyricColorMode').addEventListener('change', (e) => window.lumiverse.updateSettings({ lyrics: { colorMode: e.target.value } }));
    $('colLyricCustom').addEventListener('input', (e) => window.lumiverse.updateSettings({ lyrics: { customColor: e.target.value, colorMode: 'custom' } }));
    $('selLyricBackdrop').addEventListener('change', (e) => window.lumiverse.updateSettings({ lyrics: { backdrop: e.target.value } }));
    $('chkShowPrev').addEventListener('change', (e) => window.lumiverse.updateSettings({ lyrics: { showPrevious: e.target.checked } }));
    $('chkShowUpcoming').addEventListener('change', (e) => window.lumiverse.updateSettings({ lyrics: { showUpcoming: e.target.checked } }));

    document.querySelectorAll('[data-lyr-pos]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.lumiverse.updateSettings({ lyrics: { positionPreset: btn.dataset.lyrPos } });
      });
    });

    // Sync offsets & manual search
    document.querySelectorAll('[data-offset-delta]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = mediaState?.trackOffsetMs || 0;
        window.lumiverse.setTrackOffset(cur + Number(btn.dataset.offsetDelta));
      });
    });
    $('btnResetTrackOffset').addEventListener('click', () => window.lumiverse.setTrackOffset(0));
    $('btnRefreshLyrics').addEventListener('click', () => window.lumiverse.refreshCurrentLyrics());

    async function doSearch() {
      const q = $('inpManualSearch').value.trim() || `${mediaState?.title || ''} ${mediaState?.artist || ''}`.trim();
      if (!q) return;
      const resultsEl = $('manualSearchResults');
      resultsEl.innerHTML = '<div class="search-item"><small>Searching LRCLIB...</small></div>';
      const items = await window.lumiverse.searchLyricsManual(q);
      if (!items || items.length === 0) {
        resultsEl.innerHTML = '<div class="search-item"><small>No matching records on LRCLIB.</small></div>';
        return;
      }
      resultsEl.innerHTML = '';
      for (const item of items) {
        const row = document.createElement('div');
        row.className = 'search-item';
        const kind = item.hasSynced ? 'Synced LRC' : item.instrumental ? 'Instrumental' : 'Plain Text';

        const info = document.createElement('div');
        info.className = 'search-item-info';

        const titleEl = document.createElement('strong');
        titleEl.textContent = `${item.trackName || 'Unknown'} — ${item.artistName || 'Unknown'}`;

        const metaEl = document.createElement('small');
        metaEl.textContent = `${item.albumName || 'Single'} • ${formatTime((item.duration || 0) * 1000)} • ${kind}`;

        info.appendChild(titleEl);
        info.appendChild(metaEl);

        const applyBtn = document.createElement('button');
        applyBtn.className = 'mini-action';
        applyBtn.textContent = 'Apply';
        applyBtn.addEventListener('click', async () => {
          await window.lumiverse.applyManualLyrics(item);
        });

        row.appendChild(info);
        row.appendChild(applyBtn);
        resultsEl.appendChild(row);
      }
    }
    $('btnManualSearch').addEventListener('click', doSearch);
    $('inpManualSearch').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doSearch();
    });

    // System & Mini player
    $('selDisplay').addEventListener('change', (e) => window.lumiverse.updateSettings({ general: { displayId: e.target.value } }));
    $('selMediaSession').addEventListener('change', (e) => window.lumiverse.sendMediaCommand('selectSession', { appId: e.target.value }));
    $('selMiniPos').addEventListener('change', (e) => window.lumiverse.updateSettings({ miniPlayer: { position: e.target.value } }));
    $('rngMiniOpacity').addEventListener('input', (e) => window.lumiverse.updateSettings({ miniPlayer: { opacity: Number(e.target.value) / 100 } }));
    $('chkCoverTaskbar').addEventListener('change', (e) => window.lumiverse.updateSettings({ general: { coverTaskbar: e.target.checked } }));
    $('chkMiniCompact').addEventListener('change', (e) => window.lumiverse.updateSettings({ miniPlayer: { compact: e.target.checked } }));
    $('chkLaunchAtStartup').addEventListener('change', (e) => window.lumiverse.setAutoStart(e.target.checked));
    $('chkStartMinimized').addEventListener('change', (e) => window.lumiverse.updateSettings({ general: { startMinimizedToTray: e.target.checked } }));

    $('btnRestartAudio').addEventListener('click', () => window.lumiverse.restartAudio());
    $('btnClearCache').addEventListener('click', async () => {
      await window.lumiverse.clearLyricsCache();
      $('btnClearCache').textContent = 'Cache Cleared ✓';
      setTimeout(() => { $('btnClearCache').textContent = 'Clear Lyrics Cache'; }, 1800);
    });
    $('btnResetAll').addEventListener('click', () => window.lumiverse.resetSettings());
  }

  function startTimelineTimer() {
    setInterval(() => {
      if (!mediaState || !mediaState.hasSession || isSeeking) return;
      const pos = computeCurrentPositionMs();
      const dur = mediaState.durationMs || 0;
      $('npTimeCur').textContent = formatTime(pos);
      $('npTimeEnd').textContent = formatTime(dur);
      if (dur > 0) {
        $('npSeek').value = Math.round((pos / dur) * 1000);
      } else {
        $('npSeek').value = 0;
      }
    }, 250);
  }

  async function init() {
    setupTabs();
    bindEvents();

    const boot = await window.lumiverse.getBootstrap();
    settings = boot.settings;
    mediaState = boot.media;
    lyricsPayload = boot.lyrics;
    catalogs = boot.catalogs;
    dragMode = boot.dragMode;
    stageOpen = Boolean(boot.stageOpen);
    if (Array.isArray(boot.palette) && boot.palette.length > 0) {
      livePalette = boot.palette;
    }

    updateDisplaysDropdown(boot.displays);
    syncControlsFromSettings();
    updateStageButtons();
    updateMediaUi();
    updateLyricsBadge();
    updatePaletteSwatches(livePalette);

    if (boot.audioStatus) {
      $('audioDot').classList.toggle('online', Boolean(boot.audioStatus.active));
      $('audioStatusText').textContent = boot.audioStatus.message || 'Audio Ready';
    }

    $('btnDragModeQuick').textContent = dragMode ? 'Exit Reposition' : 'Reposition';

    window.lumiverse.onSettingsUpdated((s) => {
      settings = s;
      syncControlsFromSettings();
    });

    window.lumiverse.onMediaState((m) => {
      mediaState = m;
      updateMediaUi();
    });

    window.lumiverse.onLyricsData((l) => {
      lyricsPayload = l;
      updateLyricsBadge();
    });

    window.lumiverse.onDragMode((val) => {
      dragMode = Boolean(val);
      $('btnDragModeQuick').textContent = dragMode ? 'Exit Reposition' : 'Reposition';
    });

    window.lumiverse.onAudioStatus((st) => {
      $('audioDot').classList.toggle('online', Boolean(st.active));
      $('audioStatusText').textContent = st.message || (st.active ? 'WASAPI Active' : 'Audio Inactive');
    });

    window.lumiverse.onAudioLevels((lv) => {
      $('meterBass').style.width = `${Math.round((lv.bass || 0) * 100)}%`;
      $('meterMid').style.width = `${Math.round((lv.mid || 0) * 100)}%`;
      $('meterTreble').style.width = `${Math.round((lv.treble || 0) * 100)}%`;
    });

    window.lumiverse.onPaletteUpdated((pal) => updatePaletteSwatches(pal));
    window.lumiverse.onDisplaysUpdated((d) => updateDisplaysDropdown(d));
    window.lumiverse.onStageStatus((st) => {
      stageOpen = Boolean(st?.open);
      updateStageButtons();
    });

    startTimelineTimer();
  }

  init();
})();
