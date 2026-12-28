# BREAK BEAT SLAY

A **PS1 2D pixel-art rhythm roguelite** that runs in the browser. Connect any **YouTube Music** / YouTube track, drop in a local audio file, or jam with the built-in **84-genre PS1 synthesizer** — every song dynamically shapes the arena, enemy roster, bosses, music layering, and subgenre combat modifiers.

**Play Live:** https://voetre.github.io/break-beat-slay/

## Mega GOTY Features

- **84 Parent Genres & 1,008 Unique Creatures** (`672 base enemies + 336 bosses`):
  - `Electronic`, `Rock`, `Metal`, `Hip-Hop`, `Pop`, `Jazz`, `Classical`, `Funk`, `Reggae`, `Punk`, `Folk`, `Ambient`, `R&B`, `Blues`, `Country`, `Latin`, `Afrobeat`, `J-Pop`, `K-Pop`, `Synthwave`, `Lo-Fi`, `Industrial`, `Goth`, `Grunge`, `Prog`, `Ska`, `Disco`, `House`, `Techno`, `DnB`, `Dubstep`, `Trance`, `Chiptune`, `Celtic`, `Bossa`, `World`, `Soul`, `Gospel`, `Opera`, `Swing`, `Surf`, `Emo`, `Shoegaze`, `Vaporwave`, `Hyperpop`, `Hardcore`, `Flamenco`, `Enka`, `Psychedelic`, `Post-Punk`, `Nu-Metal`, `Trap`, `Phonk`, `Breakbeat`, `Garage`, `Hardstyle`, `Dungeon`, `Soundtrack`, `Tango`, `Polka`, `Bluegrass`, `Dub`, `Grime`, `Eurobeat`, `City Pop`, `Baroque`, `Death Metal`, `Black Metal`, `Doom Metal`, `Drill`, `Ambient DnB`, `Klezmer`, `Glam`, `Krautrock`, `Math Rock`, `Post-Rock`, `Stoner`, `IDM`, `Boogie`, `Calypso`, `Salsa`, `Mariachi`, `Ragtime`, and `Gregorian`.
  - **8 unique base enemies + 4 unique bosses per genre** across **24 procedural PS1 pixel-art silhouettes** and **12 beat-reactive floor patterns**.
- **108 Subgenre Modifiers** (36 distinct runtime combat behaviors):
  - Stack up to 3 modifiers per run (including **Acid**, **Dubstep**, **Riddim**, **Gabber**, **Breakcore**, **Vaporwave**, **Cyberpunk**, **Eurobeat**, **Dungeon Synth**, **Flamenco**, **Taiko**, **Power Metal**, **Glitch**, **Liquid DnB**, **Neurofunk**, **Italo Disco**, **Darksynth**, **Motorik**, **Hyper DnB**, **Acid Breaks**, **Electroclash**, **Gothic Metal**, **Symphonic Metal**, **Midwest Emo**, **Surf Punk**, **Jazz Rap**, **Conscious Hip-Hop**, **Dub Techno**, **Ambient House**, and more!).
- **Dynamic Phase Synth Layering (84 Unique Loops)**:
  - Built-in Web Audio synth evolves live: sparse drums & bass (`INTRO`) → +chords/pads (`VERSE`) → +full lead (`CHORUS`/`BRIDGE`) → +driving overdrive kick/16th hats/octave pulse (`MINIBOSS`/`FINAL_BOSS`/`ENCORE`) → +shimmering high-octave sparkle arp (`FEVER OVERDRIVE`)!
- **Game Modes — Daily Challenge & 10 Album Tours**:
  - **Daily Challenge (`D`)**: Deterministic date-seeded run with curated genre, modifiers, DJ class, and mutator — `+100¢` daily clear bonus!
  - **Album Tours (`A`)**: **10 themed 3-track medleys** with `+200¢` tour completion bonus!
- **10 Playable DJ Classes with Distinct Pixel-Art Sprites**:
  - `Vinyl Knight`, `Bass Crusher`, `Tempo Assassin`, `Synth Mage`, `Scratch Necro`, `808 Bomber`, `Turntable Monk`, `Cyber Shredder`, `Dub Alchemist`, and `Clockwork Maestro` — unique armor/visor colorways & weapon silhouettes (`blade`, `hammer`, `daggers`, `laser`, `orbital`, `bomb`) including matching dash/combo afterimages!
- **80 Vinyl/Memory-Card Upgrades & 28 Overclocked Relic Synergies**:
  - *Hades / Vampire Survivors / Balatro* style evolutions highlighted on upgrade cards, announced with a **⚡ OVERCLOCK SYNERGY! ⚡** PS1 ribbon splash banner, plus **Relic Rerolls (`R`)**.
- **Style Rank (`D → SSS`) & FEVER OVERDRIVE**:
  - On-beat streaks ignite Fever Overdrive: faster attacks, 2× score & XP, golden aura, corner vignette pulse, and radial speed lines.
- **Beat Shop, 6 Remix Mutators & 30 PS1 Trophies**:
  - Earn **Beat Credits (¢)** to buy 8 permanent upgrades and unlock classes. Toggle Remix Mutators (*Double-Time*, *Glass Cannon*, *Boss Rush*, *Chaos Mods*, *Iron Beat*, *Encore Horde*) for score & credit multipliers. **30 PS1 Memory-Card Trophies** spanning genre exploration, bestiary discovery, combo mastery, and SSS clears.
- **GOTY Pixel-Art Eye Candy & Interactive Arena**:
  - Fixed `480×270` internal pixel-art canvas with **PS1 BOSS WARNING** caution-tape banners, **Boss HP phase notches (50%/25%) & crackling Enrage Lightning Arcs (<=35% HP)**, **OVERCLOCK SYNERGY** ribbon banners, **true glowing laser beams**, sweeping stage spotlight cones, genre-themed corner props, additive glow pools, perimeter beat equalizer, afterimages, squash-and-stretch, dust motes & pixel notes, chromatic/speed-line bursts, fading floor decals, and toggleable CRT scanlines.
  - **Destructible Vinyl Crates & Boomboxes**, **Risk/Reward Beat Shrines**, and **Spinning PS1 Memory-Card Boss Chests**.
- **YouTube Music, 180-Track Curated Jukebox & Local Audio**:
  - Paste any YouTube Music / YouTube URL for auto-detected metadata, genre, subgenres, thumbnail, and BPM (graceful fallback to the 84-genre synth if blocked), plus `MP3`/`WAV`/`OGG` local BPM detection.
- **Full Input Support**: Keyboard + Mouse, **Web Gamepad API**, and auto-detected **Mobile Touch Controls**.
- **Searchable Bestiary Codex**: Live `/` search across all **1,008 creatures** and **108 modifiers**, lazy 2-frame animated pixel-art previews, and discovery tracking.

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
npm run build    # Zero-warning code-split production build (4 balanced chunks)
```
