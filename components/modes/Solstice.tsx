"use client";

import FullscreenShader from "./FullscreenShader";
import { solsticeVert, solsticeFrag } from "@/shaders/solstice";
import type { ModeProps } from "./types";

export default function Solstice({ opacity }: ModeProps) {
  return (
    <FullscreenShader
      vertexShader={solsticeVert}
      fragmentShader={solsticeFrag}
      opacity={opacity}
    />
  );
}
