"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { DEFAULT_MODE, type ModeId } from "./modes";

export const TRANSITION_MS = 1500;
export const AUTO_CYCLE_MS = 5 * 60 * 1000; // 5 minutes per mode on a wall display

type State = {
  currentMode: ModeId;
  previousMode: ModeId | null;
  transitionStart: number; // performance.now() ms, 0 if no transition
  overlayVisible: boolean;
  autoCycle: boolean;
};

type Actions = {
  setMode: (id: ModeId) => void;
  finishTransition: () => void;
  setOverlayVisible: (v: boolean) => void;
  toggleAutoCycle: () => void;
  toggleOverlay: () => void;
};

export type Store = State & Actions;

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      currentMode: DEFAULT_MODE,
      previousMode: null,
      transitionStart: 0,
      overlayVisible: true,
      autoCycle: false,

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
    }),
    {
      name: "luminance-state-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        currentMode: s.currentMode,
        autoCycle: s.autoCycle,
      }),
    },
  ),
);
