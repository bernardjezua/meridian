# MERIDIAN — a 3D watch configurator landing page

FE-AA2 submission. A made-to-order watch brand (fictional) whose landing page *is* the 3D experience:
the watch flies between sections as you scroll, comes apart into its five layers, and then becomes a
live configurator.

**Live URL:** _add after deploy (see "Deploy" below)_

## What I built

- **Hero**: a real-time 3D watch that tilts with the cursor.
- **Anatomy (scroll-driven)**: the watch explodes into crystal / hands / dial / movement / case-back as you scroll. The copy on the left highlights the layer being described, and that layer glows in 3D.
- **Configurator**: change the case (steel, rose gold, black DLC), dial (5 finishes, redrawn procedurally), hands (3 shapes) and strap (leather, rubber, link bracelet). Drag or use arrow keys to rotate. Live price. The build lives in the URL hash, so "Copy link" shares the exact watch.
- **Pixel-art sparkles**: every change fires a sprite burst generated with [pixelfx](https://github.com/patch-gg/pixelfx) (`pickups/collect-burst`, recoloured gold and ice, exported as sprite sheets). It plays as an additive billboard sprite inside the 3D scene, and as a DOM overlay in the static fallback and on the Reserve button.
- **No model file at all**: the watch is procedural (lathe, extrude and instanced geometry). The dial is a canvas texture redrawn when the dial changes. The strap and bracelet are bent along a curve in code.

Stack: Vite · React 19 · three.js · @react-three/fiber (no drei).

## Requirement checklist

| Requirement | How |
|---|---|
| Real 3D scene | R3F scene, procedural watch, PMREM studio lighting built from softboxes (no HDR download) |
| Interaction beyond orbiting | Material/part swapping, scroll-driven exploded view, cursor parallax, drag-rotate, sprite fx |
| Loads responsibly | Canvas is a lazy chunk mounted on idle after first paint; zero model bytes; sprite sheets ~85 KB each; poster shown instantly |
| Static fallback | `Poster.jsx`: a config-aware SVG watch. Used when reduced-motion, Save-Data/2G, ≤2 GB RAM / ≤2 cores, or no WebGL. A pill offers "Enable 3D". `?3d=off` / `?3d=on` force either mode |
| Mobile | Single-column layouts, touch-action `pan-y` on the stage so page scroll still works, DPR capped at 1.75 and dropped to 1 automatically if FPS stays under 40 |
| FE-10 lens | Below |

## Perf note (FE-10 lens)

Measured from `vite build`:

| Asset | Raw | gzip |
|---|---|---|
| First paint JS (React + app shell) | 239 KB | **~76 KB** |
| CSS | 14 KB | 4 KB |
| Fonts (latin subsets used: Fraunces var + italic, DM Sans var) | ~120 KB | (woff2) |
| 3D chunk (three + R3F + scene), **lazy** | 937 KB | **~249 KB** |
| Sprite sheets (gold, ice), fetched with the 3D chunk | 172 KB | (PNG) |

- The landing page paints with the SVG poster **before** any three.js is downloaded, so LCP is not blocked by 3D; the canvas fades in once it has rendered a frame. I checked `dist/index.html` to make sure the 3D chunk is not modulepreloaded.
- Scene budget (from the built-in HUD, `?perf` in the URL): **~27 draw calls, ~11–14k triangles, 3 textures** (dial 1024², two small sprite sheets). The bracelet is 3 `InstancedMesh`es, not 90 meshes. The environment map is baked once; there are no real-time shadows and no transmission pass (the crystal is a simple alpha-blended physical material).
- Render loop touches no layout: DOM anchors are measured on scroll/resize into a cache, and the loop only reads the cache. Scroll never triggers React re-renders of the scene (a shared mutable store is used).
- **Frame rate**: I could only test in a headless software renderer here (4–7 fps, which is meaningless). On real hardware, open the deployed URL with `?perf` and read the on-screen HUD (fps / calls / tris / DPR). **I have not measured real-GPU frame rate yet**; fill it in here after testing on a phone and a laptop.
- Dropped drei: it saved ~21 KB gzip by replacing three helpers (environment, rounded box, perf monitor) with ~60 lines.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173  (add ?perf for the HUD)
npm run build && npm run preview
```

Needs Node 18+ (I used 22).

## Deploy

It's a static site (`dist/`, relative base so any host or sub-path works).
Vercel / Netlify: import the repo, build command `npm run build`, output `dist`. Or drag the `dist` folder into Netlify Drop.

## With more time

- Real GLB path: Draco/meshopt-compressed model and a drag-and-drop GLB viewer mode.
- Normal/bump maps for leather grain and brushed steel, plus stitching on the strap.
- Proper lume, a date window, and a seconds-hand tick animation.
- Per-device quality tiers (shadows and bloom on desktop only) and a measured Lighthouse/INP report in CI.
- Screen-reader summary of the current build and a real checkout flow (the Reserve button is a demo).
- Regenerate sprite fx to match the config palette per material (rose, DLC) instead of just gold/ice.

## Credits

Sparkle effect: [pixelfx](https://github.com/patch-gg/pixelfx) (`pickups/collect-burst`). MERIDIAN is a fictional brand.
