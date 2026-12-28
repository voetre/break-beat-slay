# BREAK BEAT SLAY

A **PS1 2D pixel-art rhythm roguelite** that runs in the browser. Connect any **YouTube Music** / YouTube track, drop in a local audio file, or jam with the built-in 36-genre PS1 synthesizer — every song dynamically shapes the arena, enemy roster, bosses, and subgenre combat modifiers.

**Play Live:** https://voetre.github.io/break-beat-slay/

## Mega GOTY Features

- **36 Parent Genres & 432 Unique Creatures** (`288 base enemies + 144 bosses`):
  - `Electronic`, `Rock`, `Metal`, `Hip-Hop`, `Pop`, `Jazz`, `Classical`, `Funk`, `Reggae`, `Punk`, `Folk`, `Ambient`, `R&B`, `Blues`, `Country`, `Latin`, `Afrobeat`, `J-Pop`, `K-Pop`, `Synthwave`, `Lo-Fi`, `Industrial`, `Goth`, `Grunge`, `Prog`, `Ska`, `Disco`, `House`, `Techno`, `DnB`, `Dubstep`, `Trance`, `Chiptune`, `Celtic`, `Bossa`, and `World`.
  - **8 unique base enemies + 4 unique bosses per genre** across **24 procedural PS1 pixel-art silhouettes** and **12 beat-reactive floor patterns**.
- **60 Subgenre Modifiers** (36 distinct runtime combat behaviors):
  - Stack up to 3 modifiers per run (e.g. **Acid** corrosive puddles, **Dubstep** wobble rings, **Riddim** double-bass pulses, **Gabber** knockback stomps, **Breakcore** micro-teleports, **Vaporwave** hazy slow drifts, **Cyberpunk** telegraphed lasers, **Eurobeat** flame drifts, **Dungeon Synth** summons, **Flamenco** petal bursts, **Taiko** shockwaves, **Power Metal** armored charges, **Glitch** flank blinks, and more!).
- **6 Playable DJ Classes**:
  - `Vinyl Knight`, `Bass Crusher`, `Tempo Assassin`, `Synth Mage`, `Scratch Necro`, and `808 Bomber` — each with distinct stats, colorways, and weapon mechanics.
- **48 Vinyl/Memory-Card Upgrades & 12 Overclocked Relic Synergies**:
  - *Hades / Vampire Survivors / Balatro* style evolutions that highlight directly on upgrade cards when completing a pair, plus **Relic Rerolls (`R`)**.
- **Style Rank (`D → C → B → A → S → SS → SSS`) & FEVER OVERDRIVE**:
  - Maintain on-beat streaks to ignite Fever Overdrive: faster attacks, 2× score & XP, golden aura, and radial speed lines.
- **Beat Shop, 6 Remix Mutators & 18 PS1 Trophies**:
  - Earn **Beat Credits (¢)** each run to buy 8 permanent upgrades and unlock classes. Toggle Remix Mutators (*Double-Time*, *Glass Cannon*, *Boss Rush*, *Chaos Mods*, *Iron Beat*, *Encore Horde*) for risk-reward score & credit multipliers.
- **GOTY Pixel-Art Eye Candy & Interactive Stage**:
  - Fixed `480×270` internal pixel-art canvas with additive glow pools, sweeping stage spotlight cones, genre-themed corner stage props (`speaker_stack`, `lantern`, `obelisk`, `amp_wall`), perimeter beat spectrum equalizer, dash/combo afterimage ghosts, beat squash-and-stretch, drifting dust motes & pixel notes, chromatic/speed-line bursts, fading arena floor decals, and toggleable CRT scanlines.
- **Interactive Arena Objects**:
  - **Destructible Vinyl Crates & Boomboxes** (PERFECT shatter doubles drops + confetti), **Risk/Reward Beat Shrines** (4 on-beat hits inside the ring → +25¢, FEVER surge, +15 HP & guaranteed RARE/LEGENDARY relic draft), and **Spinning PS1 Memory-Card Boss Chests** (dropped by Mini-Bosses & Encore bosses → +30¢, +20 HP, +50 Groove & bonus relic draft).
- **YouTube Music, 84-Track Curated Jukebox & Local Audio**:
  - Paste any YouTube Music / YouTube URL for auto-detected title, artist, genre, subgenres, thumbnail, and BPM (graceful fallback to the 36-genre PS1 Web Audio synth if an embed is blocked), plus `MP3`/`WAV`/`OGG` local BPM detection.
- **Searchable Bestiary Codex**:
  - Live `/` search across all **432 creatures** and **60 modifiers**, lazy 2-frame animated pixel-art previews, and discovery tracking.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / Arrow Keys | Move DJ |
| Mouse Aim + `Left Click` / `J` | Beat-Synced Attack |
| `Shift` / `Right Click` | Beat Dash (i-frames) |
| `Space` / `E` | Break Beat Burst (at 100% Groove) |
| `T` | Tap BPM |
| `[` / `]` | Nudge Beat Offset (-/+ 10ms) |
| `1` / `2` / `3` | Pick Level-Up Relic |
| `R` | Reroll Level-Up Relics |
| `/` (in Codex) | Search Creatures & Modifiers |
| `M` | Mute / Unmute |
| `Esc` | Pause / Settings |

## Local Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest suite (50 tests across 7 suites)
npm run build    # Production build
```
