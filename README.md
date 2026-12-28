# BREAK BEAT SLAY

A **PS1 2D pixel-art rhythm roguelite** that runs in the browser. Connect any **YouTube Music** / YouTube track, drop in a local audio file, or jam with the built-in 12-genre PS1 synthesizer — every song dynamically shapes the arena, enemy roster, bosses, and subgenre combat modifiers.

**Play Live:** https://voetre.github.io/break-beat-slay/

## Features

- **YouTube Music Integration**: Paste any YouTube Music / YouTube URL to auto-detect track metadata, BPM, parent genre, and subgenre modifiers (with automatic fallback to the built-in PS1 synth if a video blocks embedding).
- **Curated Jukebox & Local Audio**: 31 curated tracks across all 12 genres, plus MP3/WAV/OGG local file upload with Web Audio BPM detection.
- **12 Parent Genres (60 Base Enemies + 36 Bosses)**:
  - `Electronic`, `Rock`, `Metal`, `Hip-Hop`, `Pop`, `Jazz`, `Classical`, `Funk`, `Reggae`, `Punk`, `Folk`, `Ambient` — 5 unique enemies and 3 unique bosses per genre (96 total).
- **24 Subgenre Modifiers**:
  - Stack up to 3 modifiers per run (e.g. **Acid** → corrosive acid bolts & floor puddles, **Drum & Bass** → double-time dashes, **Dubstep** → expanding bass-wobble rings, **Doom** → giant tar slow zones, **Thrash** → rapid attack flurries, **Trap** → triple-spread bursts, and more).
- **PS1 2D Pixel Art & CRT Renderer**: Fixed `480×270` internal pixel-art canvas with beat-reactive floors, procedural sprites, hitstop, screen shake, and toggleable CRT scanlines.
- **Bestiary Codex & Roguelite Progression**: 24 Vinyl/Memory-Card upgrades, Groove Break-Beat bursts, and persistent `localStorage` Codex & high-score tracking.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / Arrow Keys | Move DJ-Knight |
| Mouse Aim + `Left Click` / `J` | Beat-Synced Slash |
| `Shift` / `Right Click` | Beat Dash (i-frames) |
| `Space` / `E` | Break Beat Burst (at 100% Groove) |
| `T` | Tap BPM |
| `[` / `]` | Nudge Beat Offset (-/+ 10ms) |
| `1` / `2` / `3` | Pick Level-Up Relic |
| `Esc` | Pause / Settings |

## Local Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest suite
npm run build    # Production build
```
