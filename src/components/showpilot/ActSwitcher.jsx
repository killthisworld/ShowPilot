import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, MapPin, Music, Users } from "lucide-react";
import { useActs, pickAct } from "@/lib/acts";
import { useVenues, pickVenue } from "@/lib/venues";
import { ACCOUNT_TYPE_STYLES, accountTypeOf } from "@/lib/accountTypeStyle";
import { usePreferences } from "@/hooks/usePreferences";
import { SCENE_MONO } from "@/lib/sceneStyle";

// "Viewing as" (job 518; was the act / venue chips of job 73 and 509). For a
// venue account with several venues, or a manager with several acts: the one
// the whole app is running as, with its own banner and picture, and a
// Roster menu to switch to another one, to all of them together, or to the
// Roster in Me. One-venue and one-act accounts never see it.
//   compact: just the Roster button (for a header row, e.g. desktop Calendar).
export default function ActSwitcher({ className = "", compact = false }) {
  const navigate = useNavigate();
  const { multi, acts, current } = useActs();
  const v = useVenues();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const btn = useRef(null);
  const menuEl = useRef(null);
  const [at, setAt] = useState(null);
  // The menu opens on top of the whole page (job 524): it used to sit inside
  // the bar and slid behind the calendar under it.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = btn.current?.getBoundingClientRect();
      if (r) setAt({ top: r.bottom + 8, right: Math.max(12, window.innerWidth - r.right) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => {
      if (box.current?.contains(e.target) || menuEl.current?.contains(e.target)) return;
      setOpen(false);
    };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const { preferences } = usePreferences();
  // Only the profiles that run several venues or acts (job 522): techs save
  // acts in My Templates too, but never get a Roster.
  const type = accountTypeOf(preferences);
  const actsOk = (type === "manager" || type === "band") && multi;
  const venuesOk = type === "venue" && v.multi;
  if (!actsOk && !venuesOk) return null;
  const isVenue = venuesOk;
  const color = isVenue ? ACCOUNT_TYPE_STYLES.venue?.color || "#60A5FA" : ACCOUNT_TYPE_STYLES.band?.color || "#F87171";
  const list = isVenue
    ? v.venues.map((x) => ({ key: x.id, name: x.name, logo: x.logo, banner: x.banner }))
    : acts.map((a) => ({ key: a.name, name: a.name, logo: a.photo_url, banner: a.banner_url }));
  const selKey = isVenue ? v.current : current;
  const sel = list.find((x) => x.key === selKey) || null;
  const pick = (key) => { setOpen(false); if (isVenue) pickVenue(key); else pickAct(key); };
  const allLabel = isVenue ? "All venues together" : "All acts together";
  const Glyph = isVenue ? MapPin : Music;
  const avatar = (it, size) => (
    <span className="shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-[#151515]" style={{ width: size, height: size, border: `2px solid ${color}`, color }}>
      {it?.logo ? <img src={it.logo} alt="" className="w-full h-full object-cover" /> : it ? <Glyph className="w-1/2 h-1/2" /> : <Users className="w-1/2 h-1/2" />}
    </span>
  );

  const menu = open && at && createPortal(
    <div ref={menuEl} className="fixed z-[90] w-[290px] max-w-[calc(100vw-24px)] max-h-[70vh] overflow-y-auto rounded-[14px] border border-[#2a2a2a] bg-[#141414] shadow-2xl p-1.5" role="menu" aria-label="Roster"
      style={{ top: at.top, right: at.right, fontFamily: "Inter, system-ui, sans-serif" }}>
      {list.map((it) => {
        const on = it.key === selKey;
        return (
          <button key={it.key} type="button" role="menuitemradio" aria-checked={on} onClick={() => pick(it.key)}
            className="w-full min-h-[52px] rounded-[10px] px-2.5 flex items-center gap-2.5 text-left" style={{ background: on ? color + "1a" : "transparent" }}>
            {avatar(it, 36)}
            <span className="flex-1 min-w-0 text-[14.5px] font-semibold text-white truncate">{it.name}</span>
            {on && <Check className="w-4 h-4 shrink-0" style={{ color: "#8CFF3D" }} />}
          </button>
        );
      })}
      <div className="h-px bg-[#232323] my-1.5 mx-1" />
      <button type="button" role="menuitemradio" aria-checked={!sel} onClick={() => pick("")} className="w-full h-11 rounded-[10px] px-3 flex items-center justify-between text-[14px] font-semibold text-white" style={{ background: !sel ? color + "1a" : "transparent" }}>
        {allLabel}{!sel && <Check className="w-4 h-4" style={{ color: "#8CFF3D" }} />}
      </button>
      <button type="button" role="menuitem" onClick={() => { setOpen(false); navigate("/roster"); }} className="w-full h-11 rounded-[10px] px-3 text-left text-[14px] font-semibold text-white/70">Manage roster</button>
    </div>,
    document.body,
  );
  const rosterBtn = (cls = "") => (
    <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
      className={`h-11 pl-1.5 pr-3 rounded-[11px] inline-flex items-center gap-2 font-bold text-[14px] text-white ${cls}`} style={{ background: "rgba(13,13,13,0.8)", border: `1.5px solid ${color}` }}>
      {avatar(sel, 30)}
      <span className="max-w-[160px] truncate">{compact ? (sel ? sel.name : isVenue ? "All venues" : "All acts") : "Roster"}</span>
      <ChevronDown className="w-4 h-4 shrink-0" />
    </button>
  );

  if (compact) {
    return <div ref={box} className={`relative ${className}`} style={{ fontFamily: "Inter, system-ui, sans-serif" }}>{rosterBtn()}{menu}</div>;
  }
  return (
    <div className={className} style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div ref={box} className="relative isolate rounded-[16px] border flex items-center gap-3 px-3 py-3 min-h-[76px]" style={{ borderColor: color + "55", background: sel?.banner ? "#111" : `linear-gradient(110deg, ${color}2e, #111 70%)` }}>
        {sel?.banner && (
          <span aria-hidden="true" className="absolute inset-0 -z-10 rounded-[16px] overflow-hidden">
            <img src={sel.banner} alt="" className="w-full h-full object-cover" />
            <span className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(13,13,13,0.92) 0%, rgba(13,13,13,0.6) 55%, rgba(13,13,13,0.2))" }} />
          </span>
        )}
        {avatar(sel, 52)}
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] tracking-[0.16em]" style={{ fontFamily: SCENE_MONO, color }}>{sel ? "VIEWING AS" : "VIEWING"}</span>
          <span className="block text-[19px] font-bold text-white leading-tight truncate">{sel ? sel.name : allLabel}</span>
        </span>
        {rosterBtn("shrink-0")}
        {menu}
      </div>
    </div>
  );
}
