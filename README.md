<div align="center">

<img src="docs/assets/icon.png" alt="LumiVerse Logo" width="96" height="96" />

# LumiVerse

**Animated Word-by-Word Desktop Lyrics & Beat-Reactive Ambient Rim Lighting for Windows 11**

[![Windows 11](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011%20(x64)-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://github.com/lambang76/Lumiverse)
[![Electron](https://img.shields.io/badge/Electron-35-47848F?style=for-the-badge&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![.NET 10 WinRT](https://img.shields.io/badge/.NET%2010-WinRT%20GSMTC%20%2B%20AIMP-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![Free APIs](https://img.shields.io/badge/APIs-100%25%20Free%20%26%20No%20Key-10B981?style=for-the-badge)](#supported-players--free-open-source-stack)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](LICENSE)

[**Download Latest Installer (.exe)**](https://github.com/lambang76/Lumiverse/releases) · [**Quick Install**](#installation-guide) · [**Shortcuts**](#global-shortcuts--stage-hotkeys)

</div>

---

**LumiVerse** turns your Windows 11 desktop into a live, music-reactive canvas—combining click-through **word-by-word desktop lyrics**, **constellation star-map animations**, **beat-synced screen-edge ambient lighting** sampled straight from album artwork, a **floating Mini Player**, and a **Fullscreen Visual Stage**—powered 100% by free, open-source APIs with zero subscriptions or API keys.

---

## Live Preview

### Dynamic Constellation Lyrics + Beat-Reactive Lumn Rim Light + Floating Mini Player
*Each word organically carves its own 360° star-map path in real time—no upcoming spoiler path—paired with album-adaptive edge lighting and click-through desktop playback controls.*

![LumiVerse Constellation Lyrics with Ambient Rim Light](docs/previews/constellation-rim-light.jpg)

### Clean Constellation Overlay Mode
*Randomized editorial typography, 4-point shooting star beams, and adaptive album accent colors right above your wallpaper.*

![LumiVerse Constellation Clean Overlay](docs/previews/constellation-pure.jpg)

---

## Key Features

- **Dynamic Constellation Lyrics (No Spoiler Path):** Stars and connecting filaments only materialize as each word is sung, carving an unscripted 360° organic constellation with varied scale and typography (`bold-sans`, `serif-italic`, `light-wide`, `mono-accent`).
- **6 Animated Desktop Lyric Styles:** `Constellation`, `Kinetic Flow`, `3D Drift Wall`, `Message Thread`, `Typewriter Spot`, and `Fisheye Lens`—all transparent & click-through (`Ctrl+Shift+L` to reposition anywhere).
- **Lumn-Style Ambient Rim Lighting (6 Modes):** `Lumn Filament`, `Bass Pulse`, `Aurora Orbit`, `Live Spectrum`, `Ambient Breath`, and `Pure Halo`—driven by real-time Windows **WASAPI Loopback** audio analysis and album cover color extraction.
- **9 Unified Full Themes:** Switch Dashboard, Rim Light, Lyrics, Mini Player, and Stage simultaneously (`Peak Setup (Reel)`, `Album Live Adaptive`, `Obsidian Verci`, `Lumn Aurora`, `Cyber Tokyo`, `Vinyl Lounge`, `Rose Velvet`, `Windows 11 Frost Light`, and `Verci Spider Noir`).
- **Fullscreen Visual Theme Stage (`Ctrl+Shift+F`):** 7 hardware-accelerated 60fps Canvas scenes (`Peak Reel`, `Liquid Album Mesh`, `Verci Spider Web`, `Aurora Ribbons`, `Vinyl Lounge`, `Cyber Synthwave`, `Deep Starfield`).
- **5 Floating Mini Player Skins:** `Glass Pill`, `Neon Edge`, `Spinning Vinyl`, `Minimal Clean`, and `Windows Frost` with interactive Play/Pause, Next, Previous, and progress bar.
- **Universal Media Detection & Controls:** Native Windows **GSMTC** (`Spotify`, `Apple Music`, `Chrome`, `Edge`, `Tidal`, etc.) + **Native AIMP** (`AIMP2_RemoteInfo`) support with Play/Pause, Next, Previous, and Seek directly from LumiVerse.
- **Windows Startup Integration:** Toggle **Start with Windows 11** and **Start Minimized to Tray** right inside Dashboard → *System* or from the System Tray menu.

---

## Installation Guide

### Method 1 — Windows Installer (`.exe`, Recommended — Zero Setup)

> **Self-Contained Build:** Everything needed—including `.NET 10 WinRT MediaBridge`—is bundled inside the installer. Your PC does **not** need `.NET Runtime` or `Node.js` pre-installed.

1. Download **`LumiVerse-Setup-1.0.0.exe`** from [**GitHub Releases**](https://github.com/lambang76/Lumiverse/releases).
2. Double-click the installer to run it.
   > *Note:* Because the installer is not signed with a paid Code Signing certificate, Windows SmartScreen may show *"Windows protected your PC"*. Click **More info → Run anyway** to proceed.
3. Choose your installation folder and finish the wizard—LumiVerse will launch automatically into your desktop overlay & Control Dashboard.
4. *(Optional)* Open **Dashboard → Mini Player & System** (or right-click the **Tray icon**) and check **Start with Windows 11** + **Start Minimized to Tray** so it starts automatically on sign-in.

---

### Method 2 — Run from Source (Developers)

**Prerequisites (Windows 10 / 11 x64):**
- [Node.js 20+](https://nodejs.org/)
- [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)

```bash
# 1. Clone this repository
git clone https://github.com/lambang76/Lumiverse.git
cd Lumiverse

# 2. Install Node dependencies (Electron & tooling)
npm install

# 3. Build the native C# WinRT + AIMP MediaBridge helper
npm run build:bridge

# 4. Launch LumiVerse
npm start
```

Or simply double-click **`Start-LumiVerse.bat`** after cloning.

**Build the standalone self-contained NSIS installer yourself:**
```bash
npm run build:installer
```
The output installer will be generated at `dist/LumiVerse-Setup-1.0.0.exe`.

---

## Supported Players & Free Open-Source Stack

| Capability | Technology / Free Public API Used |
| :--- | :--- |
| **Playback Detection & Controls** | WinRT `GlobalSystemMediaTransportControlsSessionManager` (Spotify, Apple Music, Browser, Tidal, etc.) + Native **AIMP Remote API** (`AIMP2_RemoteInfo`) via C# `MediaBridge.exe` |
| **Audio Beat & Spectrum Sync** | Native Windows **WASAPI Loopback** (`desktopCapturer` + Web Audio `AnalyserNode`, zero virtual cables needed) |
| **Word-by-Word Synced Lyrics** | [**LyricsPlus**](https://lyricsplus.binimum.org) (free, no API key required) |
| **Line-Synced Lyrics & Search** | [**LRCLIB**](https://lrclib.net) open-source database with duration-weighted matching |
| **Fallback Album Art** | Public **iTunes Search API** & **Deezer API** (used only when a player omits GSMTC artwork) |

---

## Global Shortcuts & Stage Hotkeys

### Global Desktop Shortcuts
| Shortcut | Action |
| :--- | :--- |
| `Ctrl + Shift + F` | Toggle **Fullscreen Visual Theme Stage** |
| `Ctrl + Shift + O` | Toggle entire Desktop Overlay |
| `Ctrl + Shift + R` | Toggle Lumn Ambient Rim Lighting |
| `Ctrl + Shift + Y` | Toggle Verci Desktop Lyrics |
| `Ctrl + Shift + L` | Toggle Drag / Reposition Mode (Lyrics & Mini Player) |
| `Ctrl + Shift + M` | Open / Focus Control Dashboard |

### Fullscreen Stage Hotkeys
| Key | Action |
| :--- | :--- |
| `1` / `2` / `3` | Switch Peak Reel view (`Player` / `Constellation` / `Wallpaper`) |
| `C` | Toggle Peak accent lock (`Album Adaptive` / `Amber`) |
| `Space` | Play / Pause |
| `Left` / `Right` | Previous / Next track |
| `F11` / `Esc` | Toggle Fullscreen / Close Stage |

---

## Tips for Best Lyrics Sync

- **Per-Track Offset:** If a specific track runs slightly early or late, adjust **Track Sync Offset (`-50ms` / `+50ms`)** in Dashboard → *Now Playing*; LumiVerse remembers offsets per song automatically.
- **Manual Version Picker:** For live/acoustic/remix tracks with unusual lengths, search directly inside Dashboard → *Lyrics* via LRCLIB and click **Apply**.
- **Custom Placement:** Press **`Ctrl + Shift + L`** anytime to drag the Lyrics area and Mini Player anywhere on your monitor.

---

## License

Released under the [**MIT License**](LICENSE). Built by [**Lambang76**](https://github.com/lambang76).
