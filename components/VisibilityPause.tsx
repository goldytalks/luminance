"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

// Pauses the R3F render loop while the tab is hidden. This stops GPU work and
// eliminates wall-clock drift in shader time, since THREE.Clock keeps counting
// elapsed time but no draws happen.
export default function VisibilityPause() {
  const set = useThree((s) => s.set);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    const onChange = () => {
      if (document.hidden) {
        set({ frameloop: "never" });
      } else {
        set({ frameloop: "always" });
        invalidate();
      }
    };
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      // Restore default on unmount.
      set({ frameloop: "always" });
    };
  }, [set, invalidate]);

  return null;
}
