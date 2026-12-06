import { useEffect, useRef } from "react";

// Runs `flush` when the person leaves: the page is hidden (switching apps or
// tabs, locking the phone), the page closes, or this screen goes away inside
// the app. For screens that save a moment after the last edit: that last
// edit used to be dropped when you left inside the moment (cross-device
// audit, 2026-12-06). `flush` should save only if something is waiting.
export default function useFlushOnLeave(flush) {
  const ref = useRef(flush);
  ref.current = flush;
  useEffect(() => {
    const run = () => {
      try {
        const p = ref.current?.();
        if (p && typeof p.catch === "function") p.catch((e) => console.error(e));
      } catch (e) { console.error(e); }
    };
    const onVis = () => { if (document.visibilityState === "hidden") run(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", run);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", run);
      run();
    };
  }, []);
}
