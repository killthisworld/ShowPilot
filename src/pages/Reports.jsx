import React, { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT } from "@/lib/sceneStyle";

// /reports (Jay, 2026-12-04): the "Report a problem" inbox. Admin-only, like
// /focus: reads go through reports_list(), changes through report_update().
const GREEN = "#8CFF3D", AMBER = "#F5B84B", BLUE = "#60A5FA";
const STATUS = { new: { t: "New", c: AMBER }, open: { t: "Looking into it", c: BLUE }, done: { t: "Done", c: GREEN } };
const when = (t) => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

function Report({ r, onSave }) {
  const [note, setNote] = useState(r.note || "");
  const dirty = note !== (r.note || "");
  const st = STATUS[r.status] || STATUS.new;
  return (
    <div className="rounded-[14px] border border-[#26262a] bg-[#101012] p-4 flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-extrabold tracking-[0.1em] rounded-full px-2 py-0.5" style={{ color: "#0b0b0c", background: st.c }}>{st.t.toUpperCase()}</span>
        <span className="text-[13px] text-white/60">{when(r.created_at)}</span>
        {r.account_type && <span className="text-[12px] text-white/40">{r.account_type}</span>}
        <span className="flex-1" />
        <span className="text-[13px] text-white/70 break-all">{r.email || "no email"}</span>
      </div>
      <p className="m-0 text-[15px] text-white whitespace-pre-wrap break-words">{r.message}</p>
      <div className="text-[12px] text-white/40 break-all">{r.page}{r.device ? ` · ${r.device}` : ""}</div>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Your note (only you see this)" className="w-full rounded-[10px] bg-[#111] border border-[#26262a] text-white text-[14px] p-2.5 resize-none outline-none focus:border-[#8CFF3D]" />
      <div className="flex items-center gap-2 flex-wrap">
        {Object.entries(STATUS).map(([k, v]) => (
          <button key={k} type="button" onClick={() => onSave(r, k, note)} className="h-9 px-4 rounded-full text-[13px] font-bold border" style={r.status === k ? { background: v.c, color: "#0b0b0c", borderColor: v.c } : { color: "rgba(255,255,255,0.7)", borderColor: "#333" }}>{v.t}</button>
        ))}
        {dirty && <button type="button" onClick={() => onSave(r, r.status, note)} className="h-9 px-4 rounded-full text-[13px] font-bold" style={{ background: "#fff", color: "#0b0b0c" }}>Save note</button>}
      </div>
    </div>
  );
}

export default function Reports() {
  const [ok, setOk] = useState(null);
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState("active");

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("reports_list");
    if (error) { console.error(error); return; }
    setRows(data || []);
  }, []);

  useEffect(() => {
    let off = false;
    (async () => {
      for (let i = 0; i < 3 && !off; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await supabase.auth.getSession();
        // eslint-disable-next-line no-await-in-loop
        const { data } = await supabase.rpc("is_site_admin");
        if (data === true) { if (!off) setOk(true); return; }
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 1200));
      }
      if (!off) setOk(false);
    })();
    return () => { off = true; };
  }, []);
  useEffect(() => { if (ok) load(); }, [ok, load]);
  useEffect(() => {
    const prev = document.title;
    const n = rows.filter((r) => r.status === "new").length;
    document.title = n ? `(${n}) Reports` : "Reports";
    return () => { document.title = prev; };
  }, [rows]);

  if (ok === null) return <div className="min-h-screen bg-[#0b0b0c]" />;
  if (!ok) return <Navigate to="/" replace />;

  const save = async (r, status, note) => {
    setRows((cur) => cur.map((x) => (x.id === r.id ? { ...x, status, note: note.trim() || null } : x)));
    const { error } = await supabase.rpc("report_update", { p_id: r.id, p_status: status, p_note: note });
    if (error) { console.error(error); load(); }
  };
  const shown = rows.filter((r) => (filter === "active" ? r.status !== "done" : filter === "done" ? r.status === "done" : true));

  return (
    <div className="min-h-screen bg-[#0b0b0c] text-white px-4 py-5" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="max-w-2xl mx-auto flex flex-col gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="m-0 text-[28px] tracking-[0.05em] font-bold" style={{ fontFamily: SCENE_FONT }}>REPORTS</h1>
          <span className="text-[13px] text-white/40">problems users have sent</span>
        </div>
        <div className="flex gap-2">
          {[["active", "Open"], ["done", "Done"], ["all", "All"]].map(([k, t]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className="h-9 px-4 rounded-full text-[13px] font-bold border" style={filter === k ? { background: GREEN, color: "#0b0b0c", borderColor: GREEN } : { color: "rgba(255,255,255,0.7)", borderColor: "#333" }}>{t}</button>
          ))}
        </div>
        {shown.length === 0 ? <p className="text-[14px] text-white/50">Nothing here.</p> : shown.map((r) => <Report key={r.id + r.status} r={r} onSave={save} />)}
      </div>
    </div>
  );
}
