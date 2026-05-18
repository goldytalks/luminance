"use client";

import { useEffect, useState } from "react";
import {
  useStore,
  AUTO_CYCLE_MS,
  BRIGHTNESS_MIN,
  BRIGHTNESS_MAX,
  BRIGHTNESS_STEP,
} from "@/lib/store";
import { MODES, MODE_BY_INDEX, type ModeId } from "@/lib/modes";
import { useIdle } from "@/lib/useIdle";
import { toggleFullscreen, isFullscreen, subscribeFullscreen } from "@/lib/fullscreen";

export default function Overlay() {
  const currentMode = useStore((s) => s.currentMode);
  const overlayVisible = useStore((s) => s.overlayVisible);
  const autoCycle = useStore((s) => s.autoCycle);
  const brightness = useStore((s) => s.brightness);
  const setMode = useStore((s) => s.setMode);
  const toggleAutoCycle = useStore((s) => s.toggleAutoCycle);
  const toggleOverlay = useStore((s) => s.toggleOverlay);
  const setBrightness = useStore((s) => s.setBrightness);
  const bumpBrightness = useStore((s) => s.bumpBrightness);

  const idle = useIdle(4000);
  const [fs, setFs] = useState(false);

  // Cursor hide via body class while idle.
  useEffect(() => {
    if (idle) document.body.classList.add("idle");
    else document.body.classList.remove("idle");
    return () => document.body.classList.remove("idle");
  }, [idle]);

  // Track fullscreen state for the indicator chip.
  useEffect(() => {
    setFs(isFullscreen());
    return subscribeFullscreen(setFs);
  }, []);

  // Keyboard handlers. Mode keys cover 1..7. F is handled by the central
  // toggleFullscreen helper which knows about vendor-prefixed APIs.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (e.key >= "1" && e.key <= "7") {
        const n = parseInt(e.key, 10);
        const meta = MODE_BY_INDEX[n];
        if (meta) setMode(meta.id as ModeId);
        return;
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        toggleAutoCycle();
        return;
      }
      if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        toggleOverlay();
        return;
      }
      // Brightness: [ dims, ] brightens. Step is BRIGHTNESS_STEP. Shift to
      // step at 4x for a fast sweep.
      if (e.key === "[" || e.key === "{") {
        e.preventDefault();
        bumpBrightness(-(e.shiftKey ? 4 : 1) * BRIGHTNESS_STEP);
        return;
      }
      if (e.key === "]" || e.key === "}") {
        e.preventDefault();
        bumpBrightness((e.shiftKey ? 4 : 1) * BRIGHTNESS_STEP);
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setMode, toggleAutoCycle, toggleOverlay, bumpBrightness]);

  // Auto-cycle loop.
  useEffect(() => {
    if (!autoCycle) return;
    const id = window.setInterval(() => {
      const idx = MODES.findIndex((m) => m.id === useStore.getState().currentMode);
      const next = MODES[(idx + 1) % MODES.length];
      useStore.getState().setMode(next.id);
    }, AUTO_CYCLE_MS);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  // Visible state: hidden when idle OR when user toggled off.
  const visible = overlayVisible && !idle;

  return (
    <div
      aria-hidden={!visible}
      className={
        "pointer-events-none fixed inset-0 z-10 select-none font-mono " +
        "transition-opacity duration-700 " +
        (visible ? "opacity-100" : "opacity-0")
      }
    >
      {/* Top-left wordmark. */}
      <div className="absolute left-4 top-4 sm:left-6 sm:top-5 text-[10px] sm:text-[12px] text-white/70 tracking-[0.3em] uppercase">
        Luminance
      </div>

      {/* Top-right cluster: fullscreen toggle + brightness slider + cycle
          status. The fullscreen control is a real button so it works on
          browsers that block requestFullscreen from synthetic keydown
          events. The brightness slider is wired straight to the store so
          dragging it updates exposure on the next render frame. */}
      <div className="absolute right-4 top-4 sm:right-6 sm:top-5 flex items-center gap-3 sm:gap-4 text-[10px] sm:text-[12px]">
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label="Toggle fullscreen"
          aria-pressed={fs}
          className="pointer-events-auto rounded-sm border border-white/20 px-2 py-1 text-white/70 hover:border-white/60 hover:text-white transition-colors tracking-[0.2em] uppercase"
        >
          {fs ? "exit fullscreen" : "fullscreen"}
        </button>
        <div className="pointer-events-auto flex items-center gap-2">
          <label
            htmlFor="brightness-slider"
            className="text-white/50 tracking-[0.2em] uppercase select-none"
          >
            brt
          </label>
          <input
            id="brightness-slider"
            type="range"
            min={BRIGHTNESS_MIN}
            max={BRIGHTNESS_MAX}
            step={BRIGHTNESS_STEP}
            value={brightness}
            onChange={(e) => setBrightness(parseFloat(e.target.value))}
            aria-label="Brightness"
            className="w-20 sm:w-28 h-1 cursor-pointer accent-white/80"
            style={{ accentColor: "rgba(255,255,255,0.8)" }}
          />
          <span className="w-9 text-right tabular-nums text-white/60">
            {brightness.toFixed(2)}
          </span>
        </div>
        <span className="text-white/50 tracking-[0.2em] uppercase">
          {autoCycle ? "auto cycle on" : "manual"}
        </span>
      </div>

      {/* Mode selector along the bottom. Spacing scales with viewport so the
          seven labels stay readable on a narrow window and breathe on ultrawide. */}
      <div className="absolute bottom-16 sm:bottom-20 left-0 right-0 flex justify-center px-4">
        <ul className="pointer-events-auto flex items-end gap-3 sm:gap-6 md:gap-10 lg:gap-14">
          {MODES.map((m) => {
            const active = m.id === currentMode;
            return (
              <li key={m.id}>
                <button
                  onClick={() => setMode(m.id as ModeId)}
                  className={
                    "group flex flex-col items-center gap-1 px-1 py-2 transition-colors " +
                    (active
                      ? "text-white"
                      : "text-white/40 hover:text-white/80")
                  }
                  aria-pressed={active}
                  aria-label={`Switch to ${m.name}`}
                >
                  <span className="tabular-nums tracking-widest text-[9px] sm:text-[10px]">
                    {String(m.index).padStart(2, "0")}
                  </span>
                  <span className="uppercase tracking-[0.25em] sm:tracking-[0.35em] text-[11px] sm:text-[13px]">
                    {m.name}
                  </span>
                  <span
                    className={
                      "h-px w-8 sm:w-12 transition-all " +
                      (active ? "bg-white" : "bg-white/20 group-hover:bg-white/40")
                    }
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Bottom row. On narrow screens, hint and caption stack and shrink so
          they never overlap the selector above. */}
      <div className="absolute bottom-3 sm:bottom-5 left-4 right-4 sm:left-6 sm:right-6 flex flex-col sm:flex-row gap-1 sm:gap-4 items-center sm:items-end justify-between text-[10px] sm:text-[12px]">
        <div className="text-white/40 tracking-[0.2em] uppercase text-center sm:text-left">
          1 to 7 modes, F fullscreen, [ ] brightness, space auto cycle, H hide
        </div>
        <div className="text-white/40 max-w-[48ch] text-center sm:text-right">
          {MODES.find((m) => m.id === currentMode)?.caption}
        </div>
      </div>
    </div>
  );
}
