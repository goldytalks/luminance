"use client";

import FullscreenShader from "./FullscreenShader";
import { emberVert, emberFrag } from "@/shaders/ember";
import type { ModeProps } from "./types";

export default function Ember({ opacity }: ModeProps) {
  return (
    <FullscreenShader
      vertexShader={emberVert}
      fragmentShader={emberFrag}
      opacity={opacity}
    />
  );
}
