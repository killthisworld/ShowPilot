import React, { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { X, ChevronUp, ChevronDown } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT } from "@/lib/sceneStyle";

// /focus (Jay, 2026-12-04): leave this open in a browser tab. One big tile per
// Show Pilot chat: its job, what it is working on, and where it stands. Each
// chat writes its own row in chat_focus; only site admins can read it (the
// focus_list function), and a person who isn't one is sent home. Refreshes
// every few seconds and whenever the tab comes back into view.
const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

// The task line takes the colour of where the job stands: orange while it is
// being worked on, yellow once it is waiting for a push, green once shipped.
const STATUS_COLOR = {
  working: "#FF8A1F",
  "waiting for push": "#FFD426",
  shipped: "#4ADE80",
};
const colorOf = (status) => STATUS_COLOR[String(status || "").trim().toLowerCase()] || "rgba(255,255,255,0.45)";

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
    // Wait for the saved sign-in to be restored first, and try twice, so a slow
    // start doesn't look like "not an admin" and bounce this page to the home screen.
    let off = false;
    (async () => {
      for (let i = 0; i < 3 && !off; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await supabase.auth.getSession();
        // eslint-disable-next-line no-await-in-loop
        const { data, error } = await supabase.rpc("is_site_admin");
        if (data === true) { if (!off) setOk(true); return; }
        if (!error && i === 2) break;
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 1200));
      }
      if (!off) setOk(false);
    })();
    return () => { off = true; };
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

  const move = async (key, dir) => {
    const { error } = await supabase.rpc("focus_move", { p_key: key, p_dir: dir });
    if (error) console.error(error);
    load();
  };

  // A narrow vertical list, sized to sit beside the chat list in the Claude
  // app: the chat's own name first, then what it is working on.
  return (
    <div className="min-h-screen bg-[#0b0b0c] text-white px-3 py-4" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="flex items-baseline gap-2 px-1 mb-3">
        <h1 className="m-0 text-[20px] tracking-[0.06em] font-bold" style={{ fontFamily: SCENE_FONT }}>FOCUS</h1>
        <span className="text-[12px] text-white/40">what each chat is working on</span>
      </div>
      {rows.length === 0 ? (
        <p className="px-1 text-[14px] text-white/50">No chats yet. Each chat adds its row when it starts a task.</p>
      ) : (
        <div className="flex flex-col gap-1">
          {rows.map((r, i) => (
            <div key={r.chat_key} className="group relative flex items-center gap-2 rounded-[10px] pl-3 pr-2 py-2" style={{ background: "#121214", border: "1px solid #26262a", borderLeft: `3px solid ${colorOf(r.status)}` }}>
              <div className="flex-1 min-w-0 flex flex-col">
                <div className="flex items-baseline gap-2">
                  <span className="flex-1 min-w-0 truncate text-[15px] leading-tight font-bold text-white">{r.chat_name || "Chat"}</span>
                  <span className="text-[10.5px] text-white/30 whitespace-nowrap">{ago(r.updated_at)}</span>
                </div>
                <div className="text-[13px] leading-snug font-semibold break-words" style={{ color: colorOf(r.status) }}>{r.title}</div>
              </div>
              <div className="flex flex-col shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button type="button" disabled={i === 0} onClick={() => move(r.chat_key, -1)} aria-label="Move up" className="w-6 h-4 flex items-center justify-center text-white/45 hover:text-white disabled:opacity-20"><ChevronUp className="w-4 h-4" /></button>
                <button type="button" disabled={i === rows.length - 1} onClick={() => move(r.chat_key, 1)} aria-label="Move down" className="w-6 h-4 flex items-center justify-center text-white/45 hover:text-white disabled:opacity-20"><ChevronDown className="w-4 h-4" /></button>
              </div>
              <button type="button" onClick={() => hide(r.chat_key)} aria-label="Remove this row" className="w-6 h-6 rounded-full flex items-center justify-center text-white/30 hover:text-white hover:bg-white/10 shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100"><X className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
