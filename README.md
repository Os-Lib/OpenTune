# OpenTune

An open-source, ad-free music streaming web player inspired by native desktop and mobile music apps, built with **React**, **TypeScript**, **Zustand**, and **Vite**.

---

## Features

### Desktop & Responsive Mobile UI
- **Desktop Layout**: Collapsible sidebar navigation, top transport bar with central LCD display, volume control, synchronized lyrics toggle, slide-over queue panel, Picture-in-Picture mini player, and customizable Light / Dark / System theme.
- **Mobile Layout (`<= 760px`)**: Native-style bottom 5-tab bar (*Home*, *New*, *Radio*, *Library*, *Search*), floating frosted-glass mini player, and swipe-to-dismiss full-screen player.
- **13 Languages + Auto-Detect**: Reactive internationalization (`en`, `it`, `fr`, `es`, `de`, `pt`, `nl`, `pl`, `tr`, `ru`, `ja`, `ko`, `zh`) selectable from the account menu or matched automatically to your system language.

### Audio Engine & DSP (`Web Audio API`)
- **Same-Origin Audio Streaming Proxy**: Resolves full-length YouTube Music audio streams via `yt-dlp` on `/api/stream/:videoId` with HTTP `Range` support, automatic retry, and transparent YouTube IFrame fallback.
- **10-Band Parametric Equalizer**: Built-in presets (*Flat*, *Bass Booster*, *Rock*, *Pop*, *Hip-Hop*, *Electronic*, *Acoustic*, *Vocal Boost*, *Late Night*, etc.) plus custom per-band sliders (`32 Hz` – `16 kHz`).
- **Vocal Remover (Karaoke Mode)**: Real-time center-channel vocal attenuation with adjustable intensity slider.
- **Playback Dynamics & Controls**: Volume normalization (`DynamicsCompressorNode`), gapless track pre-resolution, configurable crossfade (`0s` – `12s`), variable playback speed (`0.5x` – `2.0x`), sleep timer, transient **A-B segment loop**, and a live 24-bar **frequency spectrum visualizer**.

### Search, Radio, Lyrics & Connect
- **Unified Music Search**: Combines YouTube Music results with iTunes Store storefront metadata and high-resolution cover artwork, backed by a resilient multi-CDN image proxy (`/api/thumb`) with anti-rate-limit queuing and automatic Deezer / YouTube fallback.
- **Continuous Autoplay & Song Radio**: Start a radio station from any track or continue playback seamlessly when the queue finishes via `/api/radio`.
- **Real-Time Synced Lyrics**: Fetches timestamped lyrics from LRCLIB (`/api/search`), supports in-lyrics text search, interactive click-to-seek lines, per-track timing offset (`-5.0s` to `+5.0s`), and clipboard copy.
- **OpenTune Connect**: Real-time Server-Sent Events (SSE) device discovery, remote playback control, and session handoff across browsers/devices on the same network (`/api/connect/*`).

### Personal Library & Local Sync
- **Playlists & Folders**: Create, rename, duplicate, and organize playlists into collapsible folders (with drag-and-drop in the desktop sidebar) and reorder tracks inline.
- **JSON Backup**: Export and import playlists, folders, favorites, and track metadata as a portable `.json` file.
- **Local Persistence**: Automatically syncs library state across your local devices via `/api/sync` (`data/user-library.json`, gitignored).

### Keyboard Shortcuts
- `Space`: Play / Pause
- `ArrowLeft` / `ArrowRight`: Seek `-10s` / `+10s` (hold `Shift` or `Ctrl/Cmd` for Previous / Next track)
- `ArrowUp` / `ArrowDown`: Volume `+5%` / `-5%`
- `M`: Mute / Unmute | `S`: Shuffle | `R`: Repeat | `K`: Karaoke Mode
- `F`: Full Player | `L`: Lyrics | `Q`: Queue | `/` or `Ctrl/Cmd + K`: Focus Search
- `?`: Open / close shortcuts help | `Esc`: Close active modal or overlay

---

## Getting Started

### Prerequisites
- **Node.js** `18+` (with `npm`)
- **yt-dlp** (optional but recommended for full-length same-origin audio streaming and DSP features; place in your `PATH` or inside a local `.venv` virtual environment)

### Installation & Development

```bash
git clone https://github.com/Os-Lib/OpenTune.git
cd OpenTune
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser (or access it from another device on your local network using the LAN URL printed by Vite).

### Production Build & Typecheck

```bash
npm run typecheck
npm run build
```

---

## Project Structure

```text
├── server/
│   ├── connect.ts              # SSE device discovery & remote control endpoints
│   ├── radio.ts                # Related-track radio / autoplay generator
│   └── stream.ts               # Same-origin audio proxy with Range support
├── src/
│   ├── components/             # UI components (TopBar, Sidebar, FullPlayer, AudioEngine, etc.)
│   ├── data/                   # Default showcase catalog & in-memory track registry
│   ├── hooks/                  # Keyboard shortcuts, Media Session API, responsive & theme hooks
│   ├── pages/                  # Browse, Search, Library, and Detail views
│   ├── services/               # Music search, lyrics, mixes, YouTube resolution, Connect client
│   ├── store/                  # Zustand persisted stores (player, library, settings, history, audio)
│   ├── styles/                 # Global design tokens and base styles
│   ├── i18n.ts                 # Multi-language dictionary (13 languages + auto)
│   └── types.ts                # Core TypeScript domain types
├── vite.config.ts              # Vite config + search, image, artwork & sync API middlewares
└── package.json
```

---

## License

Released under the [MIT License](LICENSE).
