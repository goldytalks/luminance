# Luminance

An ambient generative screensaver for ultra-wide and wall displays. Five GPU systems sit along a single light continuum, from near darkness up to full luminance. The site is one full-viewport canvas that loops forever, with a minimal selector that auto-hides.

The aesthetic is research lab meets observatory. Restrained palettes, real motion with inertia, no clutter.

## Dev

```
npm install
npm run dev
```

Open http://localhost:3000.

## Controls

- 1, 2, 3, 4, 5, 6, 7 switch modes
- F toggles fullscreen
- Space toggles auto cycle (rotates modes every 5 minutes for a wall display)
- H hides or shows the overlay
- The overlay and cursor fade out after 4 seconds of no input and return on mouse motion

The last selected mode and the auto cycle setting persist to localStorage, so reopening the tab returns to the same state.

## Modes

The modes are intentionally arranged as a single gradient of light from low to high. Bloom intensity, exposure, and overall luminance step up at each mode.

1. **Nocturne** — The sleep mode. Almost dark, deep amber palette so it does not disrupt circadian rhythm. A sparse star field rearranges every few minutes, three drifters trace long Lissajous arcs, two nebula wisps fade in and out, and the whole scene rides a 10 second breath. Designed to run all night on a wall display in a dark room.
2. **Penumbra** — A near-black field with one drifting volumetric light source and sparse glints. Lowest exposure and bloom of the lit modes.
3. **Ember** — Convective heat field with rising sparks. Warm coal-to-flame gradient. Low bloom.
4. **Lattice** — The research mode. Drifting node-and-edge graph, latent point cloud, and flow field, in cool monochrome with a magenta accent. Medium bloom.
5. **Aurora** — Stacked curtains of light driven by domain-warped noise. High diffuse bloom.
6. **Solstice** — Maximum light. Two drifting suns over a caustic field, near-overexposed but with internal structure. Highest bloom and exposure.
7. **Constellation** — A starry-night sky for sleeping. Deep blue gradient atmosphere, three octaves of drifting nebulae, a tilted milky-way band, four star tiers (dust, small, medium, and bright stars with 4-pointed diffraction spikes), procedural constellation-line tracery that reorganizes every ~90 seconds, three northern-lights curtains in green, cyan, and magenta, and episodic shooting stars roughly every nine seconds. The whole composition rides a 12-second breath cycle.

## Targets

Tested for ultrawide and wall displays. The shader compositions are aspect-aware and fill 3440x1440, 5120x1440 (32:9 super ultrawide), and 3840x2160 (4K 16:9) without letterboxing or stretching. Device pixel ratio is capped at 2 for stability at high resolutions.

## Long-run stability

Built for unattended operation. Single render loop, single Canvas, GPU buffers updated in place, geometries and materials disposed on mode swap, render loop paused while the tab is hidden.

## Architecture

```
app/                       Next.js App Router entry
components/
  Scene.tsx                Canvas + global postprocessing wiring
  ModeRenderer.tsx         Mounts current and (briefly) previous mode, drives crossfade
  Post.tsx                 EffectComposer (Bloom + ACES tone mapping)
  Overlay.tsx              Mode selector, keybinds, idle hide
  VisibilityPause.tsx      Pauses render loop while hidden
  modes/
    FullscreenShader.tsx   Shared fullscreen-quad wrapper
    Penumbra.tsx
    Ember.tsx
    Lattice.tsx            Real 3D graph + cloud
    Aurora.tsx
    Solstice.tsx
lib/                       Store, mode metadata, hooks
shaders/                   GLSL strings (per-mode + shared utilities)
```

## License

Private.
