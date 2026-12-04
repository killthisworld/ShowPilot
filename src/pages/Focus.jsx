import React, { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { X, RotateCcw } from "lucide-react";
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

// Layout (Jay, 2026-12-04): every box can be dragged anywhere and resized from
// any of its four corners. Positions are remembered in this browser only.
const LS = "focus-layout-v1";
const LS_TITLE = "focus-title-v1";
const readTitle = () => { try { return localStorage.getItem(LS_TITLE) ?? "FOCUS"; } catch { return "FOCUS"; } };
const GRID = 8, MIN_W = 160, MIN_H = 56, DEF_W = 320, DEF_H = 72, GAP = 8;
const snap = (n) => Math.round(n / GRID) * GRID;
const readLayout = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
const CORNERS = [
  { id: "nw", sx: -1, sy: -1, cls: "left-0 top-0 cursor-nwse-resize" },
  { id: "ne", sx: 1, sy: -1, cls: "right-0 top-0 cursor-nesw-resize" },
  { id: "sw", sx: -1, sy: 1, cls: "left-0 bottom-0 cursor-nesw-resize" },
  { id: "se", sx: 1, sy: 1, cls: "right-0 bottom-0 cursor-nwse-resize" },
  { id: "n", sx: 0, sy: -1, cls: "left-4 right-4 top-0 h-2 cursor-ns-resize", edge: true },
  { id: "s", sx: 0, sy: 1, cls: "left-4 right-4 bottom-0 h-2 cursor-ns-resize", edge: true },
  { id: "e", sx: 1, sy: 0, cls: "right-0 top-4 bottom-4 w-2 cursor-ew-resize", edge: true },
  { id: "w", sx: -1, sy: 0, cls: "left-0 top-4 bottom-4 w-2 cursor-ew-resize", edge: true },
];

export default function Focus() {
  const [ok, setOk] = useState(null);
  const [rows, setRows] = useState([]);
  const [, tick] = useState(0);
  const [layout, setLayout] = useState(readLayout);
  const drag = useRef(null);
  const [title, setTitle] = useState(readTitle);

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
    document.title = `${title.trim() || "Focus"}${rows.length ? ` · ${rows.length}` : ""}`;
    return () => { document.title = prev; };
  }, [rows.length, title]);

  if (ok === null) return <div className="min-h-screen bg-[#0b0b0c]" />;
  if (!ok) return <Navigate to="/" replace />;

  const hide = async (key) => {
    setRows((cur) => cur.filter((r) => r.chat_key !== key));
    const { error } = await supabase.rpc("focus_hide", { p_key: key });
    if (error) { console.error(error); load(); }
  };

  const boxOf = (r, i) => ({ x: GAP, y: GAP + i * (DEF_H + GAP), w: DEF_W, h: DEF_H, ...(layout[r.chat_key] || {}) });
  const save = (next) => { setLayout(next); try { localStorage.setItem(LS, JSON.stringify(next)); } catch { /* private window */ } };

  const start = (e, r, i, mode, corner) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { key: r.chat_key, mode, corner, px: e.clientX, py: e.clientY, box: boxOf(r, i) };
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py, b = d.box;
    let { x, y, w, h } = b;
    if (d.mode === "move") { x = b.x + dx; y = b.y + dy; }
    else {
      if (d.corner.sx > 0) w = b.w + dx; else if (d.corner.sx < 0) { w = b.w - dx; x = b.x + dx; }
      if (d.corner.sy > 0) h = b.h + dy; else if (d.corner.sy < 0) { h = b.h - dy; y = b.y + dy; }
      if (w < MIN_W) { if (d.corner.sx < 0) x -= MIN_W - w; w = MIN_W; }
      if (h < MIN_H) { if (d.corner.sy < 0) y -= MIN_H - h; h = MIN_H; }
    }
    setLayout((cur) => ({ ...cur, [d.key]: { x: Math.max(0, snap(x)), y: Math.max(0, snap(y)), w: snap(w), h: snap(h) } }));
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setLayout((cur) => { try { localStorage.setItem(LS, JSON.stringify(cur)); } catch { /* ignore */ } return cur; });
  };
  const resetLayout = () => save({});
  const canvasH = Math.max(200, ...rows.map((r, i) => { const b = boxOf(r, i); return b.y + b.h + 80; }));

  // A narrow vertical list, sized to sit beside the chat list in the Claude
  // app: the chat's own name first, then what it is working on.
  return (
    <div className="min-h-screen bg-[#0b0b0c] text-white px-3 py-4" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="flex items-baseline gap-2 px-1 mb-3">
        <input
          value={title}
          onChange={(e) => { setTitle(e.target.value); try { localStorage.setItem(LS_TITLE, e.target.value); } catch { /* ignore */ } }}
          aria-label="Page title"
          placeholder="Title"
          size={Math.max(5, title.length + 1)}
          className="m-0 min-w-0 max-w-[60%] bg-transparent border-0 outline-none text-[20px] tracking-[0.06em] font-bold text-white rounded px-1 -mx-1 hover:bg-white/5 focus:bg-white/10"
          style={{ fontFamily: SCENE_FONT }}
        />
        <span className="text-[12px] text-white/40 flex-1">click the title to rename · drag a box · drag a corner to resize</span>
        <button type="button" onClick={resetLayout} aria-label="Reset layout" title="Reset layout" className="w-7 h-7 rounded-full flex items-center justify-center text-white/35 hover:text-white hover:bg-white/10"><RotateCcw className="w-3.5 h-3.5" /></button>
      </div>
      {rows.length === 0 ? (
        <p className="px-1 text-[14px] text-white/50">No chats yet. Each chat adds its row when it starts a task.</p>
      ) : (
        <div className="relative" style={{ height: canvasH }} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {rows.map((r, i) => {
            const b = boxOf(r, i);
            return (
              <div
                key={r.chat_key}
                onPointerDown={(e) => start(e, r, i, "move")}
                className="group absolute rounded-[10px] pl-3 pr-8 py-2 overflow-hidden cursor-grab active:cursor-grabbing select-none"
                style={{ left: b.x, top: b.y, width: b.w, height: b.h, background: "#121214", border: "1px solid #26262a", touchAction: "none", zIndex: drag.current?.key === r.chat_key ? 5 : 1 }}
              >
                <div className="flex items-baseline gap-2">
                  <span className="flex-1 min-w-0 truncate text-[17px] leading-tight font-bold text-white">{r.chat_name || "Chat"}</span>
                  <span className="text-[10.5px] text-white/30 whitespace-nowrap">{ago(r.updated_at)}</span>
                </div>
                <div className="mt-1 pl-2 text-[13px] leading-snug text-emerald-300/90 break-words" style={{ borderLeft: "2px solid #34d399" }}>{r.title}</div>
                <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => hide(r.chat_key)} aria-label="Remove this row" className="absolute top-5 right-2 w-6 h-6 rounded-full flex items-center justify-center text-white/30 hover:text-white hover:bg-white/10 opacity-0 group-hover:opacity-100 focus:opacity-100"><X className="w-3.5 h-3.5" /></button>
                {CORNERS.map((c) => (
                  <span key={c.id} onPointerDown={(e) => start(e, r, i, "resize", c)} className={`absolute ${c.edge ? "" : "w-3.5 h-3.5"} ${c.cls} ${c.edge ? "" : "opacity-0 group-hover:opacity-100"}`} style={{ touchAction: "none" }}>
                    {!c.edge && <span className="absolute inset-0 m-auto w-1.5 h-1.5 rounded-full bg-white/50" />}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
