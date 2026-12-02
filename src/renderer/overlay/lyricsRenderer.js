(() => {
  class LyricsRenderer {
    constructor(stageEl) {
      this.stage = stageEl;
      this.lyricsData = { source: 'none', syncType: 'none', lines: [] };
      this.palette = ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'];
      this.lastRenderedKey = '';
      this.lastMode = '';
      this.wordSpans = [];
      this.lineNodes = {};
      this.constellationSvg = null;
      this.constellationPath = null;
      this.constellationGlowPath = null;
      this.constellationPts = [];
    }

    setLyrics(payload) {
      this.lyricsData = payload || { source: 'none', syncType: 'none', lines: [] };
      this.lastRenderedKey = '';
      this.lastMode = '';
    }

    setPalette(palette) {
      if (Array.isArray(palette) && palette.length > 0) {
        this.palette = palette;
      }
    }

    _getAccentColor(lyricsSettings) {
      if (lyricsSettings.colorMode === 'white') return '#ffffff';
      if (lyricsSettings.colorMode === 'custom') return lyricsSettings.customColor || '#ffffff';
      return this.palette[1] || this.palette[0] || '#06b6d4';
    }

    _getSecondaryAccent(lyricsSettings) {
      if (lyricsSettings.colorMode === 'white') return '#e2e8f0';
      if (lyricsSettings.colorMode === 'custom') return lyricsSettings.customColor || '#ffffff';
      return this.palette[2] || this.palette[0] || '#ec4899';
    }

    _findLineState(lines, nowMs) {
      if (!lines || lines.length === 0) return { state: 'none', index: -1 };

      if (nowMs < lines[0].time - 450) {
        return { state: 'intro', index: 0, untilMs: lines[0].time - nowMs };
      }

      let lo = 0;
      let hi = lines.length - 1;
      let found = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (lines[mid].time <= nowMs) {
          found = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      const cur = lines[found];
      const next = lines[found + 1];
      const activeEnd = Math.max(cur.endTime || cur.time + cur.duration, cur.time + 1200);

      // Show instrumental break dots when gap after active line exceeds 2.6s
      if (nowMs > activeEnd + 1600 && (!next || next.time - nowMs > 1800)) {
        if (!next && nowMs > activeEnd + 3500) {
          return { state: 'outro', index: found };
        }
        return { state: 'interlude', index: found, nextIndex: next ? found + 1 : -1 };
      }

      return { state: 'active', index: found };
    }

    _renderStatusPill(text, subtext = '') {
      this.stage.innerHTML = `
        <div class="lyric-status-card">
          <div class="interlude-dots">
            <span></span><span></span><span></span>
          </div>
          ${text ? `<div class="lyric-status-title">${this._escapeHtml(text)}</div>` : ''}
          ${subtext ? `<div class="lyric-status-sub">${this._escapeHtml(subtext)}</div>` : ''}
        </div>
      `;
      this.wordSpans = [];
    }

    _escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    _buildWordsFragment(words, activeIdx) {
      const container = document.createElement('span');
      container.className = 'lyric-words-wrap';
      const spans = [];

      if (!Array.isArray(words) || words.length === 0) {
        return { container, spans };
      }

      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        const span = document.createElement('span');
        span.className = 'lyric-word';
        // Preserve trailing whitespace outside the animated inner span or via margin so word wrap works naturally
        const match = w.text.match(/^(\S+)(\s*)$/);
        if (match) {
          span.textContent = match[1];
          container.appendChild(span);
          if (match[2]) {
            container.appendChild(document.createTextNode(match[2]));
          } else if (i < words.length - 1 && !words[i + 1].text.startsWith(' ')) {
            // Joined syllable inside a single word (e.g. "e" + "nough" from LyricsPlus)
            span.classList.add('syllable-joined');
          }
        } else {
          span.textContent = w.text;
          container.appendChild(span);
        }
        spans.push({ el: span, data: w, lineIdx: activeIdx });
      }
      return { container, spans };
    }

    _updateWordHighlights(nowMs, style, audio) {
      const bassLift = audio?.active ? audio.bass * 3 : 0;
      for (let i = 0; i < this.wordSpans.length; i++) {
        const item = this.wordSpans[i];
        const start = item.data.time;
        const dur = Math.max(60, item.data.duration);
        const end = start + dur;

        let p = 0;
        let state = 'upcoming';
        if (nowMs >= end) {
          p = 1;
          state = 'sung';
        } else if (nowMs >= start) {
          p = Math.max(0, Math.min(1, (nowMs - start) / dur));
          state = 'active';
        }

        const el = item.el;
        el.dataset.state = state;
        el.style.setProperty('--wp', p.toFixed(3));

        if (style === 'constellation') {
          el.style.visibility = state === 'upcoming' ? 'hidden' : 'visible';
          el.style.opacity = state === 'upcoming' ? '0' : '';
        } else {
          el.style.visibility = '';
          el.style.opacity = '';
        }

        if (style === 'fisheye') {
          const scale = state === 'active' ? 1.18 + Math.sin(p * Math.PI) * 0.08 + bassLift * 0.02 : state === 'sung' ? 1.0 : 0.94;
          el.style.transform = `scale(${scale.toFixed(3)})`;
        } else if (style === 'kinetic') {
          const lift = state === 'active' ? -(2.5 * Math.sin(p * Math.PI) + bassLift * 0.6) : 0;
          el.style.transform = `translateY(${lift.toFixed(2)}px)`;
        }
      }

      if (style === 'constellation' && this.constellationGlowPath && this.constellationPts.length > 1) {
        let activeProgress = 0;
        const total = this.wordSpans.length;
        for (let i = 0; i < total; i++) {
          const item = this.wordSpans[i];
          const start = item.data.time;
          const dur = Math.max(60, item.data.duration);
          if (nowMs >= start + dur) {
            activeProgress = (i + 1) / total;
          } else if (nowMs >= start) {
            activeProgress = (i + (nowMs - start) / dur) / total;
            break;
          } else {
            break;
          }
        }
        const totalLen = this.constellationGlowPath.getTotalLength();
        this.constellationGlowPath.style.strokeDasharray = `${totalLen}`;
        this.constellationGlowPath.style.strokeDashoffset = `${totalLen * (1 - Math.max(0, Math.min(1, activeProgress)))}`;
      }
    }

    _layoutConstellation() {
      if (!this.constellationSvg || this.wordSpans.length === 0) return;
      const stageRect = this.stage.getBoundingClientRect();
      if (stageRect.width < 10 || stageRect.height < 10) return;

      const pts = [];
      for (let i = 0; i < this.wordSpans.length; i++) {
        const el = this.wordSpans[i].el;
        const offsetY = Math.sin(i * 1.15) * 14;
        el.style.setProperty('--const-y', `${offsetY.toFixed(1)}px`);
        const rect = el.getBoundingClientRect();
        pts.push({
          x: rect.left - stageRect.left + rect.width / 2,
          y: rect.top - stageRect.top + rect.height / 2 + offsetY
        });
      }
      this.constellationPts = pts;
      this.constellationSvg.setAttribute('viewBox', `0 0 ${stageRect.width} ${stageRect.height}`);
      this.constellationSvg.setAttribute('width', `${stageRect.width}`);
      this.constellationSvg.setAttribute('height', `${stageRect.height}`);

      if (pts.length > 1) {
        let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const cur = pts[i];
          const cx = (prev.x + cur.x) / 2;
          d += ` Q ${cx.toFixed(1)} ${prev.y.toFixed(1)}, ${cur.x.toFixed(1)} ${cur.y.toFixed(1)}`;
        }
        this.constellationPath.setAttribute('d', d);
        this.constellationGlowPath.setAttribute('d', d);
      }
    }

    render(nowMs, lyricsSettings, mediaState, audio) {
      if (!lyricsSettings || !lyricsSettings.enabled) {
        this.stage.innerHTML = '';
        this.lastRenderedKey = '';
        return;
      }

      const accent = this._getAccentColor(lyricsSettings);
      const accent2 = this._getSecondaryAccent(lyricsSettings);
      this.stage.style.setProperty('--lyric-accent', accent);
      this.stage.style.setProperty('--lyric-accent-2', accent2);
      this.stage.style.setProperty('--lyric-size', `${lyricsSettings.fontSize || 36}px`);
      this.stage.style.setProperty('--lyric-opacity', String(lyricsSettings.opacity ?? 0.96));
      this.stage.style.setProperty('--lyric-font', lyricsSettings.fontFamily || 'Segoe UI Variable');

      this.stage.dataset.style = lyricsSettings.style || 'kinetic';
      this.stage.dataset.backdrop = lyricsSettings.backdrop || 'shadow';
      this.stage.dataset.align = lyricsSettings.align || 'center';

      // Beat subtle scale pulse on active stage
      const beatTilt = audio?.active ? audio.beat * 1.4 : 0;
      this.stage.style.setProperty('--beat-boost', beatTilt.toFixed(3));

      if (!mediaState?.hasSession || !mediaState?.title) {
        if (this.lastMode !== 'idle') {
          this.lastMode = 'idle';
          this.stage.innerHTML = '';
          this.wordSpans = [];
        }
        return;
      }

      const data = this.lyricsData;
      if (!data || data.syncType === 'loading') {
        if (this.lastMode !== 'loading') {
          this.lastMode = 'loading';
          this._renderStatusPill(mediaState.title, 'Searching free open-source synced lyrics...');
        }
        return;
      }

      if (data.syncType === 'instrumental') {
        if (this.lastMode !== 'instrumental') {
          this.lastMode = 'instrumental';
          this._renderStatusPill('Instrumental', `${mediaState.title} — ${mediaState.artist || ''}`);
        }
        return;
      }

      if (data.syncType === 'none' || !data.lines || data.lines.length === 0) {
        if (this.lastMode !== 'none') {
          this.lastMode = 'none';
          this.stage.innerHTML = '';
          this.wordSpans = [];
        }
        return;
      }

      if (data.syncType === 'plain') {
        if (this.lastMode !== 'plain') {
          this.lastMode = 'plain';
          const preview = data.lines.slice(0, 4).map((l) => `<div class="lyric-line lyric-plain">${this._escapeHtml(l.text)}</div>`).join('');
          this.stage.innerHTML = `<div class="lyric-stack">${preview}</div>`;
          this.wordSpans = [];
        }
        return;
      }

      const lines = data.lines;
      const lineState = this._findLineState(lines, nowMs);
      const style = lyricsSettings.style || 'kinetic';

      if (lineState.state === 'intro' || lineState.state === 'interlude') {
        const key = `${lineState.state}:${lineState.index}:${style}`;
        if (this.lastRenderedKey !== key) {
          this.lastRenderedKey = key;
          this.lastMode = lineState.state;
          const nextLine = lineState.state === 'intro' ? lines[0] : lines[lineState.nextIndex];
          this.stage.innerHTML = `
            <div class="lyric-status-card">
              <div class="interlude-dots"><span></span><span></span><span></span></div>
              ${style !== 'constellation' && nextLine && lyricsSettings.showUpcoming ? `<div class="lyric-next-preview">${this._escapeHtml(nextLine.text)}</div>` : ''}
            </div>
          `;
          this.wordSpans = [];
        }
        return;
      }

      if (lineState.state === 'outro') {
        if (this.lastMode !== 'outro') {
          this.lastMode = 'outro';
          this.lastRenderedKey = 'outro';
          this.stage.innerHTML = '';
          this.wordSpans = [];
        }
        return;
      }

      const activeIdx = lineState.index;
      const renderKey = `active:${activeIdx}:${style}:${lyricsSettings.showPrevious}:${lyricsSettings.showUpcoming}:${lines[activeIdx]?.text}`;

      if (this.lastRenderedKey !== renderKey) {
        this.lastRenderedKey = renderKey;
        this.lastMode = 'active';
        this._rebuildStageDom(lines, activeIdx, lyricsSettings);
      }

      this._updateWordHighlights(nowMs, style, audio);
    }

    _rebuildStageDom(lines, activeIdx, lyricsSettings) {
      const style = lyricsSettings.style || 'kinetic';
      const prevLine = activeIdx > 0 ? lines[activeIdx - 1] : null;
      const prevPrevLine = activeIdx > 1 ? lines[activeIdx - 2] : null;
      const curLine = lines[activeIdx];
      const nextLine = activeIdx + 1 < lines.length ? lines[activeIdx + 1] : null;

      this.stage.innerHTML = '';
      this.wordSpans = [];
      this.constellationSvg = null;
      this.constellationPath = null;
      this.constellationGlowPath = null;

      const stack = document.createElement('div');
      stack.className = `lyric-stack style-${style}`;

      if (style === 'constellation') {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'constellation-svg');
        const bgPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        bgPath.setAttribute('class', 'constellation-line-bg');
        bgPath.style.opacity = '0';
        const glowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        glowPath.setAttribute('class', 'constellation-line-glow');
        svg.appendChild(bgPath);
        svg.appendChild(glowPath);
        this.stage.appendChild(svg);
        this.constellationSvg = svg;
        this.constellationPath = bgPath;
        this.constellationGlowPath = glowPath;
      }

      if (style === 'messages' && prevPrevLine && lyricsSettings.showPrevious) {
        const pp = document.createElement('div');
        pp.className = 'lyric-line lyric-prev-far';
        pp.textContent = prevPrevLine.text;
        stack.appendChild(pp);
      }

      if (prevLine && lyricsSettings.showPrevious && style !== 'typewriter') {
        const prevEl = document.createElement('div');
        prevEl.className = 'lyric-line lyric-prev';
        prevEl.textContent = prevLine.text;
        stack.appendChild(prevEl);
      }

      const activeEl = document.createElement('div');
      activeEl.className = 'lyric-line lyric-active';
      const { container, spans } = this._buildWordsFragment(curLine.words, activeIdx);
      activeEl.appendChild(container);
      if (style === 'typewriter') {
        const caret = document.createElement('span');
        caret.className = 'typewriter-caret';
        activeEl.appendChild(caret);
      }
      stack.appendChild(activeEl);
      this.wordSpans = spans;

      if (style !== 'constellation' && nextLine && lyricsSettings.showUpcoming) {
        const nextEl = document.createElement('div');
        nextEl.className = 'lyric-line lyric-next';
        nextEl.textContent = nextLine.text;
        stack.appendChild(nextEl);
      }

      this.stage.appendChild(stack);

      if (style === 'constellation') {
        requestAnimationFrame(() => this._layoutConstellation());
      }
    }
  }

  window.LumiLyricsRenderer = LyricsRenderer;
})();
