const {
  FULL_THEMES,
  STAGE_SCENES,
  STAGE_LAYOUTS,
  MINI_PLAYER_SKINS,
  getThemeById
} = require('./themes');

const DEFAULT_SETTINGS = {
  general: {
    overlayEnabled: true,
    displayId: 'primary',
    coverTaskbar: true,
    selectedSession: 'auto',
    activePreset: 'verci-lumn',
    launchDashboardOnStart: true,
    launchAtStartup: false,
    startMinimizedToTray: true
  },
  theme: {
    activeId: 'album-adaptive',
    applyToOverlay: true
  },
  stage: {
    scene: 'liquid-mesh', // 'peak-constellation' | 'liquid-mesh' | 'spider-web' | 'aurora-sky' | 'vinyl-lounge' | 'cyber-synth' | 'neon-void'
    layout: 'split', // 'split' | 'cinema' | 'visualizer'
    peakView: 'constellation', // 'constellation' | 'player' | 'wallpaper'
    peakColorLock: 'album', // 'album' | 'amber'
    showLyrics: true,
    showArtwork: true,
    showClock: false,
    fullscreen: true,
    blurStrength: 1.0,
    audioReactive: true
  },
  rim: {
    enabled: true,
    mode: 'pulse', // 'pulse' | 'aurora' | 'spectrum' | 'breathing' | 'static'
    thickness: 56,
    intensity: 0.82,
    softness: 0.75,
    speed: 1.0,
    audioReactive: true,
    reactivity: 1.0,
    colorSource: 'album', // 'album' | 'custom'
    customColors: ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'],
    cornerRadius: 18
  },
  lyrics: {
    enabled: true,
    style: 'kinetic', // 'kinetic' | 'drift3d' | 'constellation' | 'messages' | 'typewriter' | 'fisheye'
    fontFamily: 'Segoe UI Variable',
    fontSize: 36,
    opacity: 0.96,
    maxWidth: 820,
    positionPreset: 'bottom', // 'top' | 'center' | 'bottom' | 'custom'
    customX: 0.5,
    customY: 0.78,
    align: 'center', // 'left' | 'center' | 'right'
    colorMode: 'album', // 'album' | 'white' | 'custom'
    customColor: '#ffffff',
    backdrop: 'shadow', // 'none' | 'shadow' | 'glass'
    showUpcoming: true,
    showPrevious: true,
    globalOffsetMs: 0
  },
  miniPlayer: {
    enabled: true,
    skin: 'glass', // 'glass' | 'neon' | 'vinyl' | 'minimal' | 'frost'
    position: 'bottom-left', // 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'custom'
    customX: 28,
    customY: null,
    compact: false,
    showControls: true,
    opacity: 0.92
  }
};

const PRESETS = [
  {
    id: 'verci-lumn',
    name: 'Verci + Lumn Classic',
    description: 'Word-by-word kinetic lyrics paired with beat-reactive album rim glow.',
    patch: {
      general: { activePreset: 'verci-lumn' },
      rim: { enabled: true, mode: 'pulse', thickness: 56, intensity: 0.82, audioReactive: true, colorSource: 'album' },
      lyrics: { enabled: true, style: 'kinetic', backdrop: 'shadow', colorMode: 'album', fontSize: 36 },
      miniPlayer: { enabled: true, compact: false }
    }
  },
  {
    id: 'verci-minimal',
    name: 'Verci Clean Desktop',
    description: 'Crisp typewriter lyrics on desktop with subtle minimal rim lighting.',
    patch: {
      general: { activePreset: 'verci-minimal' },
      rim: { enabled: true, mode: 'breathing', thickness: 32, intensity: 0.45, audioReactive: false, colorSource: 'album' },
      lyrics: { enabled: true, style: 'typewriter', backdrop: 'shadow', colorMode: 'white', fontSize: 34 },
      miniPlayer: { enabled: false }
    }
  },
  {
    id: 'lumn-aurora',
    name: 'Lumn Aurora Glow',
    description: 'Flowing aurora perimeter lighting + 3D drifting lyrics stage.',
    patch: {
      general: { activePreset: 'lumn-aurora' },
      rim: { enabled: true, mode: 'aurora', thickness: 72, intensity: 0.9, speed: 1.2, audioReactive: true, colorSource: 'album' },
      lyrics: { enabled: true, style: 'drift3d', backdrop: 'shadow', colorMode: 'album', fontSize: 38 },
      miniPlayer: { enabled: true, compact: true }
    }
  },
  {
    id: 'cyber-neon',
    name: 'Cyber Spectrum',
    description: 'Live FFT frequency edges with constellation star-connected lyrics.',
    patch: {
      general: { activePreset: 'cyber-neon' },
      rim: {
        enabled: true,
        mode: 'spectrum',
        thickness: 64,
        intensity: 0.92,
        audioReactive: true,
        reactivity: 1.35,
        colorSource: 'custom',
        customColors: ['#00f5d4', '#7b2cbf', '#f72585', '#4cc9f0']
      },
      lyrics: { enabled: true, style: 'constellation', backdrop: 'none', colorMode: 'album', fontSize: 32 },
      miniPlayer: { enabled: true, compact: false }
    }
  },
  {
    id: 'focus-glass',
    name: 'Glass Bubble Focus',
    description: 'Translucent message-thread lyrics with soft breathing glass glow.',
    patch: {
      general: { activePreset: 'focus-glass' },
      rim: { enabled: true, mode: 'breathing', thickness: 44, intensity: 0.6, audioReactive: true, colorSource: 'album' },
      lyrics: { enabled: true, style: 'messages', backdrop: 'glass', colorMode: 'white', fontSize: 28 },
      miniPlayer: { enabled: true, compact: true }
    }
  }
];

const CURATED_COLOR_PALETTES = [
  { name: 'Peak Amber Gold (Reel)', colors: ['#ff9e2c', '#ffd166', '#e85d04', '#fff0c2'] },
  { name: 'Neon Cyber', colors: ['#00f5d4', '#7b2cbf', '#f72585', '#4cc9f0'] },
  { name: 'Sunset Ember', colors: ['#ff4d6d', '#ff9e00', '#ff006e', '#8338ec'] },
  { name: 'Aurora Borealis', colors: ['#06d6a0', '#118ab2', '#80ed99', '#5e60ce'] },
  { name: 'Midnight Velvet', colors: ['#7c3aed', '#2563eb', '#db2777', '#38bdf8'] },
  { name: 'Solar Gold', colors: ['#fbbf24', '#f97316', '#fde047', '#ef4444'] }
];

const LYRIC_STYLES = [
  { id: 'kinetic', name: 'Kinetic Flow', desc: 'Verci-style word sweep with radiant glow lift' },
  { id: 'drift3d', name: '3D Drift Wall', desc: 'Perspective depth stage with beat-reactive tilt' },
  { id: 'constellation', name: 'Constellation', desc: 'Connected starlight nodes lighting word-by-word' },
  { id: 'messages', name: 'Message Thread', desc: 'Frosted glass chat bubbles gliding upward' },
  { id: 'typewriter', name: 'Typewriter Spot', desc: 'Editorial word reveal with glowing cursor' },
  { id: 'fisheye', name: 'Fisheye Lens', desc: 'Magnified focal word curve with radial depth' }
];

const RIM_MODES = [
  { id: 'filament', name: 'Lumn Filament', desc: 'Hot bezel filament + organic undulating molten edge glow (Reel style)' },
  { id: 'pulse', name: 'Bass Pulse', desc: 'Dynamic edge expansion & corner bloom on beats' },
  { id: 'aurora', name: 'Aurora Orbit', desc: 'Fluid color ribbons drifting around the frame' },
  { id: 'spectrum', name: 'Live Spectrum', desc: 'FFT frequency waves dancing along screen borders' },
  { id: 'breathing', name: 'Ambient Breath', desc: 'Calm meditative wave independent of heavy drops' },
  { id: 'static', name: 'Pure Halo', desc: 'Steady luminous album-matched perimeter frame' }
];

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function mergeSettings(base, patch) {
  const result = deepClone(base);
  if (!patch || typeof patch !== 'object') return result;
  for (const key of Object.keys(patch)) {
    const val = patch[key];
    if (val && typeof val === 'object' && !Array.isArray(val) && result[key] && typeof result[key] === 'object') {
      result[key] = mergeSettings(result[key], val);
    } else if (val !== undefined) {
      result[key] = Array.isArray(val) ? [...val] : val;
    }
  }
  return result;
}

module.exports = {
  DEFAULT_SETTINGS,
  PRESETS,
  CURATED_COLOR_PALETTES,
  LYRIC_STYLES,
  RIM_MODES,
  FULL_THEMES,
  STAGE_SCENES,
  STAGE_LAYOUTS,
  MINI_PLAYER_SKINS,
  getThemeById,
  deepClone,
  mergeSettings
};
