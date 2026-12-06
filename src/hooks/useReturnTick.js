import { useEffect, useState } from "react";

// A number that goes up each time the person comes back to Show Pilot (the
// tab or app back in front after a few seconds away). Lists put it in their
// load effect, so what was added or changed on the other device shows up
// without a reload (cross-device audit, 2026-12-06).
export default function useReturnTick(minAway = 3000) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let awayAt = 0;
    const away = () => { awayAt = Date.now(); };
    const back = () => { if (awayAt && Date.now() - awayAt >= minAway) setTick((n) => n + 1); awayAt = 0; };
    const onVis = () => (document.visibilityState === "hidden" ? away() : back());
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", away);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", away);
      window.removeEventListener("focus", back);
    };
  }, [minAway]);
  return tick;
}
