"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { DEFAULT_MODE, type ModeId } from "./modes";

export const TRANSITION_MS = 1500;
export const AUTO_CYCLE_MS = 5 * 60 * 1000; // 5 minutes per mode on a wall display

// Brightness multiplier applied on top of each mode's base exposure. 1.0 is
// the default look; 0.3 dims everything aggressively for very dark rooms,
// 1.7 brightens for daytime viewing.
export const BRIGHTNESS_MIN = 0.3;
export const BRIGHTNESS_MAX = 1.7;
export const BRIGHTNESS_STEP = 0.05;
export const BRIGHTNESS_DEFAULT = 1.0;

type State = {
  currentMode: ModeId;
  previousMode: ModeId | null;
  transitionStart: number; // performance.now() ms, 0 if no transition
  overlayVisible: boolean;
  autoCycle: boolean;
  brightness: number;
};

type Actions = {
  setMode: (id: ModeId) => void;
  finishTransition: () => void;
  setOverlayVisible: (v: boolean) => void;
  toggleAutoCycle: () => void;
  toggleOverlay: () => void;
  setBrightness: (v: number) => void;
  bumpBrightness: (delta: number) => void;
};

export type Store = State & Actions;

function clampBrightness(v: number) {
  if (Number.isNaN(v)) return BRIGHTNESS_DEFAULT;
  return Math.min(BRIGHTNESS_MAX, Math.max(BRIGHTNESS_MIN, v));
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      currentMode: DEFAULT_MODE,
      previousMode: null,
      transitionStart: 0,
      overlayVisible: true,
      autoCycle: false,
      brightness: BRIGHTNESS_DEFAULT,

      setMode: (id) => {
        const { currentMode } = get();
        if (id === currentMode) return;
        set({
          previousMode: currentMode,
          currentMode: id,
          transitionStart:
            typeof performance !== "undefined" ? performance.now() : Date.now(),
        });
      },

      finishTransition: () => {
        set({ previousMode: null, transitionStart: 0 });
      },

      setOverlayVisible: (v) => set({ overlayVisible: v }),
      toggleOverlay: () => set({ overlayVisible: !get().overlayVisible }),
      toggleAutoCycle: () => set({ autoCycle: !get().autoCycle }),
      setBrightness: (v) => set({ brightness: clampBrightness(v) }),
      bumpBrightness: (delta) =>
        set({ brightness: clampBrightness(get().brightness + delta) }),
    }),
    {
      name: "luminance-state-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        currentMode: s.currentMode,
        autoCycle: s.autoCycle,
        brightness: s.brightness,
      }),
    },
  ),
);
