const { EventEmitter } = require('events');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const readline = require('readline');

class MediaBridgeService extends EventEmitter {
  constructor(projectRoot) {
    super();
    this.projectRoot = projectRoot;
    this.proc = null;
    this.rl = null;
    this.stopped = false;
    this.selectedSession = 'auto';
    this.overlayHwnd = null;
    this.lastArtworkDataUrl = null;
    this.lastTrackKey = null;
    this.currentState = {
      hasSession: false,
      appId: null,
      title: '',
      artist: '',
      album: '',
      status: 'Closed',
      positionMs: 0,
      durationMs: 0,
      lastUpdatedUnixMs: 0,
      playbackRate: 1.0,
      artworkDataUrl: null,
      selectedSession: 'auto',
      sessions: []
    };
  }

  getExePath() {
    const candidates = [
      process.resourcesPath ? path.join(process.resourcesPath, 'media-bridge', 'MediaBridge.exe') : null,
      path.join(this.projectRoot, 'native', 'media-bridge', 'bin', 'Release', 'net10.0-windows10.0.19041.0', 'MediaBridge.exe'),
      path.join(this.projectRoot, 'native', 'media-bridge', 'bin', 'Debug', 'net10.0-windows10.0.19041.0', 'MediaBridge.exe'),
      path.join(this.projectRoot, 'build', 'media-bridge', 'MediaBridge.exe')
    ].filter(Boolean);
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return null;
  }

  start() {
    this.stopped = false;
    const exePath = this.getExePath();
    if (!exePath) {
      this.emit('error', new Error('MediaBridge.exe not found. Run npm run build:bridge first.'));
      return;
    }

    this.proc = spawn(exePath, [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });

    if (this.overlayHwnd) {
      setTimeout(() => {
        if (!this.stopped && this.overlayHwnd) {
          this.sendCommand({ cmd: 'fixOverlayWindow', hwnd: this.overlayHwnd });
        }
      }, 350);
    }

    this.rl = readline.createInterface({ input: this.proc.stdout });
    this.rl.on('line', (line) => {
      if (!line || !line.trim()) return;
      try {
        const msg = JSON.parse(line);
        if (msg.type === 'state') {
          const trackKey = `${msg.appId || ''}|${msg.title || ''}|${msg.artist || ''}|${msg.album || ''}`;
          if (msg.artworkChanged) {
            this.lastArtworkDataUrl = msg.artworkDataUrl || null;
          } else if (trackKey !== this.lastTrackKey) {
            this.lastArtworkDataUrl = msg.artworkDataUrl || null;
          }
          this.lastTrackKey = trackKey;

          this.currentState = {
            hasSession: Boolean(msg.hasSession),
            appId: msg.appId || null,
            title: msg.title || '',
            artist: msg.artist || '',
            album: msg.album || '',
            status: msg.status || 'Closed',
            positionMs: Number(msg.positionMs) || 0,
            durationMs: Number(msg.durationMs) || 0,
            lastUpdatedUnixMs: Number(msg.lastUpdatedUnixMs) || Date.now(),
            playbackRate: Number(msg.playbackRate) || 1.0,
            artworkDataUrl: this.lastArtworkDataUrl,
            selectedSession: msg.selectedSession || 'auto',
            sessions: Array.isArray(msg.sessions) ? msg.sessions : []
          };

          this.emit('state', this.currentState);
        } else if (msg.type === 'error') {
          this.emit('bridgeError', msg);
        }
      } catch (err) {
        this.emit('bridgeError', { code: 'PARSE_ERROR', message: err.message });
      }
    });

    this.proc.stderr.on('data', (chunk) => {
      const txt = chunk.toString().trim();
      if (txt) console.error('[MediaBridge stderr]', txt);
    });

    this.proc.on('exit', (code) => {
      this.proc = null;
      if (this.rl) {
        this.rl.close();
        this.rl = null;
      }
      if (!this.stopped) {
        console.warn(`[MediaBridge] Exited with code ${code}, restarting in 2s...`);
        setTimeout(() => {
          if (!this.stopped) {
            this.start();
            setTimeout(() => {
              if (this.stopped) return;
              if (this.overlayHwnd) {
                this.sendCommand({ cmd: 'fixOverlayWindow', hwnd: this.overlayHwnd });
              }
              if (this.selectedSession && this.selectedSession !== 'auto') {
                this.selectSession(this.selectedSession);
              }
            }, 350);
          }
        }, 2000);
      }
    });
  }

  sendCommand(cmdObj) {
    if (!this.proc || !this.proc.stdin || !this.proc.stdin.writable) return false;
    try {
      this.proc.stdin.write(JSON.stringify(cmdObj) + '\n');
      return true;
    } catch {
      return false;
    }
  }

  togglePlayPause() {
    return this.sendCommand({ cmd: 'togglePlayPause' });
  }

  next() {
    return this.sendCommand({ cmd: 'next' });
  }

  previous() {
    return this.sendCommand({ cmd: 'previous' });
  }

  seek(positionMs) {
    return this.sendCommand({ cmd: 'seek', positionMs: Math.max(0, Math.round(positionMs)) });
  }

  selectSession(appId) {
    this.selectedSession = appId || 'auto';
    return this.sendCommand({ cmd: 'selectSession', appId: this.selectedSession });
  }

  refresh() {
    return this.sendCommand({ cmd: 'refresh' });
  }

  fixOverlayWindow(hwnd) {
    if (!hwnd) return false;
    this.overlayHwnd = Number(hwnd);
    return this.sendCommand({ cmd: 'fixOverlayWindow', hwnd: this.overlayHwnd });
  }

  stop() {
    this.stopped = true;
    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }
    if (this.proc) {
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
      this.proc = null;
    }
  }
}

module.exports = MediaBridgeService;
