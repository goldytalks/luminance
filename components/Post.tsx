"use client";

import { EffectComposer, Bloom, ToneMapping } from "@react-three/postprocessing";
import { BlendFunction, KernelSize, ToneMappingMode } from "postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { MODE_BY_ID } from "@/lib/modes";
import { TRANSITION_MS, useStore } from "@/lib/store";

// Lerp helper. Smoothstep eases the transition.
function smoothLerp(a: number, b: number, t: number) {
  const x = Math.min(1, Math.max(0, t));
  const e = x * x * (3 - 2 * x);
  return a + (b - a) * e;
}

export default function Post() {
  const { gl } = useThree();
  const bloomRef = useRef<any>(null);

  // Subscribe to store without re-rendering the canvas each tick. We just read
  // state in useFrame.
  const currentMode = useStore((s) => s.currentMode);
  const previousMode = useStore((s) => s.previousMode);
  const transitionStart = useStore((s) => s.transitionStart);

  // Configure renderer once.
  useEffect(() => {
    gl.toneMapping = THREE.NoToneMapping; // We use postprocessing's ToneMappingEffect.
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.setClearColor(0x000000, 1);
  }, [gl]);

  useFrame(() => {
    const cur = MODE_BY_ID[currentMode];
    const prev = previousMode ? MODE_BY_ID[previousMode] : null;
    let progress = 1;
    if (prev && transitionStart > 0) {
      progress = Math.min(1, (performance.now() - transitionStart) / TRANSITION_MS);
    }

    const exposure = prev
      ? smoothLerp(prev.exposure, cur.exposure, progress)
      : cur.exposure;
    const bloomIntensity = prev
      ? smoothLerp(prev.bloomIntensity, cur.bloomIntensity, progress)
      : cur.bloomIntensity;
    const bloomThreshold = prev
      ? smoothLerp(prev.bloomThreshold, cur.bloomThreshold, progress)
      : cur.bloomThreshold;
    const bloomSmoothing = prev
      ? smoothLerp(prev.bloomSmoothing, cur.bloomSmoothing, progress)
      : cur.bloomSmoothing;
    const bloomRadius = prev
      ? smoothLerp(prev.bloomRadius, cur.bloomRadius, progress)
      : cur.bloomRadius;

    gl.toneMappingExposure = exposure;

    const bloom = bloomRef.current;
    if (bloom) {
      bloom.intensity = bloomIntensity;
      if (bloom.luminanceMaterial) {
        bloom.luminanceMaterial.threshold = bloomThreshold;
        bloom.luminanceMaterial.smoothing = bloomSmoothing;
      }
      // Radius is exposed as a mipmap-blur radius on Bloom in postprocessing.
      if (typeof bloom.radius === "number" || bloom.radius !== undefined) {
        bloom.radius = bloomRadius;
      }
    }
  });

  return (
    <EffectComposer multisampling={0} stencilBuffer={false}>
      <Bloom
        ref={bloomRef}
        intensity={MODE_BY_ID[currentMode].bloomIntensity}
        luminanceThreshold={MODE_BY_ID[currentMode].bloomThreshold}
        luminanceSmoothing={MODE_BY_ID[currentMode].bloomSmoothing}
        kernelSize={KernelSize.LARGE}
        mipmapBlur
        radius={MODE_BY_ID[currentMode].bloomRadius}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
