import { fullscreenVert, aspectUv, hashGlsl, simplex3Glsl } from "./common";

export const constellationVert = fullscreenVert;

// Constellation, "Stellar Persistence" build.
// A museum-grade generative night sky designed to hold a viewer for hours
// while they sleep. Each pixel samples ~15 layered systems running on four
// time scales: instantaneous (chromatic twinkle, shooting-star bursts),
// breath (~12s), drift (~minutes, aurora fade cycles), and epoch (constellation
// reorganization every 90s, full-sky rotation every 24 minutes, hue cycle
// every ~6 minutes). Nothing on screen repeats on a sleeper's timescale.
//
// Layers, far to near:
//   1.  Slow whole-field rotation (24-minute cycle, simulating Earth's spin)
//   2.  Vertical atmosphere gradient + horizon warmth + zodiacal light cone
//   3.  Subtle hue rotation that drifts the deep blue through indigo/cyan
//   4.  Far-back nebulosity (one octave)
//   5.  Main domain-warped nebulae (two-octave warp)
//   6.  Tilted milky-way band with internal noise and dark dust lanes
//   7.  Three distant spiral galaxies with procedural arm structure
//   8.  Star tiers: dust, small, medium, bright (4-spike + chromatic twinkle),
//       supergiant (6-spike, color-classified)
//   9.  Three open star clusters with their own nebulosity halos
//   10. Procedural constellation graph: anchor stars highlighted, lines
//       glow, two seeded epochs crossfading every ~90 seconds
//   11. Long-period comet with separate ion and dust tails
//   12. Six aurora curtains (green/teal/violet/magenta/blue/cyan-green) with
//       vertical streamer detail and independent fade-in/fade-out cycles
//   13. Airglow band ~25% above horizon
//   14. Five rolling shooting-star slots + occasional meteor-shower burst
//       radiating from a procedural radiant
//   15. Horizon haze + vignette + breath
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
  // Global helpers
  // ------------------------------------------------------------------

  // 2D rotation by angle radians.
  vec2 rot2(vec2 v, float a) {
    float c = cos(a), s = sin(a);
    return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
  }

  // Hue rotation (YIQ method). Cheap and good enough for subtle drift.
  vec3 rotateHue(vec3 c, float angle) {
    const mat3 toYIQ = mat3(0.299, 0.596, 0.211,
                            0.587, -0.275, -0.523,
                            0.114, -0.321, 0.311);
    const mat3 toRGB = mat3(1.0, 1.0, 1.0,
                            0.956, -0.272, -1.106,
                            0.621, -0.647, 1.703);
    vec3 yiq = toYIQ * c;
    float hue = atan(yiq.z, yiq.y) + angle;
    float chroma = length(yiq.yz);
    yiq.y = chroma * cos(hue);
    yiq.z = chroma * sin(hue);
    return toRGB * yiq;
  }

  // Single-warp two-snoise nebula sample, scaled and seeded.
  float nebSample(vec2 p, float t, float scale, float seed) {
    vec3 q = vec3(p * scale + vec2(seed * 7.0, seed * 3.7), t * 0.013 + seed);
    vec2 warp = vec2(snoise(q + 3.7), snoise(q + 7.3)) * 0.55;
    return snoise(q + vec3(warp, 0.0)) * 0.5 + 0.5;
  }

  // ------------------------------------------------------------------
  // Star tiers
  // ------------------------------------------------------------------

  float starDust(vec2 p) {
    vec2 sp = p * 80.0;
    vec2 si = floor(sp);
    vec2 sf = fract(sp);
    float h = hash21(si);
    if (h < 0.78) return 0.0;
    float d = length(sf - 0.5);
    return smoothstep(0.05, 0.0, d) * (h - 0.78) * 0.55;
  }

  vec3 starsSmall(vec2 p, float t) {
    vec2 sp = p * 36.0;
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

  vec3 starsMedium(vec2 p, float t) {
    vec2 sp = p * 16.0;
    vec2 si = floor(sp);
    vec2 sf = fract(sp);
    float h = hash21(si);
    if (h < 0.935) return vec3(0.0);
    float d = length(sf - 0.5);
    float core = smoothstep(0.07, 0.0, d) * 0.95;
    float halo = exp(-d * 14.0) * 0.20;
    float twinkle = 0.55 + 0.45 * sin(t * 0.85 + h * 31.0);
    vec3 col = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.92, 0.78), fract(h * 19.7));
    return col * (core + halo) * twinkle;
  }

  // Bright stars: 4-pointed diffraction spike + halo + chromatic twinkle.
  vec3 starsBright(vec2 p, float t) {
    vec2 sp = p * 5.0;
    vec2 si = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    float h = hash21(si);
    if (h < 0.982) return vec3(0.0);
    float r = length(sf);
    float core = smoothstep(0.04, 0.0, r) * 1.7;
    float sx = exp(-abs(sf.y) * 80.0) * max(1.0 - abs(sf.x) * 3.5, 0.0);
    float sy = exp(-abs(sf.x) * 80.0) * max(1.0 - abs(sf.y) * 3.5, 0.0);
    float spike = (sx + sy) * 0.42;
    float halo = exp(-r * 8.5) * 0.35;
    vec3 chTwink = vec3(
      0.7 + 0.3 * sin(t * 0.55 + h * 19.0 + 0.0),
      0.7 + 0.3 * sin(t * 0.55 + h * 19.0 + 1.7),
      0.7 + 0.3 * sin(t * 0.55 + h * 19.0 + 3.4)
    );
    vec3 col = mix(vec3(0.70, 0.82, 1.0), vec3(1.0, 0.92, 0.78), fract(h * 23.7));
    return col * (core + spike + halo) * chTwink;
  }

  // Supergiants: rare, 6-pointed diffraction spike, color-classified
  // (red giant / blue supergiant / white). Tuned to be small and rare so
  // they read as the brightest landmark stars, not as suns.
  vec3 starsSuper(vec2 p, float t) {
    vec2 sp = p * 4.2;
    vec2 si = floor(sp);
    vec2 sf = fract(sp) - 0.5;
    float h = hash21(si);
    if (h < 0.965) return vec3(0.0);
    float r = length(sf);
    if (r > 0.45) return vec3(0.0);
    float core = smoothstep(0.025, 0.0, r) * 1.4;
    float spike = 0.0;
    for (int k = 0; k < 3; k++) {
      float a = 3.14159 * float(k) / 3.0;
      vec2 sfR = rot2(sf, a);
      float bar = exp(-abs(sfR.y) * 95.0) * max(1.0 - abs(sfR.x) * 3.5, 0.0);
      spike = max(spike, bar);
    }
    spike *= 0.40;
    float halo = exp(-r * 9.0) * 0.30;
    float chr = fract(h * 29.7);
    vec3 col;
    if (chr < 0.30) col = vec3(1.0, 0.55, 0.32);       // red giant
    else if (chr < 0.65) col = vec3(0.62, 0.78, 1.0);  // blue supergiant
    else col = vec3(1.0, 0.97, 0.88);                  // white
    float twinkle = 0.7 + 0.3 * sin(t * 0.4 + h * 13.0);
    return col * (core + spike + halo) * twinkle * 0.95;
  }

  // ------------------------------------------------------------------
  // Milky way band with internal noise and dust lanes.
  // ------------------------------------------------------------------
  vec3 milkyWayBand(vec2 p, float t) {
    float ang = 0.32;
    float ca = cos(ang), sa = sin(ang);
    vec2 rp = vec2(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
    // Tightly concentrated arc.
    float band = exp(-rp.y * rp.y * 11.0);
    // Structure noise is anisotropic too: long-wavelength along the band so
    // bright cores form elongated bright patches like real galactic cores.
    float structure = snoise(vec3(rp.x * 1.4, rp.y * 4.0, t * 0.02)) * 0.5 + 0.5;
    // Dust lanes stretched along the band so they read as streaks, not spots.
    float lanes = snoise(vec3(rp.x * 4.0, rp.y * 14.0, t * 0.011 + 17.0)) * 0.5 + 0.5;
    lanes = smoothstep(0.55, 0.85, lanes);
    vec3 col = vec3(0.34, 0.50, 0.84);
    return col * band * structure * (1.0 - lanes * 0.35);
  }

  // ------------------------------------------------------------------
  // Distant spiral galaxy patch with arm structure.
  // ------------------------------------------------------------------
  vec3 distantGalaxy(vec2 p, vec2 center, float seed, float t) {
    vec2 rel = p - center;
    float r = length(rel);
    if (r > 0.32) return vec3(0.0);
    float angle = atan(rel.y, rel.x);
    float arms = 2.5;
    float pitch = 1.4;
    float spiral = sin(angle * arms + r * pitch * 6.2831 + seed * 6.2831);
    spiral = 0.5 + 0.5 * spiral;
    spiral = pow(spiral, 3.0);
    float core = exp(-r * 18.0) * 1.1;
    float disc = exp(-r * 5.0) * 0.34 * spiral;
    float jitter = snoise(vec3(rel * 9.0, t * 0.05 + seed)) * 0.5 + 0.5;
    vec3 col = mix(vec3(0.60, 0.72, 0.95), vec3(0.95, 0.85, 0.70), spiral * 0.35);
    return col * (core + disc * 0.78) * jitter * 0.85;
  }

  // ------------------------------------------------------------------
  // Open star cluster: nebulosity + tight star group.
  // ------------------------------------------------------------------
  vec3 starCluster(vec2 p, vec2 center, float seed, float t) {
    vec2 rel = p - center;
    float r = length(rel);
    if (r > 0.20) return vec3(0.0);
    float n = snoise(vec3(rel * 14.0, t * 0.03 + seed)) * 0.5 + 0.5;
    vec3 neb = vec3(0.45, 0.58, 0.92) * exp(-r * 11.0) * n * 0.5;
    // Cluster stars: hash grid inside the cluster radius.
    vec2 cp = (rel + 0.20) * 24.0;
    vec2 ci = floor(cp);
    vec2 cf = fract(cp) - 0.5;
    float h = hash21(ci + seed * 11.0);
    vec3 clusterStars = vec3(0.0);
    if (h > 0.86) {
      float cr = length(cf);
      float br = (h - 0.86) * 4.5;
      vec3 col = mix(vec3(0.86, 0.94, 1.0), vec3(0.98, 0.95, 0.85), fract(h * 9.7));
      clusterStars = col * smoothstep(0.07, 0.0, cr) * br * exp(-r * 6.5);
    }
    return neb + clusterStars;
  }

  // ------------------------------------------------------------------
  // Constellation graph: anchor cells with hash threshold; segments to
  // neighboring anchor cells; two epoch seeds crossfading every ~90s; anchor
  // stars highlighted; lines pulse on a slow rhythm.
  // ------------------------------------------------------------------
  float constellationLines(vec2 p, float t, out vec3 anchorCol) {
    anchorCol = vec3(0.0);
    float epoch = t * 0.011;
    float e0 = floor(epoch);
    float ef = fract(epoch);
    float blend = smoothstep(0.0, 1.0, ef);
    float total = 0.0;
    for (int k = 0; k < 2; k++) {
      float seed = e0 + float(k);
      float w = (k == 0) ? (1.0 - blend) : blend;
      vec2 gp = p * 1.6;
      vec2 ci = floor(gp);
      for (int dx = 0; dx <= 1; dx++) {
        for (int dy = 0; dy <= 1; dy++) {
          if (dx == 0 && dy == 0) continue;
          vec2 ai = ci;
          vec2 bi = ci + vec2(float(dx), float(dy));
          if (step(0.82, hash21(ai + seed * 7.0)) < 0.5) continue;
          if (step(0.82, hash21(bi + seed * 7.0)) < 0.5) continue;
          vec2 a = ai + vec2(hash21(ai + seed * 11.0), hash21(ai + seed * 23.0));
          vec2 b = bi + vec2(hash21(bi + seed * 11.0), hash21(bi + seed * 23.0));
          vec2 ab = b - a;
          float l = clamp(dot(gp - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
          float d = length(gp - (a + ab * l));
          float pulse = 0.80 + 0.20 * sin(t * 0.3 + dot(ai, vec2(1.7, 2.3)));
          total += smoothstep(0.010, 0.0, d) * 0.24 * w * pulse;
          // Soft anchor halos at a and b.
          float ad = min(length(gp - a), length(gp - b));
          anchorCol += vec3(0.62, 0.78, 1.0) * smoothstep(0.05, 0.0, ad) * 0.35 * w * pulse;
        }
      }
    }
    return total;
  }

  // ------------------------------------------------------------------
  // Comet: anti-sun dust tail (curve-free, bright) + ion tail (slightly
  // offset, cyan) + glowing coma.
  // ------------------------------------------------------------------
  vec3 comet(vec2 p, float t) {
    float ct = t * 0.012;
    vec2 head = vec2(sin(ct) * 1.6, cos(ct * 0.7) * 0.65 + 0.10);
    vec2 sun = vec2(-3.5, -2.5);
    vec2 away = normalize(head - sun);
    vec2 dustTip = head + away * 0.45;
    vec2 abD = dustTip - head;
    float lD = clamp(dot(p - head, abD) / max(dot(abD, abD), 1e-6), 0.0, 1.0);
    float dD = length(p - (head + abD * lD));
    float dust = smoothstep(0.032 - lD * 0.022, 0.0, dD) * (1.0 - lD) * 0.6;
    vec2 ionDir = normalize(away + vec2(-0.15, 0.05));
    vec2 ionTip = head + ionDir * 0.60;
    vec2 abI = ionTip - head;
    float lI = clamp(dot(p - head, abI) / max(dot(abI, abI), 1e-6), 0.0, 1.0);
    float dI = length(p - (head + abI * lI));
    float ion = smoothstep(0.016 - lI * 0.010, 0.0, dI) * (1.0 - lI) * 0.55;
    float r = length(p - head);
    float coma = exp(-r * 28.0) * 0.85;
    return vec3(1.0, 0.95, 0.85) * (coma + dust * 0.85) + vec3(0.30, 0.85, 1.0) * ion * 0.6;
  }

  // ------------------------------------------------------------------
  // Aurora: six curtain layers in the upper sky.
  // Each curtain has a unique color, slow per-curtain fade cycle, vertical
  // streamer detail, and its own horizontal wander.
  // ------------------------------------------------------------------
  vec3 auroraTint(int i) {
    if (i == 0) return vec3(0.10, 0.95, 0.55);
    if (i == 1) return vec3(0.22, 0.78, 1.00);
    if (i == 2) return vec3(0.55, 0.35, 0.95);
    if (i == 3) return vec3(0.92, 0.30, 0.55);
    if (i == 4) return vec3(0.30, 0.55, 1.00);
    return vec3(0.28, 0.95, 0.72);
  }

  vec3 aurora(vec2 p, float t) {
    float mask = smoothstep(-0.15, 0.7, p.y);
    if (mask <= 0.0) return vec3(0.0);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float seed = fi * 5.31 + 1.0;
      float fade = 0.35 + 0.65 * (0.5 + 0.5 * sin(t * 0.07 + fi * 1.3));
      float wander = snoise(vec3(p.y * 0.65, t * 0.045 + fi * 0.4, seed));
      float x = p.x + 0.7 * wander - (fi - 2.5) * 0.42;
      float band = exp(-x * x * 7.0);
      float tall = snoise(vec3(p.x * 0.4, p.y * 0.45 - t * 0.06, seed)) * 0.5 + 0.5;
      float c = band * (0.4 + 0.7 * tall);
      // Vertical streamers within each band.
      float streamer = sin(x * 32.0 + tall * 6.0 + fi) * 0.5 + 0.5;
      streamer = smoothstep(0.7, 1.0, streamer);
      c += streamer * band * 0.32;
      acc += auroraTint(i) * c * 0.20 * fade;
    }
    acc *= smoothstep(1.2, -0.4, p.y) * mask;
    return acc;
  }

  // ------------------------------------------------------------------
  // Shooting stars: five rolling slots so several can be in flight at once,
  // plus an occasional meteor-shower burst radiating from a procedural radiant.
  // ------------------------------------------------------------------
  float shootingStars(vec2 p, float t) {
    float acc = 0.0;
    for (int slot = 0; slot < 5; slot++) {
      float fs = float(slot);
      float period = 9.0 + fs * 1.3;
      float epoch = (t + fs * 2.3) / period;
      float e = floor(epoch);
      float ef = fract(epoch);
      if (ef > 0.35) continue;
      float fade = 1.0 - ef / 0.35;
      float h1 = hash21(vec2(e, 1.7 + fs * 11.0));
      float h2 = hash21(vec2(e, 3.3 + fs * 11.0));
      float h3 = hash21(vec2(e, 5.1 + fs * 11.0));
      vec2 start = vec2(h1 * 4.4 - 2.2, 0.4 + h2 * 0.8);
      float ang = mix(-2.6, -0.6, h3);
      vec2 dir = vec2(cos(ang), sin(ang));
      float tn = ef / 0.35;
      vec2 head = start + dir * tn * 1.8;
      vec2 tail = head - dir * 0.18;
      vec2 ab = head - tail;
      float u = clamp(dot(p - tail, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
      float d = length((p - tail) - ab * u);
      acc += smoothstep(0.011, 0.0, d) * fade * (u * 0.95 + 0.05);
    }
    // Meteor shower: 4 meteors from one radiant every ~90 seconds.
    float showerEpoch = t / 90.0;
    float se = floor(showerEpoch);
    float sef = fract(showerEpoch);
    if (sef < 0.18) {
      float sFade = 1.0 - sef / 0.18;
      vec2 radiant = vec2(hash21(vec2(se, 7.0)) * 3.0 - 1.5,
                          0.5 + hash21(vec2(se, 11.0)) * 0.4);
      for (int m = 0; m < 4; m++) {
        float mf = float(m);
        float ma = hash21(vec2(se, 13.0 + mf)) * 6.2831;
        vec2 dir2 = vec2(cos(ma), sin(ma));
        float tn2 = sef / 0.18;
        vec2 head2 = radiant + dir2 * tn2 * 1.4;
        vec2 tail2 = head2 - dir2 * 0.14;
        vec2 ab2 = head2 - tail2;
        float u2 = clamp(dot(p - tail2, ab2) / max(dot(ab2, ab2), 1e-6), 0.0, 1.0);
        float d2 = length((p - tail2) - ab2 * u2);
        acc += smoothstep(0.010, 0.0, d2) * sFade * (u2 * 0.9 + 0.1);
      }
    }
    return acc;
  }

  // ------------------------------------------------------------------
  // Compose everything.
  // ------------------------------------------------------------------
  void main() {
    vec2 raw = aspectUv(vUv, uResolution);
    float t = uTime;

    // Slow whole-sky rotation. One revolution every 24 minutes.
    vec2 p = rot2(raw, t * 0.00436);

    // 12-second breath cycle (small amplitude).
    float breath = 0.92 + 0.08 * sin(t * 0.523);

    // Near-black atmosphere with a faint vertical gradient. The base must
    // stay this dark so stars and the milky way read clearly.
    float vertical = smoothstep(-1.5, 1.0, raw.y);
    vec3 skyDeep = mix(vec3(0.010, 0.014, 0.034), vec3(0.004, 0.006, 0.018), vertical);
    // Very slow hue drift across ~6 minutes.
    float hueAngle = sin(t * 0.0175) * 0.22;
    skyDeep = rotateHue(skyDeep, hueAngle);
    // Horizon warmth (subtle).
    skyDeep += vec3(0.030, 0.012, 0.038) * smoothstep(0.4, -1.2, raw.y) * 0.55;
    // Zodiacal light cone from lower-left.
    vec2 zl = vec2(raw.x + 0.8, raw.y + 0.8);
    float zlCone = exp(-pow(zl.x - zl.y * 0.6, 2.0) * 1.5) * smoothstep(-0.4, 0.6, zl.y);
    skyDeep += vec3(0.02, 0.025, 0.04) * zlCone * 0.45;

    // Very-dim background nebulosity at high frequency. Stays as texture, not
    // dominant cover.
    float farN = nebSample(p, t, 1.40, 1.7);
    skyDeep += vec3(0.04, 0.05, 0.12) * pow(farN, 3.0) * 0.14;

    // Sparse high-frequency nebula filaments. Sharp threshold so only the
    // densest cores show, kept faint enough that they read as breath in the
    // sky rather than clouds.
    float mainN = nebSample(p, t, 1.80, 0.0);
    mainN = smoothstep(0.68, 0.96, mainN) * 0.85;
    vec3 nebColorA = mix(vec3(0.08, 0.10, 0.32), vec3(0.22, 0.10, 0.46),
                         nebSample(p + 7.7, t * 0.7, 1.10, 3.3));
    vec3 col = skyDeep + nebColorA * mainN * 0.22;

    // Milky way: discrete bright arc with internal structure.
    col += milkyWayBand(p, t) * 1.0;

    // Distant galaxies (anchored to the camera, not rotated, so they read
    // as fixed objects in the lens).
    col += distantGalaxy(raw, vec2(-1.20, 0.45), 0.30, t);
    col += distantGalaxy(raw, vec2( 1.50, -0.25), 0.70, t);
    col += distantGalaxy(raw, vec2( 0.30, -0.85), 1.40, t);

    // Star tiers. Slightly hotter mix than before so stars carry the scene
    // and the nebula is supporting depth, not the protagonist.
    float dust = starDust(p);
    col += vec3(0.70, 0.82, 1.0) * dust * 0.70;
    col += starsSmall(p, t) * 1.05;
    col += starsMedium(p, t) * 1.15;
    col += starsBright(p, t) * 1.30;
    col += starsSuper(p, t) * 1.0;

    // Open star clusters.
    col += starCluster(p, vec2(-0.85,  0.60), 0.10, t);
    col += starCluster(p, vec2( 1.10,  0.15), 0.50, t);
    col += starCluster(p, vec2(-0.10, -0.40), 1.10, t);

    // Constellation tracery.
    vec3 anchorCol;
    float lines = constellationLines(p, t, anchorCol);
    col += vec3(0.55, 0.70, 0.95) * lines + anchorCol;

    // Comet (rotated coords so it travels relative to the sky).
    col += comet(p, t) * 0.65;

    // Aurora and airglow live in the camera frame, not the rotating sky.
    col += aurora(raw, t);
    float airglow = exp(-pow(raw.y + 0.55, 2.0) * 60.0) * 0.5;
    col += vec3(0.10, 0.35, 0.20) * airglow * 0.45;

    // Shooting stars / meteor shower (camera frame).
    float ss = shootingStars(raw, t);
    col += vec3(0.92, 0.96, 1.0) * ss * 1.3;

    // Horizon haze (subtle desaturation and warmth near the bottom).
    float hazeMix = smoothstep(0.2, -1.4, raw.y);
    col = mix(col, mix(col, vec3(0.10, 0.08, 0.14), 0.35) + vec3(0.02, 0.01, 0.0), hazeMix * 0.4);

    // Breath.
    col *= breath;

    // Vignette.
    float vig = smoothstep(2.4, 0.5, length(raw * vec2(0.9, 1.0)));
    col *= mix(0.30, 1.0, vig);

    gl_FragColor = vec4(col, uOpacity);
  }
`;
