import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";

const G = "#8CFF3D";

// Clear the number on the Home Screen icon (job 479): the app is open now.
function clearBadge() {
  try { navigator.clearAppBadge?.(); } catch { /* no badges */ }
  try { navigator.serviceWorker?.controller?.postMessage({ type: "sp-clear-badge" }); } catch { /* no worker */ }
}

// The black banner (job 479; plain black, Jay 2026-12-01): a lock-screen alert that arrives while
// Show Pilot is open slides in at the top in Show Pilot's own look. The phone
// still draws its own alert (it must); this is the in-app version.
// Fed by the service worker ({ type: "sp-alert", title, body, url }) or a
// window "sp-alert" event with the same detail.
export default function AlertBanner() {
  const navigate = useNavigate();
  const [alert, setAlert] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    const show = (d) => {
      if (!d || !d.title) return;
      setAlert({ title: String(d.title), body: String(d.body || ""), url: d.url || "/", key: Date.now() });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setAlert(null), 7000);
      if (document.visibilityState === "visible") clearBadge();
    };
    const fromWorker = (e) => { if (e.data?.type === "sp-alert") show(e.data); };
    const fromWindow = (e) => show(e.detail);
    const onVisible = () => { if (document.visibilityState === "visible") clearBadge(); };
    navigator.serviceWorker?.addEventListener("message", fromWorker);
    window.addEventListener("sp-alert", fromWindow);
    document.addEventListener("visibilitychange", onVisible);
    onVisible();
    return () => {
      navigator.serviceWorker?.removeEventListener("message", fromWorker);
      window.removeEventListener("sp-alert", fromWindow);
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(timer.current);
    };
  }, []);

  if (!alert) return null;
  const open = () => {
    setAlert(null);
    try {
      const u = new URL(alert.url, window.location.origin);
      if (u.origin === window.location.origin) navigate(u.pathname + u.search + u.hash);
    } catch { /* bad link: just close */ }
  };
  return (
    <div className="fixed inset-x-0 top-0 z-[200] flex justify-center px-3 pointer-events-none" style={{ paddingTop: "max(10px, env(safe-area-inset-top))" }}>
      <style>{`
        @keyframes sp-alert-in { from { transform: translateY(-120%); opacity: 0; } to { transform: none; opacity: 1; } }
        .sp-alert-in { animation: sp-alert-in 320ms cubic-bezier(.2,.9,.3,1.2); }
        @media (prefers-reduced-motion: reduce) { .sp-alert-in { animation: none; } }
      `}</style>
      <div key={alert.key} role="status" aria-live="polite"
        className="sp-alert-in pointer-events-auto w-full max-w-[440px] rounded-[18px] border flex items-center gap-3 pl-3 pr-1.5 py-3 cursor-pointer"
        style={{ background: "#000", borderColor: G + "40", boxShadow: "0 12px 40px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04)" }}
        onClick={open}>
        <img src="/app-icon-192.png?v=5" alt="" width={40} height={40} className="w-10 h-10 rounded-[10px] shrink-0" style={{ boxShadow: `0 0 0 1px ${G}55, 0 0 16px ${G}33` }} />
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-bold tracking-[0.16em] text-white/45">SHOW PILOT</div>
          <div className="text-[14.5px] font-semibold leading-snug" style={{ color: G }}>{alert.title}</div>
          {alert.body && <div className="text-[12.5px] text-white/60 leading-snug truncate">{alert.body}</div>}
        </div>
        <button type="button" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); setAlert(null); }}
          className="w-9 h-9 shrink-0 flex items-center justify-center text-white/45 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
