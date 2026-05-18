"use client";

import FullscreenShader from "./FullscreenShader";
import { auroraVert, auroraFrag } from "@/shaders/aurora";
import type { ModeProps } from "./types";

export default function Aurora({ opacity }: ModeProps) {
  return (
    <FullscreenShader
      vertexShader={auroraVert}
      fragmentShader={auroraFrag}
      opacity={opacity}
    />
  );
}
