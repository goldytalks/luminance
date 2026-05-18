"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

type Props = {
  vertexShader: string;
  fragmentShader: string;
  opacity: number;
  /** Optional callback per frame, receives elapsed time. */
  onFrame?: (t: number) => void;
};

// Renders a single fullscreen NDC quad with the given shader. Manages its own
// uniforms (uTime, uResolution, uOpacity), updates uResolution on resize, and
// disposes its geometry, material, and shader program on unmount.
export default function FullscreenShader({
  vertexShader,
  fragmentShader,
  opacity,
  onFrame,
}: Props) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const geoRef = useRef<THREE.PlaneGeometry>(null);
  const { size, viewport } = useThree();

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uResolution: {
        value: new THREE.Vector2(
          size.width * viewport.dpr,
          size.height * viewport.dpr,
        ),
      },
      uOpacity: { value: opacity },
    }),
    // Intentionally empty deps. Uniforms are mutated, not recreated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Keep uResolution in sync without forcing a re-render path.
  useEffect(() => {
    uniforms.uResolution.value.set(
      size.width * viewport.dpr,
      size.height * viewport.dpr,
    );
  }, [size.width, size.height, viewport.dpr, uniforms.uResolution.value]);

  // Drive opacity uniform from prop without triggering React work mid-frame.
  useEffect(() => {
    uniforms.uOpacity.value = opacity;
  }, [opacity, uniforms.uOpacity]);

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    if (onFrame) onFrame(state.clock.elapsedTime);
  });

  // Dispose on unmount.
  useEffect(() => {
    return () => {
      matRef.current?.dispose();
      geoRef.current?.dispose();
    };
  }, []);

  return (
    <mesh frustumCulled={false} renderOrder={-1}>
      <planeGeometry ref={geoRef} args={[2, 2]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthTest={false}
        depthWrite={false}
        // Additive blending produces a true linear crossfade when two
        // fullscreen quads overlap during a mode transition: with each quad's
        // alpha equal to its fade weight (and the clear color black), the
        // composite is A * (1 - t) + B * t. Normal blending would give a
        // squared term and a perceptible dip in luminance mid-crossfade.
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}
