import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, AlertTriangle, Check, ChevronUp, ChevronDown } from "lucide-react";
import { SwipeRemove } from "@/components/showpilot/StageEditor";
import { inkOn, positionColor, STAGE_POSITIONS } from "@/lib/stagePositions";
import { useCustomPositions } from "@/lib/customPositions";
import { SCENE_MONO } from "@/lib/sceneStyle";
import { memberLook } from "@/lib/customPositions";
import { stageIconSvg } from "@/lib/stageIcons";
import { actInputRows, routingFrom, blankRow, addedSince, busOf, useInputRouting, saveInputRouting, rowKey, channelNumbers } from "@/lib/inputRouting";

const G = "#8CFF3D";
const RED = "#F05252";
const mono = { fontFamily: SCENE_MONO };
// "Mic" / "DI" alone says nothing an engineer would type: a channel starts
// empty, his to fill in (job 563).
const generic = (m) => /^(mic|di)$/i.test(String(m || "").trim());

// The input list on the stage plot page (job 516), for the audio engineer:
// "What they sent" (the act's own, read only) or "My routing" (his copy:
// channel numbers set as he adds inputs, every name and mic his to type, add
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
    // Older routings came with "Mic" / "DI" in every channel: clear them once
    // (job 563); anything typed after that is kept as typed.
    setR(saved && !saved.mics_cleared ? { ...saved, mics_cleared: true, rows: (saved.rows || []).map((x) => (generic(x.mic) ? { ...x, mic: "" } : x)) } : saved);
    setView(saved ? "mine" : "theirs");
  }, [ready, actName, saved]);

  // Each change saves on its own, a moment after the last keystroke.
  const timer = useRef(null);
  // The last edit not yet saved: closing the stage or switching apps saves it
  // too (cross-device audit: closing within the half second lost it).
  const pending = useRef(null);
  const put = (next) => {
    setR(next);
    pending.current = { actName, next };
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      pending.current = null;
      const e = await saveInputRouting(actName, next);
      setErr(e || "");
      if (!e) { setSavedTick(true); setTimeout(() => setSavedTick(false), 1400); }
    }, 600);
  };
  useEffect(() => {
    const flush = () => {
      clearTimeout(timer.current);
      const p = pending.current;
      pending.current = null;
      if (p) saveInputRouting(p.actName, p.next).catch(() => {});
    };
    const onVis = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", flush); flush(); };
  }, []);
  // The Save key beside the console (Jay, Dec 5): saves the list now and says so.
  const [saving, setSaving] = useState("idle"); // idle | saving | saved | error
  const saveNow = async () => {
    if (!r) return;
    clearTimeout(timer.current);
    pending.current = null;
    setSaving("saving");
    const e = await saveInputRouting(actName, r);
    setErr(e || "");
    setSaving(e ? "error" : "saved");
    setTimeout(() => setSaving("idle"), 2000);
  };

  const blankMics = (n) => ({ ...n, mics_cleared: true, rows: n.rows.map((x) => (generic(x.mic) ? { ...x, mic: "" } : x)) });
  const start = () => { const n = blankMics(routingFrom(theirs, lastConsole)); put(n); setView("mine"); };
  const startOver = () => { const n = blankMics(routingFrom(theirs, r?.console || lastConsole)); put({ ...n, buses: r?.buses || {} }); };
  const setRow = (id, patch) => put({ ...r, rows: r.rows.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const removeRow = (id) => put({ ...r, rows: r.rows.filter((x) => x.id !== id) });
  // Add an input on any channel number (job 564): it goes in order, with that
  // number, so there's no need for blanks to reach ch 24.
  const [addCh, setAddCh] = useState("");
  const addRow = () => {
    const want = Number(addCh) > 0 ? Math.min(Number(addCh), 256) : 0;
    const nums = channelNumbers(r.rows);
    const next = (nums[nums.length - 1] || 0) + 1;
    const row = want && want !== next ? { ...blankRow(), ch: want } : blankRow();
    const at = want ? nums.findIndex((n) => n > want) : -1;
    const rows = [...r.rows];
    if (at < 0) rows.push(row); else rows.splice(at, 0, row);
    put({ ...r, rows });
    setAddCh("");
  };
  const added = r ? addedSince(r, theirs) : [];
  const takeAdded = () => put({ ...r, rows: [...r.rows, ...added.map((a) => ({ ...blankRow(), input: a.input, mic: generic(a.mic) ? "" : a.mic, p48: a.p48, member: a.member, key: a.key }))], seen: [...new Set([...(r.seen || []), ...added.map((a) => a.key)])] });
  const skipAdded = () => put({ ...r, seen: [...new Set([...(r.seen || []), ...added.map((a) => a.key)])] });

  const listRef = useRef(null);
  // Channels picked by their numbers (job 564): green outline; a color then
  // goes on all of them. The colors are the engineer's own instrument colors
  // from the stage plot ("What do they play?"), plus any color.
  const [picked, setPicked] = useState([]);
  const togglePick = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const custom = useCustomPositions();
  const palette = useMemo(() => {
    const seen = new Set();
    return [...STAGE_POSITIONS.map((p) => ({ label: p.label, color: positionColor(p.key, colors) })), ...(custom || []).map((p) => ({ label: p.label, color: p.color }))]
      .filter((p) => p.color && !seen.has(p.color.toUpperCase()) && seen.add(p.color.toUpperCase()));
  }, [colors, custom]);
  // Up / down in the color bar (job 567): the selected channels move one
  // place together, keeping their shape; at the top or bottom they stay.
  const movePicked = (dir) => {
    const rows = [...r.rows];
    const sel = (x) => picked.includes(x.id);
    const idx = rows.map((x, i) => (sel(x) ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return;
    if (dir < 0 && idx[0] === 0) return;
    if (dir > 0 && idx[idx.length - 1] === rows.length - 1) return;
    const strip = ({ ch, ...x }) => x; // moved channels take their new place's number
    const order = dir < 0 ? idx : [...idx].reverse();
    order.forEach((i) => { const j = i + dir; const a = rows[i], b = rows[j]; rows[j] = strip(a); rows[i] = strip(b); });
    put({ ...r, rows });
  };
  const paintPicked = (c) => { put({ ...r, rows: r.rows.map((x) => (picked.includes(x.id) ? { ...x, color: c } : x)) }); setPicked([]); };
  // Hold a channel's number (job 566): a dotted outline appears and the
  // channel can be dragged to a new place; tapping it again, or anywhere
  // outside it, ends that. A plain tap still selects it for a color.
  const [moving, setMoving] = useState(null); // the channel in move mode
  const [drag, setDrag] = useState(null); // { id, from, to } while dragging
  const holdRef = useRef(null);
  const dragFrom = (e, id, from) => {
    const rows = [...listRef.current.querySelectorAll("[data-row]")];
    const tops = rows.map((el) => el.getBoundingClientRect());
    const y0 = e.clientY;
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientY - y0) < 6) return;
      moved = true;
      let to = tops.findIndex((b) => ev.clientY < b.top + b.height / 2);
      if (to < 0) to = tops.length - 1;
      setDrag({ id, from, to });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setDrag((d) => {
        if (d && d.to !== d.from) { const list = [...r.rows]; const [it] = list.splice(d.from, 1); const { ch, ...m } = it; list.splice(d.to, 0, m); put({ ...r, rows: list }); }
        return null;
      });
      if (!moved) setMoving(null); // tapped it again: done moving
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const numDown = (e, id, from) => {
    e.stopPropagation();
    if (moving === id) { e.preventDefault(); dragFrom(e, id, from); return; }
    const held = { done: false };
    holdRef.current = held;
    const t = setTimeout(() => {
      held.done = true;
      setPicked((l) => l.filter((x) => x !== id));
      setMoving(id);
      try { navigator.vibrate?.(15); } catch { /* fine */ }
      dragFrom(e, id, from);
    }, 380);
    const cancel = () => { clearTimeout(t); window.removeEventListener("pointerup", cancel); window.removeEventListener("pointercancel", cancel); };
    window.addEventListener("pointerup", cancel);
    window.addEventListener("pointercancel", cancel);
  };
  const numClick = (id) => {
    if (holdRef.current?.done) { holdRef.current = null; return; } // that was a hold
    if (moving) { setMoving(null); return; }
    togglePick(id);
  };
  // A tap anywhere outside the moving channel ends move mode.
  useEffect(() => {
    if (!moving) return undefined;
    const off = (e) => { if (!e.target.closest?.(`[data-row-id="${moving}"]`)) setMoving(null); };
    window.addEventListener("pointerdown", off, true);
    return () => window.removeEventListener("pointerdown", off, true);
  }, [moving]);
  const shownRows = r?.rows ? (drag ? (() => { const l = [...r.rows]; const [it] = l.splice(drag.from, 1); l.splice(drag.to, 0, it); return l; })() : r.rows) : [];
  // While typing (the keyboard is up), the color bar steps aside (job 566).
  const [typing, setTyping] = useState(false);

  // Who hears what, by name; tap a name to move them to the other side.
  const people = members.map((m, i) => ({ m, name: (m.name || "").trim() || `Member ${i + 1}`, look: memberLook(m, getInstruments, colors) }));
  const buses = r?.buses || {};
  // Monitors / IEM just follow the stage plot (job 565): read only here, set
  // on each member's IEM / Monitor in the stage plot.
  const sideOf = (p) => busOf(p.m, p.name, null);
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
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 min-h-[48px] px-2.5 rounded-[12px] border border-[#262626] bg-[#141414] min-w-0">
              <img src="/pdf/console.jpg" alt="Console" className="w-[44px] h-[22px] object-contain shrink-0" />
              <input value={r.console || ""} onChange={(e) => put({ ...r, console: e.target.value.slice(0, 60) })} placeholder="Console" aria-label="Console used"
                className="flex-1 min-w-0 h-10 bg-transparent text-white text-[16px] sm:text-[15px] font-semibold placeholder:text-white/30 focus:outline-none" />
            </label>
            <button type="button" onClick={saveNow} disabled={saving === "saving"} className="min-h-[48px] rounded-[12px] font-bold text-[15px] flex items-center justify-center gap-1.5 disabled:opacity-60"
              style={saving === "error" ? { border: "1px solid #f87171", color: "#f87171" } : saving === "saved" ? { border: `1px solid ${G}`, color: G, background: G + "14" } : { background: G, color: "#0d0d0d" }}>
              {saving === "saved" ? <><Check className="w-4 h-4" />Saved</> : saving === "saving" ? "Saving…" : saving === "error" ? "Try again" : "Save"}
            </button>
          </div>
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
          {/* Channel strips (job 563): each channel a colored strip, like a
              console's scribble strips laid on their side. Tap its number for
              selecting (several at once for one color), swipe left to delete. */}
          <div ref={listRef} className="flex flex-col gap-1">
            {(() => { const chs = channelNumbers(shownRows); return shownRows.map((x, i) => {
              const n = chs[i];
              const mineRow = !x.key;
              const col = x.color || (mineRow ? "#3F3F46" : colorOf(x.member));
              const ink = inkOn(col);
              const soft = ink === "#ffffff" ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.14)";
              const mic = x.mic || "";
              return (
                <div key={x.id} data-row data-row-id={x.id} onFocus={(e) => setTyping(e.target.tagName === "INPUT")} onBlur={() => setTyping(false)}>
                  <SwipeRemove onRemove={() => removeRow(x.id)} label={`channel ${n}`} actionLabel="Delete">
                    <div className="grid items-stretch min-h-[46px] rounded-xl overflow-hidden"
                      style={{ gridTemplateColumns: "58px minmax(0,1fr) 96px 46px", background: col, color: ink, outline: moving === x.id ? "2.5px dashed #fff" : "none", outlineOffset: -3, opacity: drag && drag.id !== x.id ? 0.8 : 1 }}>
                      <button type="button" onClick={() => numClick(x.id)} onPointerDown={(e) => numDown(e, x.id, i)} onContextMenu={(e) => e.preventDefault()}
                        aria-label={moving === x.id ? `Channel ${n}: drag to move, tap when done` : `Channel ${n}: tap to select, hold to move`} aria-pressed={picked.includes(x.id)}
                        className="flex items-center justify-center text-[16px] font-bold select-none touch-none bg-[#0d0d0d] rounded-l-xl"
                        style={{ ...mono, color: col === "#3F3F46" ? "#fff" : col, boxShadow: picked.includes(x.id) ? `inset 0 0 0 2.5px ${G}` : "none" }}>{n}</button>
                      <input value={x.input} onChange={(e) => setRow(x.id, { input: e.target.value.slice(0, 40) })} placeholder="Input" aria-label={`Channel ${n} input`}
                        className="min-w-0 bg-transparent px-2.5 text-[15px] font-bold focus:outline-none" style={{ color: ink, caretColor: ink }} />
                      <input value={mic} onChange={(e) => setRow(x.id, { mic: e.target.value.slice(0, 30) })} aria-label={`Channel ${n} mic or DI`}
                        className="min-w-0 my-1.5 mr-1 rounded-md px-2 text-[13.5px] font-semibold focus:outline-none" style={{ background: soft, color: ink, caretColor: ink }} />
                      <button type="button" onClick={() => setRow(x.id, { p48: !x.p48 })} aria-pressed={!!x.p48} aria-label={`Channel ${n} phantom power`}
                        className="my-1.5 mr-1.5 rounded-md text-[11px] font-bold flex items-center justify-center gap-1" style={{ ...mono, background: "#0d0d0d", color: x.p48 ? "#FBBF24" : "rgba(255,255,255,0.35)" }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: x.p48 ? "#FBBF24" : "#3a3a3a", boxShadow: x.p48 ? "0 0 6px #FBBF24" : "none" }} />48V
                      </button>
                    </div>
                  </SwipeRemove>
                </div>
              );
            }); })()}
            {!shownRows.length && <p className="p-3 text-[13px] text-white/45">No inputs yet. Add one below.</p>}
          </div>
          {picked.length > 0 && !typing && createPortal(
            <div className="fixed inset-x-0 bottom-0 z-[85] bg-[#141414] border-t border-[#2a2a2a] px-3 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] flex flex-col gap-2.5" style={{ boxShadow: "0 -12px 30px rgba(0,0,0,0.6)" }} role="group" aria-label="Color for the selected channels">
              <div className="flex items-center gap-2 max-w-[640px] mx-auto w-full">
                <span className="text-[13.5px] font-semibold" style={{ color: G }}>{picked.length} channel{picked.length === 1 ? "" : "s"} selected</span>
                {(() => {
                  const idx = r.rows.map((x, i) => (picked.includes(x.id) ? i : -1)).filter((i) => i >= 0);
                  const atTop = idx[0] === 0, atEnd = idx[idx.length - 1] === r.rows.length - 1;
                  const arrow = "w-10 h-9 rounded-lg border border-[#333] flex items-center justify-center text-white disabled:opacity-30";
                  return (
                    <span className="flex gap-1.5 ml-1">
                      <button type="button" onClick={() => movePicked(-1)} disabled={atTop} aria-label="Move up" className={arrow}><ChevronUp className="w-5 h-5" /></button>
                      <button type="button" onClick={() => movePicked(1)} disabled={atEnd} aria-label="Move down" className={arrow}><ChevronDown className="w-5 h-5" /></button>
                    </span>
                  );
                })()}
                <button type="button" onClick={() => setPicked([])} className="ml-auto min-h-[34px] px-3 rounded-lg border border-[#333] text-[13px] text-white/70">Clear</button>
              </div>
              <div className="flex flex-wrap gap-x-2 gap-y-2 max-w-[640px] mx-auto w-full">
                {palette.map((p) => (
                  <button key={p.color + p.label} type="button" onClick={() => paintPicked(p.color)} aria-label={`${p.label} color`} className="w-[52px] flex flex-col items-center gap-1">
                    <span className="w-8 h-8 rounded-full border border-white/20" style={{ background: p.color }} />
                    <span className="text-[10px] leading-tight text-white/65 text-center truncate w-full">{p.label}</span>
                  </button>
                ))}
                <label className="w-[52px] flex flex-col items-center gap-1 cursor-pointer" title="Pick any color">
                  <span className="relative w-8 h-8 rounded-full overflow-hidden" style={{ background: "conic-gradient(#ef4444, #f97316, #ffe600, #8cff3d, #22d3ee, #2563eb, #7c3aed, #ec4899, #ef4444)" }}>
                    <span className="absolute inset-[9px] rounded-full bg-[#141414]" aria-hidden="true" />
                  </span>
                  <span className="text-[10px] leading-tight text-white/65">Custom</span>
                  <input type="color" defaultValue="#60A5FA" onChange={(e) => paintPicked(e.target.value.toUpperCase())} className="sr-only" aria-label="Pick any color" />
                </label>
              </div>
            </div>,
            document.body
          )}
          <div className="grid grid-cols-2 gap-2" style={{ marginBottom: picked.length ? 150 : 0 }}>
            <div className="flex min-h-[44px] rounded-[10px] border border-dashed border-[#3a3a3a] overflow-hidden">
              <label className="flex items-center gap-1 pl-2.5 pr-1 border-r border-dashed border-[#3a3a3a] text-[11px] text-white/45" style={mono}>CH
                <input value={addCh} onChange={(e) => setAddCh(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder={String((channelNumbers(r.rows).slice(-1)[0] || 0) + 1)} aria-label="Channel number for the new input"
                  className="w-9 bg-transparent text-center text-[16px] font-bold text-white placeholder:text-white/35 focus:outline-none" style={mono} />
              </label>
              <button type="button" onClick={addRow} className="flex-1 text-[14px] font-semibold flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" />Add input</button>
            </div>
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
                <span key={p.name} className="min-h-[34px] flex items-center gap-2 text-[14px] font-semibold" style={{ color: p.look.color }}>
                  <span aria-hidden="true" className="block [&>svg]:w-full [&>svg]:h-full shrink-0" style={{ width: 18, height: 18 }} dangerouslySetInnerHTML={{ __html: stageIconSvg(p.look.icon, p.look.color, 18) }} />
                  {p.name}
                </span>
              ))}
              {!people.some((p) => sideOf(p) === side) && <span className="text-[12.5px] text-white/30">No one</span>}
            </div>
          ))}
        </div>
      )}
      {people.some((p) => !sideOf(p)) && (
        <p className="text-[12px] text-white/45 -mt-1">Not set on the stage plot yet: {people.filter((p) => !sideOf(p)).map((p) => (
          <span key={p.name} className="mr-2 font-semibold" style={{ color: p.look.color }}>{p.name}</span>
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
    <div className="grid gap-1 px-1.5 -mb-1.5 text-[9.5px] text-white/45" style={{ ...mono, gridTemplateColumns: edit ? "40px minmax(0,1fr) 96px 46px" : "30px minmax(0,1fr) 92px 40px" }}>
      <span className="text-center">CH</span><span>INPUT</span><span>MIC / DI</span><span>48V</span>
    </div>
  );
}

export { rowKey };
