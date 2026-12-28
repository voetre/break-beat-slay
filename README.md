# BREAK BEAT SLAY

A **PS1 2D pixel-art rhythm roguelite** that runs in the browser. Connect any **YouTube Music** / YouTube track, drop in a local audio file, or jam with the built-in **60-genre PS1 synthesizer** — every song dynamically shapes the arena, enemy roster, bosses, music layering, and subgenre combat modifiers.

**Play Live:** https://voetre.github.io/break-beat-slay/

## Mega GOTY Features

- **60 Parent Genres & 720 Unique Creatures** (`480 base enemies + 240 bosses`):
  - `Electronic`, `Rock`, `Metal`, `Hip-Hop`, `Pop`, `Jazz`, `Classical`, `Funk`, `Reggae`, `Punk`, `Folk`, `Ambient`, `R&B`, `Blues`, `Country`, `Latin`, `Afrobeat`, `J-Pop`, `K-Pop`, `Synthwave`, `Lo-Fi`, `Industrial`, `Goth`, `Grunge`, `Prog`, `Ska`, `Disco`, `House`, `Techno`, `DnB`, `Dubstep`, `Trance`, `Chiptune`, `Celtic`, `Bossa`, `World`, `Soul`, `Gospel`, `Opera`, `Swing`, `Surf`, `Emo`, `Shoegaze`, `Vaporwave`, `Hyperpop`, `Hardcore`, `Flamenco`, `Enka`, `Psychedelic`, `Post-Punk`, `Nu-Metal`, `Trap`, `Phonk`, `Breakbeat`, `Garage`, `Hardstyle`, `Dungeon`, `Soundtrack`, `Tango`, and `Polka`.
  - **8 unique base enemies + 4 unique bosses per genre** across **24 procedural PS1 pixel-art silhouettes** and **12 beat-reactive floor patterns**.
- **84 Subgenre Modifiers** (36 distinct runtime combat behaviors):
  - Stack up to 3 modifiers per run (e.g. **Acid** corrosive puddles, **Dubstep** wobble rings, **Riddim** double-bass pulses, **Gabber** knockback stomps, **Breakcore** micro-teleports, **Vaporwave** hazy slow drifts, **Cyberpunk** glowing core lasers, **Eurobeat** flame drifts, **Dungeon Synth** summons, **Flamenco** petal bursts, **Taiko** shockwaves, **Power Metal** armored charges, **Glitch** flank blinks, **Acid Jazz**, **Post-Metal**, **Sludge**, **Melodeath**, **Dreamwave**, **Glitch-Hop**, **Footwork**, **Baltimore**, **Reggaeton**, **Kuduro**, **Blue-Eyed Soul**, **Choral**, and more!).
- **Dynamic Phase Synth Layering (60 Unique Loops)**:
  - Built-in Web Audio synth evolves live: sparse drums & bass (`INTRO`) → +chords/pads (`VERSE`) → +full lead (`CHORUS`/`BRIDGE`) → +driving overdrive kick/16th hats/octave pulse (`MINIBOSS`/`FINAL_BOSS`/`ENCORE`) → +shimmering high-octave sparkle arp (`FEVER OVERDRIVE`)!
- **Game Modes — Daily Challenge & 6 Album Tours**:
  - **Daily Challenge (`D`)**: Deterministic date-seeded run with curated genre, modifiers, DJ class, and mutator — `+100¢` daily clear bonus!
  - **Album Tours (`A`)**: 6 themed 3-track medleys with `+200¢` tour completion bonus!
- **10 Playable DJ Classes**:
  - `Vinyl Knight`, `Bass Crusher`, `Tempo Assassin`, `Synth Mage`, `Scratch Necro`, `808 Bomber`, `Turntable Monk`, `Cyber Shredder`, `Dub Alchemist`, and `Clockwork Maestro` — each with distinct stats, colorways, and weapon styles.
- **64 Vinyl/Memory-Card Upgrades & 20 Overclocked Relic Synergies**:
  - *Hades / Vampire Survivors / Balatro* style evolutions highlighted on upgrade cards when completing a pair, announced with a dazzling **⚡ OVERCLOCK SYNERGY! ⚡** PS1 ribbon splash banner, plus **Relic Rerolls (`R`)**.
- **Style Rank (`D → SSS`) & FEVER OVERDRIVE**:
  - On-beat streaks ignite Fever Overdrive: faster attacks, 2× score & XP, golden aura, corner vignette pulse, and radial speed lines.
- **Beat Shop, 6 Remix Mutators & 18 PS1 Trophies**:
  - Earn **Beat Credits (¢)** to buy 8 permanent upgrades and unlock classes. Toggle Remix Mutators (*Double-Time*, *Glass Cannon*, *Boss Rush*, *Chaos Mods*, *Iron Beat*, *Encore Horde*) for score & credit multipliers.
- **GOTY Pixel-Art Eye Candy & Interactive Arena**:
  - Fixed `480×270` internal pixel-art canvas with **PS1 BOSS WARNING** caution-tape splash banners, **OVERCLOCK SYNERGY** ribbon banners, **true glowing laser beams**, sweeping stage spotlight cones, genre-themed corner props, additive glow pools, perimeter beat equalizer, afterimages, squash-and-stretch, dust motes & pixel notes, chromatic/speed-line bursts, fading floor decals, and toggleable CRT scanlines.
  - **Destructible Vinyl Crates & Boomboxes**, **Risk/Reward Beat Shrines**, and **Spinning PS1 Memory-Card Boss Chests**.
- **YouTube Music, 132-Track Curated Jukebox & Local Audio**:
  - Paste any YouTube Music / YouTube URL for auto-detected metadata, genre, subgenres, thumbnail, and BPM (graceful fallback to the 60-genre synth if blocked), plus `MP3`/`WAV`/`OGG` local BPM detection.
- **Full Input Support**: Keyboard + Mouse, **Web Gamepad API**, and auto-detected **Mobile Touch Controls**.
- **Searchable Bestiary Codex**: Live `/` search across all **720 creatures** and **84 modifiers**, lazy 2-frame animated pixel-art previews, and discovery tracking.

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
npm run build    # Zero-warning code-split production build
```
