"use client";

import { useEffect } from "react";
import { useStore, AUTO_CYCLE_MS } from "@/lib/store";
import { MODES, MODE_BY_INDEX, type ModeId } from "@/lib/modes";
import { useIdle } from "@/lib/useIdle";

export default function Overlay() {
  const currentMode = useStore((s) => s.currentMode);
  const overlayVisible = useStore((s) => s.overlayVisible);
  const autoCycle = useStore((s) => s.autoCycle);
  const setMode = useStore((s) => s.setMode);
  const toggleAutoCycle = useStore((s) => s.toggleAutoCycle);
  const toggleOverlay = useStore((s) => s.toggleOverlay);

  const idle = useIdle(4000);

  // Cursor hide via body class while idle.
  useEffect(() => {
    if (idle) document.body.classList.add("idle");
    else document.body.classList.remove("idle");
    return () => document.body.classList.remove("idle");
  }, [idle]);

  // Keyboard handlers.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Avoid clobbering text inputs (there are none in this app, but be safe).
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (e.key >= "1" && e.key <= "5") {
        const n = parseInt(e.key, 10);
        const meta = MODE_BY_INDEX[n];
        if (meta) setMode(meta.id as ModeId);
        return;
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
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
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setMode, toggleAutoCycle, toggleOverlay]);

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
        "pointer-events-none fixed inset-0 z-10 select-none font-mono text-[12px] " +
        "transition-opacity duration-700 " +
        (visible ? "opacity-100" : "opacity-0")
      }
    >
      {/* Top-left wordmark. */}
      <div className="absolute left-6 top-5 text-white/70 tracking-[0.3em] uppercase">
        Luminance
      </div>

      {/* Top-right status line. */}
      <div className="absolute right-6 top-5 text-white/50 tracking-[0.2em] uppercase">
        {autoCycle ? "auto cycle on" : "manual"}
      </div>

      {/* Mode selector along the bottom edge. */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
        <ul className="pointer-events-auto flex items-end gap-8">
          {MODES.map((m) => {
            const active = m.id === currentMode;
            return (
              <li key={m.id}>
                <button
                  onClick={() => setMode(m.id as ModeId)}
                  className={
                    "group flex flex-col items-center gap-1 px-2 py-2 transition-colors " +
                    (active
                      ? "text-white"
                      : "text-white/40 hover:text-white/80")
                  }
                  aria-pressed={active}
                  aria-label={`Switch to ${m.name}`}
                >
                  <span className="tabular-nums tracking-widest text-[10px]">
                    {String(m.index).padStart(2, "0")}
                  </span>
                  <span className="uppercase tracking-[0.35em] text-[13px]">
                    {m.name}
                  </span>
                  <span
                    className={
                      "h-px w-12 transition-all " +
                      (active ? "bg-white" : "bg-white/20 group-hover:bg-white/40")
                    }
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Bottom corners: keybinds and current mode caption. */}
      <div className="absolute bottom-5 left-6 text-white/40 tracking-[0.2em] uppercase">
        1 to 5 modes, F fullscreen, space auto cycle, H hide
      </div>
      <div className="absolute bottom-5 right-6 max-w-[40ch] text-right text-white/40">
        {MODES.find((m) => m.id === currentMode)?.caption}
      </div>
    </div>
  );
}
