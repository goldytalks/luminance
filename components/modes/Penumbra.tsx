"use client";

import FullscreenShader from "./FullscreenShader";
import { penumbraVert, penumbraFrag } from "@/shaders/penumbra";
import type { ModeProps } from "./types";

export default function Penumbra({ opacity }: ModeProps) {
  return (
    <FullscreenShader
      vertexShader={penumbraVert}
      fragmentShader={penumbraFrag}
      opacity={opacity}
    />
  );
}
