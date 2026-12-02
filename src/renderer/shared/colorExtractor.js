(() => {
  const DEFAULT_PALETTE = ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'];

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return [h * 360, s, l];
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    h /= 360;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [
      Math.round(hue2rgb(h + 1 / 3) * 255),
      Math.round(hue2rgb(h) * 255),
      Math.round(hue2rgb(h - 1 / 3) * 255)
    ];
  }

  function rgbToHex(r, g, b) {
    return (
      '#' +
      [r, g, b]
        .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
        .join('')
    );
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return [124, 58, 237];
    const clean = hex.replace('#', '');
    if (clean.length === 3) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16)
      ];
    }
    const num = parseInt(clean.slice(0, 6), 16);
    if (Number.isNaN(num)) return [124, 58, 237];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function boostVibrancy(rgb, minSat = 0.58, targetLum = 0.58) {
    const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    const boostedS = Math.max(minSat, Math.min(0.95, s * 1.25));
    const boostedL = Math.max(0.45, Math.min(0.72, l * 0.45 + targetLum * 0.55));
    return hslToRgb(h, boostedS, boostedL);
  }

  function hueDistance(h1, h2) {
    const d = Math.abs(h1 - h2);
    return Math.min(d, 360 - d);
  }

  async function extractPaletteFromDataUrl(dataUrl) {
    if (!dataUrl) return [...DEFAULT_PALETTE];

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 64;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size).data;

          // 24 hue buckets (15 deg each)
          const buckets = Array.from({ length: 24 }, () => ({
            weight: 0,
            rSum: 0,
            gSum: 0,
            bSum: 0,
            hue: 0
          }));

          for (let i = 0; i < data.length; i += 4) {
            const a = data[i + 3];
            if (a < 128) continue;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];

            const [h, s, l] = rgbToHsl(r, g, b);
            // Ignore near-black, near-white, and dull grey pixels
            if (l < 0.08 || l > 0.92 || s < 0.14) continue;

            const idx = Math.floor(h / 15) % 24;
            const lumWeight = 1 - Math.abs(l - 0.52) * 1.1;
            const w = (0.3 + s * 2.2) * Math.max(0.2, lumWeight);

            buckets[idx].weight += w;
            buckets[idx].rSum += r * w;
            buckets[idx].gSum += g * w;
            buckets[idx].bSum += b * w;
            buckets[idx].hue = idx * 15 + 7.5;
          }

          const ranked = buckets
            .filter((b) => b.weight > 0)
            .sort((a, b) => b.weight - a.weight);

          if (ranked.length === 0) {
            resolve([...DEFAULT_PALETTE]);
            return;
          }

          const picked = [];
          for (const candidate of ranked) {
            const farEnough = picked.every((p) => hueDistance(p.hue, candidate.hue) >= 28);
            if (farEnough || picked.length === 0) {
              picked.push(candidate);
              if (picked.length === 4) break;
            }
          }

          const hexes = picked.map((b) => {
            const avg = [b.rSum / b.weight, b.gSum / b.weight, b.bSum / b.weight];
            const vivid = boostVibrancy(avg);
            return rgbToHex(vivid[0], vivid[1], vivid[2]);
          });

          // Fill up to 4 harmonious shades if monochrome/minimal cover
          while (hexes.length < 4) {
            const baseRgb = hexToRgb(hexes[0]);
            const [h, s, l] = rgbToHsl(baseRgb[0], baseRgb[1], baseRgb[2]);
            const shift = hexes.length === 1 ? 42 : hexes.length === 2 ? -42 : 165;
            const shiftedRgb = hslToRgb(h + shift, Math.max(0.65, s), Math.min(0.7, Math.max(0.48, l)));
            hexes.push(rgbToHex(shiftedRgb[0], shiftedRgb[1], shiftedRgb[2]));
          }

          resolve(hexes);
        } catch {
          resolve([...DEFAULT_PALETTE]);
        }
      };
      img.onerror = () => resolve([...DEFAULT_PALETTE]);
      img.src = dataUrl;
    });
  }

  window.LumiColor = {
    DEFAULT_PALETTE,
    extractPaletteFromDataUrl,
    hexToRgb,
    rgbToHex
  };
})();
