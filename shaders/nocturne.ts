import { fullscreenVert, aspectUv, hashGlsl, simplex3Glsl } from "./common";

export const nocturneVert = fullscreenVert;

// Nocturne is the sleep-friendly low-light mode. The whole field is mostly
// pitch black. A slowly evolving sparse star field shifts constellation every
// few minutes, three independent drifters trace long orbital arcs, two deep
// nebula wisps fade in and out on their own clocks, and the whole scene rides
// a 10-second breath cycle. The palette is locked to amber/ruby so the light
// is friendlier to circadian rhythm than blue/white screensavers.
export const nocturneFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uOpacity;

  ${aspectUv}
  ${hashGlsl}
  ${simplex3Glsl}

  // Star field that evolves: every ~3 minutes the hash space shifts, fading
  // between adjacent epochs so constellations gradually rearrange instead of
  // cutting. This makes the field genuinely non-repeating on the timescales
  // someone would have it running.
  float starField(vec2 p, float t) {
    float epoch = t * 0.0055; // ~180s cycles
    float e0 = floor(epoch);
    float ef = fract(epoch);
    float blend = smoothstep(0.0, 1.0, ef);

    float field = 0.0;
    for (int k = 0; k < 2; k++) {
      float seed = e0 + float(k);
      vec2 sp = p * 7.5 + vec2(seed * 37.71, seed * 19.13);
      vec2 si = floor(sp);
      vec2 sf = fract(sp);
      float h = hash21(si);
      if (h > 0.972) {
        float d = length(sf - 0.5);
        float br = 0.3 + 0.7 * fract(h * 53.3);
        float twinkle = 0.55 + 0.45 * sin(t * 0.28 + h * 71.0);
        float pt = smoothstep(0.07, 0.0, d) * br * twinkle;
        field += pt * (k == 0 ? (1.0 - blend) : blend);
      }
    }
    return field;
  }

  // A single drifter: a soft warm point traversing a slow Lissajous arc.
  // Different seeds give different orbital periods and amplitudes.
  float drifter(vec2 p, float t, float seed) {
    float a = t * (0.0065 + seed * 0.0042) + seed * 6.2831;
    float b = t * (0.0091 - seed * 0.0031) + seed * 3.1415;
    vec2 cp = vec2(sin(a) * (1.25 + seed * 0.35), cos(b) * (0.55 + seed * 0.25));
    float d = length(p - cp);
    return exp(-d * 36.0) * 0.55;
  }

  // Deep, very low-opacity nebula wisp. Multi-octave noise sampled in 3D so
  // the pattern slowly evolves even when the orbit is stationary.
  float wisp(vec2 p, float t, float seed) {
    vec3 q = vec3(p * 0.32 + vec2(seed * 7.0), t * 0.022 + seed);
    float n = fbm3(q);
    return smoothstep(0.55, 1.0, n * 0.5 + 0.5) * 0.11;
  }

  void main() {
    vec2 p = aspectUv(vUv, uResolution);
    float t = uTime;

    // 10-second breath cycle, gentle 15% amplitude. Slow enough to feel like
    // ambient atmosphere rather than animation.
    float breath = 0.85 + 0.15 * sin(t * 0.6283);

    float stars = starField(p, t);
    float c1 = drifter(p, t, 0.13);
    float c2 = drifter(p, t, 0.41);
    float c3 = drifter(p, t, 0.79);
    float w1 = wisp(p, t, 0.0);
    float w2 = wisp(p, t * 0.7, 1.5);

    // Circadian-friendly amber/ruby palette: nothing blue, nothing harsh.
    vec3 starCol = vec3(0.85, 0.45, 0.18) * stars * 0.55;
    vec3 cometCol = vec3(0.95, 0.42, 0.16) * (c1 + c2 + c3) * 0.42;
    vec3 wispCol = vec3(0.10, 0.020, 0.025) * (w1 + w2);

    vec3 col = (starCol + cometCol + wispCol) * breath;

    // Strong vignette so periphery is genuinely black on a wall display in a
    // dark room (no residual gray haze near the edges).
    float vig = smoothstep(2.0, 0.5, length(p));
    col *= mix(0.10, 1.0, vig);

    gl_FragColor = vec4(col, uOpacity);
  }
`;
