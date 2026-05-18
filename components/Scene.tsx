"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import ModeRenderer from "./ModeRenderer";
import Post from "./Post";
import VisibilityPause from "./VisibilityPause";

export default function Scene() {
  // Prevent context-menu and selection so a wall display does not catch a
  // stray gesture.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener("contextmenu", stop);
    return () => document.removeEventListener("contextmenu", stop);
  }, []);

  return (
    <div className="fixed inset-0 bg-black">
      <Canvas
        dpr={[1, 2]}
        frameloop="always"
        gl={{
          antialias: false,
          alpha: false,
          powerPreference: "high-performance",
          stencil: false,
          depth: true,
          preserveDrawingBuffer: false,
        }}
        camera={{ fov: 55, near: 0.1, far: 100, position: [0, 0, 6.5] }}
        onCreated={({ gl }) => {
          gl.setClearColor(new THREE.Color("#000000"), 1);
        }}
      >
        <ModeRenderer />
        <Post />
        <VisibilityPause />
      </Canvas>
    </div>
  );
}
