import { fullscreenVert, aspectUv, simplex3Glsl, palette } from "./common";

export const solsticeVert = fullscreenVert;

// Maximum-light mode. Two drifting soft suns, a caustic-like base field, and
// gentle internal structure so the bloom-amplified output never reads as flat.
export const solsticeFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uOpacity;

  ${aspectUv}
  ${simplex3Glsl}
  ${palette}

  // Caustic-style field made of layered abs-fbm gradients.
  float caustic(vec2 p, float t) {
    vec2 q = p;
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 4; i++) {
      vec3 w = vec3(q * 1.2, t * 0.12 + float(i) * 1.7);
      float n = snoise(w);
      v += a * (1.0 - abs(n));
      q = q * 1.7 + vec2(0.31, 0.17);
      a *= 0.6;
    }
    return v;
  }

  void main() {
    vec2 p = aspectUv(vUv, uResolution);
    float t = uTime;

    // Two drifting suns.
    vec2 s1 = vec2(sin(t * 0.06) * 0.7, cos(t * 0.05) * 0.25);
    vec2 s2 = vec2(cos(t * 0.04 + 1.5) * 0.9, sin(t * 0.07 + 0.6) * 0.35 + 0.1);

    float d1 = length(p - s1);
    float d2 = length(p - s2);

    float sun1 = exp(-d1 * d1 * 1.2);
    float sun2 = exp(-d2 * d2 * 1.5);
    float halo1 = exp(-d1 * 0.8) * 0.55;
    float halo2 = exp(-d2 * 0.9) * 0.45;

    // Caustic shimmer scaled down so it never overwhelms.
    float caus = caustic(p * 0.85, t) * 0.32;

    // Base color: warm cream to peach with a hint of rose on the cooler side.
    vec3 warm = iqPalette(
      0.05 + 0.05 * sin(t * 0.05),
      vec3(0.95, 0.88, 0.78),
      vec3(0.30, 0.30, 0.30),
      vec3(1.0, 1.0, 1.0),
      vec3(0.00, 0.10, 0.20)
    );

    vec3 col = warm * (0.55 + caus + sun1 * 1.4 + sun2 * 1.1 + halo1 + halo2);

    // Gentle internal grain so the bloom output keeps depth.
    float grain = snoise(vec3(p * 6.0, t * 0.15)) * 0.04;
    col += grain;

    // Hold the bloom away from a perfectly flat plateau by reserving a soft
    // edge falloff.
    float edge = smoothstep(2.3, 0.4, length(p * vec2(0.85, 1.0)));
    col *= mix(0.55, 1.0, edge);

    gl_FragColor = vec4(col, uOpacity);
  }
`;
