const fs = require('fs');
const path = require('path');
const { DEFAULT_SETTINGS, deepClone, mergeSettings } = require('../../shared/defaultSettings');

class SettingsService {
  constructor(userDataPath) {
    this.dir = userDataPath;
    this.settingsPath = path.join(this.dir, 'settings.json');
    this.offsetsPath = path.join(this.dir, 'track-offsets.json');
    this.settings = this._loadSettings();
    this.trackOffsets = this._loadOffsets();
  }

  _loadSettings() {
    try {
      if (fs.existsSync(this.settingsPath)) {
        const raw = JSON.parse(fs.readFileSync(this.settingsPath, 'utf8'));
        return mergeSettings(DEFAULT_SETTINGS, raw);
      }
    } catch (err) {
      console.error('[SettingsService] Failed to load settings:', err.message);
    }
    return deepClone(DEFAULT_SETTINGS);
  }

  _saveSettings() {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(this.settingsPath, JSON.stringify(this.settings, null, 2), 'utf8');
    } catch (err) {
      console.error('[SettingsService] Failed to save settings:', err.message);
    }
  }

  _loadOffsets() {
    try {
      if (fs.existsSync(this.offsetsPath)) {
        return JSON.parse(fs.readFileSync(this.offsetsPath, 'utf8')) || {};
      }
    } catch {
      // Ignore corrupt offset file
    }
    return {};
  }

  _saveOffsets() {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(this.offsetsPath, JSON.stringify(this.trackOffsets, null, 2), 'utf8');
    } catch (err) {
      console.error('[SettingsService] Failed to save track offsets:', err.message);
    }
  }

  getSettings() {
    return deepClone(this.settings);
  }

  updateSettings(patch) {
    this.settings = mergeSettings(this.settings, patch);
    this._saveSettings();
    return this.getSettings();
  }

  resetSettings() {
    this.settings = deepClone(DEFAULT_SETTINGS);
    this._saveSettings();
    return this.getSettings();
  }

  getTrackKey(title, artist) {
    return `${(title || '').trim().toLowerCase()}::${(artist || '').trim().toLowerCase()}`;
  }

  getTrackOffset(title, artist) {
    const key = this.getTrackKey(title, artist);
    return Number(this.trackOffsets[key]) || 0;
  }

  setTrackOffset(title, artist, offsetMs) {
    const key = this.getTrackKey(title, artist);
    const val = Math.round(Number(offsetMs) || 0);
    if (val === 0) {
      delete this.trackOffsets[key];
    } else {
      this.trackOffsets[key] = val;
    }
    this._saveOffsets();
    return val;
  }
}

module.exports = SettingsService;
