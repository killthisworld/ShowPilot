import React, { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { X } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT } from "@/lib/sceneStyle";

// /focus (Jay, 2026-12-04): leave this open in a browser tab. One big tile per
// Show Pilot chat: its job, what it is working on, and where it stands. Each
// chat writes its own row in chat_focus; only site admins can read it (the
// focus_list function), and a person who isn't one is sent home. Refreshes
// every few seconds and whenever the tab comes back into view.
const GREEN = "#8CFF3D", AMBER = "#F5B84B", BLUE = "#60A5FA", GRAY = "#a1a1aa";
const tone = (s) => {
  const v = String(s || "").toLowerCase();
  if (/wait|push|approv|blocked|ask|stuck/.test(v)) return AMBER;
  if (/ship|done|live|deploy/.test(v)) return BLUE;
  if (/idle|pause/.test(v)) return GRAY;
  return GREEN;
};
const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

export default function Focus() {
  const [ok, setOk] = useState(null);
  const [rows, setRows] = useState([]);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("focus_list");
    if (error) { console.error(error); return; }
    setRows(data || []);
  }, []);

  useEffect(() => {
    supabase.rpc("is_site_admin").then(({ data }) => setOk(data === true), () => setOk(false));
  }, []);
  useEffect(() => {
    if (!ok) return undefined;
    load();
    const t = setInterval(() => { load(); tick((n) => n + 1); }, 8000);
    const vis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [ok, load]);
  useEffect(() => {
    const prev = document.title;
    document.title = rows.length ? `${rows.length} chat${rows.length === 1 ? "" : "s"} · Focus` : "Focus";
    return () => { document.title = prev; };
  }, [rows.length]);

  if (ok === null) return <div className="min-h-screen bg-[#0b0b0c]" />;
  if (!ok) return <Navigate to="/" replace />;

  const hide = async (key) => {
    setRows((cur) => cur.filter((r) => r.chat_key !== key));
    const { error } = await supabase.rpc("focus_hide", { p_key: key });
    if (error) { console.error(error); load(); }
  };

  return (
    <div className="min-h-screen bg-[#0b0b0c] text-white px-6 py-6" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="flex items-baseline gap-3 mb-5">
        <h1 className="m-0 text-[28px] tracking-[0.06em] font-bold" style={{ fontFamily: SCENE_FONT }}>FOCUS</h1>
        <span className="text-[14px] text-white/45">What each open chat is working on</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-[16px] text-white/50">No chats yet. Each chat adds its tile when it starts a task.</p>
      ) : (
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))" }}>
          {rows.map((r) => {
            const c = tone(r.status);
            return (
              <div key={r.chat_key} className="relative rounded-[20px] p-5 flex flex-col gap-3" style={{ background: "#121214", border: `1.5px solid ${c}66` }}>
                <button type="button" onClick={() => hide(r.chat_key)} aria-label="Remove this tile" className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center text-white/35 hover:text-white hover:bg-white/10"><X className="w-4 h-4" /></button>
                <div className="flex items-center gap-2 pr-8">
                  {r.job ? <span className="text-[13px] font-extrabold tracking-[0.1em] text-white/60">JOB {r.job}</span> : null}
                  <span className="text-[11px] font-extrabold tracking-[0.1em] rounded-full px-2.5 py-1" style={{ background: c + "22", color: c }}>{String(r.status || "").toUpperCase()}</span>
                </div>
                <div className="text-[26px] leading-[1.15] font-extrabold text-white" style={{ fontFamily: SCENE_FONT, letterSpacing: "0.01em" }}>{r.title}</div>
                <div className="flex items-center gap-2 text-[13px] text-white/45 mt-auto">
                  <span className="truncate">{r.chat_name || "Chat"}</span>
                  <span className="ml-auto whitespace-nowrap">{ago(r.updated_at)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
