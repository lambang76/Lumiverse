(() => {
  class StageCanvas {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
      this.phase = 0;

      this.targetPalette = [
        [124, 58, 237],
        [6, 182, 212],
        [236, 72, 153],
        [59, 130, 246]
      ];
      this.currentPalette = this.targetPalette.map((c) => [...c]);

      this.audio = {
        active: false,
        bass: 0,
        mid: 0,
        treble: 0,
        energy: 0,
        beat: 0,
        bins: new Array(24).fill(0)
      };
      this.targetAudio = { ...this.audio, bins: new Array(24).fill(0) };

      this.stars = Array.from({ length: 130 }, () => ({
        x: Math.random() * 2 - 1,
        y: Math.random() * 2 - 1,
        z: Math.random(),
        size: 0.7 + Math.random() * 1.9,
        colorIdx: Math.floor(Math.random() * 4)
      }));

      this.webNodes = Array.from({ length: 38 }, () => ({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.035,
        vy: (Math.random() - 0.5) * 0.035,
        radius: 1.8 + Math.random() * 2.6,
        colorIdx: Math.floor(Math.random() * 4)
      }));

      this.motes = Array.from({ length: 42 }, () => ({
        x: Math.random(),
        y: Math.random(),
        vy: -(0.008 + Math.random() * 0.022),
        size: 1.5 + Math.random() * 3.5,
        alpha: 0.15 + Math.random() * 0.45
      }));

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
        this.targetPalette[i] = window.LumiColor.hexToRgb(hexList[i % hexList.length]);
      }
    }

    setAudioLevels(levels) {
      if (!levels) return;
      this.targetAudio.active = Boolean(levels.active);
      this.targetAudio.bass = Number(levels.bass) || 0;
      this.targetAudio.mid = Number(levels.mid) || 0;
      this.targetAudio.treble = Number(levels.treble) || 0;
      this.targetAudio.energy = Number(levels.energy) || 0;
      this.targetAudio.beat = Number(levels.beat) || 0;
      if (Array.isArray(levels.bins)) {
        for (let i = 0; i < 24; i++) {
          this.targetAudio.bins[i] = Number(levels.bins[i]) || 0;
        }
      }
    }

    _stepLerp(dt) {
      const cf = Math.min(1, dt * 2.5);
      for (let i = 0; i < 4; i++) {
        for (let ch = 0; ch < 3; ch++) {
          this.currentPalette[i][ch] += (this.targetPalette[i][ch] - this.currentPalette[i][ch]) * cf;
        }
      }

      const af = Math.min(1, dt * 16);
      this.audio.active = this.targetAudio.active;
      this.audio.bass += (this.targetAudio.bass - this.audio.bass) * af;
      this.audio.mid += (this.targetAudio.mid - this.audio.mid) * af;
      this.audio.treble += (this.targetAudio.treble - this.audio.treble) * af;
      this.audio.energy += (this.targetAudio.energy - this.audio.energy) * af;
      this.audio.beat += (this.targetAudio.beat - this.audio.beat) * af;
      for (let i = 0; i < 24; i++) {
        this.audio.bins[i] += (this.targetAudio.bins[i] - this.audio.bins[i]) * af;
      }
    }

    _rgba(idx, alpha) {
      const c = this.currentPalette[idx % 4];
      return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
    }

    render(dt, sceneId, isPlaying, lightMode = false, audioReactive = true) {
      this._stepLerp(dt);
      const speedMul = isPlaying ? 1 + this.audio.energy * 0.5 : 0.45;
      this.phase += dt * speedMul;

      const bass = audioReactive ? (this.audio.active ? this.audio.bass : (isPlaying ? 0.22 + Math.sin(this.phase * 2) * 0.1 : 0.06)) : 0.1;
      const mid = audioReactive ? (this.audio.active ? this.audio.mid : (isPlaying ? 0.18 + Math.cos(this.phase * 1.5) * 0.08 : 0.05)) : 0.08;
      const beat = audioReactive && this.audio.active ? this.audio.beat : 0;

      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      // Base background fill
      if (sceneId === 'peak-constellation') {
        ctx.fillStyle = lightMode ? '#eef2f7' : '#000000';
        ctx.fillRect(0, 0, w, h);
        return;
      } else if (sceneId === 'vinyl-lounge') {
        ctx.fillStyle = lightMode ? '#f3ece4' : '#0f0a07';
      } else if (sceneId === 'cyber-synth') {
        ctx.fillStyle = lightMode ? '#eae4f7' : '#070312';
      } else if (lightMode) {
        ctx.fillStyle = '#e8eef7';
      } else {
        ctx.fillStyle = '#05060b';
      }
      ctx.fillRect(0, 0, w, h);

      switch (sceneId) {
        case 'spider-web':
          this._drawSpiderWeb(ctx, w, h, dt, bass, beat, lightMode);
          break;
        case 'aurora-sky':
          this._drawAuroraSky(ctx, w, h, bass, mid, beat, lightMode);
          break;
        case 'vinyl-lounge':
          this._drawVinylLounge(ctx, w, h, dt, bass, beat, lightMode);
          break;
        case 'cyber-synth':
          this._drawCyberSynth(ctx, w, h, bass, beat, lightMode);
          break;
        case 'neon-void':
          this._drawNeonVoid(ctx, w, h, dt, bass, beat, lightMode);
          break;
        case 'liquid-mesh':
        default:
          this._drawLiquidMesh(ctx, w, h, bass, mid, beat, lightMode);
          break;
      }
    }

    _drawLiquidMesh(ctx, w, h, bass, mid, beat, lightMode) {
      ctx.save();
      ctx.globalCompositeOperation = lightMode ? 'multiply' : 'screen';
      const minDim = Math.min(w, h);
      for (let i = 0; i < 5; i++) {
        const angle = this.phase * (0.22 + i * 0.06) + i * 1.4;
        const cx = w * 0.5 + Math.cos(angle) * w * (0.24 + (i % 2) * 0.1);
        const cy = h * 0.5 + Math.sin(angle * 0.85 + i) * h * 0.24;
        const rad = minDim * (0.42 + (i % 3) * 0.08 + bass * 0.18 + beat * 0.09);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        g.addColorStop(0, this._rgba(i, lightMode ? 0.24 : 0.42 + mid * 0.18));
        g.addColorStop(0.55, this._rgba((i + 1) % 4, lightMode ? 0.1 : 0.16));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      // Subtle floating bokeh motes
      ctx.save();
      for (let i = 0; i < 24; i++) {
        const px = ((Math.sin(this.phase * 0.18 + i * 2.3) * 0.5 + 0.5) * w);
        const py = ((Math.cos(this.phase * 0.14 + i * 1.7) * 0.5 + 0.5) * h);
        const r = 1.5 + (i % 4) + beat * 2.5;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = this._rgba(i % 4, 0.2 + beat * 0.3);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawSpiderWeb(ctx, w, h, dt, bass, beat, lightMode) {
      // Ambient glow center
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
      bg.addColorStop(0, this._rgba(0, 0.18 + beat * 0.16));
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle geometric concentric radial spider web anchored around center
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.hypot(w, h) * 0.58;
      const spokes = 16;
      const rings = 7;

      ctx.save();
      ctx.strokeStyle = lightMode ? 'rgba(15, 23, 42, 0.1)' : `rgba(255, 255, 255, ${(0.06 + beat * 0.08).toFixed(3)})`;
      ctx.lineWidth = 1;

      for (let s = 0; s < spokes; s++) {
        const ang = (s / spokes) * Math.PI * 2 + this.phase * 0.04;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
        ctx.stroke();
      }

      for (let r = 1; r <= rings; r++) {
        const rad = (r / rings) * maxR * (0.95 + bass * 0.07);
        ctx.beginPath();
        for (let s = 0; s <= spokes; s++) {
          const ang = (s / spokes) * Math.PI * 2 + this.phase * 0.04;
          const sag = Math.sin(s * 1.5 + this.phase * 0.8) * 6;
          const px = cx + Math.cos(ang) * (rad + sag);
          const py = cy + Math.sin(ang) * (rad + sag);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Dynamic floating nodes & glowing proximity threads
      const maxDist = Math.min(w, h) * (0.21 + bass * 0.05);
      const speedMul = 1 + bass * 1.4;
      for (const n of this.webNodes) {
        n.x += n.vx * dt * speedMul;
        n.y += n.vy * dt * speedMul;
        if (n.x < 0.02 || n.x > 0.98) n.vx *= -1;
        if (n.y < 0.02 || n.y > 0.98) n.vy *= -1;
      }

      for (let i = 0; i < this.webNodes.length; i++) {
        const a = this.webNodes[i];
        const ax = a.x * w;
        const ay = a.y * h;
        for (let j = i + 1; j < this.webNodes.length; j++) {
          const b = this.webNodes[j];
          const bx = b.x * w;
          const by = b.y * h;
          const d = Math.hypot(ax - bx, ay - by);
          if (d < maxDist) {
            const alpha = (1 - d / maxDist) * (0.35 + beat * 0.45);
            ctx.strokeStyle = this._rgba(a.colorIdx, alpha);
            ctx.lineWidth = 1 + beat * 1.1;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        }
      }

      for (const n of this.webNodes) {
        const nx = n.x * w;
        const ny = n.y * h;
        ctx.beginPath();
        ctx.arc(nx, ny, n.radius * (1 + beat * 0.8), 0, Math.PI * 2);
        ctx.fillStyle = this._rgba(n.colorIdx, 0.78);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawAuroraSky(ctx, w, h, bass, mid, beat, lightMode) {
      ctx.save();
      ctx.globalCompositeOperation = lightMode ? 'multiply' : 'screen';
      const layers = 4;
      for (let l = 0; l < layers; l++) {
        const baseY = h * (0.28 + l * 0.14);
        const amp = h * (0.08 + bass * 0.09 + l * 0.015);
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 28) {
          const t = x / w;
          const y =
            baseY +
            Math.sin(t * 4.5 + this.phase * (0.55 + l * 0.14) + l) * amp +
            Math.cos(t * 9.0 - this.phase * 0.4) * (amp * 0.38);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();

        const g = ctx.createLinearGradient(0, baseY - amp * 1.4, 0, baseY + h * 0.35);
        g.addColorStop(0, this._rgba(l, lightMode ? 0.16 : 0.36 + mid * 0.2 + beat * 0.15));
        g.addColorStop(0.45, this._rgba((l + 1) % 4, lightMode ? 0.08 : 0.16));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.restore();
    }

    _drawVinylLounge(ctx, w, h, dt, bass, beat, lightMode) {
      // Warm analog studio lamp glow
      const cx = w * 0.32;
      const cy = h * 0.5;
      const rad = Math.max(w, h) * (0.65 + bass * 0.12);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, this._rgba(0, lightMode ? 0.22 : 0.34 + beat * 0.16));
      g.addColorStop(0.5, this._rgba(1, lightMode ? 0.1 : 0.14));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Subtle warm floating dust motes
      for (const m of this.motes) {
        m.y += m.vy * dt * (1 + bass * 1.2);
        if (m.y < -0.05) {
          m.y = 1.05;
          m.x = Math.random();
        }
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(251, 191, 36, ${(m.alpha * (0.7 + beat * 0.6)).toFixed(3)})`;
        ctx.fill();
      }

      // Soft bottom spectrum arc
      const bins = this.audio.bins;
      const barW = w / bins.length;
      for (let i = 0; i < bins.length; i++) {
        const val = this.audio.active ? bins[i] : (Math.sin(this.phase * 2 + i * 0.5) * 0.5 + 0.5) * 0.25;
        const bh = 6 + val * h * 0.12;
        ctx.fillStyle = this._rgba(i % 2, 0.22 + val * 0.35);
        ctx.fillRect(i * barW + 4, h - bh, Math.max(4, barW - 8), bh);
      }
    }

    _drawCyberSynth(ctx, w, h, bass, beat, lightMode) {
      const horizonY = h * 0.56;

      // Glowing cyber sun behind horizon
      const sunR = Math.min(w, h) * (0.19 + bass * 0.04 + beat * 0.02);
      const sunGrad = ctx.createLinearGradient(0, horizonY - sunR, 0, horizonY + sunR * 0.4);
      sunGrad.addColorStop(0, this._rgba(2, 0.85));
      sunGrad.addColorStop(1, this._rgba(1, 0.35));
      ctx.save();
      ctx.beginPath();
      ctx.arc(w * 0.5, horizonY - sunR * 0.2, sunR, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = sunGrad;
      ctx.fill();
      ctx.restore();

      // Horizon glow
      const hg = ctx.createRadialGradient(w * 0.5, horizonY, 0, w * 0.5, horizonY, w * 0.55);
      hg.addColorStop(0, this._rgba(1, 0.38 + beat * 0.2));
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, h);

      // Perspective neon grid floor
      ctx.save();
      ctx.strokeStyle = this._rgba(0, lightMode ? 0.32 : 0.42 + beat * 0.25);
      ctx.lineWidth = 1.2;

      const vLines = 18;
      for (let i = -vLines; i <= vLines; i++) {
        const topX = w * 0.5 + i * (w * 0.025);
        const botX = w * 0.5 + i * (w * 0.11);
        ctx.beginPath();
        ctx.moveTo(topX, horizonY);
        ctx.lineTo(botX, h);
        ctx.stroke();
      }

      const hLines = 12;
      const scroll = (this.phase * 0.75) % 1;
      for (let i = 0; i < hLines; i++) {
        const t = (i + scroll) / hLines;
        const y = horizonY + Math.pow(t, 2.2) * (h - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Spectrum bars sitting on the horizon
      const bins = this.audio.bins;
      const half = bins.length;
      const segW = (w * 0.72) / (half * 2);
      const startX = w * 0.14;
      for (let i = 0; i < half; i++) {
        const val = this.audio.active ? bins[i] : (Math.sin(this.phase * 2.8 + i * 0.4) * 0.5 + 0.5) * 0.3;
        const barH = 4 + val * h * 0.22;
        ctx.fillStyle = this._rgba(i % 4, 0.75);
        // Mirror left & right from center
        ctx.fillRect(w * 0.5 + i * segW, horizonY - barH, Math.max(3, segW - 3), barH);
        ctx.fillRect(w * 0.5 - (i + 1) * segW, horizonY - barH, Math.max(3, segW - 3), barH);
      }
      ctx.restore();
    }

    _drawNeonVoid(ctx, w, h, dt, bass, beat, lightMode) {
      // Center nebula halo
      const haloR = Math.min(w, h) * (0.48 + bass * 0.18 + beat * 0.1);
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, haloR);
      g.addColorStop(0, this._rgba(0, lightMode ? 0.18 : 0.28 + beat * 0.18));
      g.addColorStop(0.5, this._rgba(1, lightMode ? 0.1 : 0.14));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 3D Starfield flying gently outward
      const speed = dt * (0.14 + bass * 0.45);
      for (const s of this.stars) {
        s.z -= speed;
        if (s.z <= 0.02) {
          s.x = Math.random() * 2 - 1;
          s.y = Math.random() * 2 - 1;
          s.z = 1;
        }
        const px = w * 0.5 + (s.x / s.z) * (w * 0.45);
        const py = h * 0.5 + (s.y / s.z) * (h * 0.45);
        if (px < -10 || px > w + 10 || py < -10 || py > h + 10) continue;

        const alpha = (1 - s.z) * (0.75 + beat * 0.25);
        const rad = s.size * (1 - s.z * 0.65) * (1 + beat * 0.35);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.5, rad), 0, Math.PI * 2);
        ctx.fillStyle = this._rgba(s.colorIdx, alpha);
        ctx.fill();
      }
    }
  }

  window.LumiStageCanvas = StageCanvas;
})();
