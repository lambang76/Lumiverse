const fs = require('fs');
const path = require('path');
const {
  parseLyricsPlusResponse,
  parseLrcString,
  parsePlainLyrics
} = require('../../shared/lyricsParser');

const USER_AGENT = 'LumiVerse/1.0 (https://github.com/lumiverse-app)';
const LYRICSPLUS_MIRRORS = [
  'https://lyricsplus.binimum.org',
  'https://lyricsplus-seven.vercel.app',
  'https://lyricsplus.prjktla.workers.dev'
];

function cleanTrackTitle(title) {
  if (!title) return '';
  return title
    .replace(/\s*\([^)]*(remaster(?:ed)?|official\s*(?:music\s*|lyric\s*)?video|official\s*audio|lyric\s*video|mono|stereo|deluxe|bonus(?:\s*track)?|explicit|clean|feat\.?|ft\.?)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*(remaster(?:ed)?|official\s*(?:music\s*|lyric\s*)?video|official\s*audio|lyric\s*video|mono|stereo|deluxe|bonus(?:\s*track)?|explicit|clean|feat\.?|ft\.?)[^\]]*\]/gi, '')
    .replace(/\s*-\s*(remaster(?:ed)?|mono|stereo|deluxe(?:\s*edition)?|explicit|clean).*$/gi, '')
    .replace(/\s+(feat\.?|ft\.?)\s+.*$/gi, '')
    .trim();
}

function cleanArtistName(artist) {
  if (!artist) return '';
  return artist.split(/[,;&]|\bfeat\.?\b|\bft\.?\b/i)[0].trim();
}

function normalizeCompare(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function textMatchScore(candidate, expected) {
  const c = normalizeCompare(candidate);
  const e = normalizeCompare(expected);
  if (!c || !e) return 0;
  if (c === e) return 1;
  if (c.includes(e) || e.includes(c)) return 0.78;
  const eTokens = e.split(' ').filter(Boolean);
  const cSet = new Set(c.split(' ').filter(Boolean));
  if (eTokens.length === 0) return 0;
  let hits = 0;
  for (const t of eTokens) {
    if (cSet.has(t)) hits++;
  }
  return hits / eTokens.length;
}

function isLyricsDurationPlausible(parsed, durationSec) {
  if (!parsed || durationSec < 30 || parsed.syncType === 'instrumental' || parsed.syncType === 'plain') {
    return true;
  }
  const lines = parsed.lines || [];
  if (lines.length < 3) return true;
  const lastTimeMs = lines[lines.length - 1].time || 0;
  if (lastTimeMs > (durationSec + 18) * 1000) return false;
  if (durationSec > 90 && lastTimeMs < durationSec * 250) return false;
  return true;
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        ...headers
      }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

class LyricsService {
  constructor(userDataPath) {
    this.cacheDir = userDataPath;
    this.cacheFile = path.join(this.cacheDir, 'lyrics-cache.json');
    this.memoryCache = new Map();
    this.inFlight = new Map();
    this._loadDiskCache();
  }

  _loadDiskCache() {
    try {
      if (fs.existsSync(this.cacheFile)) {
        const raw = JSON.parse(fs.readFileSync(this.cacheFile, 'utf8'));
        if (raw && typeof raw === 'object') {
          for (const [k, v] of Object.entries(raw)) {
            this.memoryCache.set(k, v);
          }
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  _saveDiskCache() {
    try {
      fs.mkdirSync(this.cacheDir, { recursive: true });
      // Cap disk cache at 250 tracks (FIFO eviction)
      if (this.memoryCache.size > 250) {
        const keys = [...this.memoryCache.keys()];
        for (let i = 0; i < keys.length - 250; i++) {
          this.memoryCache.delete(keys[i]);
        }
      }
      const obj = Object.fromEntries(this.memoryCache.entries());
      fs.writeFileSync(this.cacheFile, JSON.stringify(obj), 'utf8');
    } catch (err) {
      console.error('[LyricsService] Failed saving cache:', err.message);
    }
  }

  clearCache() {
    this.memoryCache.clear();
    try {
      if (fs.existsSync(this.cacheFile)) fs.unlinkSync(this.cacheFile);
    } catch {
      // ignore
    }
  }

  _makeKey(title, artist) {
    return `${(title || '').trim().toLowerCase()}::${(artist || '').trim().toLowerCase()}`;
  }

  async _queryLyricsPlus(title, artist, album, durationSec) {
    const params = new URLSearchParams({
      title,
      artist,
      source: 'apple,musixmatch,spotify'
    });
    if (album) params.set('album', album);
    if (durationSec > 0) params.set('duration', String(Math.round(durationSec)));

    for (const base of LYRICSPLUS_MIRRORS) {
      const url = `${base}/v2/lyrics/get?${params.toString()}`;
      const json = await fetchJsonWithTimeout(url, 6000);
      if (json && Array.isArray(json.lyrics) && json.lyrics.length > 0) {
        const parsed = parseLyricsPlusResponse(json, durationSec * 1000);
        if (parsed && isLyricsDurationPlausible(parsed, durationSec)) {
          return {
            source: 'LyricsPlus',
            ...parsed
          };
        }
      }
    }
    return null;
  }

  async _queryLrclibExact(title, artist, album, durationSec) {
    const params = new URLSearchParams({
      track_name: title,
      artist_name: artist
    });
    if (album) params.set('album_name', album);
    if (durationSec > 0) params.set('duration', String(Math.round(durationSec)));

    const json = await fetchJsonWithTimeout(`https://lrclib.net/api/get?${params.toString()}`, 6000);
    const converted = this._convertLrclibRecord(json, durationSec);
    return isLyricsDurationPlausible(converted, durationSec) ? converted : null;
  }

  async _queryLrclibSearch(query, durationSec, expectedTitle = '', expectedArtist = '') {
    const params = new URLSearchParams({ q: query });
    const list = await fetchJsonWithTimeout(`https://lrclib.net/api/search?${params.toString()}`, 6000);
    if (!Array.isArray(list) || list.length === 0) return null;

    let candidates = list.filter((r) => r && (r.syncedLyrics || r.plainLyrics || r.instrumental));
    if (candidates.length === 0) return null;

    if (durationSec > 0) {
      const withinWindow = candidates.filter((r) => !r.duration || Math.abs(r.duration - durationSec) <= 25);
      if (withinWindow.length > 0) {
        candidates = withinWindow;
      }
    }

    const scored = candidates
      .map((r) => {
        let score = r.syncedLyrics ? 100 : r.instrumental ? 40 : 10;
        const titleSim = textMatchScore(r.trackName, expectedTitle);
        const artistSim = expectedArtist ? textMatchScore(r.artistName, expectedArtist) : 0.5;
        score += titleSim * 22 + artistSim * 13;

        if (durationSec > 0 && r.duration > 0) {
          const diff = Math.abs(r.duration - durationSec);
          if (diff <= 2) score += 35;
          else if (diff <= 5) score += 20;
          else if (diff <= 10) score += 5;
          else score -= Math.min(110, (diff - 5) * 4.5);
        }
        return { record: r, score };
      })
      .sort((a, b) => b.score - a.score);

    for (const entry of scored) {
      const converted = this._convertLrclibRecord(entry.record, durationSec);
      if (converted && isLyricsDurationPlausible(converted, durationSec)) {
        return converted;
      }
    }
    return null;
  }

  _convertLrclibRecord(record, durationSec) {
    if (!record || typeof record !== 'object') return null;

    if (record.instrumental) {
      return {
        source: 'LRCLIB',
        syncType: 'instrumental',
        lines: [],
        trackName: record.trackName,
        artistName: record.artistName
      };
    }

    if (record.syncedLyrics) {
      const parsed = parseLrcString(record.syncedLyrics, (record.duration || durationSec || 0) * 1000);
      if (parsed) {
        return {
          source: 'LRCLIB',
          ...parsed,
          trackName: record.trackName,
          artistName: record.artistName
        };
      }
    }

    if (record.plainLyrics) {
      const parsed = parsePlainLyrics(record.plainLyrics);
      if (parsed) {
        return {
          source: 'LRCLIB',
          ...parsed,
          trackName: record.trackName,
          artistName: record.artistName
        };
      }
    }

    return null;
  }

  async fetchLyrics({ title, artist, album = '', durationMs = 0, forceRefresh = false }) {
    const rawTitle = (title || '').trim();
    const rawArtist = (artist || '').trim();
    if (!rawTitle) {
      return { source: 'none', syncType: 'none', lines: [], trackName: '', artistName: '' };
    }

    const durationSec = durationMs > 0 ? Math.round(durationMs / 1000) : 0;
    const key = this._makeKey(rawTitle, rawArtist);
    if (!forceRefresh && this.memoryCache.has(key)) {
      const cached = this.memoryCache.get(key);
      const cachedDur = Number(cached?.trackDurationSec) || 0;
      const durMismatch = durationSec > 0 && (
        (cachedDur > 0 && Math.abs(cachedDur - durationSec) > 12) ||
        (cachedDur === 0 && cached?.syncType !== 'word')
      );
      if (!durMismatch) {
        return cached;
      }
    }

    if (this.inFlight.has(key)) {
      return this.inFlight.get(key);
    }

    const task = this._doFetch({ rawTitle, rawArtist, album, durationMs, key });
    this.inFlight.set(key, task);
    try {
      return await task;
    } finally {
      this.inFlight.delete(key);
    }
  }

  async _doFetch({ rawTitle, rawArtist, album, durationMs, key }) {
    const durationSec = durationMs > 0 ? Math.round(durationMs / 1000) : 0;
    const strippedTitle = cleanTrackTitle(rawTitle);
    const strippedArtist = cleanArtistName(rawArtist);

    let lineCandidate = null;
    let plainCandidate = null;

    // Tier 1: LyricsPlus (Word-level preferred)
    if (rawArtist) {
      const lp = await this._queryLyricsPlus(rawTitle, rawArtist, album, durationSec);
      if (lp?.syncType === 'word') {
        return this._cacheAndReturn(key, lp, rawTitle, rawArtist, durationSec);
      }
      if (lp && !lineCandidate) lineCandidate = lp;

      if (!lineCandidate && strippedTitle && (strippedTitle !== rawTitle || strippedArtist !== rawArtist)) {
        const lpClean = await this._queryLyricsPlus(strippedTitle, strippedArtist || rawArtist, '', durationSec);
        if (lpClean?.syncType === 'word') {
          return this._cacheAndReturn(key, lpClean, rawTitle, rawArtist, durationSec);
        }
        if (lpClean && !lineCandidate) lineCandidate = lpClean;
      }
    }

    // Tier 2: LRCLIB exact match
    if (rawArtist) {
      const lrcExact = await this._queryLrclibExact(rawTitle, rawArtist, album, durationSec);
      if (lrcExact?.syncType === 'word') {
        return this._cacheAndReturn(key, lrcExact, rawTitle, rawArtist, durationSec);
      }
      if (lrcExact?.syncType === 'line' && !lineCandidate) lineCandidate = lrcExact;
      if (lrcExact?.syncType === 'instrumental' && !lineCandidate) lineCandidate = lrcExact;
      if (lrcExact?.syncType === 'plain' && !plainCandidate) plainCandidate = lrcExact;
    }

    // If we already have a line-synced result, return it
    if (lineCandidate) {
      return this._cacheAndReturn(key, lineCandidate, rawTitle, rawArtist, durationSec);
    }

    // Tier 3: LRCLIB free-text search fallback
    const searchQueries = [
      `${rawTitle} ${rawArtist}`.trim(),
      strippedTitle ? `${strippedTitle} ${strippedArtist}`.trim() : ''
    ].filter(Boolean);

    for (const q of [...new Set(searchQueries)]) {
      const found = await this._queryLrclibSearch(q, durationSec, rawTitle, rawArtist);
      if (found && (found.syncType === 'word' || found.syncType === 'line' || found.syncType === 'instrumental')) {
        return this._cacheAndReturn(key, found, rawTitle, rawArtist, durationSec);
      }
      if (found?.syncType === 'plain' && !plainCandidate) {
        plainCandidate = found;
      }
    }

    const finalPayload = plainCandidate || {
      source: 'none',
      syncType: 'none',
      lines: [],
      trackName: rawTitle,
      artistName: rawArtist
    };

    return this._cacheAndReturn(key, finalPayload, rawTitle, rawArtist, durationSec);
  }

  _cacheAndReturn(key, payload, rawTitle, rawArtist, durationSec = 0) {
    const result = {
      source: payload.source || 'none',
      syncType: payload.syncType || 'none',
      lines: payload.lines || [],
      trackName: payload.trackName || rawTitle,
      artistName: payload.artistName || rawArtist,
      trackDurationSec: durationSec > 0 ? durationSec : (Number(payload.trackDurationSec) || 0),
      fetchedAt: Date.now()
    };
    if (result.syncType !== 'none') {
      this.memoryCache.set(key, result);
      this._saveDiskCache();
    }
    return result;
  }

  async searchManual(query) {
    if (!query || !query.trim()) return [];
    const params = new URLSearchParams({ q: query.trim() });
    const list = await fetchJsonWithTimeout(`https://lrclib.net/api/search?${params.toString()}`, 7000);
    if (!Array.isArray(list)) return [];
    return list.slice(0, 12).map((item) => ({
      id: item.id,
      trackName: item.trackName,
      artistName: item.artistName,
      albumName: item.albumName,
      duration: item.duration,
      hasSynced: Boolean(item.syncedLyrics),
      hasPlain: Boolean(item.plainLyrics),
      instrumental: Boolean(item.instrumental),
      syncedLyrics: item.syncedLyrics,
      plainLyrics: item.plainLyrics
    }));
  }

  applyManualSelection(title, artist, record) {
    const key = this._makeKey(title, artist);
    const converted = this._convertLrclibRecord(record, record?.duration || 0);
    if (!converted) return null;
    return this._cacheAndReturn(key, converted, title, artist, Math.round(Number(record?.duration) || 0));
  }
}

module.exports = LyricsService;
