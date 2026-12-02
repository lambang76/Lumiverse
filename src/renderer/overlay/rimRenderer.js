(() => {
  class RimRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(1.5, window.devicePixelRatio || 1);

      this.targetPalette = [
        [124, 58, 237],
        [6, 182, 212],
        [236, 72, 153],
        [59, 130, 246]
      ];
      this.currentPalette = this.targetPalette.map((c) => [...c]);
      this.phase = 0;
      this.resize();
    }

    resize() {
      this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
      this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    setTargetPalette(hexList) {
      if (!Array.isArray(hexList) || hexList.length === 0) return;
      for (let i = 0; i < 4; i++) {
        const hex = hexList[i % hexList.length];
        this.targetPalette[i] = window.LumiColor.hexToRgb(hex);
      }
    }

    _lerpColors(dt) {
      const factor = Math.min(1, dt * 2.2);
      for (let i = 0; i < 4; i++) {
        for (let ch = 0; ch < 3; ch++) {
          this.currentPalette[i][ch] +=
            (this.targetPalette[i][ch] - this.currentPalette[i][ch]) * factor;
        }
      }
    }

    _rgba(idx, alpha) {
      const c = this.currentPalette[idx % 4];
      return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
    }

    _rgbaBlend(idxA, idxB, t, alpha) {
      const a = this.currentPalette[idxA % 4];
      const b = this.currentPalette[idxB % 4];
      const r = a[0] + (b[0] - a[0]) * t;
      const g = a[1] + (b[1] - a[1]) * t;
      const bl = a[2] + (b[2] - a[2]) * t;
      return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(bl)}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
    }

    render(dt, rimSettings, audio, isPlaying) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      ctx.clearRect(0, 0, w, h);

      if (!rimSettings || !rimSettings.enabled) return;

      this._lerpColors(dt);

      const speed = Math.max(0.2, Number(rimSettings.speed) || 1);
      this.phase += dt * speed;

      const react = rimSettings.audioReactive ? Number(rimSettings.reactivity) || 1 : 0;
      const bass = audio.active ? audio.bass * react : (isPlaying ? (Math.sin(this.phase * 2.1) * 0.5 + 0.5) * 0.25 : 0.05);
      const mid = audio.active ? audio.mid * react : (isPlaying ? (Math.cos(this.phase * 1.4) * 0.5 + 0.5) * 0.2 : 0.04);
      const beat = audio.active ? audio.beat * react : 0;

      const baseThick = Number(rimSettings.thickness) || 56;
      const baseIntensity = Math.max(0.05, Math.min(1.0, Number(rimSettings.intensity) || 0.8));
      const softness = Math.max(0.2, Math.min(1.0, Number(rimSettings.softness) || 0.75));

      let thickBoost = 1;
      let alphaBoost = 1;
      const mode = rimSettings.mode || 'pulse';

      if (mode === 'pulse') {
        thickBoost = 1 + bass * 0.68 + beat * 0.35;
        alphaBoost = 0.72 + bass * 0.32 + beat * 0.24;
      } else if (mode === 'aurora') {
        thickBoost = 1.05 + Math.sin(this.phase * 1.3) * 0.14 + mid * 0.45;
        alphaBoost = 0.78 + mid * 0.28;
      } else if (mode === 'spectrum') {
        thickBoost = 0.9 + bass * 0.45;
        alphaBoost = 0.76 + bass * 0.26;
      } else if (mode === 'breathing') {
        const wave = Math.sin(this.phase * 0.9) * 0.5 + 0.5;
        thickBoost = 0.82 + wave * 0.36;
        alphaBoost = 0.58 + wave * 0.36;
      } else {
        thickBoost = 1;
        alphaBoost = 0.85;
      }

      const t = Math.min(Math.min(w, h) * 0.32, baseThick * thickBoost);
      const masterAlpha = Math.min(0.95, baseIntensity * alphaBoost);

      if (mode === 'filament') {
        this._renderFilament(ctx, w, h, baseThick, baseIntensity, softness, bass, mid, beat);
        return;
      }

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Draw 4 smooth perimeter edge gradients
      const midStop = 0.28 + softness * 0.42;

      // Top edge
      const topGrad = ctx.createLinearGradient(0, 0, 0, t);
      topGrad.addColorStop(0, this._rgba(0, masterAlpha * 0.95));
      topGrad.addColorStop(midStop, this._rgba(1, masterAlpha * 0.34));
      topGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, w, t);

      // Bottom edge
      const botGrad = ctx.createLinearGradient(0, h, 0, h - t);
      botGrad.addColorStop(0, this._rgba(2, masterAlpha * 0.95));
      botGrad.addColorStop(midStop, this._rgba(3, masterAlpha * 0.34));
      botGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, h - t, w, t);

      // Left edge
      const leftGrad = ctx.createLinearGradient(0, 0, t, 0);
      leftGrad.addColorStop(0, this._rgba(1, masterAlpha * 0.9));
      leftGrad.addColorStop(midStop, this._rgba(0, masterAlpha * 0.32));
      leftGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, t, h);

      // Right edge
      const rightGrad = ctx.createLinearGradient(w, 0, w - t, 0);
      rightGrad.addColorStop(0, this._rgba(3, masterAlpha * 0.9));
      rightGrad.addColorStop(midStop, this._rgba(2, masterAlpha * 0.32));
      rightGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rightGrad;
      ctx.fillRect(w - t, 0, t, h);

      // Mode-specific traveling luminous accents
      if (mode === 'aurora' || mode === 'pulse') {
        const orbCount = 4;
        const perimeter = 2 * (w + h);
        for (let i = 0; i < orbCount; i++) {
          const offset = ((this.phase * (mode === 'aurora' ? 0.08 : 0.05) + i / orbCount) % 1) * perimeter;
          const pt = this._pointOnPerimeter(offset, w, h);
          const radius = t * (mode === 'aurora' ? 3.2 : 2.5) * (1 + bass * 0.4 + beat * 0.35);
          const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, radius);
          g.addColorStop(0, this._rgba(i, masterAlpha * (mode === 'aurora' ? 0.65 : 0.45 + beat * 0.3)));
          g.addColorStop(0.55, this._rgba((i + 1) % 4, masterAlpha * 0.16));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(pt.x - radius, pt.y - radius, radius * 2, radius * 2);
        }
      } else if (mode === 'spectrum') {
        const bins = audio.bins || [];
        const n = bins.length || 24;
        const segW = w / n;
        for (let i = 0; i < n; i++) {
          const energy = audio.active
            ? bins[i] * react
            : (Math.sin(this.phase * 2.5 + i * 0.45) * 0.5 + 0.5) * 0.35;
          const colH = t * (0.65 + energy * 2.1);
          const cx = (i + 0.5) * segW;
          const colorT = i / Math.max(1, n - 1);
          const rad = Math.max(segW * 1.4, colH);

          // Bottom spectrum bloom
          const gb = ctx.createRadialGradient(cx, h, 0, cx, h, rad);
          gb.addColorStop(0, this._rgbaBlend(2, 3, colorT, masterAlpha * (0.45 + energy * 0.55)));
          gb.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gb;
          ctx.fillRect(cx - rad, h - rad, rad * 2, rad);

          // Top mirrored subtle bloom
          const gt = ctx.createRadialGradient(cx, 0, 0, cx, 0, rad * 0.75);
          gt.addColorStop(0, this._rgbaBlend(0, 1, colorT, masterAlpha * (0.25 + energy * 0.4)));
          gt.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gt;
          ctx.fillRect(cx - rad, 0, rad * 2, rad);
        }
      }

      // Corner neon blooms for that Lumn physical display wraparound look
      const cornerRadius = Math.max(t * 2.2, 120) * (1 + beat * 0.25);
      const corners = [
        [0, 0, 0],
        [w, 0, 1],
        [w, h, 2],
        [0, h, 3]
      ];
      for (const [cx, cy, cIdx] of corners) {
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cornerRadius);
        cg.addColorStop(0, this._rgba(cIdx, masterAlpha * (0.42 + beat * 0.28)));
        cg.addColorStop(0.5, this._rgba(cIdx, masterAlpha * 0.12));
        cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(cx - cornerRadius, cy - cornerRadius, cornerRadius * 2, cornerRadius * 2);
      }

      ctx.restore();
    }

    _filamentWave(u, bass, mid, beat) {
      const w1 = Math.sin(u * Math.PI * 2 * 2.0 + this.phase * 0.72) * 0.45;
      const w2 = Math.sin(u * Math.PI * 2 * 5.0 - this.phase * 0.48) * 0.32;
      const w3 = Math.cos(u * Math.PI * 2 * 9.0 + this.phase * 1.15) * 0.23;
      const raw = (w1 + w2 + w3) * 0.5 + 0.5;
      return Math.max(0.16, Math.min(1.25, raw * (0.8 + mid * 0.35) + bass * 0.35 + beat * 0.25));
    }

    _renderFilament(ctx, w, h, baseThick, baseIntensity, softness, bass, mid, beat) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const maxReach = Math.min(Math.min(w, h) * 0.26, baseThick * (1.05 + bass * 0.55 + beat * 0.32));
      const master = Math.min(0.98, baseIntensity * (0.85 + bass * 0.25 + beat * 0.2));
      const coreThick = Math.max(2.5, Math.min(8, 3.2 + beat * 3.5));

      // Helper to paint an edge with organic molten hotspots + crisp inner bezel filament
      const paintEdge = (segments, totalLen, drawSegment) => {
        const segLen = totalLen / segments;
        for (let i = 0; i < segments; i++) {
          const u = i / segments;
          const wave = this._filamentWave(u, bass, mid, beat);
          const reach = Math.max(12, maxReach * (0.35 + 0.78 * wave));
          const alpha = master * (0.42 + 0.62 * Math.min(1, wave));
          const cIdxA = i % 2 === 0 ? 0 : 2;
          const cIdxB = (i + 1) % 4;
          drawSegment(i * segLen, segLen + 2, reach, alpha, wave, cIdxA, cIdxB);
        }
      };

      // Top edge
      paintEdge(36, w, (x, sw, reach, alpha, wave, cA, cB) => {
        const g = ctx.createLinearGradient(0, 0, 0, reach);
        g.addColorStop(0, this._rgbaBlend(3, 1, 0.35, Math.min(1, alpha * 1.05)));
        g.addColorStop(Math.min(0.28, (coreThick * 1.8) / reach), this._rgba(cA, alpha * 0.85));
        g.addColorStop(0.45 + softness * 0.25, this._rgba(cB, alpha * 0.24));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, sw, reach);

        // Hot champagne/white filament line right against the edge
        ctx.fillStyle = `rgba(255, 244, 214, ${(alpha * (0.42 + wave * 0.32)).toFixed(3)})`;
        ctx.fillRect(x, 0, sw, coreThick * 0.72);
      });

      // Bottom edge
      paintEdge(36, w, (x, sw, reach, alpha, wave, cA, cB) => {
        const uOffset = 0.5;
        const g = ctx.createLinearGradient(0, h, 0, h - reach);
        g.addColorStop(0, this._rgbaBlend(3, 1, 0.25, Math.min(1, alpha * 1.08)));
        g.addColorStop(Math.min(0.28, (coreThick * 1.8) / reach), this._rgba(cA, alpha * 0.88));
        g.addColorStop(0.45 + softness * 0.25, this._rgba(cB, alpha * 0.26));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, h - reach, sw, reach);

        ctx.fillStyle = `rgba(255, 244, 214, ${(alpha * (0.48 + wave * 0.32 + uOffset * 0)).toFixed(3)})`;
        ctx.fillRect(x, h - coreThick * 0.78, sw, coreThick * 0.78);
      });

      // Left edge
      paintEdge(22, h, (y, sh, reach, alpha, wave, cA, cB) => {
        const g = ctx.createLinearGradient(0, 0, reach, 0);
        g.addColorStop(0, this._rgbaBlend(3, 0, 0.35, Math.min(1, alpha * 1.02)));
        g.addColorStop(Math.min(0.28, (coreThick * 1.8) / reach), this._rgba(cA, alpha * 0.82));
        g.addColorStop(0.45 + softness * 0.25, this._rgba(cB, alpha * 0.22));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, reach, sh);

        ctx.fillStyle = `rgba(255, 244, 214, ${(alpha * (0.4 + wave * 0.3)).toFixed(3)})`;
        ctx.fillRect(0, y, coreThick * 0.72, sh);
      });

      // Right edge
      paintEdge(22, h, (y, sh, reach, alpha, wave, cA, cB) => {
        const g = ctx.createLinearGradient(w, 0, w - reach, 0);
        g.addColorStop(0, this._rgbaBlend(3, 2, 0.35, Math.min(1, alpha * 1.02)));
        g.addColorStop(Math.min(0.28, (coreThick * 1.8) / reach), this._rgba(cA, alpha * 0.82));
        g.addColorStop(0.45 + softness * 0.25, this._rgba(cB, alpha * 0.22));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(w - reach, y, reach, sh);

        ctx.fillStyle = `rgba(255, 244, 214, ${(alpha * (0.4 + wave * 0.3)).toFixed(3)})`;
        ctx.fillRect(w - coreThick * 0.72, y, coreThick * 0.72, sh);
      });

      ctx.restore();
    }

    _pointOnPerimeter(dist, w, h) {
      if (dist < w) return { x: dist, y: 0 };
      dist -= w;
      if (dist < h) return { x: w, y: dist };
      dist -= h;
      if (dist < w) return { x: w - dist, y: h };
      dist -= w;
      return { x: 0, y: Math.max(0, h - dist) };
    }
  }

  window.LumiRimRenderer = RimRenderer;
})();
