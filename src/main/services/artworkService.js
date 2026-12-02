const USER_AGENT = 'LumiVerse/1.0 (https://github.com/lumiverse-app)';

async function fetchWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT }
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

class ArtworkService {
  constructor() {
    this.cache = new Map();
  }

  async _downloadAsDataUrl(imageUrl) {
    if (!imageUrl) return null;
    const res = await fetchWithTimeout(imageUrl, 7000);
    if (!res || !res.ok) return null;
    try {
      const contentType = res.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length) return null;
      return `data:${contentType};base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  }

  async resolveArtwork(title, artist, gsmtcDataUrl) {
    if (gsmtcDataUrl) return gsmtcDataUrl;
    const term = `${(artist || '').trim()} ${(title || '').trim()}`.trim();
    if (!term) return null;

    const cacheKey = term.toLowerCase();
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    // 1. Free public iTunes Search API
    let imageUrl = null;
    try {
      const itunesRes = await fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`,
        5500
      );
      if (itunesRes && itunesRes.ok) {
        const data = await itunesRes.json();
        const art = data?.results?.[0]?.artworkUrl100;
        if (art) {
          imageUrl = art.replace(/100x100bb/i, '600x600bb');
        }
      }
    } catch {
      // fallback below
    }

    // 2. Free public Deezer API fallback
    if (!imageUrl) {
      try {
        const dzRes = await fetchWithTimeout(
          `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=1`,
          5500
        );
        if (dzRes && dzRes.ok) {
          const data = await dzRes.json();
          const album = data?.data?.[0]?.album;
          imageUrl = album?.cover_big || album?.cover_xl || album?.cover_medium || null;
        }
      } catch {
        // ignore
      }
    }

    const dataUrl = await this._downloadAsDataUrl(imageUrl);
    if (dataUrl) {
      if (this.cache.size > 150) {
        const firstKey = this.cache.keys().next().value;
        this.cache.delete(firstKey);
      }
      this.cache.set(cacheKey, dataUrl);
    }
    return dataUrl;
  }
}

module.exports = ArtworkService;
