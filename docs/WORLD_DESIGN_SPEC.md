# HD-2D World Design Spec

Reusable blueprint distilled from the **Metal Castle** 3-stage progression (`Battlefield Gates` → `Grand Castle Hall` → `Obsidian Dungeon`). Follow this spec for every new parent-genre biome (e.g., Techno, City Pop, Jazz) so visuals, collision, and enemy navigation work cleanly on the first pass.

---

## 1. 3-Stage Tour Arc

Every genre world corresponds to a **3-track Tour** (`stageIndex = 0, 1, 2`):

| Stage | `stageIndex` | Role | Dimensions (Max) | Core Characteristics |
| --- | --- | --- | --- | --- |
| **Stage 1** | `0` | **Exterior / Approach** | `1152 × 832` (`36 × 26` tiles) | Open terrain leading toward a grounded focal landmark (closed gate, club entrance, terminal, etc.). Connected waterways/moats with bridges. |
| **Stage 2** | `1` | **Interior / Midpoint** | `1152 × 832` (`36 × 26` tiles) | Distinct indoor palette, zero unfitting exterior hazards (no outdoor lava/rivers), pathway-aligned floor accents, 100% stair-accessible galleries. |
| **Stage 3** | `2` | **Climax / Core** | `1152 × 832` (`36 × 26` tiles) | **4 song-driven archetypes** with dramatic heightmaps, chasms/hazards, and signature centerpiece props. |

- **Song-Driven Deterministic Seeding:** Seed `layoutSeed` from song key, BPM, and duration so different tracks in the same genre produce distinct layouts while staying deterministic on replay.
- **Dynamic World Bounds:** Update `worldW` / `worldH` and camera clamping per stage so compact interiors never feel oversized or padded with empty space.

---

## 2. Tileset & Art Pipeline

1. **Open-Licensed Research & Side-by-Side Mocks First:**
   - Research CC0 / CC-BY-SA pixel-art tilesets before writing custom shaders or committing to textures.
   - Render **side-by-side in-engine WebGL mocks** comparing candidate sets and get user approval before finalizing.
2. **Asset Bundling & Attribution:**
   - Bundle final PNGs under `src/assets/tilesets/<world_id>/` using Vite static imports (GitHub Pages `base`-safe).
   - Provide synchronous procedural fallbacks for frame 0 / Vitest and bump texture version on `img.onload` so WebGL re-uploads immediately.
   - Record licenses and sources in `CREDITS.md`.
3. **Value & Contrast Discipline:**
   - Keep floor tiles **dark/muted enough** so the player, enemies, projectiles, and XP/item pickups pop at a glance. Never ship overly bright or high-frequency checkerboard floors.
4. **All-3D Scenery Rule:**
   - **Never** use noisy 2D floor sprites for environmental doodads—they z-fight with terrain and look like pickups.
   - Build all props, pillars, lights, walls, and landmarks as **true 3D WebGL geometry** in `Hd2dWebGlStage.ts`.

---

## 3. Architecture, Terrain & Visual Rules

- **Out-of-Bounds Perimeter Skirt:** Never leave flat grey void outside the arena. Render a 480px thematic 3D perimeter skirt (rocky cliffs, skyline walls, abyssal grid, etc.) with stepped perimeter formations.
- **Floor Quad Clamping:** Clamp floor geometry strictly to `[0, worldW] × [0, worldH]` so floor tiles never bleed past outer walls.
- **Connected Waterways & Chasms:** Every river, moat, or canal must connect to another waterway or the map edge (no isolated floating rectangles). Set natural water depth (`chasmZ`, e.g. `-10` for shallow rivers) and render bridge railings strictly on open water sides (never across walking entrances).
- **Grounded Landmarks:** Gates, portals, and focal doors must sit **flush against a wall** (never floating in open space) and have stairs/ramps leading up if elevated.
- **Accessible Elevation & Fitting Stairs:** Every raised walkable area must be reachable by stairs/ramps—never create confusing inaccessible raised platforms. Match stair materials to the stage (e.g., packed earthen slopes outdoors vs. stone/marble indoors).
- **Pathway-Aligned Floor Accents (Carpets / Runners / Lanes):** Connect logical routes (between stairs, bridges, or focal landmarks), enforce end padding (`0.45` tiles) and max length (`8.5` tiles), prevent ugly intersections, and include proper end-caps/hems.
- **Prop Density, Variety & Placement:**
  - Cap solid 3D props at **`<= 24` per stage** to prevent clutter.
  - Use **stage-specific prop sets** (never reuse dungeon props on an exterior battlefield or vice versa).
  - Keep all staircase top/bottom landings, bridge entrances, and ledge-drop zones unobstructed; decorate corners so edges feel intentional.
- **3D Occlusion Shading:** Flag entities behind taller 3D geometry (`isOccludedBy3D`) and softly shade them rather than drawing harshly on top or clipping behind walls invisibly.

---

## 4. Collision, Traversal & Enemy AI Invariants

1. **Directional Cliff Footprint Checks (`canMove`):**
   - Only probe cliff height offsets in the **direction of motion** (`moveDx < 0`, `moveDx > 0`, `moveDy < 0`, `moveDy > 0`).
   - Prevents entities hugging the raised side lip of sideways (`W`/`E`) stairs from getting trapped when descending.
2. **Snug, Elevation-Aware Hitboxes (`isBlockedAt`):**
   - Size collision footprints tightly to each prop's visual pedestal with a small bevel allowance (`bevelR`).
   - Filter parapets, braziers, and low props (`h <= 18`) by elevation (`Math.abs(zHere - baseZ) <= 18`) so entities walking on adjacent tiers don't snag on lower/upper railings.
   - Guarantee **zero prop-to-brazier or prop-to-prop overlaps**.
3. **Incremental Substeps, Corner-Sliding & Smooth Unsticking (`resolveMove` / `findNearestSafe`):**
   - Step incrementally (`curX + stepDx`, `curY + stepDy`) with exact-end preservation when unblocked.
   - When both cardinal axes are blocked, apply gentle **corner-sliding** (`allowDrop = false` on perpendicular nudge) so walking into circular pedestals or prop corners glides smoothly without shoving anyone off a ledge.
   - Try 8-direction micro-nudges (`2..16px` at the same elevation) in `findNearestSafe` before falling back to tile-center snapping.
   - Zero blocked-axis player velocity (`p.vx` / `p.vy`) when not dashing so turning away from walls feels instant.
4. **One-Way Ledge Hopping (`allowDrop = true`):**
   - Allow both player and enemies to hop down open ledges onto valid lower terrain, while strictly blocking climbing up sheer cliffs or dropping into chasms/parapets.
5. **Staircase Sanitization (`sanitizeRamps`):**
   - Run a post-generation pass over every contiguous ramp run (`N`/`S`/`W`/`E`) to verify both low and high neighbor tiers, syncing `{ from, to }` to match adjacent terrain and clearing any flat, inverted, or chasm-adjacent ramp.
6. **Obstruction-Aware BFS Flow-Field Enemy AI (`updateFlowField` / `getFlowDirection`):**
   - Compute a cached grid BFS distance field from the player's position across walkable tiles, stairs (`zB - zA <= 16` allowing one-way drops), and bridges.
   - Return `{ x, y, obstructed, pathDist }` using `hasDirectPath` and detour ratio.
   - When `nav.obstructed` is `true`, **override kiting/orbiting/standoff** for all non-bouncer archetypes (`shooter`, `sniper`, `orbiter`, `summoner`, `boss`, etc.) so they pursue along the flow field at full speed instead of stalling across a river or wall.
   - In the edge-of-obstacle fallback (`!found`), search expanding rings (`rad = 1..4`) and **stop at the closest walkable ring** (preferring `canMove`-reachable cells) so enemies hugging a riverbank never steer straight into the water.

---

## 5. Debug & Verification Workflow

- **Debug / Map Tester Menu (`F9` / `` ` ``):** Register every new stage and archetype in `DebugModal.ts` so levels can be switched live mid-run with enemy spawns disabled.
- **Required Automated Vitest Invariants (for every new world):**
  - Safe center spawn & `<= 24` solid props per stage.
  - Zero brazier/prop overlaps.
  - Every ramp endpoint has `lowT === ramp.from`, `highT === ramp.to`, and bidirectional `canMove === true`.
  - Directional sideways-stair descent & corner-sliding around pedestals/props without snagging.
  - BFS flow-field navigation up/down stairs, across bridges, over open ledge drops, and around river obstructions within shooter range.
- **Visual Check:** Capture live headless Chrome WebGL screenshots of each stage/archetype before sign-off, then run `npm run build && npm test`.
