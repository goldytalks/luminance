"use client";

// Cross-browser fullscreen helpers. WebKit (Safari, older Chrome) and older
// Edge still need vendor prefixes; the W3C-spec method exists on every modern
// browser but the prefixed forms are the only thing that works on Safari iPad
// and some older versions. We do not silently swallow errors any more; the
// browser may reject a fullscreen request for permissions or sandbox reasons,
// and a one-line console warning makes that visible during debugging.

type DocLike = Document & {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
};

type ElLike = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

export function isFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  const d = document as DocLike;
  return !!(
    d.fullscreenElement ||
    d.webkitFullscreenElement ||
    d.mozFullScreenElement ||
    d.msFullscreenElement
  );
}

export function toggleFullscreen(): void {
  if (typeof document === "undefined") return;
  const d = document as DocLike;
  const el = (document.documentElement as ElLike) ?? null;
  if (!el) return;

  if (!isFullscreen()) {
    const req =
      el.requestFullscreen ||
      el.webkitRequestFullscreen ||
      el.mozRequestFullScreen ||
      el.msRequestFullscreen;
    if (!req) {
      console.warn("Fullscreen API not supported in this browser.");
      return;
    }
    try {
      const out = req.call(el);
      if (out && typeof (out as Promise<void>).catch === "function") {
        (out as Promise<void>).catch((err) =>
          console.warn("Fullscreen request rejected:", err),
        );
      }
    } catch (err) {
      console.warn("Fullscreen request threw:", err);
    }
  } else {
    const exit =
      d.exitFullscreen ||
      d.webkitExitFullscreen ||
      d.mozCancelFullScreen ||
      d.msExitFullscreen;
    if (!exit) return;
    try {
      const out = exit.call(d);
      if (out && typeof (out as Promise<void>).catch === "function") {
        (out as Promise<void>).catch((err) =>
          console.warn("Fullscreen exit rejected:", err),
        );
      }
    } catch (err) {
      console.warn("Fullscreen exit threw:", err);
    }
  }
}

export function subscribeFullscreen(cb: (fs: boolean) => void): () => void {
  const handler = () => cb(isFullscreen());
  document.addEventListener("fullscreenchange", handler);
  document.addEventListener("webkitfullscreenchange", handler);
  document.addEventListener("mozfullscreenchange", handler);
  document.addEventListener("MSFullscreenChange", handler);
  return () => {
    document.removeEventListener("fullscreenchange", handler);
    document.removeEventListener("webkitfullscreenchange", handler);
    document.removeEventListener("mozfullscreenchange", handler);
    document.removeEventListener("MSFullscreenChange", handler);
  };
}
