import { fullscreenVert, aspectUv, hashGlsl, simplex3Glsl } from "./common";

export const penumbraVert = fullscreenVert;

// A single drifting volumetric light source rendered with a few raymarched
// steps through a low-density fog. Sparse star glints layered with a tiny
// hash-based field. Composition stays centered on extreme aspects via
// aspectUv.
export const penumbraFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform float uOpacity;

  ${aspectUv}
  ${hashGlsl}
  ${simplex3Glsl}

  // Volumetric light: sample fog density and accumulate brightness.
  float lightVolume(vec3 ro, vec3 rd, vec3 lp, float lr, float t) {
    float acc = 0.0;
    const int STEPS = 28;
    for (int i = 0; i < STEPS; i++) {
      float fi = float(i) + hash21(gl_FragCoord.xy + float(i)) * 1.0;
      vec3 p = ro + rd * (0.05 + fi * 0.04);
      // Soft falloff around the light position.
      float d = length(p - lp);
      float core = exp(-d * d * (1.8 / (lr * lr)));
      // Low-frequency fog modulating density.
      float fog = 0.5 + 0.5 * snoise(p * 0.35 + vec3(0.0, t * 0.02, t * 0.015));
      acc += core * (0.45 + 0.55 * fog) * 0.05;
    }
    return acc;
  }

  void main() {
    vec2 p = aspectUv(vUv, uResolution);

    // Light drift along a slow Lissajous-ish path.
    float t = uTime * 0.05;
    vec3 lp = vec3(
      sin(t * 0.7) * 0.6,
      cos(t * 0.5) * 0.35,
      0.6 + 0.2 * sin(t * 0.3)
    );
    float lr = 0.45 + 0.05 * sin(uTime * 0.2);

    // Camera looking down -Z, with a tiny sway.
    vec3 ro = vec3(0.0, 0.0, -1.2);
    vec3 rd = normalize(vec3(p, 1.0));

    float vol = lightVolume(ro, rd, lp, lr, uTime);

    // Direct radial halo around the projected light center for crispness.
    vec2 lp2 = lp.xy / (1.0 + lp.z * 0.6);
    float halo = exp(-length(p - lp2) * 2.2) * 0.35;

    // Subtle vignette so edges fall to pure black.
    float vig = smoothstep(2.2, 0.4, length(p));

    // Sparse glints (very rare bright pinpoints).
    float glint = 0.0;
    {
      vec2 gp = p * 6.0;
      vec2 gi = floor(gp);
      vec2 gf = fract(gp);
      float h = hash21(gi + floor(uTime * 0.05));
      if (h > 0.992) {
        float d = length(gf - 0.5);
        glint = smoothstep(0.07, 0.0, d) * (0.4 + 0.6 * sin(uTime * 2.0 + h * 30.0));
      }
    }

    // Warm-cool color: deep blue body with a slightly warmer light core.
    vec3 cool = vec3(0.04, 0.07, 0.14);
    vec3 warm = vec3(1.05, 0.85, 0.65);
    vec3 col = mix(cool * 0.05, warm, clamp(vol * 1.4 + halo, 0.0, 1.0));

    col += vec3(0.9, 0.85, 1.0) * glint * 0.5;
    col *= vig;

    gl_FragColor = vec4(col, uOpacity);
  }
`;
