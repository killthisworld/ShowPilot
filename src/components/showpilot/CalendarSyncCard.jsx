import React, { useEffect, useRef, useState } from "react";
import { CalendarPlus, Plug } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { siteOrigin } from "@/lib/siteUrl";

// Calendars for every profile (job 411): two buttons. Connect Google Calendar
// opens Google (sign in if needed) and adds the person's private Show Pilot
// calendar - every event they create or are linked into. Connect Apple /
// Outlook does the same in Apple Calendar on an iPhone, iPad or Mac, and in
// Outlook (Microsoft sign-in) everywhere else. Their calendar app keeps
// checking it, so new and changed events show up on their own.
// The feed: api/calendar.js; the token: supabase/calendar_feed_migration.sql.
const isApple = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent || "");

export default function CalendarSyncCard({ accent = "#8CFF3D", className = "", small = false }) {
  const [token, setToken] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.rpc("get_my_calendar_feed").then(({ data, error }) => {
      if (!alive) return;
      if (error || !data) { setFailed(true); return; }
      setToken(data);
    });
    return () => { alive = false; };
  }, []);

  const host = siteOrigin().replace(/^https?:\/\//, ""); // showpilot.space (job 523)
  const feed = token ? `${host}/cal/${token}.ics` : "";
  const google = token ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${feed}`)}` : undefined;
  const other = !token ? undefined : isApple()
    ? `webcal://${feed}`
    : `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(`https://${feed}`)}&name=${encodeURIComponent("Show Pilot")}`;
  const off = token ? "" : "pointer-events-none opacity-50";

  return (
    <section aria-label="Connect your calendar" className={`rounded-xl border flex flex-col ${small ? "p-2 gap-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.6)]" : "p-3 gap-2"} ${className}`} style={{ background: "#111", borderColor: accent + "44", fontFamily: "Inter, system-ui, sans-serif" }}>
      <a href={google} target="_blank" rel="noopener noreferrer" aria-disabled={!token}
        className={`${small ? "h-9 text-[12.5px] gap-1.5" : "h-11 text-[15px] gap-2"} rounded-lg flex items-center justify-center font-bold text-[#0d0d0d] ${off}`} style={{ background: accent }}>
        <CalendarPlus className={small ? "w-3.5 h-3.5" : "w-4 h-4"} /> Connect Google Calendar
      </a>
      <a href={other} target={isApple() ? undefined : "_blank"} rel="noopener noreferrer" aria-disabled={!token}
        className={`${small ? "h-9 text-[12.5px] gap-1.5" : "h-11 text-[15px] gap-2"} rounded-lg flex items-center justify-center font-bold text-white border border-[#2a2a2a] bg-[#181818] ${off}`}>
        <CalendarPlus className={small ? "w-3.5 h-3.5" : "w-4 h-4"} style={{ color: accent }} /> Connect Apple / Outlook
      </a>
      {failed && <p className="m-0 text-[12px] text-red-300/90 text-center">Couldn't reach your calendar. Close Settings and try again.</p>}
    </section>
  );
}

// A small plug icon that opens the two calendar options (Jay, 2026-12-04).
// placement "rail": a rail tab above the Show Pilot logo (desktop, calendar
// page only), the menu opens to its right. placement "header": a round icon at
// the top right of the calendar header (phones), the menu drops down.
export function CalendarConnect({ placement = "header", accent = "#8CFF3D" }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const rail = placement === "rail";
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Connect your calendar"
        aria-expanded={open}
        title="Connect your calendar"
        className={rail ? "w-11 h-11 rounded-[11px] flex items-center justify-center border border-[#2a2a2a] bg-[#151515] text-white/70 hover:text-white" : "w-9 h-9 rounded-full flex items-center justify-center border border-[#2a2a2a] bg-[#151515] text-white/70 hover:text-white"}
        style={open ? { color: accent, borderColor: accent + "88" } : undefined}
      >
        <Plug className="w-[18px] h-[18px]" />
      </button>
      {open && (
        <div className={`absolute z-[60] w-[232px] ${rail ? "left-full bottom-0 ml-3" : "right-0 top-full mt-2"}`}>
          <CalendarSyncCard accent={accent} small />
        </div>
      )}
    </div>
  );
}
