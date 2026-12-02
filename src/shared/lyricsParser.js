function countSyllables(word) {
  const cleaned = word.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, '');
  if (!cleaned) return 1;
  const groups = cleaned.match(/[aeiouy\u00e0-\u00f6\u00f8-\u00ff]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * Generates smooth syllable-weighted word timings inside a line when only line-level timestamps exist.
 */
function synthesizeWordTimings(text, startMs, durationMs) {
  const trimmed = (text || '').trim();
  if (!trimmed) return [];

  const tokens = trimmed.match(/\S+\s*/g) || [trimmed];
  const targetDur = Math.max(250, durationMs || 3500);
  const maxComfortable = Math.max(1400, tokens.length * 720);
  const activeSpan = Math.max(220, Math.min(targetDur * 0.94, maxComfortable));
  const hardEnd = startMs + targetDur;

  const weights = tokens.map((token) => {
    const bare = token.trim();
    const syllables = countSyllables(bare);
    let weight = syllables * 1.15 + Math.min(8, bare.length) * 0.16;
    if (/[,;:]$/.test(bare)) weight += 0.35;
    if (/[.!?…]$/.test(bare)) weight += 0.55;
    return Math.max(0.5, weight);
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  const words = [];
  let cursor = startMs;

  for (let i = 0; i < tokens.length; i++) {
    const rawDur = (weights[i] / totalWeight) * activeSpan;
    const clampedStart = Math.min(Math.round(cursor), Math.max(startMs, Math.round(hardEnd - 40)));
    const rawEnd = Math.min(hardEnd, cursor + rawDur);
    const dur = Math.max(40, Math.round(rawEnd - clampedStart));
    words.push({
      text: tokens[i],
      time: clampedStart,
      duration: dur,
      synthesized: true
    });
    cursor += rawDur;
  }

  return words;
}

function parseTimestampToMs(minStr, secStr, fracStr) {
  const mins = parseInt(minStr, 10) || 0;
  const secs = parseInt(secStr, 10) || 0;
  let ms = 0;
  if (fracStr) {
    if (fracStr.length === 1) ms = parseInt(fracStr, 10) * 100;
    else if (fracStr.length === 2) ms = parseInt(fracStr, 10) * 10;
    else ms = parseInt(fracStr.slice(0, 3), 10);
  }
  return mins * 60000 + secs * 1000 + ms;
}

/**
 * Parses LyricsPlus v2 API JSON payload (Word or Line).
 */
function parseLyricsPlusResponse(json, trackDurationMs = 0) {
  if (!json || !Array.isArray(json.lyrics) || json.lyrics.length === 0) {
    return null;
  }

  const rawType = String(json.type || '').toLowerCase();
  const isWord = rawType === 'word';
  const lines = [];

  for (let i = 0; i < json.lyrics.length; i++) {
    const item = json.lyrics[i];
    const startMs = Math.max(0, Number(item.time) || 0);
    const nextItem = json.lyrics[i + 1];
    const fallbackDur = nextItem
      ? Math.max(500, Math.min(9000, (Number(nextItem.time) || startMs + 3000) - startMs))
      : Math.max(2500, Math.min(8000, trackDurationMs > startMs ? trackDurationMs - startMs : 4000));
    const duration = Math.max(350, Number(item.duration) || fallbackDur);
    const text = (item.text || '').trim();
    if (!text) continue;

    let words = [];
    if (isWord && Array.isArray(item.syllabus) && item.syllabus.length > 0) {
      words = item.syllabus
        .filter((s) => s && typeof s.text === 'string' && s.text.length > 0)
        .map((s) => ({
          text: s.text,
          time: Math.max(0, Number(s.time) || startMs),
          duration: Math.max(80, Number(s.duration) || 180),
          synthesized: false
        }))
        .sort((a, b) => a.time - b.time);
    }

    if (words.length === 0) {
      words = synthesizeWordTimings(text, startMs, duration);
    }

    const lastWordEnd = words.length > 0
      ? Math.max(...words.map((w) => w.time + w.duration))
      : startMs + duration;
    const endTime = Math.max(startMs + duration, lastWordEnd);

    lines.push({
      time: startMs,
      duration: Math.max(duration, endTime - startMs),
      endTime,
      text,
      words,
      singer: item.element?.singer || 'v1'
    });
  }

  if (lines.length === 0) return null;

  return {
    syncType: isWord ? 'word' : 'line',
    lines
  };
}

/**
 * Parses standard LRC ([mm:ss.xx]) and Enhanced LRC (<mm:ss.xx> word) formats.
 */
function parseLrcString(lrcText, trackDurationMs = 0) {
  if (!lrcText || typeof lrcText !== 'string') return null;

  let globalLrcOffsetMs = 0;
  const rawEntries = [];
  const linesRaw = lrcText.split(/\r?\n/);

  for (const raw of linesRaw) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const offsetMatch = trimmed.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (offsetMatch) {
      globalLrcOffsetMs = parseInt(offsetMatch[1], 10) || 0;
      continue;
    }

    // Skip non-timestamp metadata tags like [ar:...], [ti:...], [al:...], [by:...]
    if (/^\[[a-zA-Z]+:.*\]$/.test(trimmed)) continue;

    const lineTagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    const timestamps = [];
    let match;
    while ((match = lineTagRegex.exec(trimmed)) !== null) {
      timestamps.push(parseTimestampToMs(match[1], match[2], match[3]));
    }

    if (timestamps.length === 0) continue;

    const body = trimmed.replace(lineTagRegex, '').trim();
    const isBreak = !body;

    for (const ts of timestamps) {
      rawEntries.push({
        time: Math.max(0, ts - globalLrcOffsetMs),
        body,
        isBreak
      });
    }
  }

  if (rawEntries.length === 0) return null;
  rawEntries.sort((a, b) => a.time - b.time || (a.isBreak === b.isBreak ? 0 : a.isBreak ? 1 : -1));

  let hasEnhancedTags = false;
  const enhancedTagRegex = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
  const parsedLines = [];

  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i];
    if (entry.isBreak) continue;

    const nextEntry = rawEntries[i + 1];
    const gap = nextEntry
      ? Math.max(300, nextEntry.time - entry.time)
      : Math.max(2500, trackDurationMs > entry.time ? trackDurationMs - entry.time : 4000);
    const lineDuration = Math.min(9000, gap);

    const body = entry.body;
    const matches = [...body.matchAll(enhancedTagRegex)];

    if (matches.length > 0) {
      hasEnhancedTags = true;
      const words = [];
      for (let m = 0; m < matches.length; m++) {
        const cur = matches[m];
        const next = matches[m + 1];
        const wordStart = Math.max(0, parseTimestampToMs(cur[1], cur[2], cur[3]) - globalLrcOffsetMs);
        const textStartIdx = cur.index + cur[0].length;
        const textEndIdx = next ? next.index : body.length;
        const wordText = body.slice(textStartIdx, textEndIdx).replace(/^\s+/, '');
        if (!wordText.trim()) continue;

        const wordEnd = next
          ? Math.max(wordStart + 80, parseTimestampToMs(next[1], next[2], next[3]) - globalLrcOffsetMs)
          : entry.time + lineDuration;

        words.push({
          text: wordText,
          time: wordStart,
          duration: Math.max(80, Math.min(4000, wordEnd - wordStart)),
          synthesized: false
        });
      }

      const plainText = body.replace(enhancedTagRegex, '').replace(/\s+/g, ' ').trim();
      parsedLines.push({
        time: entry.time,
        duration: lineDuration,
        endTime: entry.time + lineDuration,
        text: plainText,
        words: words.length > 0 ? words : synthesizeWordTimings(plainText, entry.time, lineDuration),
        singer: 'v1'
      });
    } else {
      const cleanText = body.replace(/\s+/g, ' ').trim();
      parsedLines.push({
        time: entry.time,
        duration: lineDuration,
        endTime: entry.time + lineDuration,
        text: cleanText,
        words: synthesizeWordTimings(cleanText, entry.time, lineDuration),
        singer: 'v1'
      });
    }
  }

  return {
    syncType: hasEnhancedTags ? 'word' : 'line',
    lines: parsedLines
  };
}

function parsePlainLyrics(plainText) {
  if (!plainText || typeof plainText !== 'string') return null;
  const lines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((text, idx) => ({
      time: idx * 3000,
      duration: 3000,
      endTime: (idx + 1) * 3000,
      text,
      words: [{ text, time: idx * 3000, duration: 3000, synthesized: true }],
      singer: 'v1'
    }));

  if (lines.length === 0) return null;
  return {
    syncType: 'plain',
    lines
  };
}

module.exports = {
  synthesizeWordTimings,
  parseLyricsPlusResponse,
  parseLrcString,
  parsePlainLyrics
};
