(() => {
  class AudioEngine {
    constructor({ onLevels, onStatus }) {
      this.onLevels = onLevels;
      this.onStatus = onStatus;
      this.audioCtx = null;
      this.analyser = null;
      this.stream = null;
      this.freqData = null;
      this.active = false;
      this.rollingEnergy = 0.08;
      this.beatDecay = 0;
      this.lastBeatAt = 0;
      this.lastEmitAt = 0;
      this.smoothed = {
        bass: 0,
        mid: 0,
        treble: 0,
        energy: 0,
        beat: 0,
        bins: new Array(24).fill(0)
      };
    }

    async start() {
      this.stop();
      try {
        const stream = await window.lumiverse.getSystemAudioStream();
        if (!stream) {
          this._setStatus(false, 'No loopback stream returned');
          return false;
        }

        // Stop screen video track immediately; we only need WASAPI loopback audio
        for (const vTrack of stream.getVideoTracks()) {
          vTrack.stop();
          stream.removeTrack(vTrack);
        }

        const audioTracks = stream.getAudioTracks();
        if (!audioTracks || audioTracks.length === 0) {
          this._setStatus(false, 'No system audio track found');
          return false;
        }

        const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioContextCtor();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }

        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.78;

        const source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);
        // Never connect analyser to audioCtx.destination to prevent feedback echo

        audioTracks[0].addEventListener('ended', () => {
          this._setStatus(false, 'Audio loopback stream ended');
        });

        this.stream = stream;
        this.audioCtx = audioCtx;
        this.analyser = analyser;
        this.freqData = new Uint8Array(analyser.frequencyBinCount);
        this._setStatus(true, 'WASAPI Loopback Active');
        return true;
      } catch (err) {
        this._setStatus(false, `Loopback unavailable: ${err?.message || 'Permission/Driver error'}`);
        return false;
      }
    }

    stop() {
      this.active = false;
      if (this.stream) {
        for (const t of this.stream.getTracks()) t.stop();
        this.stream = null;
      }
      if (this.audioCtx) {
        try {
          this.audioCtx.close();
        } catch {
          // ignore
        }
        this.audioCtx = null;
      }
      this.analyser = null;
      this.freqData = null;
    }

    _setStatus(active, message) {
      this.active = active;
      if (this.onStatus) {
        this.onStatus({ active, message });
      }
    }

    _avgRange(startIdx, endIdx) {
      if (!this.freqData) return 0;
      let sum = 0;
      const hi = Math.min(this.freqData.length - 1, endIdx);
      const lo = Math.max(0, startIdx);
      const count = Math.max(1, hi - lo + 1);
      for (let i = lo; i <= hi; i++) {
        sum += this.freqData[i];
      }
      return sum / (count * 255);
    }

    sample(nowMs) {
      if (!this.active || !this.analyser || !this.freqData) {
        this.smoothed.bass *= 0.9;
        this.smoothed.mid *= 0.9;
        this.smoothed.treble *= 0.9;
        this.smoothed.energy *= 0.9;
        this.smoothed.beat *= 0.88;
        return this.smoothed;
      }

      this.analyser.getByteFrequencyData(this.freqData);

      // With 48kHz & fftSize 512, bin width ~93.75Hz
      const rawBass = this._avgRange(0, 3);      // ~0 - 375Hz
      const rawMid = this._avgRange(4, 22);      // ~375Hz - 2.1kHz
      const rawTreble = this._avgRange(23, 85);  // ~2.1kHz - 8kHz
      const rawEnergy = rawBass * 0.55 + rawMid * 0.3 + rawTreble * 0.15;

      // Fast attack, smooth release
      const lerp = (cur, target, atk = 0.45, rel = 0.16) =>
        cur + (target - cur) * (target > cur ? atk : rel);

      this.smoothed.bass = lerp(this.smoothed.bass, Math.min(1, rawBass * 1.25));
      this.smoothed.mid = lerp(this.smoothed.mid, Math.min(1, rawMid * 1.35));
      this.smoothed.treble = lerp(this.smoothed.treble, Math.min(1, rawTreble * 1.55));
      this.smoothed.energy = lerp(this.smoothed.energy, Math.min(1, rawEnergy * 1.3));

      // Adaptive beat detector
      this.rollingEnergy = this.rollingEnergy * 0.94 + rawBass * 0.06;
      const threshold = Math.max(0.14, this.rollingEnergy * 1.35);
      if (rawBass > threshold && nowMs - this.lastBeatAt > 140) {
        this.beatDecay = Math.min(1, 0.65 + (rawBass - threshold) * 1.8);
        this.lastBeatAt = nowMs;
      } else {
        this.beatDecay *= 0.89;
      }
      this.smoothed.beat = this.beatDecay;

      // 24 compact log-ish spectrum bins for spectrum rim mode
      const binCount = this.smoothed.bins.length;
      for (let b = 0; b < binCount; b++) {
        const idx = Math.min(this.freqData.length - 1, Math.floor(Math.pow(b / binCount, 1.45) * 90));
        const val = this.freqData[idx] / 255;
        this.smoothed.bins[b] = lerp(this.smoothed.bins[b], val, 0.5, 0.22);
      }

      if (this.onLevels && nowMs - this.lastEmitAt > 35) {
        this.lastEmitAt = nowMs;
        this.onLevels({
          active: this.active,
          bass: this.smoothed.bass,
          mid: this.smoothed.mid,
          treble: this.smoothed.treble,
          energy: this.smoothed.energy,
          beat: this.smoothed.beat,
          bins: this.smoothed.bins.map((v) => Math.round(v * 100) / 100)
        });
      }

      return this.smoothed;
    }
  }

  window.LumiAudioEngine = AudioEngine;
})();
