(() => {
  const REEL_AMBER_PALETTE = ['#ff9e2c', '#ffd166', '#e85d04', '#fff0c2'];

  function seededRand(seed) {
    let s = (seed * 1664525 + 1013904223) >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return [255, 179, 71];
    const clean = hex.replace('#', '');
    if (clean.length === 3) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16)
      ];
    }
    const num = parseInt(clean.slice(0, 6), 16);
    if (Number.isNaN(num)) return [255, 179, 71];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgba(rgb, alpha) {
    return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }

  class VerciConstellationCanvas {
    constructor() {
      this.layoutCache = new Map();
      this.lastCacheDims = '';
      this.sessionSalt = Math.floor(Math.random() * 0x7fffffff);
      this.lastTrackKey = '';
    }

    _groupIntoWords(rawWords) {
      if (!Array.isArray(rawWords) || rawWords.length === 0) return [];
      const merged = [];
      let current = null;

      for (let i = 0; i < rawWords.length; i++) {
        const tok = rawWords[i];
        const rawText = String(tok.text || '');
        if (!rawText) continue;

        const time = Number(tok.time) || 0;
        const duration = Math.max(80, Number(tok.duration) || 180);

        if (!current) {
          current = {
            text: rawText,
            time,
            endTime: time + duration
          };
        } else {
          current.text += rawText;
          current.endTime = Math.max(current.endTime, time + duration);
        }

        const endsWithSpace = /\s$/.test(rawText);
        if (endsWithSpace || i === rawWords.length - 1) {
          const cleanLabel = current.text.trim().toLowerCase();
          if (cleanLabel) {
            merged.push({
              text: cleanLabel,
              time: current.time,
              duration: Math.max(90, current.endTime - current.time)
            });
          }
          current = null;
        }
      }

      return merged;
    }

    _computeLineLayout(lineIdx, words, width, height, opts = {}) {
      const centerYRatio = opts.centerYRatio ?? 0.5;
      const baseFontSize = opts.baseFontSize || 34;
      const bandKey = centerYRatio.toFixed(2);
      const dimsKey = `${width}x${height}:${this.sessionSalt}:${lineIdx}:${words.length}:${bandKey}`;

      if (this.lastCacheDims !== `${width}x${height}`) {
        this.layoutCache.clear();
        this.lastCacheDims = `${width}x${height}`;
      }
      if (this.layoutCache.has(dimsKey)) {
        return this.layoutCache.get(dimsKey);
      }

      const count = words.length;
      const minX = width * 0.09;
      const maxX = width * 0.91;
      const isCenteredStage = Math.abs(centerYRatio - 0.5) < 0.05;
      const centerY = height * centerYRatio;
      const minY = isCenteredStage ? height * 0.14 : Math.max(height * 0.14, centerY - height * 0.25);
      const maxY = isCenteredStage ? height * 0.84 : Math.min(height * 0.85, centerY + height * 0.25);

      const prevNodes = opts.prevNodes || null;
      const minGap = Math.max(92, baseFontSize * 2.75);
      const horizLabelGap = Math.max(115, baseFontSize * 3.8);
      const vertLabelGap = Math.max(46, baseFontSize * 1.5);
      const maxLeap = Math.max(minGap * 1.65, Math.min(width * 0.42, height * 0.58));

      const isClearOfNodes = (x, y, list, gap) => {
        for (const n of list) {
          const dx = Math.abs(x - n.x);
          const dy = Math.abs(y - n.y);
          if (Math.hypot(dx, dy) < gap) return false;
          if (dy < vertLabelGap && dx < horizLabelGap) return false;
        }
        return true;
      };

      // 1. Completely random start position inside safe bounds (avoiding prevNodes if possible)
      let startX = minX + Math.random() * (maxX - minX);
      let startY = minY + Math.random() * (maxY - minY);
      if (prevNodes && prevNodes.length > 0) {
        for (let attempt = 0; attempt < 15; attempt++) {
          const cx = minX + Math.random() * (maxX - minX);
          const cy = minY + Math.random() * (maxY - minY);
          const clearPrev = prevNodes.every((pn) => Math.hypot(cx - pn.x, cy - pn.y) >= 110);
          if (clearPrev) {
            startX = cx;
            startY = cy;
            break;
          }
        }
      }

      const nodes = [{ x: startX, y: startY, word: words[0] }];

      // 2. True independent 360-degree rejection-sampled walk with wildly varied hop lengths
      for (let i = 1; i < count; i++) {
        const prev = nodes[i - 1];
        let accepted = null;

        for (let attempt = 0; attempt < 40; attempt++) {
          const angle = Math.random() * Math.PI * 2;
          const leap = minGap + Math.pow(Math.random(), 0.85) * (maxLeap - minGap);
          const nx = prev.x + Math.cos(angle) * leap;
          const ny = prev.y + Math.sin(angle) * leap;

          if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
          if (!isClearOfNodes(nx, ny, nodes, minGap)) continue;

          if (attempt < 20 && prevNodes && prevNodes.length > 0) {
            const clearPrev = prevNodes.every((pn) => Math.hypot(nx - pn.x, ny - pn.y) >= 85);
            if (!clearPrev) continue;
          }

          accepted = { x: nx, y: ny };
          break;
        }

        if (!accepted) {
          // Dense-line fallback: pick random point inside safe bounds maximizing clearance
          let bestPt = {
            x: minX + Math.random() * (maxX - minX),
            y: minY + Math.random() * (maxY - minY)
          };
          let bestMinD = -1;
          for (let k = 0; k < 24; k++) {
            const cx = minX + Math.random() * (maxX - minX);
            const cy = minY + Math.random() * (maxY - minY);
            let minD = Infinity;
            for (const n of nodes) {
              const d = Math.hypot(cx - n.x, cy - n.y);
              if (d < minD) minD = d;
            }
            if (minD > bestMinD) {
              bestMinD = minD;
              bestPt = { x: cx, y: cy };
            }
          }
          accepted = bestPt;
        }

        nodes.push({ x: accepted.x, y: accepted.y, word: words[i] });
      }

      // 3. Smart label placement + randomized per-word editorial typography (cached per line, zero flicker)
      const heroCount = count >= 5 ? 2 : 1;
      const heroSet = new Set();
      while (heroSet.size < Math.min(heroCount, count)) {
        heroSet.add(Math.floor(Math.random() * count));
      }
      const styleChoices = ['bold-sans', 'serif-italic', 'light-wide', 'mono-accent'];

      for (let i = 0; i < nodes.length; i++) {
        const cur = nodes[i];
        const neighbors = [];
        if (i > 0) neighbors.push(nodes[i - 1]);
        if (i < nodes.length - 1) neighbors.push(nodes[i + 1]);

        let labelAbove = Math.random() > 0.5;
        if (neighbors.length > 0) {
          const avgNeighborY = neighbors.reduce((s, n) => s + n.y, 0) / neighbors.length;
          labelAbove = cur.y <= avgNeighborY;
        }
        if (cur.y - minY < 48) labelAbove = false;
        else if (maxY - cur.y < 48) labelAbove = true;

        const isHero = heroSet.has(i);
        const sizeScale = isHero
          ? 1.28 + Math.random() * 0.27
          : Math.random() < 0.48
            ? 0.64 + Math.random() * 0.18
            : 0.88 + Math.random() * 0.26;

        cur.labelAbove = labelAbove;
        cur.sizeScale = Number(sizeScale.toFixed(3));
        cur.fontStyle = styleChoices[Math.floor(Math.random() * styleChoices.length)];
        cur.tiltRad = Number(((Math.random() - 0.5) * 0.14).toFixed(4));
        cur.starScale = Number((0.78 + Math.random() * 0.54).toFixed(3));
        cur.useUpper = cur.fontStyle === 'light-wide' && sizeScale < 0.86 && Math.random() < 0.55;
      }

      this.layoutCache.set(dimsKey, nodes);
      return nodes;
    }

    _drawStar4(ctx, x, y, outerR, innerR) {
      ctx.beginPath();
      ctx.moveTo(x, y - outerR);
      ctx.quadraticCurveTo(x + innerR, y - innerR, x + outerR, y);
      ctx.quadraticCurveTo(x + innerR, y + innerR, x, y + outerR);
      ctx.quadraticCurveTo(x - innerR, y + innerR, x - outerR, y);
      ctx.quadraticCurveTo(x - innerR, y - innerR, x, y - outerR);
      ctx.closePath();
    }

    _findActiveLine(lines, nowMs) {
      if (!lines || lines.length === 0) return { state: 'none', index: -1 };
      if (nowMs < lines[0].time - 550) return { state: 'intro', index: 0 };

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
      if (nowMs > activeEnd + 1800 && (!next || next.time - nowMs > 2000)) {
        return { state: 'interlude', index: found };
      }
      return { state: 'active', index: found };
    }

    _drawConstellationLayer(ctx, nodes, nowMs, primaryRgb, highlightRgb, opts) {
      const {
        layerAlpha = 1,
        fontSize = 34,
        fontFamily = 'Segoe UI Variable',
        isReceding = false,
        beat = 0,
        revealAll = false
      } = opts;

      if (!nodes || nodes.length === 0) return;

      let activeWordIdx = -1;
      let maxRevealedIdx = revealAll ? nodes.length - 1 : -1;

      if (!revealAll) {
        for (let i = 0; i < nodes.length; i++) {
          const w = nodes[i].word;
          if (nowMs >= w.time) {
            maxRevealedIdx = i;
            if (nowMs <= w.time + w.duration) {
              activeWordIdx = i;
            }
          }
        }
        if (activeWordIdx === -1 && maxRevealedIdx >= 0) {
          activeWordIdx = maxRevealedIdx;
        }
      }

      // 1. Crisp 1px connecting vector lines sequentially (only revealed segments, comet-shooting to active star)
      ctx.save();
      for (let i = 1; i < nodes.length; i++) {
        const revealed = i <= maxRevealedIdx;
        if (!revealed) continue;

        const a = nodes[i - 1];
        const b = nodes[i];
        const lineAlpha = layerAlpha * (isReceding ? 0.34 : 0.72);
        if (lineAlpha <= 0.01) continue;

        ctx.lineWidth = isReceding ? 0.9 : 1.2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);

        if (!isReceding && i === maxRevealedIdx && !revealAll) {
          const w = b.word;
          const rawT = Math.max(0, Math.min(1, (nowMs - w.time) / Math.min(260, Math.max(120, w.duration))));
          const t = 0.04 + 0.96 * (1 - Math.pow(1 - rawT, 2.2));
          const tipX = a.x + (b.x - a.x) * t;
          const tipY = a.y + (b.y - a.y) * t;
          const grad = ctx.createLinearGradient(a.x, a.y, tipX, tipY);
          grad.addColorStop(0, rgba(primaryRgb, lineAlpha * 0.45));
          grad.addColorStop(1, rgba(highlightRgb, Math.min(1, lineAlpha * 1.25)));
          ctx.strokeStyle = grad;
          ctx.lineTo(tipX, tipY);
        } else {
          ctx.strokeStyle = rgba(primaryRgb, lineAlpha);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // 2. 4-point diamond star nodes & randomized editorial word labels (upcoming nodes stay completely hidden)
      const orbitRot = performance.now() * 0.0012;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const isActive = !isReceding && i === activeWordIdx;
        const isSung = isReceding || i < activeWordIdx || (i <= maxRevealedIdx && !isActive);
        const isUpcoming = !isSung && !isActive;

        if (isUpcoming) continue;

        const age = isActive ? Math.max(0, nowMs - n.word.time) : 0;
        const appearT = isActive ? Math.min(1, age / 180) : 1;
        const appearEase = 1 - Math.pow(1 - appearT, 3);

        const nodeAlpha = isActive
          ? layerAlpha * (0.15 + 0.85 * appearEase)
          : layerAlpha * (isReceding ? 0.48 : 0.72);
        if (nodeAlpha <= 0.01) continue;

        const starScale = n.starScale || 1.0;
        const baseStarR = (isReceding ? 6 : isActive ? (12.5 + beat * 3) * (0.45 + 0.55 * appearEase) : 8.5) * starScale;
        const innerR = baseStarR * 0.24;

        ctx.save();
        if (isActive) {
          // Crisp inner orbit halo ring
          ctx.strokeStyle = rgba(highlightRgb, nodeAlpha * 0.66);
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(n.x, n.y, baseStarR * 1.68, 0, Math.PI * 2);
          ctx.stroke();

          // Rotating dashed outer celestial ring
          ctx.save();
          ctx.translate(n.x, n.y);
          ctx.rotate(orbitRot);
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = rgba(primaryRgb, nodeAlpha * 0.42);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, 0, baseStarR * 2.25, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // 2 tiny orbiting micro-sparkles
          for (let sp = 0; sp < 2; sp++) {
            const ang = orbitRot * 1.6 + sp * Math.PI;
            const sx = Math.cos(ang) * baseStarR * 2.25;
            const sy = Math.sin(ang) * baseStarR * 2.25;
            this._drawStar4(ctx, sx, sy, 3.2, 0.8);
            ctx.fillStyle = rgba(highlightRgb, nodeAlpha * 0.85);
            ctx.fill();
          }
          ctx.restore();

          const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, baseStarR * 2.6);
          glow.addColorStop(0, rgba(highlightRgb, nodeAlpha * 0.58));
          glow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = glow;
          ctx.fillRect(n.x - baseStarR * 2.6, n.y - baseStarR * 2.6, baseStarR * 5.2, baseStarR * 5.2);
        }

        this._drawStar4(ctx, n.x, n.y, baseStarR, innerR);
        ctx.fillStyle = isActive
          ? rgba(highlightRgb, nodeAlpha)
          : rgba(primaryRgb, nodeAlpha);
        ctx.fill();

        const sizeMul = n.sizeScale || 1.0;
        let popScale = 1.0;
        if (isActive) {
          const t = Math.min(1, age / 220);
          // Smooth elastic pop-in 0.86 -> 1.04 -> 1.0
          popScale = t < 1 ? 0.86 + 0.14 * (1 - Math.pow(1 - t, 3)) + Math.sin(t * Math.PI) * 0.05 : 1.0;
        }

        const stateFactor = isReceding ? 0.54 : isActive ? 1.05 : 0.68;
        const wordSize = Math.max(13, Math.round(fontSize * stateFactor * sizeMul * popScale));

        let fontSpec = '';
        const styleKind = n.fontStyle || 'bold-sans';
        const primaryFontStack = fontFamily.includes(',') ? fontFamily : `"${fontFamily}"`;
        if (styleKind === 'serif-italic') {
          fontSpec = `italic ${isActive ? '700' : '400'} ${wordSize}px Georgia, "Times New Roman", serif`;
        } else if (styleKind === 'mono-accent') {
          fontSpec = `${isActive ? '700' : '500'} ${Math.round(wordSize * 0.92)}px "Cascadia Code", Consolas, monospace`;
        } else if (styleKind === 'light-wide') {
          fontSpec = `${isActive ? '600' : '300'} ${wordSize}px ${primaryFontStack}, "Segoe UI", sans-serif`;
        } else {
          fontSpec = `${isActive ? '800' : '600'} ${wordSize}px ${primaryFontStack}, "Segoe UI", sans-serif`;
        }

        const displayLabel = n.useUpper ? n.word.text.toUpperCase() : n.word.text;
        const gap = baseStarR * (isActive ? 2.05 : 1.5) + 6;
        const labelY = n.labelAbove ? n.y - gap : n.y + gap;

        ctx.save();
        ctx.translate(n.x, labelY);
        if (n.tiltRad) ctx.rotate(n.tiltRad);
        ctx.font = fontSpec;
        ctx.textAlign = 'center';
        ctx.textBaseline = n.labelAbove ? 'bottom' : 'top';
        try {
          ctx.letterSpacing = styleKind === 'light-wide' ? '0.16em' : '0px';
        } catch {
          // Ignore on environments without Canvas letterSpacing
        }

        if (isActive) {
          ctx.shadowColor = rgba(primaryRgb, 0.88);
          ctx.shadowBlur = 20;
          ctx.fillStyle = rgba(highlightRgb, nodeAlpha);
        } else {
          ctx.shadowBlur = 0;
          ctx.fillStyle = rgba(primaryRgb, nodeAlpha);
        }
        ctx.fillText(displayLabel, 0, 0);
        ctx.restore();
        ctx.restore();
      }
    }

    render(ctx, width, height, nowMs, lyricsData, palette, audio, opts = {}) {
      ctx.clearRect(0, 0, width, height);
      if (!lyricsData || !Array.isArray(lyricsData.lines) || lyricsData.lines.length === 0) return;
      if (lyricsData.syncType === 'none' || lyricsData.syncType === 'plain' || lyricsData.syncType === 'loading') return;

      const trackKey = `${lyricsData.trackName || ''}|${lyricsData.artistName || ''}|${lyricsData.lines.length}`;
      if (trackKey !== this.lastTrackKey) {
        this.lastTrackKey = trackKey;
        this.sessionSalt = Math.floor(Math.random() * 0x7fffffff);
        this.layoutCache.clear();
      }

      const pal = Array.isArray(palette) && palette.length > 0 ? palette : REEL_AMBER_PALETTE;
      const primaryHex = opts.accentHex || pal[0] || '#ff9e2c';
      const highlightHex = opts.highlightHex || pal[1] || '#ffd166';
      const primaryRgb = hexToRgb(primaryHex);
      const highlightRgb = hexToRgb(highlightHex);

      const opacity = opts.opacity ?? 0.96;
      const baseFontSize = opts.baseFontSize || 34;
      const fontFamily = opts.fontFamily || 'Segoe UI Variable';
      const centerYRatio = opts.centerYRatio ?? 0.5;
      const beat = audio?.active ? audio.beat : 0;

      const lineState = this._findActiveLine(lyricsData.lines, nowMs);
      if (lineState.state === 'none') return;

      if (lineState.state === 'intro' || lineState.state === 'interlude') {
        const t = performance.now() * 0.002;
        const pts = [
          { x: width * 0.44, y: height * centerYRatio - 16 },
          { x: width * 0.51, y: height * (centerYRatio + 0.03) },
          { x: width * 0.56, y: height * centerYRatio - 10 }
        ];
        ctx.save();
        ctx.strokeStyle = rgba(primaryRgb, opacity * 0.35);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[1].x, pts[1].y);
        ctx.lineTo(pts[2].x, pts[2].y);
        ctx.stroke();

        pts.forEach((p, idx) => {
          const r = 6.5 + Math.sin(t * 1.8 + idx * 1.2) * 2.5 + beat * 3;
          this._drawStar4(ctx, p.x, p.y, r, r * 0.24);
          ctx.fillStyle = rgba(highlightRgb, opacity * (0.55 + Math.sin(t + idx) * 0.25));
          ctx.fill();
        });
        ctx.restore();
        return;
      }

      const activeIdx = lineState.index;
      const curLine = lyricsData.lines[activeIdx];
      const curWords = this._groupIntoWords(curLine.words);

      // Compute / reuse previous constellation in its exact original coordinates so it fades in place
      let prevNodes = null;
      if (activeIdx > 0 && opts.showPrevious !== false) {
        const prevLine = lyricsData.lines[activeIdx - 1];
        const elapsedSincePrev = nowMs - (prevLine.endTime || prevLine.time + prevLine.duration);
        const prevWords = this._groupIntoWords(prevLine.words);
        prevNodes = this._computeLineLayout(activeIdx - 1, prevWords, width, height, {
          centerYRatio,
          baseFontSize
        });

        if (elapsedSincePrev < 5200) {
          const fadeOut = Math.max(0, 1 - Math.max(0, elapsedSincePrev - 1200) / 4000);
          if (fadeOut > 0.04) {
            this._drawConstellationLayer(ctx, prevNodes, nowMs, primaryRgb, highlightRgb, {
              layerAlpha: opacity * fadeOut,
              fontSize: baseFontSize,
              fontFamily,
              isReceding: true,
              revealAll: true
            });
          }
        }
      }

      const curNodes = this._computeLineLayout(activeIdx, curWords, width, height, {
        centerYRatio,
        baseFontSize,
        prevNodes
      });

      // Faint bridge filament shoots from previous constellation's last star only once current line's first word triggers
      if (prevNodes && prevNodes.length > 0 && curNodes.length > 0 && nowMs >= curNodes[0].word.time) {
        const elapsedSincePrev = nowMs - (lyricsData.lines[activeIdx - 1].endTime || lyricsData.lines[activeIdx - 1].time + lyricsData.lines[activeIdx - 1].duration);
        if (elapsedSincePrev < 5200) {
          const fadeOut = Math.max(0, 1 - Math.max(0, elapsedSincePrev - 1200) / 4000);
          const lastPrev = prevNodes[prevNodes.length - 1];
          const firstCur = curNodes[0];
          const rawBridgeT = Math.max(0, Math.min(1, (nowMs - firstCur.word.time) / 260));
          const bridgeT = 0.04 + 0.96 * (1 - Math.pow(1 - rawBridgeT, 2.2));
          const bx = lastPrev.x + (firstCur.x - lastPrev.x) * bridgeT;
          const by = lastPrev.y + (firstCur.y - lastPrev.y) * bridgeT;
          ctx.save();
          ctx.strokeStyle = rgba(primaryRgb, opacity * fadeOut * 0.22);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(lastPrev.x, lastPrev.y);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Active foreground constellation
      this._drawConstellationLayer(ctx, curNodes, nowMs, primaryRgb, highlightRgb, {
        layerAlpha: opacity,
        fontSize: baseFontSize,
        fontFamily,
        isReceding: false,
        beat,
        revealAll: false
      });
    }
  }

  window.LumiConstellationCanvas = VerciConstellationCanvas;
})();
