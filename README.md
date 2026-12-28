# BREAK BEAT SLAY

A **PS1 2D pixel-art rhythm roguelite** that runs in the browser. Connect any **YouTube Music** / YouTube track, drop in a local audio file, or jam with the built-in 48-genre PS1 synthesizer — every song dynamically shapes the arena, enemy roster, bosses, music layering, and subgenre combat modifiers.

**Play Live:** https://voetre.github.io/break-beat-slay/

## Mega GOTY Features

- **48 Parent Genres & 576 Unique Creatures** (`384 base enemies + 192 bosses`):
  - `Electronic`, `Rock`, `Metal`, `Hip-Hop`, `Pop`, `Jazz`, `Classical`, `Funk`, `Reggae`, `Punk`, `Folk`, `Ambient`, `R&B`, `Blues`, `Country`, `Latin`, `Afrobeat`, `J-Pop`, `K-Pop`, `Synthwave`, `Lo-Fi`, `Industrial`, `Goth`, `Grunge`, `Prog`, `Ska`, `Disco`, `House`, `Techno`, `DnB`, `Dubstep`, `Trance`, `Chiptune`, `Celtic`, `Bossa`, `World`, `Soul`, `Gospel`, `Opera`, `Swing`, `Surf`, `Emo`, `Shoegaze`, `Vaporwave`, `Hyperpop`, `Hardcore`, `Flamenco`, and `Enka`.
  - **8 unique base enemies + 4 unique bosses per genre** across **24 procedural PS1 pixel-art silhouettes** and **12 beat-reactive floor patterns**.
- **72 Subgenre Modifiers** (36 distinct runtime combat behaviors):
  - Stack up to 3 modifiers per run (e.g. **Acid** corrosive puddles, **Dubstep** wobble rings, **Riddim** double-bass pulses, **Gabber** knockback stomps, **Breakcore** micro-teleports, **Vaporwave** hazy slow drifts, **Cyberpunk** glowing core lasers, **Eurobeat** flame drifts, **Dungeon Synth** summons, **Flamenco** petal bursts, **Taiko** shockwaves, **Power Metal** armored charges, **Glitch** flank blinks, **Motown**, **Symphonic**, **Mathcore**, **Speedcore**, **Witchhouse**, **Nightcore**, **Future Bass**, **UK Garage**, **Soca**, **Zydeco**, **Polka**, **Gregorian**, and more!).
- **Dynamic Phase Synth Layering**:
  - Built-in Web Audio synth evolves live with every run: sparse drums & bass (`INTRO`) → +chords/pads (`VERSE`) → +full lead (`CHORUS`/`BRIDGE`) → +driving overdrive kick/16th hats/octave pulse (`MINIBOSS`/`FINAL_BOSS`/`ENCORE`) → +shimmering high-octave sparkle arp (`FEVER OVERDRIVE`)!
- **Game Modes — Daily Challenge & 6 Album Tours**:
  - **Daily Challenge (`D`)**: Deterministic date-seeded run with curated genre, modifiers, DJ class, and mutator — `+100¢` daily clear bonus!
  - **Album Tours (`A`)**: 6 themed 3-track medleys (*Cybernetic Overdrive*, *World Rhythm Odyssey*, *Heavy Metal Crusade*, *Midnight Velvet Groove*, *Retro Arcade Gauntlet*, *Genre Chaos Express*) with `+200¢` tour completion bonus!
- **6 Playable DJ Classes**:
  - `Vinyl Knight`, `Bass Crusher`, `Tempo Assassin`, `Synth Mage`, `Scratch Necro`, and `808 Bomber` — each with distinct stats, colorways, and weapon mechanics.
- **48 Vinyl/Memory-Card Upgrades & 12 Overclocked Relic Synergies**:
  - *Hades / Vampire Survivors / Balatro* style evolutions highlighted on upgrade cards when completing a pair, plus **Relic Rerolls (`R`)**.
- **Style Rank (`D → SSS`) & FEVER OVERDRIVE**:
  - On-beat streaks ignite Fever Overdrive: faster attacks, 2× score & XP, golden aura, corner vignette pulse, and radial speed lines.
- **Beat Shop, 6 Remix Mutators & 18 PS1 Trophies**:
  - Earn **Beat Credits (¢)** to buy 8 permanent upgrades and unlock classes. Toggle Remix Mutators (*Double-Time*, *Glass Cannon*, *Boss Rush*, *Chaos Mods*, *Iron Beat*, *Encore Horde*) for score & credit multipliers.
- **GOTY Pixel-Art Eye Candy & Interactive Arena**:
  - Fixed `480×270` internal pixel-art canvas with **PS1 BOSS WARNING** scrolling caution-tape splash banners, **true glowing laser beams**, sweeping stage spotlight cones, genre-themed corner props, additive glow pools, perimeter beat equalizer, afterimages, squash-and-stretch, dust motes & pixel notes, chromatic/speed-line bursts, fading floor decals, and toggleable CRT scanlines.
  - **Destructible Vinyl Crates & Boomboxes**, **Risk/Reward Beat Shrines** (4 on-beat hits → +25¢, FEVER, +15 HP & RARE/LEGENDARY relic draft), and **Spinning PS1 Memory-Card Boss Chests**.
- **YouTube Music, 108-Track Curated Jukebox & Local Audio**:
  - Paste any YouTube Music / YouTube URL for auto-detected metadata, genre, subgenres, thumbnail, and BPM (graceful fallback to the 48-genre synth if blocked), plus `MP3`/`WAV`/`OGG` local BPM detection.
- **Full Input Support**: Keyboard + Mouse, **Web Gamepad API** (dual-stick + D-pad + buttons), and auto-detected **Mobile Touch Controls**.
- **Searchable Bestiary Codex**: Live `/` search across all **576 creatures** and **72 modifiers**, lazy 2-frame animated pixel-art previews, and discovery tracking.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / Arrow Keys / Left Stick | Move DJ |
| Mouse Aim + `Left Click` / `J` / `A` | Beat-Synced Attack |
| `Shift` / `Right Click` / `B` | Beat Dash (i-frames) |
| `Space` / `E` / `Y` | Break Beat Burst (at 100% Groove) |
| `D` (Title) | Launch Today's Daily Challenge |
| `A` (Title) | Open Album Tour Picker |
| `T` | Tap BPM |
| `[` / `]` | Nudge Beat Offset (-/+ 10ms) |
| `1` / `2` / `3` | Pick Level-Up Relic |
| `R` | Reroll Level-Up Relics |
| `/` (in Codex) | Search Creatures & Modifiers |
| `M` | Mute / Unmute |
| `Esc` / `Start` | Pause / Settings |

## Local Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest suite (52 tests across 8 suites)
npm run build    # Production build
```
