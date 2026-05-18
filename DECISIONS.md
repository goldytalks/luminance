# Decisions

Key choices made while building Luminance. Anything not listed here followed the brief directly.

## Stack pins

- Next.js 15, React 18.3, three 0.169, @react-three/fiber 8.17, @react-three/drei 9.117, @react-three/postprocessing 2.16, postprocessing 6.36, zustand 4.5. These versions are a known-good combination at build time. React 18 is preferred over React 19 because R3F v8 has the most stable surface for the rendering patterns used here and avoids any surprises around concurrent rendering during long sessions.

## Crossfade

- The crossfade is a true alpha lerp within a single WebGL context. ModeRenderer keeps both the previous and the current mode mounted for 1.5 seconds, drives their material opacity uniforms with a smoothstep ease, then unmounts the previous mode. This avoids the cost of a second canvas and is leak-safe because disposal still happens in each mode's cleanup effect.
- Postprocessing parameters (bloom intensity, threshold, smoothing, radius, plus tone-mapping exposure) are independently lerped between the two modes' configs by `Post.tsx` so the light gradient transitions structurally, not just by alpha.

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
