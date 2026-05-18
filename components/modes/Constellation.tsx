"use client";

import FullscreenShader from "./FullscreenShader";
import { constellationVert, constellationFrag } from "@/shaders/constellation";
import type { ModeProps } from "./types";

export default function Constellation({ opacity }: ModeProps) {
  return (
    <FullscreenShader
      vertexShader={constellationVert}
      fragmentShader={constellationFrag}
      opacity={opacity}
    />
  );
}
