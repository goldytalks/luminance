"use client";

import { useReducer } from "react";
import { useStore, TRANSITION_MS } from "@/lib/store";
import type { ModeId } from "@/lib/modes";
import Nocturne from "./modes/Nocturne";
import Penumbra from "./modes/Penumbra";
import Ember from "./modes/Ember";
import Lattice from "./modes/Lattice";
import Aurora from "./modes/Aurora";
import Solstice from "./modes/Solstice";
import Constellation from "./modes/Constellation";
import { useFrame } from "@react-three/fiber";

// One props-driven entry per mode. Each component takes a numeric opacity that
// drives its material(s) for the crossfade.
function renderMode(id: ModeId, opacity: number) {
  switch (id) {
    case "nocturne":
      return <Nocturne key="nocturne" opacity={opacity} />;
    case "penumbra":
      return <Penumbra key="penumbra" opacity={opacity} />;
    case "ember":
      return <Ember key="ember" opacity={opacity} />;
    case "lattice":
      return <Lattice key="lattice" opacity={opacity} />;
    case "aurora":
      return <Aurora key="aurora" opacity={opacity} />;
    case "solstice":
      return <Solstice key="solstice" opacity={opacity} />;
    case "constellation":
      return <Constellation key="constellation" opacity={opacity} />;
  }
}

// Drives the crossfade. While previousMode is set and transitionStart > 0:
//   - previous mode opacity goes 1 -> 0 across TRANSITION_MS
//   - current mode opacity goes 0 -> 1 across TRANSITION_MS
// When the transition completes, the previous mode is unmounted.
//
// Opacities are computed directly from store state at render time so the very
// first frame after a mode swap shows the previous mode at full alpha and the
// new mode at zero. A useFrame tick forces a re-render each frame while the
// transition is active; when it ends, the loop goes idle.
export default function ModeRenderer() {
  const currentMode = useStore((s) => s.currentMode);
  const previousMode = useStore((s) => s.previousMode);
  const transitionStart = useStore((s) => s.transitionStart);
  const finishTransition = useStore((s) => s.finishTransition);

  const [, tick] = useReducer((n: number) => (n + 1) % 1000000, 0);

  useFrame(() => {
    if (!previousMode || transitionStart <= 0) return;
    const t = (performance.now() - transitionStart) / TRANSITION_MS;
    if (t >= 1) {
      finishTransition();
    } else {
      tick();
    }
  });

  let curOp = 1;
  let prevOp = 0;
  if (previousMode && transitionStart > 0) {
    const t = Math.min(1, (performance.now() - transitionStart) / TRANSITION_MS);
    const e = t * t * (3 - 2 * t);
    curOp = e;
    prevOp = 1 - e;
  }

  return (
    <>
      {previousMode ? renderMode(previousMode, prevOp) : null}
      {renderMode(currentMode, curOp)}
    </>
  );
}
