import { fullscreenVert, aspectUv, simplex3Glsl, palette } from "./common";

export const auroraVert = fullscreenVert;

// Domain-warped FBM driving stacked vertical curtains. Each curtain has its
// own phase and color tilt; layered additively for depth.
export const auroraFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uOpacity;

  ${aspectUv}
  ${simplex3Glsl}
  ${palette}

  float curtain(vec2 p, float seed, float t) {
    // Long horizontal wander.
    float wander = snoise(vec3(p.y * 0.6, t * 0.07, seed));
    float x = p.x + 0.45 * wander;

    // Curtain shape: bright vertical streak modulated by tall fbm.
    float band = exp(-x * x * 4.5);
    float tall = fbm3(vec3(p.x * 0.6, p.y * 0.35 - t * 0.08, seed * 1.7));
    float mask = smoothstep(0.1, 0.95, band * (0.55 + 0.75 * tall));

    // Flicker over time.
    float flick = 0.85 + 0.15 * snoise(vec3(p * 1.5, t * 0.4 + seed));
    return mask * flick;
  }

  void main() {
    vec2 p = aspectUv(vUv, uResolution);
    float t = uTime;

    vec3 col = vec3(0.0);

    // Three curtains at different horizontal offsets, each its own tint.
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float seed = fi * 7.31 + 1.0;
      vec2 q = vec2(p.x - (fi - 1.0) * 0.65 + 0.25 * sin(t * 0.08 + fi), p.y);

      float c = curtain(q, seed, t);

      vec3 tint = iqPalette(
        0.15 + 0.18 * fi + 0.05 * sin(t * 0.05),
        vec3(0.10, 0.25, 0.30),
        vec3(0.55, 0.55, 0.65),
        vec3(1.0, 1.0, 1.0),
        vec3(0.20, 0.40, 0.65)
      );

      // Vertical falloff makes the curtain feet brighter.
      float vfade = smoothstep(2.0, -1.2, p.y);
      col += tint * c * vfade * 1.4;
    }

    // Faint horizon glow.
    float horizon = exp(-pow(p.y + 1.0, 2.0) * 1.5);
    col += vec3(0.08, 0.20, 0.30) * horizon;

    // Subtle starless sky tint (cool deep blue) so empty areas read.
    col += vec3(0.01, 0.02, 0.04);

    gl_FragColor = vec4(col, uOpacity);
  }
`;
