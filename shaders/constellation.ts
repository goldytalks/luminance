import { fullscreenVert, aspectUv, hashGlsl, simplex3Glsl } from "./common";

export const constellationVert = fullscreenVert;

// Constellation: a starry night sky designed to run for hours while sleeping.
// Layered composition, in order from far to near:
//   1. Deep blue gradient atmosphere with vertical falloff toward zenith
//   2. Three octaves of drifting nebula clouds (domain-warped FBM)
//   3. A tilted milky-way band with internal nebulosity and a denser star core
//   4. Four star tiers (dust, small, medium, bright) on independent hash grids
//      with their own thresholds, twinkle rates, and color temperatures
//   5. Bright stars with 4-pointed diffraction spikes and soft halos
//   6. Procedural constellation lines: faint segments connecting bright stars
//      within range, fading in/out on slow seed-driven epochs
//   7. Three northern-lights curtains weaving across the upper half
//   8. Episodic shooting stars (one every ~10 seconds, randomized path)
//   9. Vignette and subtle horizon glow
//
// The whole field rides a very slow breath (~12 second cycle) so the scene
// feels alive without animation that could wake a light sleeper.
export const constellationFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uOpacity;

  ${aspectUv}
  ${hashGlsl}
  ${simplex3Glsl}

  // ------------------------------------------------------------------
  // Star tiers
  // ------------------------------------------------------------------

  // Many tiny dust stars at a fine grid. No twinkle, just a textured field.
  float starDust(vec2 p) {
    vec2 sp = p * 65.0;
    vec2 si = floor(sp);
    vec2 sf = fract(sp);
    float h = hash21(si);
    if (h < 0.78) return 0.0;
    float d = length(sf - 0.5);
    float br = (h - 0.78) / 0.22 * 0.18;
    return smoothstep(0.06, 0.0, d) * br;
  }

  // Small stars, gentle twinkle, slight color variation.
  vec3 smallStars(vec2 p, float t) {
    vec2 sp = p * 32.0;
    vec2 si = floor(sp);
    vec2 sf = fract(sp);
    float h = hash21(si);
    if (h < 0.88) return vec3(0.0);
    float d = length(sf - 0.5);
    float br = (h - 0.88) / 0.12 * 0.45;
    float twinkle = 0.65 + 0.35 * sin(t * 1.4 + h * 53.0);
    vec3 col = mix(vec3(0.78, 0.86, 1.0), vec3(0.98, 0.94, 0.86), fract(h * 17.3));
    return col * smoothstep(0.05, 0.0, d) * br * twinkle;
  }

  // Medium stars: brighter, slower twinkle, a soft halo.
  vec3 mediumStars(vec2 p, float t) {
    vec2 sp = p * 14.0;
    vec2 si = floor(sp);
    vec2 sf = fract(sp);
    float h = hash21(si);
    if (h < 0.935) return vec3(0.0);
    float d = length(sf - 0.5);
    float core = smoothstep(0.07, 0.0, d) * 0.95;
    float halo = exp(-d * 14.0) * 0.18;
    float twinkle = 0.55 + 0.45 * sin(t * 0.85 + h * 31.0);
    vec3 col = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.92, 0.78), fract(h * 19.7));
    return col * (core + halo) * twinkle;
  }

  // Bright stars: 4-pointed diffraction spike + large halo. Rare.
  vec3 brightStars(vec2 p, float t) {
    vec2 sp = p * 4.5;
    vec2 si = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    float h = hash21(si);
    if (h < 0.982) return vec3(0.0);
    float r = length(sf);
    float core = smoothstep(0.04, 0.0, r) * 1.6;
    // Cross-shaped diffraction spikes.
    float sx = exp(-abs(sf.y) * 70.0) * max(1.0 - abs(sf.x) * 3.5, 0.0);
    float sy = exp(-abs(sf.x) * 70.0) * max(1.0 - abs(sf.y) * 3.5, 0.0);
    float spike = (sx + sy) * 0.42;
    float halo = exp(-r * 8.5) * 0.32;
    float twinkle = 0.7 + 0.3 * sin(t * 0.55 + h * 19.0);
    vec3 col = mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.92, 0.78), fract(h * 23.7));
    return col * (core + spike + halo) * twinkle;
  }

  // ------------------------------------------------------------------
  // Procedural constellation lines.
  // For each cell in a coarse grid, pick a "constellation seed". When two
  // adjacent bright-cell anchors fall within range, draw a faint segment.
  // Slow seed epoch (~90s) so constellations gradually reorganize.
  // ------------------------------------------------------------------
  vec2 cellAnchor(vec2 ci, float seed) {
    return ci + vec2(hash21(ci + seed * 11.0), hash21(ci + seed * 23.0));
  }
  float isAnchor(vec2 ci, float seed) {
    return step(0.82, hash21(ci + seed * 7.0));
  }
  // Distance from point p to segment a-b.
  float distToSeg(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    float l = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    return length(p - (a + ab * l));
  }
  float constellationLines(vec2 p, float t) {
    // Epoch crossfade between two seeds.
    float epoch = t * 0.011;
    float e0 = floor(epoch);
    float ef = fract(epoch);
    float blend = smoothstep(0.0, 1.0, ef);

    float total = 0.0;
    for (int k = 0; k < 2; k++) {
      float seed = e0 + float(k);
      float w = (k == 0) ? (1.0 - blend) : blend;
      // Grid in NDC-aspect space at coarse scale.
      vec2 gp = p * 1.6;
      vec2 ci = floor(gp);
      // Examine this cell and right/up neighbors for outgoing segments.
      for (int dx = 0; dx <= 1; dx++) {
        for (int dy = 0; dy <= 1; dy++) {
          if (dx == 0 && dy == 0) continue;
          vec2 ai = ci;
          vec2 bi = ci + vec2(float(dx), float(dy));
          if (isAnchor(ai, seed) < 0.5) continue;
          if (isAnchor(bi, seed) < 0.5) continue;
          vec2 a = cellAnchor(ai, seed);
          vec2 b = cellAnchor(bi, seed);
          float d = distToSeg(gp, a, b);
          total += smoothstep(0.010, 0.0, d) * 0.18 * w;
        }
      }
    }
    return total;
  }

  // ------------------------------------------------------------------
  // Nebula clouds (deep blue / violet).
  // ------------------------------------------------------------------
  float nebula(vec2 p, float t) {
    vec3 q = vec3(p * 0.42, t * 0.013);
    // Domain warp
    vec3 warp = vec3(fbm3(q + 3.7), fbm3(q + 7.3), fbm3(q + 11.1)) * 0.5;
    return fbm3(q + warp) * 0.5 + 0.5;
  }

  // ------------------------------------------------------------------
  // Milky way band: tilted Gaussian stripe with internal noise.
  // ------------------------------------------------------------------
  float milkyWay(vec2 p, float t) {
    float ang = 0.32;
    float ca = cos(ang), sa = sin(ang);
    vec2 rp = vec2(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
    float band = exp(-rp.y * rp.y * 1.6);
    float structure = fbm3(vec3(rp * 1.4, t * 0.02)) * 0.5 + 0.5;
    return band * structure;
  }

  // ------------------------------------------------------------------
  // Northern lights curtains, in the upper portion of the sky.
  // ------------------------------------------------------------------
  vec3 aurora(vec2 p, float t) {
    // Mask: fade in above y = -0.1, full strength near y = 0.7.
    float mask = smoothstep(-0.1, 0.7, p.y);
    if (mask <= 0.0) return vec3(0.0);

    vec3 acc = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float seed = fi * 5.31 + 1.0;
      float wander = snoise(vec3(p.y * 0.65, t * 0.045 + fi * 0.4, seed));
      float x = p.x + 0.55 * wander - (fi - 1.0) * 0.55;
      float band = exp(-x * x * 7.5);
      float tall = fbm3(vec3(p.x * 0.4, p.y * 0.45 - t * 0.06, seed));
      float c = band * (0.45 + 0.7 * tall);
      // Color per curtain: green-teal, cyan, slight magenta accent.
      vec3 tint = (i == 0) ? vec3(0.15, 0.85, 0.55)
                : (i == 1) ? vec3(0.20, 0.55, 0.95)
                : vec3(0.65, 0.30, 0.85);
      acc += tint * c * 0.32;
    }
    // Vertical falloff: curtain feet are brighter than tips.
    acc *= smoothstep(1.2, -0.4, p.y) * mask;
    return acc;
  }

  // ------------------------------------------------------------------
  // Shooting stars: one every ~9 seconds, random direction and start point.
  // ------------------------------------------------------------------
  float shootingStar(vec2 p, float t) {
    float epoch = t / 9.0;
    float e = floor(epoch);
    float ef = fract(epoch);
    if (ef > 0.35) return 0.0;
    float fade = 1.0 - ef / 0.35;
    float h1 = hash21(vec2(e, 1.7));
    float h2 = hash21(vec2(e, 3.3));
    float h3 = hash21(vec2(e, 5.1));
    vec2 start = vec2(h1 * 4.4 - 2.2, 0.4 + h2 * 0.8); // start in upper sky
    float ang = mix(-2.6, -0.6, h3); // angle downward and to either side
    vec2 dir = vec2(cos(ang), sin(ang));
    float tn = ef / 0.35;
    vec2 head = start + dir * tn * 1.8;
    vec2 tail = head - dir * 0.18;
    vec2 ab = head - tail;
    float u = clamp(dot(p - tail, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float d = length((p - tail) - ab * u);
    return smoothstep(0.011, 0.0, d) * fade * (u * 0.95 + 0.05);
  }

  // ------------------------------------------------------------------
  // Compose.
  // ------------------------------------------------------------------
  void main() {
    vec2 p = aspectUv(vUv, uResolution);
    float t = uTime;

    // Very slow breath (12-second cycle, small amplitude).
    float breath = 0.92 + 0.08 * sin(t * 0.523);

    // Deep-blue atmosphere: slightly lighter near horizon (bottom), darker at
    // zenith (top). A faint horizon glow nudges the lower-third toward purple.
    float vertical = smoothstep(-1.5, 1.0, p.y);
    vec3 sky = mix(vec3(0.030, 0.045, 0.110), vec3(0.012, 0.018, 0.045), vertical);
    sky += vec3(0.045, 0.020, 0.060) * smoothstep(0.4, -1.2, p.y) * 0.45;

    // Nebula clouds, tinted toward violet/indigo.
    float neb = nebula(p, t);
    neb = pow(neb, 1.8) * 0.85;
    vec3 nebColor = mix(vec3(0.06, 0.10, 0.30), vec3(0.18, 0.10, 0.42), nebula(p + 7.7, t * 0.7));
    sky += nebColor * neb * 0.55;

    // Milky way: a band of bluish nebulosity with brighter star density.
    float mw = milkyWay(p, t);
    sky += vec3(0.30, 0.45, 0.75) * pow(mw, 2.2) * 0.45;

    // Star tiers (added on top of sky).
    float dust = starDust(p) * (0.6 + 0.4 * mw); // dust slightly denser in MW
    vec3 sm = smallStars(p, t);
    vec3 md = mediumStars(p, t);
    vec3 br = brightStars(p, t);

    vec3 col = sky;
    col += vec3(0.70, 0.82, 1.0) * dust * 0.5;
    col += sm * 0.85;
    col += md * 1.0;
    col += br * 1.2;

    // Constellation line tracery: cool white, very faint.
    float lines = constellationLines(p, t);
    col += vec3(0.55, 0.70, 0.95) * lines;

    // Northern lights.
    col += aurora(p, t);

    // Shooting star (additive, near-white with a slight cyan tail).
    float ss = shootingStar(p, t);
    col += vec3(0.90, 0.95, 1.0) * ss * 1.2;

    // Breath modulation.
    col *= breath;

    // Vignette so the edges fall to deep black on a wall display.
    float vig = smoothstep(2.4, 0.5, length(p * vec2(0.9, 1.0)));
    col *= mix(0.30, 1.0, vig);

    gl_FragColor = vec4(col, uOpacity);
  }
`;
