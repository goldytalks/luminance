# Decisions

Key choices made while building Luminance. Anything not listed here followed the brief directly.

## Stack pins

- Next.js 15.5, React 19.1, three 0.169, @react-three/fiber 9.4, @react-three/drei 10.7, postprocessing 6.36, zustand 4.5. The first deploy ran on Next 15 + React 18.3 + R3F v8 but crashed at runtime: R3F v8's events module reads React internals (`ReactCurrentOwner`) that Next 15 + React 18.3 no longer surfaces the way fiber 8 expects. Aligning the whole stack to React 19 + R3F v9 fixed that. Three.js stays at 0.169 because it's what fiber 9 was last tested against in this dependency tree.

## Why postprocessing is wired directly, not via @react-three/postprocessing

- The JSX wrapper `@react-three/postprocessing` (v3.0.4) crashed during commit with `Converting circular structure to JSON` on a Three.js Object3D parent/children cycle. The wrapper's reconciliation path calls `JSON.stringify` on something that holds a scene reference. We bypass it: `components/Post.tsx` creates the `EffectComposer`, `RenderPass`, `BloomEffect`, and `ToneMappingEffect` directly from the `postprocessing` library inside a `useEffect`, then takes over the R3F render loop at `useFrame` priority 1 so the composer is the only thing that produces pixels. All passes are disposed on unmount.

## Crossfade

- The crossfade is a true alpha lerp within a single WebGL context. ModeRenderer keeps both the previous and the current mode mounted for 1.5 seconds, drives their material opacity uniforms with a smoothstep ease, then unmounts the previous mode. This avoids the cost of a second canvas and is leak-safe because disposal still happens in each mode's cleanup effect.
- Postprocessing parameters (bloom intensity, threshold, smoothing, radius, plus tone-mapping exposure) are independently lerped between the two modes' configs by `Post.tsx` so the light gradient transitions structurally, not just by alpha.

## Constellation, the starry-night sleep mode (Stellar Persistence build)

- Constellation is now the densest mode in the project. Designed as museum-grade generative night sky meant to run for hours while someone sleeps. The composition is built from ~15 layered systems running on four time scales:
  - Instantaneous: chromatic per-channel twinkle on bright stars, shooting-star arcs, meteor-shower bursts.
  - Breath (12 seconds): global brightness modulation.
  - Drift (minutes): per-curtain aurora fade-in/fade-out, slow comet orbit, constellation pulse.
  - Epoch (90 seconds to 24 minutes): constellation graph reorganization, hue rotation, whole-sky rotation.
- Star tiers, in order of rarity: dust, small (twinkle), medium (halo), bright (4-point diffraction spikes, halo, RGB-asynchronous twinkle), supergiant (6-point spikes, color-classified as red giant, blue supergiant, or white).
- Milky way is a tightly concentrated arc with anisotropic noise: structure stretched along the band axis so dust lanes read as streaks, not spots. Three distant spiral galaxies sit at fixed lens positions with procedural arm structure. Three open star clusters carry their own nebulosity halos and inner star groups.
- The procedural constellation graph picks anchor cells via a hash threshold, draws segments to neighboring anchors when both pass, highlights anchor stars with soft halos, and crossfades between two seeded epochs every ~90 seconds so the constellation pattern slowly reorganizes.
- Aurora: six curtain layers (green oxygen 557, teal, violet, magenta, blue, cyan-green) each with its own wander, vertical streamer detail, and ~90-second fade cycle so curtains wake and sleep independently.
- Long-period comet with separate ion and dust tails (different angles, different colors).
- Five rolling shooting-star slots plus a meteor-shower burst every ~90 seconds radiating from a procedural radiant.
- Atmospheric details: airglow band ~25% above horizon, zodiacal light cone from one corner, horizon haze and warmth, vignette, very dark base sky so the structure stands out.

## Cross-browser fullscreen

- The previous F-key handler called `requestFullscreen` on `document.documentElement` directly and silently swallowed errors with `.catch(() => {})`. Some browsers (Safari, older Edge) need vendor-prefixed methods, and synthetic events on stricter browsers reject without a visible click. `lib/fullscreen.ts` now feature-detects every prefix variant for both request and exit, logs rejections to the console instead of swallowing them, and exports a `subscribeFullscreen` helper that listens to every variant of `fullscreenchange`. The overlay also has a visible **Fullscreen** chip in the top-right that calls the same helper, so even browsers that block fullscreen-from-keydown can enter via a click.

## Nocturne, the sleep mode

- Added a sixth mode tuned for running overnight on a wall display in a dark room. The brief specified five modes; this one slots in at the bottom of the light gradient (exposure 0.25, bloom 0.15) so Penumbra still has its place as the contemplative low-light mode but is no longer the absolute floor. The palette is locked to amber/ruby rather than the warm white of Penumbra because long-wavelength light is friendlier to circadian rhythm.
- Generative composition: the star field shifts constellations every ~180 seconds with smooth crossfade between epochs, so the pattern never repeats on a sleeper's timescale. Three drifters at incommensurate orbital periods plus two independently-evolving FBM wisps mean no point in the field has a short loop.
- Breath: a 10-second global brightness cycle gives the scene a slow, ambient rhythm without obvious animation.

## Ember warm-only palette

- Ember uses an explicit four-stop warm ramp (dark coal, red ember, orange flame, cream tip) instead of an IQ cosine palette. IQ palettes wrap into greens and blues whenever a channel's cosine sweep crosses pi, which gave the heat field a neon-green look at high heat values. The shared `iqPalette` helper (used by Aurora and Solstice, where the cool/warm ranges stay within their cosine arcs) was hardened to clamp negative channel values at zero so additive blending never sees negative HDR.

## Why ACES filmic tone mapping

- ACES gives the warm modes (Ember, Solstice) richer highlight rolloff without crushing the dark modes (Penumbra). Linear tone mapping made Solstice look chalky and Penumbra look gray. Reinhard was too soft for the Aurora highlights.

## Aspect handling for ultrawide

- Every fullscreen-quad fragment shader uses a shared `aspectUv` helper that scales the longer screen axis past 1 so the shorter axis spans -1 to 1. The center of composition stays centered on 32:9 or 16:9 and the systems naturally extend horizontally rather than stretching.
- Lattice's spatial bounds scale with aspect, and the perspective camera is pulled back on extreme aspects so the wide point field fits on screen without empty bands.

## Lattice (research) details

- 360 nodes with k-nearest-neighbor edges (k = 4, radius = 1.6, max 900 edges). Edges are recomputed every frame using a 3D spatial hash to keep the cost roughly O(n) instead of O(n squared). Connection strength is encoded as a per-vertex `aAge` attribute that drives edge alpha, giving links a soft, breathing quality.
- 1400 cloud points drift on per-point oscillations around their original positions. The cloud reads as a latent space sample rather than a particle system.
- Colors: deep cyan/white with a sparse magenta accent. The intent is "frontier inference visualized as light," not data viz. There is no real data, no text, and no fake metrics in the visual.

## Performance posture

- One Canvas, one EffectComposer, one render loop. Per-frame work is GPU-dominated except in Lattice, which has CPU work for buffer updates and k-NN. The k-NN loop allocates a tiny scratch array on entry; everything else is in place.
- DPR capped at 2. Antialiasing disabled at the canvas level because bloom plus tone mapping is the dominant visual signal and MSAA would cost more than it gives here.
- Visibility API pauses the render loop while the tab is hidden by setting `frameloop` to `never` and restoring it on visibility.

## Persistence

- zustand `persist` middleware writes the selected mode and auto-cycle setting to localStorage under the key `luminance-state-v1`. Transition state is intentionally excluded so a reload never resumes mid-fade.

## What did not get built

- No service worker or PWA install path. The brief said no backend, no analytics, no runtime network calls; the bundle is fully static after first load, which is enough for the offline screensaver use case without adding a service worker's failure modes.
- No audio. The brief did not mention it.
- No external font. System monospace is used for all overlay text, which is intentional because it loads instantly and looks correct on every OS.

## Style

- No em dashes anywhere in source, README, DECISIONS, commit messages, or UI strings. Commas, periods, and parentheses are used instead.
