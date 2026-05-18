import { fullscreenVert, aspectUv, hashGlsl, simplex3Glsl } from "./common";

export const emberVert = fullscreenVert;

// Convective heat field. Layers of warped FBM produce coal-like cells that
// brighten and cool, with fine particulate sparks lifting upward.
export const emberFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uOpacity;

  ${aspectUv}
  ${hashGlsl}
  ${simplex3Glsl}

  // Warm-only color ramp: dark coal, red ember, orange flame, cream tip.
  // Explicit stops avoid the rainbow wrap that IQ palettes produce when the
  // cosine sweep crosses pi for any channel.
  vec3 emberRamp(float t) {
    t = clamp(t, 0.0, 1.2);
    vec3 c0 = vec3(0.030, 0.005, 0.000);
    vec3 c1 = vec3(0.450, 0.060, 0.020);
    vec3 c2 = vec3(0.950, 0.420, 0.110);
    vec3 c3 = vec3(1.150, 0.880, 0.520);
    if (t < 0.4) return mix(c0, c1, t / 0.4);
    if (t < 0.75) return mix(c1, c2, (t - 0.4) / 0.35);
    return mix(c2, c3, clamp((t - 0.75) / 0.45, 0.0, 1.0));
  }

  // Domain-warped heat density. Higher values are hotter (brighter, more orange).
  float heat(vec2 p, float t) {
    vec2 q = p;
    // Upward advection so cells visibly rise.
    q.y -= t * 0.05;
    vec3 w = vec3(q * 1.3, t * 0.12);
    // First warp.
    vec3 n1 = vec3(fbm3(w + 4.7), fbm3(w + 8.3), fbm3(w + 12.1));
    vec3 ww = w + 0.55 * n1;
    // Second warp.
    vec3 n2 = vec3(fbm3(ww * 1.7 + 3.0), fbm3(ww * 1.7 + 6.0), fbm3(ww * 1.7 + 9.0));
    vec3 www = ww + 0.35 * n2;

    float h = fbm3(www * 1.9);
    // Vertical bias so coals collect lower.
    h += smoothstep(1.0, -1.0, p.y) * 0.25;
    return h;
  }

  // Rising spark layer. Hash-cell grid sampled at advecting coordinates.
  float sparks(vec2 p, float t) {
    vec2 q = p;
    q.y -= t * 0.35;
    q *= 22.0;
    vec2 ci = floor(q);
    vec2 cf = fract(q);
    float h = hash21(ci);
    float life = fract(t * 0.7 + h * 13.0);
    if (h > 0.985) {
      float fade = smoothstep(1.0, 0.0, life);
      float d = length(cf - vec2(0.5, 0.5 - life * 0.2));
      return smoothstep(0.06, 0.0, d) * fade;
    }
    return 0.0;
  }

  void main() {
    vec2 p = aspectUv(vUv, uResolution);

    float h = heat(p * 0.85, uTime);
    // Normalize: typical fbm range about -1..1.
    float t = clamp(h * 0.9 + 0.25, 0.0, 1.6);

    // Warm ember ramp.
    vec3 ember = emberRamp(t);
    // Hot core boost so embers at the very brightest end push above 1.0 and
    // catch bloom strongly.
    ember += vec3(0.6, 0.25, 0.05) * pow(max(t - 0.85, 0.0), 2.0);

    // Cool falloff at the top (smoke fading to dark).
    float topFade = smoothstep(1.6, -0.2, p.y);
    ember *= topFade;

    // Sparks layered additively.
    float sp = sparks(p, uTime);
    ember += vec3(1.0, 0.7, 0.4) * sp * 1.2;

    // Slight vignette to keep the rectangle anchored.
    float vig = smoothstep(2.4, 0.5, length(p * vec2(0.85, 1.0)));
    ember *= mix(0.45, 1.0, vig);

    gl_FragColor = vec4(ember, uOpacity);
  }
`;
