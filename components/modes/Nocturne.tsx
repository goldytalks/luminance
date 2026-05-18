"use client";

import FullscreenShader from "./FullscreenShader";
import { nocturneVert, nocturneFrag } from "@/shaders/nocturne";
import type { ModeProps } from "./types";

export default function Nocturne({ opacity }: ModeProps) {
  return (
    <FullscreenShader
      vertexShader={nocturneVert}
      fragmentShader={nocturneFrag}
      opacity={opacity}
    />
  );
}
