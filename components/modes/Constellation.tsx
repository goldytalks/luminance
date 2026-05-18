"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { ModeProps } from "./types";

// Constellation, vector-retro build.
//
// Aesthetic: a near-pure-black sky with a procedurally generated cast of
// distinct constellations rendered as glowing wireframes. Each constellation
// is a small graph of 5 to 9 stars, grown along a path so it has a coherent
// shape (the parent for each new star is biased toward the most recent
// stars). Edges are the parent-child links from growth, which gives a real
// graph rather than a random scatter.
//
// The whole field of constellations slowly drifts, each on its own velocity
// vector, wrapping at the world bounds. A sparse background dust of dim
// pinpoint stars sits behind it. Connection lines bloom; stars are crisp.
// No nebula, no aurora, no milky way: minimal, intentional, intricate.

type Star = { x: number; y: number; z: number };
type Constellation = {
  center: Star;
  velocity: Star;
  stars: Star[];
  edges: Array<[number, number]>;
  anchorIdx: number;
  scale: number;
  rotation: number;
  rotationRate: number;
  hue: number; // 0..1 controls whether warm or cool tinted
  twinkleSeed: number;
};

const CONST_COUNT = 26;
const DUST_COUNT = 900;
const STARS_PER_CONST_MIN = 5;
const STARS_PER_CONST_MAX = 9;
const WORLD_W_BASE = 6.5;
const WORLD_H = 4.0;
const Z_RANGE = 0.6;

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Grow a constellation: place stars one at a time, each connected to a
// previous one biased toward the most recent (gives path-like figures with
// occasional small branches, the way real named constellations read).
function growConstellation(rng: () => number) {
  const n =
    STARS_PER_CONST_MIN +
    Math.floor(rng() * (STARS_PER_CONST_MAX - STARS_PER_CONST_MIN + 1));
  const stars: Star[] = [{ x: 0, y: 0, z: 0 }];
  const edges: Array<[number, number]> = [];
  let lastAngle = rng() * Math.PI * 2;
  for (let i = 1; i < n; i++) {
    let parent: number;
    const r = rng();
    if (r < 0.55) parent = i - 1;
    else if (r < 0.82 && i >= 2) parent = i - 2;
    else parent = Math.floor(rng() * i);

    // Continue the previous direction with some variation when growing from
    // the most recent star; otherwise pick freely. This biases toward smooth
    // paths rather than tight zig-zags.
    let angle: number;
    if (parent === i - 1) {
      angle = lastAngle + (rng() - 0.5) * 1.6;
    } else {
      angle = rng() * Math.PI * 2;
    }
    lastAngle = angle;

    const dist = 0.13 + rng() * 0.22;
    const ps = stars[parent];
    stars.push({
      x: ps.x + Math.cos(angle) * dist,
      y: ps.y + Math.sin(angle) * dist,
      z: (rng() - 0.5) * 0.04,
    });
    edges.push([parent, i]);
  }
  return { stars, edges };
}

function generateAll(rng: () => number, worldW: number): Constellation[] {
  const arr: Constellation[] = [];
  for (let i = 0; i < CONST_COUNT; i++) {
    const c = growConstellation(rng);
    arr.push({
      center: {
        x: (rng() - 0.5) * worldW * 2,
        y: (rng() - 0.5) * WORLD_H * 2,
        z: (rng() - 0.5) * Z_RANGE,
      },
      velocity: {
        x: (rng() - 0.5) * 0.0028,
        y: (rng() - 0.5) * 0.0018,
        z: 0,
      },
      stars: c.stars,
      edges: c.edges,
      anchorIdx: Math.floor(rng() * c.stars.length),
      scale: 0.92 + rng() * 0.7,
      rotation: rng() * Math.PI * 2,
      rotationRate: (rng() - 0.5) * 0.005,
      hue: rng(),
      twinkleSeed: rng() * 1000,
    });
  }
  return arr;
}

// --------------------------- shaders ----------------------------------

const starVert = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aAnchor;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAnchor;
  varying float vTwinkle;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float t = 0.65 + 0.35 * sin(uTime * 0.8 + aPhase);
    vTwinkle = t;
    vColor = aColor;
    vAnchor = aAnchor;
    float baseSize = aSize * mix(0.9, 1.2, t);
    // Keep stars as true pinpoints: small constant multiplier so we stay
    // well under the GPU's gl_PointSize cap and the post-process bloom can
    // do the "glow" rather than the geometry doing it.
    gl_PointSize = baseSize * uPixelRatio * (55.0 / -mv.z);
  }
`;

const starFrag = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAnchor;
  varying float vTwinkle;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    // Tight crisp core. Halo is narrow so the bloom pass keeps stars sharp
    // rather than turning them into cotton balls.
    float core = smoothstep(0.45, 0.0, r);
    float halo = exp(-r * 16.0) * 0.30;
    float sx = exp(-abs(c.y) * 120.0) * max(1.0 - abs(c.x) * 5.0, 0.0);
    float sy = exp(-abs(c.x) * 120.0) * max(1.0 - abs(c.y) * 5.0, 0.0);
    float spike = (sx + sy) * vAnchor * 0.25;
    float a = (core * 0.85 + halo + spike) * vTwinkle;
    gl_FragColor = vec4(vColor * a, uOpacity * a);
  }
`;

const dustVert = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float t = 0.55 + 0.45 * sin(uTime * 0.7 + aPhase);
    vTwinkle = t;
    gl_PointSize = aSize * uPixelRatio * (40.0 / -mv.z);
  }
`;

const dustFrag = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  varying float vTwinkle;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    // Crisp pinpoint dust: tight core, no halo bleed.
    float a = smoothstep(0.4, 0.0, r) * vTwinkle * 0.45;
    gl_FragColor = vec4(vec3(0.78, 0.86, 1.0) * a, uOpacity * a);
  }
`;

const lineVert = /* glsl */ `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const lineFrag = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    // Brighter than before so the constellation graph reads as a clear
    // wireframe and not a vague suggestion.
    gl_FragColor = vec4(uColor * vAlpha * 1.35, uOpacity * vAlpha * 0.85);
  }
`;

const bgVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Background is intentionally almost pure black. The vignette and a barely
// perceptible blue-violet tint keep the sky from looking like an OLED dead
// pixel field, but the goal is to let the stars carry every photon.
const bgFrag = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uOpacity;
  uniform vec2 uResolution;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float aspect = uResolution.x / uResolution.y;
    if (aspect > 1.0) p.x *= aspect; else p.y /= aspect;
    vec3 base = mix(vec3(0.0035, 0.0050, 0.0110), vec3(0.0015, 0.0022, 0.0070),
                    smoothstep(-1.5, 1.0, p.y));
    float vig = smoothstep(2.4, 0.6, length(p * vec2(0.9, 1.0)));
    base *= mix(0.30, 1.0, vig);
    gl_FragColor = vec4(base, uOpacity);
  }
`;

// ----------------------------------------------------------------------

export default function Constellation({ opacity }: ModeProps) {
  const { size, viewport, camera } = useThree();
  const aspect = size.width / size.height;
  const worldW = WORLD_W_BASE * Math.max(aspect, 1.0);

  // Build constellations and buffers once (seeded so reloads keep the same
  // sky shape, with only drift evolving them).
  const data = useMemo(() => {
    const rng = mulberry32(0xC0FFEE);
    const constellations = generateAll(rng, worldW);

    // Flat star buffer: collect every constellation star into one Points
    // geometry, plus a parallel index array so we can rebuild positions
    // each frame after constellations drift / rotate.
    const totalStars = constellations.reduce((s, c) => s + c.stars.length, 0);
    const starPositions = new Float32Array(totalStars * 3);
    const starSizes = new Float32Array(totalStars);
    const starColors = new Float32Array(totalStars * 3);
    const starPhases = new Float32Array(totalStars);
    const starAnchor = new Float32Array(totalStars);
    // Per-star: which constellation and which local index inside it.
    const starOwner = new Int32Array(totalStars);
    const starLocal = new Int32Array(totalStars);

    let writeIdx = 0;
    let totalEdges = 0;
    for (let ci = 0; ci < constellations.length; ci++) {
      const c = constellations[ci];
      for (let si = 0; si < c.stars.length; si++) {
        const isAnchor = si === c.anchorIdx ? 1 : 0;
        // Star size: anchors brighter, others smaller. Slight rng variation
        // via twinkle seed so they are not identical.
        const size = isAnchor ? 2.6 + (rng() * 0.9) : 1.6 + rng() * 0.8;
        starSizes[writeIdx] = size;
        // Color palette: most stars cool white-blue, a few warm tinted by
        // constellation hue parameter so each constellation has a slight
        // overall colour identity.
        const tint = c.hue;
        let r: number, g: number, b: number;
        if (tint < 0.35) {
          // cool blue-white
          r = 0.82 + rng() * 0.08;
          g = 0.90 + rng() * 0.06;
          b = 1.0;
        } else if (tint < 0.75) {
          // pure-ish white
          r = 0.95 + rng() * 0.05;
          g = 0.95 + rng() * 0.04;
          b = 0.97;
        } else {
          // warm white (a few warm constellations like real K/G stars)
          r = 1.0;
          g = 0.90 + rng() * 0.05;
          b = 0.78 + rng() * 0.08;
        }
        starColors[writeIdx * 3] = r;
        starColors[writeIdx * 3 + 1] = g;
        starColors[writeIdx * 3 + 2] = b;
        starPhases[writeIdx] = rng() * Math.PI * 2;
        starAnchor[writeIdx] = isAnchor;
        starOwner[writeIdx] = ci;
        starLocal[writeIdx] = si;
        writeIdx++;
      }
      totalEdges += c.edges.length;
    }

    // Per-constellation star offsets (where each constellation's stars start
    // in the flat buffer) for quick edge lookup.
    const offsets = new Int32Array(constellations.length);
    {
      let acc = 0;
      for (let i = 0; i < constellations.length; i++) {
        offsets[i] = acc;
        acc += constellations[i].stars.length;
      }
    }

    const edgePositions = new Float32Array(totalEdges * 2 * 3);
    const edgeAlphas = new Float32Array(totalEdges * 2);

    // Background dust stars.
    const dustPositions = new Float32Array(DUST_COUNT * 3);
    const dustSizes = new Float32Array(DUST_COUNT);
    const dustPhases = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      dustPositions[i * 3] = (rng() - 0.5) * worldW * 2;
      dustPositions[i * 3 + 1] = (rng() - 0.5) * WORLD_H * 2;
      dustPositions[i * 3 + 2] = (rng() - 0.5) * Z_RANGE * 1.2;
      dustSizes[i] = 0.45 + rng() * 0.8;
      dustPhases[i] = rng() * Math.PI * 2;
    }

    return {
      constellations,
      starPositions,
      starSizes,
      starColors,
      starPhases,
      starAnchor,
      starOwner,
      starLocal,
      offsets,
      edgePositions,
      edgeAlphas,
      totalEdges,
      dustPositions,
      dustSizes,
      dustPhases,
    };
  }, [worldW]);

  // Camera: pull back enough so the world fits comfortably.
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    persp.position.set(0, 0, 6.5);
    persp.fov = 55;
    if (aspect > 2.0) persp.position.z = 7.6 + (aspect - 2.0) * 1.2;
    persp.updateProjectionMatrix();
  }, [camera, aspect]);

  // Uniforms.
  const starUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPixelRatio: { value: viewport.dpr },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const dustUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPixelRatio: { value: viewport.dpr },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const edgeUniforms = useMemo(
    () => ({
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color("#7aaaff") },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const bgUniforms = useMemo(
    () => ({
      uOpacity: { value: opacity },
      uResolution: {
        value: new THREE.Vector2(size.width * viewport.dpr, size.height * viewport.dpr),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    starUniforms.uOpacity.value = opacity;
    dustUniforms.uOpacity.value = opacity;
    edgeUniforms.uOpacity.value = opacity;
    bgUniforms.uOpacity.value = opacity;
  }, [opacity, starUniforms.uOpacity, dustUniforms.uOpacity, edgeUniforms.uOpacity, bgUniforms.uOpacity]);

  useEffect(() => {
    starUniforms.uPixelRatio.value = viewport.dpr;
    dustUniforms.uPixelRatio.value = viewport.dpr;
    bgUniforms.uResolution.value.set(
      size.width * viewport.dpr,
      size.height * viewport.dpr,
    );
  }, [viewport.dpr, size.width, size.height, starUniforms.uPixelRatio, dustUniforms.uPixelRatio, bgUniforms.uResolution.value]);

  const starGeoRef = useRef<THREE.BufferGeometry>(null);
  const edgeGeoRef = useRef<THREE.BufferGeometry>(null);
  const dustGeoRef = useRef<THREE.BufferGeometry>(null);
  const starMatRef = useRef<THREE.ShaderMaterial>(null);
  const dustMatRef = useRef<THREE.ShaderMaterial>(null);
  const edgeMatRef = useRef<THREE.ShaderMaterial>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    starUniforms.uTime.value = t;
    dustUniforms.uTime.value = t;

    const {
      constellations,
      starPositions,
      starOwner,
      starLocal,
      offsets,
      edgePositions,
      edgeAlphas,
    } = data;

    // Advance each constellation's center, rotate, then write world-space
    // positions for every star.
    for (let ci = 0; ci < constellations.length; ci++) {
      const c = constellations[ci];
      c.center.x += c.velocity.x;
      c.center.y += c.velocity.y;
      // Wrap.
      if (c.center.x > worldW) c.center.x -= worldW * 2;
      else if (c.center.x < -worldW) c.center.x += worldW * 2;
      if (c.center.y > WORLD_H) c.center.y -= WORLD_H * 2;
      else if (c.center.y < -WORLD_H) c.center.y += WORLD_H * 2;
      c.rotation += c.rotationRate;
    }

    // Star world positions.
    for (let i = 0; i < starOwner.length; i++) {
      const ci = starOwner[i];
      const si = starLocal[i];
      const c = constellations[ci];
      const s = c.stars[si];
      const ca = Math.cos(c.rotation);
      const sa = Math.sin(c.rotation);
      const lx = s.x * c.scale;
      const ly = s.y * c.scale;
      const wx = c.center.x + ca * lx - sa * ly;
      const wy = c.center.y + sa * lx + ca * ly;
      starPositions[i * 3] = wx;
      starPositions[i * 3 + 1] = wy;
      starPositions[i * 3 + 2] = c.center.z + s.z;
    }

    // Edge positions. For each constellation, copy edge endpoints by looking
    // up the corresponding flat-buffer indices.
    let writeE = 0;
    for (let ci = 0; ci < constellations.length; ci++) {
      const c = constellations[ci];
      const off = offsets[ci];
      for (let ei = 0; ei < c.edges.length; ei++) {
        const [aIdx, bIdx] = c.edges[ei];
        const a = off + aIdx;
        const b = off + bIdx;
        const idxA = writeE * 6;
        edgePositions[idxA] = starPositions[a * 3];
        edgePositions[idxA + 1] = starPositions[a * 3 + 1];
        edgePositions[idxA + 2] = starPositions[a * 3 + 2];
        edgePositions[idxA + 3] = starPositions[b * 3];
        edgePositions[idxA + 4] = starPositions[b * 3 + 1];
        edgePositions[idxA + 5] = starPositions[b * 3 + 2];
        // Slow pulse per edge, keyed off constellation index + edge index.
        const pulse = 0.78 + 0.22 * Math.sin(t * 0.35 + ci * 0.7 + ei * 0.3);
        edgeAlphas[writeE * 2] = pulse;
        edgeAlphas[writeE * 2 + 1] = pulse;
        writeE++;
      }
    }

    // Push buffer updates.
    const sg = starGeoRef.current;
    if (sg) {
      (sg.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    const eg = edgeGeoRef.current;
    if (eg) {
      (eg.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (eg.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    }
  });

  useEffect(() => {
    return () => {
      starGeoRef.current?.dispose();
      edgeGeoRef.current?.dispose();
      dustGeoRef.current?.dispose();
      starMatRef.current?.dispose();
      dustMatRef.current?.dispose();
      edgeMatRef.current?.dispose();
    };
  }, []);

  const totalStars = data.starOwner.length;
  const totalEdges = data.totalEdges;

  return (
    <group>
      {/* Pure-dark background quad. */}
      <mesh frustumCulled={false} renderOrder={-3}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={bgVert}
          fragmentShader={bgFrag}
          uniforms={bgUniforms}
          transparent
          depthTest={false}
          depthWrite={false}
          blending={THREE.NormalBlending}
        />
      </mesh>

      {/* Background dust stars (static). */}
      <points frustumCulled={false}>
        <bufferGeometry ref={dustGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            args={[data.dustPositions, 3]}
          />
          <bufferAttribute attach="attributes-aSize" args={[data.dustSizes, 1]} />
          <bufferAttribute attach="attributes-aPhase" args={[data.dustPhases, 1]} />
        </bufferGeometry>
        <shaderMaterial
          ref={dustMatRef}
          vertexShader={dustVert}
          fragmentShader={dustFrag}
          uniforms={dustUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Constellation edges. */}
      <lineSegments frustumCulled={false}>
        <bufferGeometry ref={edgeGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            args={[data.edgePositions, 3]}
            usage={THREE.DynamicDrawUsage}
            count={totalEdges * 2}
          />
          <bufferAttribute
            attach="attributes-aAlpha"
            args={[data.edgeAlphas, 1]}
            usage={THREE.DynamicDrawUsage}
            count={totalEdges * 2}
          />
        </bufferGeometry>
        <shaderMaterial
          ref={edgeMatRef}
          vertexShader={lineVert}
          fragmentShader={lineFrag}
          uniforms={edgeUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>

      {/* Constellation stars. */}
      <points frustumCulled={false}>
        <bufferGeometry ref={starGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            args={[data.starPositions, 3]}
            usage={THREE.DynamicDrawUsage}
            count={totalStars}
          />
          <bufferAttribute attach="attributes-aSize" args={[data.starSizes, 1]} />
          <bufferAttribute attach="attributes-aColor" args={[data.starColors, 3]} />
          <bufferAttribute attach="attributes-aPhase" args={[data.starPhases, 1]} />
          <bufferAttribute attach="attributes-aAnchor" args={[data.starAnchor, 1]} />
        </bufferGeometry>
        <shaderMaterial
          ref={starMatRef}
          vertexShader={starVert}
          fragmentShader={starFrag}
          uniforms={starUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
