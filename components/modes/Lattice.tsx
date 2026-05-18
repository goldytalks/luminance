"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  latticePointsVert,
  latticePointsFrag,
  latticeLinesVert,
  latticeLinesFrag,
  latticeCloudVert,
  latticeCloudFrag,
} from "@/shaders/lattice";
import type { ModeProps } from "./types";

// Tunables. Kept here to make perf trade-offs visible.
const NODE_COUNT = 360;
const CLOUD_COUNT = 1400;
const MAX_EDGES = 900;
const NEIGHBOR_K = 4;
const CONNECT_RADIUS = 1.6;
const BOX_DEPTH = 4.5;

// Aspect-aware bounds. Wider viewports get wider bounds so the composition
// fills 32:9 without empty bands.
function computeBounds(aspect: number) {
  const baseW = 4.0;
  const w = baseW * Math.max(aspect, 1.0);
  const h = baseW;
  return { w, h, d: BOX_DEPTH };
}

export default function Lattice({ opacity }: ModeProps) {
  const { size, viewport, camera } = useThree();

  // Camera framing: a perspective camera looking down -Z. We slightly adjust
  // its z based on aspect so wider screens see more horizontal extent.
  const aspect = size.width / size.height;

  // Bounds is the only aspect-dependent piece of state. Stored in a ref so the
  // useFrame loop reads the current value without re-running buffer allocation
  // when the viewport resizes.
  const boundsRef = useRef(computeBounds(aspect));
  useEffect(() => {
    boundsRef.current = computeBounds(aspect);
  }, [aspect]);

  // Allocate buffers once. Initial seed positions use the bounds at mount; on
  // a resize the soft-wrap in useFrame will gradually reshape the field.
  const data = useMemo(() => {
    const bounds = boundsRef.current;
    const positions = new Float32Array(NODE_COUNT * 3);
    const velocities = new Float32Array(NODE_COUNT * 3);
    const sizes = new Float32Array(NODE_COUNT);
    const glows = new Float32Array(NODE_COUNT);

    for (let i = 0; i < NODE_COUNT; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * bounds.w * 2.0;
      positions[i * 3 + 1] = (Math.random() - 0.5) * bounds.h * 2.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * bounds.d;
      velocities[i * 3 + 0] = (Math.random() - 0.5) * 0.02;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.02;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.02;
      sizes[i] = 1.4 + Math.random() * 2.4;
      glows[i] = Math.random() < 0.12 ? 1.0 : 0.0; // a few accented nodes
    }

    // Edge buffer: pairs of vec3, plus per-vertex aAge attribute.
    const edgePositions = new Float32Array(MAX_EDGES * 2 * 3);
    const edgeAges = new Float32Array(MAX_EDGES * 2);

    // Cloud (drifting latent point cloud).
    const cloudPositions = new Float32Array(CLOUD_COUNT * 3);
    const cloudOrigin = new Float32Array(CLOUD_COUNT * 3);
    const cloudSizes = new Float32Array(CLOUD_COUNT);
    const cloudSeeds = new Float32Array(CLOUD_COUNT);
    for (let i = 0; i < CLOUD_COUNT; i++) {
      // Seed in a tilted Gaussian-ish blob, so it reads as a latent cluster.
      const r = Math.sqrt(-2 * Math.log(Math.random()));
      const a = Math.random() * Math.PI * 2;
      const x = r * Math.cos(a) * 1.4;
      const y = r * Math.sin(a) * 0.9;
      const z = (Math.random() - 0.5) * 1.2;
      cloudOrigin[i * 3 + 0] = x;
      cloudOrigin[i * 3 + 1] = y;
      cloudOrigin[i * 3 + 2] = z;
      cloudPositions[i * 3 + 0] = x;
      cloudPositions[i * 3 + 1] = y;
      cloudPositions[i * 3 + 2] = z;
      cloudSizes[i] = 0.5 + Math.random() * 1.0;
      cloudSeeds[i] = Math.random();
    }

    return {
      positions,
      velocities,
      sizes,
      glows,
      edgePositions,
      edgeAges,
      cloudPositions,
      cloudOrigin,
      cloudSizes,
      cloudSeeds,
    };
    // Empty deps: buffers allocated once for the lifetime of this mode mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refs to geometries so we can update buffers in place and to materials so
  // we can drive uniforms without re-renders.
  const nodeGeoRef = useRef<THREE.BufferGeometry>(null);
  const edgeGeoRef = useRef<THREE.BufferGeometry>(null);
  const cloudGeoRef = useRef<THREE.BufferGeometry>(null);

  const nodeMatRef = useRef<THREE.ShaderMaterial>(null);
  const edgeMatRef = useRef<THREE.ShaderMaterial>(null);
  const cloudMatRef = useRef<THREE.ShaderMaterial>(null);

  // Camera setup for this mode.
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    persp.position.set(0, 0, 6.5);
    persp.fov = 55;
    // Pull back on extreme aspect ratios so the wide bounds fit on screen.
    if (aspect > 2.0) persp.position.z = 7.5 + (aspect - 2.0) * 1.2;
    persp.updateProjectionMatrix();
  }, [camera, aspect]);

  // Uniforms.
  const nodeUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color("#8fd5ff") },
      uAccent: { value: new THREE.Color("#ff6bd2") },
      uPixelRatio: { value: viewport.dpr },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const edgeUniforms = useMemo(
    () => ({
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color("#5fa9ff") },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const cloudUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uColor: { value: new THREE.Color("#a8e6ff") },
      uPixelRatio: { value: viewport.dpr },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Sync opacity each prop change.
  useEffect(() => {
    nodeUniforms.uOpacity.value = opacity;
    edgeUniforms.uOpacity.value = opacity;
    cloudUniforms.uOpacity.value = opacity;
  }, [opacity, nodeUniforms.uOpacity, edgeUniforms.uOpacity, cloudUniforms.uOpacity]);

  useEffect(() => {
    nodeUniforms.uPixelRatio.value = viewport.dpr;
    cloudUniforms.uPixelRatio.value = viewport.dpr;
  }, [viewport.dpr, nodeUniforms.uPixelRatio, cloudUniforms.uPixelRatio]);

  // Spatial hash for k-NN edge construction. Reused each frame.
  const hash = useMemo(() => {
    const cell = CONNECT_RADIUS;
    return {
      cell,
      grid: new Map<string, number[]>(),
      key(x: number, y: number, z: number) {
        const ix = Math.floor(x / cell);
        const iy = Math.floor(y / cell);
        const iz = Math.floor(z / cell);
        return `${ix},${iy},${iz}`;
      },
    };
  }, []);

  // Per-frame update. Drives node motion, recomputes edges, drifts the cloud.
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    nodeUniforms.uTime.value = t;
    cloudUniforms.uTime.value = t;

    const bounds = boundsRef.current;

    // Update node positions with a smooth circulating flow + small jitter.
    const positions = data.positions;
    const velocities = data.velocities;
    for (let i = 0; i < NODE_COUNT; i++) {
      const ix = i * 3;
      // A gentle 3D rotational flow biased by position.
      const px = positions[ix];
      const py = positions[ix + 1];
      const pz = positions[ix + 2];
      const fx = Math.sin(py * 0.6 + t * 0.07) * 0.012;
      const fy = Math.cos(pz * 0.6 + t * 0.09) * 0.012;
      const fz = Math.sin(px * 0.6 + t * 0.05) * 0.010;

      velocities[ix] = velocities[ix] * 0.985 + fx * 0.15;
      velocities[ix + 1] = velocities[ix + 1] * 0.985 + fy * 0.15;
      velocities[ix + 2] = velocities[ix + 2] * 0.985 + fz * 0.15;

      let nx = px + velocities[ix];
      let ny = py + velocities[ix + 1];
      let nz = pz + velocities[ix + 2];

      // Wrap softly within bounds.
      if (nx > bounds.w) nx -= bounds.w * 2;
      else if (nx < -bounds.w) nx += bounds.w * 2;
      if (ny > bounds.h) ny -= bounds.h * 2;
      else if (ny < -bounds.h) ny += bounds.h * 2;
      if (nz > bounds.d * 0.5) nz -= bounds.d;
      else if (nz < -bounds.d * 0.5) nz += bounds.d;

      positions[ix] = nx;
      positions[ix + 1] = ny;
      positions[ix + 2] = nz;
    }

    // Spatial hash rebuild.
    hash.grid.clear();
    for (let i = 0; i < NODE_COUNT; i++) {
      const k = hash.key(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      const arr = hash.grid.get(k);
      if (arr) arr.push(i);
      else hash.grid.set(k, [i]);
    }

    // Recompute edges via k nearest neighbors within radius (per-node cap).
    const edgePositions = data.edgePositions;
    const edgeAges = data.edgeAges;
    let edgeCount = 0;
    const r2 = CONNECT_RADIUS * CONNECT_RADIUS;

    // Temporary scratch arrays for the nearest neighbors of each node.
    const neighborDist = new Float32Array(NEIGHBOR_K);
    const neighborIdx = new Int32Array(NEIGHBOR_K);

    for (let i = 0; i < NODE_COUNT; i++) {
      if (edgeCount >= MAX_EDGES) break;
      for (let k = 0; k < NEIGHBOR_K; k++) {
        neighborDist[k] = Number.POSITIVE_INFINITY;
        neighborIdx[k] = -1;
      }

      const px = positions[i * 3];
      const py = positions[i * 3 + 1];
      const pz = positions[i * 3 + 2];

      const cx = Math.floor(px / hash.cell);
      const cy = Math.floor(py / hash.cell);
      const cz = Math.floor(pz / hash.cell);

      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const arr = hash.grid.get(`${cx + dx},${cy + dy},${cz + dz}`);
            if (!arr) continue;
            for (let n = 0; n < arr.length; n++) {
              const j = arr[n];
              if (j <= i) continue; // avoid duplicates and self
              const ddx = positions[j * 3] - px;
              const ddy = positions[j * 3 + 1] - py;
              const ddz = positions[j * 3 + 2] - pz;
              const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
              if (d2 > r2) continue;
              // Insert into top-k.
              let worst = 0;
              for (let kk = 1; kk < NEIGHBOR_K; kk++) {
                if (neighborDist[kk] > neighborDist[worst]) worst = kk;
              }
              if (d2 < neighborDist[worst]) {
                neighborDist[worst] = d2;
                neighborIdx[worst] = j;
              }
            }
          }
        }
      }

      for (let kk = 0; kk < NEIGHBOR_K; kk++) {
        const j = neighborIdx[kk];
        if (j < 0) continue;
        if (edgeCount >= MAX_EDGES) break;
        const ei = edgeCount * 6;
        edgePositions[ei + 0] = positions[i * 3];
        edgePositions[ei + 1] = positions[i * 3 + 1];
        edgePositions[ei + 2] = positions[i * 3 + 2];
        edgePositions[ei + 3] = positions[j * 3];
        edgePositions[ei + 4] = positions[j * 3 + 1];
        edgePositions[ei + 5] = positions[j * 3 + 2];
        const age = 1.0 - Math.sqrt(neighborDist[kk]) / CONNECT_RADIUS;
        edgeAges[edgeCount * 2 + 0] = age;
        edgeAges[edgeCount * 2 + 1] = age;
        edgeCount++;
      }
    }

    // Zero out unused edges so old data is not drawn.
    for (let e = edgeCount; e < MAX_EDGES; e++) {
      const ei = e * 6;
      edgePositions[ei + 0] = 0; edgePositions[ei + 1] = 0; edgePositions[ei + 2] = 0;
      edgePositions[ei + 3] = 0; edgePositions[ei + 4] = 0; edgePositions[ei + 5] = 0;
      edgeAges[e * 2 + 0] = 0;
      edgeAges[e * 2 + 1] = 0;
    }

    // Push GPU buffer updates.
    const nodeGeo = nodeGeoRef.current;
    if (nodeGeo) {
      (nodeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    const edgeGeo = edgeGeoRef.current;
    if (edgeGeo) {
      (edgeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (edgeGeo.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
      edgeGeo.setDrawRange(0, edgeCount * 2);
    }

    // Cloud drift: each point oscillates around its origin with a unique seed.
    const cp = data.cloudPositions;
    const co = data.cloudOrigin;
    const cs = data.cloudSeeds;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const ix = i * 3;
      const s = cs[i];
      const a = t * (0.15 + s * 0.4) + s * 6.28;
      const r = 0.08 + s * 0.22;
      cp[ix + 0] = co[ix + 0] + Math.cos(a) * r;
      cp[ix + 1] = co[ix + 1] + Math.sin(a * 1.1) * r;
      cp[ix + 2] = co[ix + 2] + Math.sin(a * 0.7) * r * 0.6;
    }
    const cloudGeo = cloudGeoRef.current;
    if (cloudGeo) {
      (cloudGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  });

  // Dispose on unmount.
  useEffect(() => {
    return () => {
      nodeGeoRef.current?.dispose();
      edgeGeoRef.current?.dispose();
      cloudGeoRef.current?.dispose();
      nodeMatRef.current?.dispose();
      edgeMatRef.current?.dispose();
      cloudMatRef.current?.dispose();
    };
  }, []);

  return (
    <group>
      {/* Drifting latent cloud. Rendered first so the graph overlays it. */}
      <points frustumCulled={false}>
        <bufferGeometry ref={cloudGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            args={[data.cloudPositions, 3]}
          />
          <bufferAttribute
            attach="attributes-aSize"
            args={[data.cloudSizes, 1]}
          />
          <bufferAttribute
            attach="attributes-aSeed"
            args={[data.cloudSeeds, 1]}
          />
        </bufferGeometry>
        <shaderMaterial
          ref={cloudMatRef}
          vertexShader={latticeCloudVert}
          fragmentShader={latticeCloudFrag}
          uniforms={cloudUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Graph edges. */}
      <lineSegments frustumCulled={false}>
        <bufferGeometry ref={edgeGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            args={[data.edgePositions, 3]}
            usage={THREE.DynamicDrawUsage}
          />
          <bufferAttribute
            attach="attributes-aAge"
            args={[data.edgeAges, 1]}
            usage={THREE.DynamicDrawUsage}
          />
        </bufferGeometry>
        <shaderMaterial
          ref={edgeMatRef}
          vertexShader={latticeLinesVert}
          fragmentShader={latticeLinesFrag}
          uniforms={edgeUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>

      {/* Graph nodes. Rendered last so they glow over the edges. */}
      <points frustumCulled={false}>
        <bufferGeometry ref={nodeGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            args={[data.positions, 3]}
            usage={THREE.DynamicDrawUsage}
          />
          <bufferAttribute attach="attributes-aSize" args={[data.sizes, 1]} />
          <bufferAttribute attach="attributes-aGlow" args={[data.glows, 1]} />
        </bufferGeometry>
        <shaderMaterial
          ref={nodeMatRef}
          vertexShader={latticePointsVert}
          fragmentShader={latticePointsFrag}
          uniforms={nodeUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
