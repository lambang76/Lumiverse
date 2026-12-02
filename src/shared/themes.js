const FULL_THEMES = [
  {
    id: 'peak-reel',
    name: 'Peak Setup (Reel)',
    tag: 'Reel Signature',
    mode: 'dark',
    adaptive: true,
    description: 'Exact Verci Constellation star-map + Lumn molten filament rim & Verci Player from the viral setup.',
    previewColors: ['#ff9e2c', '#ffd166', '#e85d04', '#fff0c2'],
    stageScene: 'peak-constellation',
    miniPlayerSkin: 'minimal',
    uiVars: {
      bg: '#050507',
      bgGlowA: 'rgba(255, 158, 44, 0.2)',
      bgGlowB: 'rgba(232, 93, 4, 0.16)',
      panel: 'rgba(14, 13, 16, 0.82)',
      panelBorder: 'rgba(255, 209, 102, 0.14)',
      sidebarBg: 'rgba(9, 8, 11, 0.86)',
      titlebarBg: 'rgba(6, 6, 8, 0.94)',
      text: '#fef6e7',
      muted: '#b8a99a',
      accent: '#ff9e2c',
      accent2: '#e85d04',
      inputBg: '#100e13',
      btnGhostBg: 'rgba(255, 209, 102, 0.08)',
      btnGhostText: '#fef6e7',
      cardActiveBg: 'linear-gradient(135deg, rgba(232, 93, 4, 0.28), rgba(255, 158, 44, 0.16))',
      badgeBg: 'rgba(255, 158, 44, 0.14)'
    },
    rimPatch: {
      enabled: true,
      mode: 'filament',
      thickness: 48,
      intensity: 0.92,
      softness: 0.72,
      speed: 0.9,
      audioReactive: true,
      reactivity: 1.1,
      colorSource: 'album'
    },
    lyricsPatch: {
      enabled: true,
      style: 'constellation',
      fontFamily: 'Segoe UI Variable',
      fontSize: 34,
      colorMode: 'album',
      backdrop: 'none',
      showPrevious: true,
      showUpcoming: false
    }
  },
  {
    id: 'album-adaptive',
    name: 'Album Live Adaptive',
    tag: 'Dynamic',
    mode: 'dark',
    adaptive: true,
    description: 'Colors across the Dashboard, Rim Light, Lyrics & Stage adapt live to the playing album art.',
    previewColors: ['#7c3aed', '#06b6d4', '#ec4899', '#3b82f6'],
    stageScene: 'liquid-mesh',
    miniPlayerSkin: 'glass',
    uiVars: {
      bg: '#090a10',
      bgGlowA: 'rgba(124, 58, 237, 0.22)',
      bgGlowB: 'rgba(6, 182, 212, 0.18)',
      panel: 'rgba(20, 22, 34, 0.74)',
      panelBorder: 'rgba(255, 255, 255, 0.09)',
      sidebarBg: 'rgba(12, 13, 22, 0.65)',
      titlebarBg: 'rgba(10, 11, 18, 0.88)',
      text: '#f8fafc',
      muted: '#94a3b8',
      accent: '#06b6d4',
      accent2: '#7c3aed',
      inputBg: '#121420',
      btnGhostBg: 'rgba(255, 255, 255, 0.08)',
      btnGhostText: '#f8fafc',
      cardActiveBg: 'linear-gradient(135deg, rgba(124, 58, 237, 0.25), rgba(6, 182, 212, 0.16))',
      badgeBg: 'rgba(255, 255, 255, 0.08)'
    },
    rimPatch: {
      enabled: true,
      mode: 'pulse',
      colorSource: 'album',
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'kinetic',
      colorMode: 'album',
      fontFamily: 'Segoe UI Variable',
      backdrop: 'shadow'
    }
  },
  {
    id: 'obsidian-verci',
    name: 'Obsidian Verci',
    tag: 'OLED Dark',
    mode: 'dark',
    adaptive: false,
    description: 'Pure pitch-black OLED glass paired with electric cyan & violet highlights.',
    previewColors: ['#06b6d4', '#8b5cf6', '#38bdf8', '#c084fc'],
    stageScene: 'neon-void',
    miniPlayerSkin: 'neon',
    uiVars: {
      bg: '#050508',
      bgGlowA: 'rgba(139, 92, 246, 0.18)',
      bgGlowB: 'rgba(6, 182, 212, 0.16)',
      panel: 'rgba(14, 15, 24, 0.82)',
      panelBorder: 'rgba(255, 255, 255, 0.08)',
      sidebarBg: 'rgba(8, 9, 14, 0.82)',
      titlebarBg: 'rgba(6, 6, 10, 0.94)',
      text: '#f8fafc',
      muted: '#94a3b8',
      accent: '#06b6d4',
      accent2: '#8b5cf6',
      inputBg: '#0c0d16',
      btnGhostBg: 'rgba(255, 255, 255, 0.07)',
      btnGhostText: '#f8fafc',
      cardActiveBg: 'linear-gradient(135deg, rgba(139, 92, 246, 0.26), rgba(6, 182, 212, 0.18))',
      badgeBg: 'rgba(255, 255, 255, 0.08)'
    },
    rimPatch: {
      enabled: true,
      mode: 'pulse',
      colorSource: 'custom',
      customColors: ['#06b6d4', '#8b5cf6', '#38bdf8', '#c084fc'],
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'kinetic',
      colorMode: 'custom',
      customColor: '#38bdf8',
      fontFamily: 'Segoe UI Variable',
      backdrop: 'shadow'
    }
  },
  {
    id: 'lumn-aurora',
    name: 'Lumn Aurora',
    tag: 'Ambient',
    mode: 'dark',
    adaptive: false,
    description: 'Northern-lights emerald & indigo aurora ribbons with 3D drifting lyrics.',
    previewColors: ['#14b8a6', '#6366f1', '#34d399', '#38bdf8'],
    stageScene: 'aurora-sky',
    miniPlayerSkin: 'glass',
    uiVars: {
      bg: '#060d18',
      bgGlowA: 'rgba(20, 184, 166, 0.2)',
      bgGlowB: 'rgba(99, 102, 241, 0.2)',
      panel: 'rgba(13, 23, 38, 0.74)',
      panelBorder: 'rgba(148, 163, 184, 0.14)',
      sidebarBg: 'rgba(9, 16, 28, 0.78)',
      titlebarBg: 'rgba(7, 13, 24, 0.9)',
      text: '#f0fdfa',
      muted: '#94a3b8',
      accent: '#14b8a6',
      accent2: '#6366f1',
      inputBg: '#0b1526',
      btnGhostBg: 'rgba(255, 255, 255, 0.08)',
      btnGhostText: '#f0fdfa',
      cardActiveBg: 'linear-gradient(135deg, rgba(20, 184, 166, 0.24), rgba(99, 102, 241, 0.2))',
      badgeBg: 'rgba(20, 184, 166, 0.12)'
    },
    rimPatch: {
      enabled: true,
      mode: 'aurora',
      colorSource: 'custom',
      customColors: ['#14b8a6', '#6366f1', '#34d399', '#38bdf8'],
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'drift3d',
      colorMode: 'custom',
      customColor: '#2dd4bf',
      fontFamily: 'Segoe UI Variable',
      backdrop: 'shadow'
    }
  },
  {
    id: 'cyber-tokyo',
    name: 'Cyber Tokyo',
    tag: 'Neon Synth',
    mode: 'dark',
    adaptive: false,
    description: 'High-contrast magenta & cyber cyan synthwave grid with live spectrum edges.',
    previewColors: ['#f72585', '#00f5d4', '#7209b7', '#4cc9f0'],
    stageScene: 'cyber-synth',
    miniPlayerSkin: 'neon',
    uiVars: {
      bg: '#090414',
      bgGlowA: 'rgba(247, 37, 133, 0.22)',
      bgGlowB: 'rgba(0, 245, 212, 0.18)',
      panel: 'rgba(22, 12, 38, 0.76)',
      panelBorder: 'rgba(247, 37, 133, 0.22)',
      sidebarBg: 'rgba(14, 7, 26, 0.8)',
      titlebarBg: 'rgba(11, 5, 20, 0.92)',
      text: '#fdf4ff',
      muted: '#c4b5fd',
      accent: '#00f5d4',
      accent2: '#f72585',
      inputBg: '#140a26',
      btnGhostBg: 'rgba(255, 255, 255, 0.08)',
      btnGhostText: '#fdf4ff',
      cardActiveBg: 'linear-gradient(135deg, rgba(247, 37, 133, 0.28), rgba(0, 245, 212, 0.18))',
      badgeBg: 'rgba(247, 37, 133, 0.16)'
    },
    rimPatch: {
      enabled: true,
      mode: 'spectrum',
      colorSource: 'custom',
      customColors: ['#f72585', '#00f5d4', '#7209b7', '#4cc9f0'],
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'constellation',
      colorMode: 'custom',
      customColor: '#00f5d4',
      fontFamily: 'Cascadia Code, Consolas, monospace',
      backdrop: 'none'
    }
  },
  {
    id: 'vinyl-lounge',
    name: 'Vinyl Lounge',
    tag: 'Warm Analog',
    mode: 'dark',
    adaptive: false,
    description: 'Cozy amber espresso studio with spinning vinyl turntable and editorial serif lyrics.',
    previewColors: ['#f59e0b', '#ea580c', '#fbbf24', '#d97706'],
    stageScene: 'vinyl-lounge',
    miniPlayerSkin: 'vinyl',
    uiVars: {
      bg: '#120d0a',
      bgGlowA: 'rgba(245, 158, 11, 0.2)',
      bgGlowB: 'rgba(234, 88, 12, 0.18)',
      panel: 'rgba(30, 21, 16, 0.78)',
      panelBorder: 'rgba(251, 191, 36, 0.14)',
      sidebarBg: 'rgba(22, 16, 12, 0.8)',
      titlebarBg: 'rgba(18, 13, 10, 0.92)',
      text: '#fef3c7',
      muted: '#d6bc9c',
      accent: '#f59e0b',
      accent2: '#ea580c',
      inputBg: '#1c140f',
      btnGhostBg: 'rgba(255, 243, 214, 0.08)',
      btnGhostText: '#fef3c7',
      cardActiveBg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.25), rgba(234, 88, 12, 0.2))',
      badgeBg: 'rgba(245, 158, 11, 0.14)'
    },
    rimPatch: {
      enabled: true,
      mode: 'breathing',
      colorSource: 'custom',
      customColors: ['#f59e0b', '#ea580c', '#fbbf24', '#b45309'],
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'typewriter',
      colorMode: 'custom',
      customColor: '#fbbf24',
      fontFamily: 'Georgia, serif',
      backdrop: 'shadow'
    }
  },
  {
    id: 'rose-velvet',
    name: 'Rose Velvet',
    tag: 'Luxe',
    mode: 'dark',
    adaptive: false,
    description: 'Velvet plum atmosphere with rose-orchid gradient blooms and fisheye lyrics.',
    previewColors: ['#fb7185', '#c084fc', '#f43f5e', '#e879f9'],
    stageScene: 'liquid-mesh',
    miniPlayerSkin: 'glass',
    uiVars: {
      bg: '#130912',
      bgGlowA: 'rgba(251, 113, 133, 0.22)',
      bgGlowB: 'rgba(192, 132, 252, 0.18)',
      panel: 'rgba(31, 16, 30, 0.76)',
      panelBorder: 'rgba(251, 113, 133, 0.16)',
      sidebarBg: 'rgba(22, 11, 21, 0.8)',
      titlebarBg: 'rgba(18, 9, 17, 0.92)',
      text: '#fff1f2',
      muted: '#e2b6ca',
      accent: '#fb7185',
      accent2: '#c084fc',
      inputBg: '#1e101d',
      btnGhostBg: 'rgba(255, 255, 255, 0.08)',
      btnGhostText: '#fff1f2',
      cardActiveBg: 'linear-gradient(135deg, rgba(251, 113, 133, 0.25), rgba(192, 132, 252, 0.2))',
      badgeBg: 'rgba(251, 113, 133, 0.15)'
    },
    rimPatch: {
      enabled: true,
      mode: 'aurora',
      colorSource: 'custom',
      customColors: ['#fb7185', '#c084fc', '#f43f5e', '#e879f9'],
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'fisheye',
      colorMode: 'custom',
      customColor: '#fda4af',
      fontFamily: 'Segoe UI Variable',
      backdrop: 'shadow'
    }
  },
  {
    id: 'frost-mica',
    name: 'Windows 11 Frost Light',
    tag: 'Light Mode',
    mode: 'light',
    adaptive: false,
    description: 'Crisp Windows 11 frosted light mica UI with sky-blue highlights and message bubbles.',
    previewColors: ['#0284c7', '#4f46e5', '#38bdf8', '#818cf8'],
    stageScene: 'aurora-sky',
    miniPlayerSkin: 'frost',
    uiVars: {
      bg: '#eef2f7',
      bgGlowA: 'rgba(56, 189, 248, 0.22)',
      bgGlowB: 'rgba(99, 102, 241, 0.16)',
      panel: 'rgba(255, 255, 255, 0.82)',
      panelBorder: 'rgba(15, 23, 42, 0.1)',
      sidebarBg: 'rgba(241, 245, 249, 0.86)',
      titlebarBg: 'rgba(248, 250, 252, 0.92)',
      text: '#0f172a',
      muted: '#475569',
      accent: '#0284c7',
      accent2: '#4f46e5',
      inputBg: '#ffffff',
      btnGhostBg: 'rgba(15, 23, 42, 0.06)',
      btnGhostText: '#0f172a',
      cardActiveBg: 'linear-gradient(135deg, rgba(2, 132, 199, 0.14), rgba(79, 70, 229, 0.12))',
      badgeBg: 'rgba(15, 23, 42, 0.07)'
    },
    rimPatch: {
      enabled: true,
      mode: 'breathing',
      colorSource: 'custom',
      customColors: ['#0284c7', '#4f46e5', '#38bdf8', '#818cf8'],
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'messages',
      colorMode: 'custom',
      customColor: '#38bdf8',
      fontFamily: 'Segoe UI Variable',
      backdrop: 'glass'
    }
  },
  {
    id: 'spider-noir',
    name: 'Verci Spider Noir',
    tag: 'Signature',
    mode: 'dark',
    adaptive: false,
    description: 'Stark monochrome noir with crimson threads and Verci spider-web stage geometry.',
    previewColors: ['#ef4444', '#e2e8f0', '#991b1b', '#94a3b8'],
    stageScene: 'spider-web',
    miniPlayerSkin: 'minimal',
    uiVars: {
      bg: '#070709',
      bgGlowA: 'rgba(239, 68, 68, 0.16)',
      bgGlowB: 'rgba(226, 232, 240, 0.08)',
      panel: 'rgba(17, 17, 21, 0.84)',
      panelBorder: 'rgba(255, 255, 255, 0.1)',
      sidebarBg: 'rgba(11, 11, 14, 0.86)',
      titlebarBg: 'rgba(9, 9, 12, 0.94)',
      text: '#f8fafc',
      muted: '#9ca3af',
      accent: '#ef4444',
      accent2: '#f8fafc',
      inputBg: '#121217',
      btnGhostBg: 'rgba(255, 255, 255, 0.07)',
      btnGhostText: '#f8fafc',
      cardActiveBg: 'linear-gradient(135deg, rgba(239, 68, 68, 0.24), rgba(255, 255, 255, 0.08))',
      badgeBg: 'rgba(239, 68, 68, 0.15)'
    },
    rimPatch: {
      enabled: true,
      mode: 'static',
      colorSource: 'custom',
      customColors: ['#ef4444', '#e2e8f0', '#b91c1c', '#64748b'],
      audioReactive: true
    },
    lyricsPatch: {
      enabled: true,
      style: 'constellation',
      colorMode: 'custom',
      customColor: '#ef4444',
      fontFamily: 'Segoe UI Variable',
      backdrop: 'none'
    }
  }
];

const STAGE_SCENES = [
  { id: 'peak-constellation', name: 'Peak Reel (Verci+Lumn)', desc: 'Pure OLED Verci Constellation + Lumn Filament rim + Verci Home Player' },
  { id: 'liquid-mesh', name: 'Liquid Album Mesh', desc: 'Fluid gradient blobs morphing to album art & bass' },
  { id: 'spider-web', name: 'Verci Spider Web', desc: 'Interactive geometric web threads pulsing on beats' },
  { id: 'aurora-sky', name: 'Aurora Ribbons', desc: 'Flowing northern-lights silk waves across the screen' },
  { id: 'vinyl-lounge', name: 'Vinyl Lounge', desc: 'Warm studio glow with spinning turntable vinyl record' },
  { id: 'cyber-synth', name: 'Cyber Synthwave', desc: '3D neon grid horizon with mirrored spectrum bars' },
  { id: 'neon-void', name: 'Deep Starfield', desc: '3D drifting cosmic stars & radiant center nebula' }
];

const STAGE_LAYOUTS = [
  { id: 'split', name: 'Split Showcase', desc: 'Album art / vinyl on left, large lyrics on right' },
  { id: 'cinema', name: 'Center Cinema', desc: 'Extra-large centered Verci lyrics spotlight' },
  { id: 'visualizer', name: 'Pure Visualizer', desc: 'Minimal track pill so the visual scene shines' }
];

const MINI_PLAYER_SKINS = [
  { id: 'glass', name: 'Glass Pill', desc: 'Dark frosted glass card' },
  { id: 'neon', name: 'Neon Edge', desc: 'Glowing album-colored border ring' },
  { id: 'vinyl', name: 'Spinning Vinyl', desc: 'Rotating vinyl disc artwork' },
  { id: 'minimal', name: 'Minimal Clean', desc: 'Sleek low-profile floating bar' },
  { id: 'frost', name: 'Windows Frost', desc: 'Bright light-mode acrylic glass' }
];

function getThemeById(id) {
  return FULL_THEMES.find((t) => t.id === id) || FULL_THEMES[0];
}

module.exports = {
  FULL_THEMES,
  STAGE_SCENES,
  STAGE_LAYOUTS,
  MINI_PLAYER_SKINS,
  getThemeById
};
