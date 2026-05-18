// Shaders for the Lattice mode: research-themed graph + drifting cloud + flow
// field. All systems share a uOpacity uniform so the crossfade controller can
// fade them in/out as a group.

export const latticePointsVert = /* glsl */ `
  precision highp float;
  attribute float aSize;
  attribute float aGlow;
  uniform float uPixelRatio;
  uniform float uTime;
  varying float vGlow;

  void main() {
    vGlow = aGlow;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float pulse = 0.85 + 0.15 * sin(uTime * 1.3 + aGlow * 12.0);
    gl_PointSize = aSize * uPixelRatio * pulse * (300.0 / -mvPosition.z);
  }
`;

export const latticePointsFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uOpacity;
  varying float vGlow;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float core = smoothstep(0.5, 0.0, r);
    float halo = smoothstep(0.5, 0.15, r);
    vec3 col = mix(uColor, uAccent, vGlow);
    vec3 rgb = col * (core * 1.6 + halo * 0.35);
    gl_FragColor = vec4(rgb, uOpacity * (core * 0.85 + halo * 0.15));
  }
`;

export const latticeLinesVert = /* glsl */ `
  precision highp float;
  attribute float aAge;
  varying float vAge;
  void main() {
    vAge = aAge;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const latticeLinesFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAge;
  void main() {
    // aAge encodes connection strength 0..1. Use it to vary brightness/alpha.
    float a = 0.18 + 0.55 * vAge;
    gl_FragColor = vec4(uColor, uOpacity * a);
  }
`;

export const latticeCloudVert = /* glsl */ `
  precision highp float;
  attribute float aSize;
  attribute float aSeed;
  uniform float uPixelRatio;
  uniform float uTime;
  varying float vSeed;
  void main() {
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (180.0 / -mv.z);
  }
`;

export const latticeCloudFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float a = smoothstep(0.5, 0.0, r);
    vec3 col = uColor * (0.6 + 0.4 * fract(vSeed * 11.7));
    gl_FragColor = vec4(col, uOpacity * a * 0.55);
  }
`;
