# গল্পকথন Player

Web podcast player for the *গল্পকথন by কল্লোল 2.0* and *গল্পকথন by কল্লোল* YouTube channels, with Apple Podcasts-style time-synced Bengali transcripts. Built with React, TypeScript, Tailwind CSS, Material 3 dynamic artwork theming, and Express.

## Features

- Browse both channels (`Short` and `Long`) and their playlists via the built-in Express YouTube proxy (no API key required)
- Groups multi-part stories (`1/6`, `১/৬`, `পর্ব`, `part`, etc.) automatically using Bengali-aware collation while preserving Bengali numerals inside titles
- Background Bengali caption detection (`CC` / `AI CC` badges)
- Download audio and Bengali captions for offline listening in IndexedDB (with `Best` AAC and `Compact` Opus quality options)
- Seamless dual-mode playback: plays offline IndexedDB downloads directly or streams via the YouTube IFrame Player API
- Apple Podcasts-style time-synced Bengali transcript with auto-scroll anchoring, opaque contrast dimming for crisp Bengali conjuncts, and tap-to-seek cues
- Floating pill mini player with wavy progress bar, resume position tracking, playback speed control (`0.75x`–`2x`), and multi-part story queue playback
- Dynamic Material 3 Expressive colour schemes extracted from episode and playlist artwork, plus System / Light / Dark themes
- GitHub release update checker in Settings

## Development

```bash
npm install
npm run dev
```

Runs the Express server with Vite middleware on `http://0.0.0.0:3000`.

## Bundled Captions

For episodes without YouTube Bengali captions, place `<videoId>.bn.vtt` files generated with `tools/colab/golpokothon_captions.ipynb` inside `public/captions/`.
