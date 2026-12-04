import React, { useEffect, useMemo, useRef, useState } from "react";
import { GripVertical, Plus, Trash2, AlertTriangle, Check } from "lucide-react";
import { SCENE_MONO } from "@/lib/sceneStyle";
import { memberLook } from "@/lib/customPositions";
import { stageIconSvg } from "@/lib/stageIcons";
import { actInputRows, routingFrom, blankRow, addedSince, busOf, useInputRouting, saveInputRouting, rowKey } from "@/lib/inputRouting";

const G = "#8CFF3D";
const RED = "#F05252";
const mono = { fontFamily: SCENE_MONO };

// The input list on the stage plot page (job 516), for the audio engineer:
// "What they sent" (the act's own, read only) or "My routing" (his copy:
// drag rows to the channel he patched, every name and mic his to type, add
// his own inputs, the console, who's on monitors or IEM). Saved on his
// account by act name, so the next time they play it's already here.
export default function InputRouting({ act, members, getInstruments, colors }) {
  const actName = act?.band_name || "";
  const theirs = useMemo(() => actInputRows(members, getInstruments), [members, getInstruments]);
  const { routing: saved, lastConsole, firstName, ready } = useInputRouting(actName);
  const [r, setR] = useState(saved);
  const [view, setView] = useState(saved ? "mine" : "theirs");
  const [err, setErr] = useState("");
  const [savedTick, setSavedTick] = useState(false);
  // Pick up the saved copy when it arrives (or the act changes), never over
  // what's being typed.
  const loadedFor = useRef(null);
  useEffect(() => {
    if (!ready || loadedFor.current === actName) return;
    loadedFor.current = actName;
    setR(saved);
    setView(saved ? "mine" : "theirs");
  }, [ready, actName, saved]);

  // Each change saves on its own, a moment after the last keystroke.
  const timer = useRef(null);
  const put = (next) => {
    setR(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const e = await saveInputRouting(actName, next);
      setErr(e || "");
      if (!e) { setSavedTick(true); setTimeout(() => setSavedTick(false), 1400); }
    }, 600);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const start = () => { const n = routingFrom(theirs, lastConsole); put(n); setView("mine"); };
  const startOver = () => { const n = routingFrom(theirs, r?.console || lastConsole); put({ ...n, buses: r?.buses || {} }); };
  const setRow = (id, patch) => put({ ...r, rows: r.rows.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const removeRow = (id) => put({ ...r, rows: r.rows.filter((x) => x.id !== id) });
  const addRow = () => put({ ...r, rows: [...r.rows, blankRow()] });
  const added = r ? addedSince(r, theirs) : [];
  const takeAdded = () => put({ ...r, rows: [...r.rows, ...added.map((a) => ({ ...blankRow(), input: a.input, mic: a.mic, p48: a.p48, member: a.member, key: a.key }))], seen: [...new Set([...(r.seen || []), ...added.map((a) => a.key)])] });
  const skipAdded = () => put({ ...r, seen: [...new Set([...(r.seen || []), ...added.map((a) => a.key)])] });

  // Drag a row by its handle to the channel it's patched on.
  const listRef = useRef(null);
  const [drag, setDrag] = useState(null); // { id, from, to }
  const onGrab = (e, id, from) => {
    e.preventDefault();
    const rows = [...listRef.current.querySelectorAll("[data-row]")];
    const tops = rows.map((el) => el.getBoundingClientRect());
    const move = (ev) => {
      const y = ev.clientY;
      let to = tops.findIndex((b) => y < b.top + b.height / 2);
      if (to < 0) to = tops.length - 1;
      setDrag({ id, from, to });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDrag((d) => {
        if (d && d.to !== d.from) { const list = [...r.rows]; const [it] = list.splice(d.from, 1); list.splice(d.to, 0, it); put({ ...r, rows: list }); }
        return null;
      });
    };
    setDrag({ id, from, to: from });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const shownRows = r?.rows ? (drag ? (() => { const l = [...r.rows]; const [it] = l.splice(drag.from, 1); l.splice(drag.to, 0, it); return l; })() : r.rows) : [];

  // Who hears what, by name; tap a name to move them to the other side.
  const people = members.map((m, i) => ({ m, name: (m.name || "").trim() || `Member ${i + 1}`, look: memberLook(m, getInstruments, colors) }));
  const buses = r?.buses || {};
  const sideOf = (p) => busOf(p.m, p.name, view === "mine" ? buses : null);
  const flip = (p) => { if (view !== "mine" || !r) return; const now = sideOf(p); put({ ...r, buses: { ...buses, [p.name]: now === "IEM" ? "Monitor" : "IEM" } }); };
  const colorOf = (member) => people.find((p) => p.name === member)?.look.color || "#CBD5E1";

  const cell = "min-h-[40px] bg-transparent text-white text-[14px] px-1.5 rounded-[6px] focus:outline-none focus:bg-[#0b0b0b] focus:ring-1 focus:ring-[#8CFF3D]/60 min-w-0";
  const routeName = firstName ? `${firstName}'s routing` : "My routing";
  return (
    <div className="flex flex-col gap-3 pb-6">
      <div role="radiogroup" aria-label="Which input list" className="grid grid-cols-2 gap-1.5 p-1 rounded-[12px] bg-[#161616] border border-[#262626]">
        {[["theirs", "What they sent"], ["mine", "My routing"]].map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={view === k} onClick={() => { if (k === "mine" && !r) start(); else setView(k); }}
            className="min-h-[44px] rounded-[9px] text-[14px] font-semibold"
            style={view === k ? { border: `1px solid ${G}`, background: G + "1f", color: G } : { border: "1px solid transparent", color: "rgba(255,255,255,0.7)" }}>{label}</button>
        ))}
      </div>

      {view === "theirs" ? (
        <>
          <p className="text-[12.5px] text-white/50 leading-snug -mt-1">As {actName || "the act"} sent it.{r ? "" : " Tap My routing to make it yours."}</p>
          <ListHead />
          <div className="rounded-[12px] border border-[#262626] overflow-hidden">
            {theirs.length ? theirs.map((x, i) => (
              <div key={i} className="grid items-center gap-1.5 px-1.5 min-h-[40px] border-t border-[#1d1d1d] first:border-t-0" style={{ gridTemplateColumns: "30px minmax(0,1fr) 92px 40px", background: i % 2 ? "#111" : "#141414" }}>
                <span className="text-[14px] font-bold text-white" style={mono}>{i + 1}</span>
                <span className="flex items-center gap-1.5 min-w-0"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorOf(x.member) }} /><span className="text-[14px] font-semibold truncate">{x.input}</span></span>
                <span className="text-[13px] text-white/75 truncate">{x.mic || "-"}</span>
                <span className="text-[11px]" style={{ ...mono, color: G }}>{x.p48 ? "48V" : ""}</span>
              </div>
            )) : <p className="p-3 text-[13px] text-white/45">They haven't listed any inputs.</p>}
          </div>
        </>
      ) : r && (
        <>
          <p className="text-[12.5px] text-white/50 leading-snug -mt-1">Drag to the channel you patched; every name and mic is yours to type.</p>
          <label className="flex items-center gap-2.5 min-h-[48px] px-3 rounded-[12px] border border-[#262626] bg-[#141414]">
            <img src="/pdf/console.jpg" alt="Console" className="w-[54px] h-[26px] object-contain shrink-0" />
            <input value={r.console || ""} onChange={(e) => put({ ...r, console: e.target.value.slice(0, 60) })} placeholder="Which console (e.g. Midas M32)" aria-label="Console used"
              className="flex-1 min-w-0 h-10 bg-transparent text-white text-[15px] font-semibold placeholder:text-white/30 focus:outline-none" />
          </label>
          {added.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-[12px] border px-3 py-2.5" style={{ borderColor: "#5a4614", background: "#1f1405" }} role="status">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "#fbbf24" }} />
              <div className="flex-1 text-[13px] leading-snug" style={{ color: "#fde68a" }}>
                They've added {added.map((a) => a.input).join(", ")} since you routed.
                <div className="flex gap-3 mt-1.5">
                  <button type="button" onClick={takeAdded} className="min-h-[32px] font-semibold underline underline-offset-2">Add at ch {r.rows.length + 1}{added.length > 1 ? `–${r.rows.length + added.length}` : ""}</button>
                  <button type="button" onClick={skipAdded} className="min-h-[32px] text-white/55">Leave it</button>
                </div>
              </div>
            </div>
          )}
          <ListHead edit />
          <div ref={listRef} className="rounded-[12px] border border-[#262626] overflow-hidden">
            {shownRows.map((x, i) => {
              const mineRow = !x.key;
              return (
                <div key={x.id} data-row className="grid items-center gap-1 pl-1 pr-0.5 min-h-[44px] border-t border-[#1d1d1d] first:border-t-0"
                  style={{ gridTemplateColumns: "30px minmax(0,1fr) 92px 40px 28px 26px", background: drag?.id === x.id ? "#1f2a17" : i % 2 ? "#111" : "#141414" }}>
                  <span className="text-[14px] font-bold text-center" style={{ ...mono, color: mineRow ? G : "#fff" }}>{i + 1}</span>
                  <span className="flex items-center gap-1 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: mineRow ? "#CBD5E1" : colorOf(x.member) }} />
                    <input value={x.input} onChange={(e) => setRow(x.id, { input: e.target.value.slice(0, 40) })} placeholder="Input" aria-label={`Channel ${i + 1} input`} className={cell + " flex-1 font-semibold"} />
                  </span>
                  <input value={x.mic} onChange={(e) => setRow(x.id, { mic: e.target.value.slice(0, 30) })} placeholder="Mic / DI" aria-label={`Channel ${i + 1} mic`} className={cell + " text-[13px] text-white/85"} />
                  <button type="button" onClick={() => setRow(x.id, { p48: !x.p48 })} aria-pressed={!!x.p48} aria-label={`Channel ${i + 1} phantom power`}
                    className="h-8 rounded-[6px] text-[11px] font-bold border" style={x.p48 ? { ...mono, color: G, borderColor: G + "88", background: G + "14" } : { ...mono, color: "rgba(255,255,255,0.3)", borderColor: "#2c2c2c" }}>48V</button>
                  <button type="button" onClick={() => removeRow(x.id)} aria-label={`Remove channel ${i + 1}`} className="h-9 flex items-center justify-center text-white/30 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                  <button type="button" onPointerDown={(e) => onGrab(e, x.id, i)} aria-label={`Move channel ${i + 1}`} className="h-10 flex items-center justify-center text-white/40 touch-none cursor-grab"><GripVertical className="w-4 h-4" /></button>
                </div>
              );
            })}
            {!shownRows.length && <p className="p-3 text-[13px] text-white/45">No inputs yet. Add one below.</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={addRow} className="min-h-[44px] rounded-[10px] border border-dashed border-[#3a3a3a] text-[14px] font-semibold flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" />Add input</button>
            <button type="button" onClick={startOver} className="min-h-[44px] rounded-[10px] border border-[#333] text-[13.5px] font-semibold text-white/70">Start over from theirs</button>
          </div>
        </>
      )}

      {/* Monitors (red) | IEM (green): each name in their stage color with their instrument. */}
      {people.length > 0 && (
        <div className="grid grid-cols-2 rounded-[12px] border border-[#262626] overflow-hidden">
          {[["Monitor", "MONITORS", RED, "#141010"], ["IEM", "IEM", G, "#10140d"]].map(([side, label, col, bg], c) => (
            <div key={side} className="p-3 flex flex-col gap-1.5" style={{ background: bg, borderRight: c === 0 ? "1px solid #262626" : "none" }}>
              <span className="text-[11.5px] font-bold tracking-[0.14em] pb-1.5 border-b border-[#333]" style={{ ...mono, color: col }}>{label}</span>
              {people.filter((p) => sideOf(p) === side).map((p) => (
                <button key={p.name} type="button" onClick={() => flip(p)} disabled={view !== "mine"} className="min-h-[34px] flex items-center gap-2 text-left text-[14px] font-semibold disabled:cursor-default" style={{ color: p.look.color }}>
                  <span aria-hidden="true" className="block [&>svg]:w-full [&>svg]:h-full shrink-0" style={{ width: 18, height: 18 }} dangerouslySetInnerHTML={{ __html: stageIconSvg(p.look.icon, p.look.color, 18) }} />
                  {p.name}
                </button>
              ))}
              {!people.some((p) => sideOf(p) === side) && <span className="text-[12.5px] text-white/30">No one</span>}
            </div>
          ))}
        </div>
      )}
      {view === "mine" && people.some((p) => !sideOf(p)) && (
        <p className="text-[12px] text-white/45 -mt-1">Not said yet: {people.filter((p) => !sideOf(p)).map((p) => (
          <button key={p.name} type="button" onClick={() => put({ ...r, buses: { ...buses, [p.name]: "Monitor" } })} className="underline underline-offset-2 mr-2" style={{ color: p.look.color }}>{p.name}</button>
        ))}</p>
      )}
      {view === "mine" && r && (
        <p className="flex items-center gap-1.5 text-[12.5px]" style={{ color: err ? "#f87171" : "rgba(217,245,196,0.8)" }}>
          {err ? err : <><Check className="w-3.5 h-3.5" style={{ color: G, opacity: savedTick ? 1 : 0.6 }} />Kept with {actName || "this act"}. The next time they play, it's already here.</>}
        </p>
      )}
      {!ready && <span className="sr-only">Loading your routing</span>}
    </div>
  );
}

function ListHead({ edit = false }) {
  return (
    <div className="grid gap-1 px-1.5 -mb-1.5 text-[9.5px] text-white/45" style={{ ...mono, gridTemplateColumns: edit ? "30px minmax(0,1fr) 92px 40px 28px 26px" : "30px minmax(0,1fr) 92px 40px" }}>
      <span className="text-center">CH</span><span>INPUT</span><span>MIC / DI</span><span>48V</span>
    </div>
  );
}

export { rowKey };
