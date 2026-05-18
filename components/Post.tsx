"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  ToneMappingEffect,
  ToneMappingMode,
  KernelSize,
} from "postprocessing";
import { MODE_BY_ID } from "@/lib/modes";
import { TRANSITION_MS, useStore } from "@/lib/store";

function smoothLerp(a: number, b: number, t: number) {
  const x = Math.min(1, Math.max(0, t));
  const e = x * x * (3 - 2 * x);
  return a + (b - a) * e;
}

// Postprocessing pipeline driven directly against the `postprocessing` lib
// (no React JSX bridge). The bridge was triggering JSON.stringify on the
// Three.js scene during commit, which blew up on parent/children cycles.
// Doing it imperatively here also lets us take over the R3F render loop at
// priority 1 so the composer is the only thing that renders the scene.
export default function Post() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const sizeW = useThree((s) => s.size.width);
  const sizeH = useThree((s) => s.size.height);

  const composerRef = useRef<EffectComposer | null>(null);
  const bloomRef = useRef<BloomEffect | null>(null);

  // Build the composer once for the lifetime of this component. Renderer,
  // scene, and camera are stable from R3F, so this effect runs once.
  useEffect(() => {
    gl.toneMapping = THREE.NoToneMapping; // tone mapping lives in postprocessing
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.setClearColor(0x000000, 1);

    const composer = new EffectComposer(gl, {
      multisampling: 0,
      stencilBuffer: false,
      frameBufferType: THREE.HalfFloatType,
    });
    composer.addPass(new RenderPass(scene, camera));

    const initial = MODE_BY_ID[useStore.getState().currentMode];

    const bloom = new BloomEffect({
      intensity: initial.bloomIntensity,
      luminanceThreshold: initial.bloomThreshold,
      luminanceSmoothing: initial.bloomSmoothing,
      kernelSize: KernelSize.LARGE,
      mipmapBlur: true,
      radius: initial.bloomRadius,
    });
    bloomRef.current = bloom;

    const tonemap = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });

    composer.addPass(new EffectPass(camera, bloom, tonemap));

    composerRef.current = composer;

    return () => {
      composer.dispose();
      composerRef.current = null;
      bloomRef.current = null;
    };
  }, [gl, scene, camera]);

  // Keep composer sized to the canvas. setSize handles the framebuffers and
  // every pass internally.
  useEffect(() => {
    composerRef.current?.setSize(sizeW, sizeH);
  }, [sizeW, sizeH]);

  // Drive parameters and take over the render loop at priority 1 so R3F's
  // default render is skipped and the composer is the only thing that
  // produces pixels.
  useFrame((_, delta) => {
    const s = useStore.getState();
    const cur = MODE_BY_ID[s.currentMode];
    const prev = s.previousMode ? MODE_BY_ID[s.previousMode] : null;
    let progress = 1;
    if (prev && s.transitionStart > 0) {
      progress = Math.min(
        1,
        (performance.now() - s.transitionStart) / TRANSITION_MS,
      );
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

    // Apply the user's brightness multiplier on top of the mode's base
    // exposure. Since tone mapping is the last pass, this scales the entire
    // final output uniformly (including the bloomed highlights).
    gl.toneMappingExposure = exposure * s.brightness;

    const bloom = bloomRef.current;
    if (bloom) {
      bloom.intensity = bloomIntensity;
      bloom.luminanceMaterial.threshold = bloomThreshold;
      bloom.luminanceMaterial.smoothing = bloomSmoothing;
      bloom.mipmapBlurPass.radius = bloomRadius;
    }

    composerRef.current?.render(delta);
  }, 1);

  return null;
}
