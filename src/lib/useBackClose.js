import { useEffect, useRef } from "react";

// A full-screen window over a page (the stage plot, the 3D stage, a gear
// window...) closes with the phone's back gesture / the browser's back
// button, and leaves you on the page you opened it from (job 562). Without
// this, back skipped the page and went to the one before it.
//
// While the window is open it adds one history entry (same address, a marker
// in its state). Back pops that entry, which closes the window. Closing it
// any other way (its X / back arrow) steps back over that entry, so history
// ends where it started. Each window has its own marker, so a window opened
// over another closes on its own.
let seq = 0;

export function useBackClose(onClose, enabled = true) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined;
    const key = `spLayer${++seq}`;
    const mark = Date.now();
    let pushed = false;
    try { window.history.pushState({ ...(window.history.state || {}), [key]: mark }, ""); pushed = true; } catch { /* fine */ }
    const ours = () => window.history.state?.[key] === mark;
    const onPop = () => { if (!ours()) closeRef.current?.(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Closed from inside (not by back): drop our entry, unless the page
      // has already moved on (a link was followed).
      if (pushed && ours()) { try { window.history.back(); } catch { /* fine */ } }
    };
  }, [enabled]);
}
