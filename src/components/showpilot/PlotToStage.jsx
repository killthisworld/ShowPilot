import React, { useState } from "react";
import { createPortal } from "react-dom";
import { X, FileText } from "lucide-react";
import { StageIcon } from "@/components/showpilot/StagePlotView";
import StageEditor from "@/components/showpilot/StageEditor";
import { setMemberVocals } from "@/components/showpilot/VocalsQuestion";
import { starterInstrument } from "@/lib/stagePositions";
import { SCENE_MONO } from "@/lib/sceneStyle";
import { loadPlot } from "@/lib/plotLoad";
import { labelsToPerformers } from "@/lib/plotText";

const G = "#8CFF3D";

// People drawn close together on their plot would sit on top of each other
// on the stage: nudge them apart sideways until each can be tapped.
function spread(list) {
  const out = list.map((m) => ({ ...m }));
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      const dx = b.stage_x - a.stage_x;
      if (Math.abs(dx) >= 0.11 || Math.abs(b.stage_y - a.stage_y) >= 0.14) continue;
      const push = (0.11 - Math.abs(dx)) / 2 + 0.002;
      const dir = dx >= 0 ? 1 : -1;
      a.stage_x = Math.min(0.92, Math.max(0.08, a.stage_x - dir * push));
      b.stage_x = Math.min(0.92, Math.max(0.08, b.stage_x + dir * push));
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}

// What was found on their plot, as Show Pilot stage members.
function toMembers(performers) {
  return spread((performers || []).map((p) => {
    let insts = (p.instruments || []).map((name) => ({ name, mic_di: "", phantom_power: false }));
    if (!insts.length && p.position !== "vocals") insts = [{ ...starterInstrument(p.position), phantom_power: false }].filter((x) => x.name);
    const m = { name: p.name || "", position: p.position || "other", instruments: insts, stage_x: Math.min(0.9, Math.max(0.1, Number(p.x) || 0.5)), stage_y: Math.min(0.8, Math.max(0.12, Number(p.y) || 0.5)), bus_color: "", bus_type: "" };
    return setMemberVocals(m, insts, !!p.vocals || p.position === "vocals");
  }));
}

// How strongly their plot shows behind the stage.
const SHOW = [["faint", "Faint", 0.28], ["strong", "Strong", 0.55], ["off", "Hide", 0]];

// Create stage (jobs 477, 482): the act's own stage plot (PDF or photo) shown
// behind the interactive stage to trace over. A PDF made in an app has its
// labels read in the browser ("Drums", "Bass", "Kish - Vox") and the people
// placed where those labels are; photos and scans are placed by hand. No AI,
// nothing sent anywhere. The engineer checks it before it goes on the act.
//   file: { url, name, type }; members: the act's stage now; onApply(list)
export default function PlotToStage({ file, members = [], onApply, getInstruments, colors }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState("idle"); // loading | ready
  const [draft, setDraft] = useState([]);
  const [plot, setPlot] = useState(null); // { image, kind, found }
  const [show, setShow] = useState("faint");
  const [confirmReplace, setConfirmReplace] = useState(false);

  const start = async () => {
    setOpen(true); setState("loading"); setConfirmReplace(false); setShow("faint");
    let got = { image: null, lines: [], kind: "other" };
    try { got = await loadPlot(file); } catch (e) { console.error("Stage plot", e); got = { image: null, lines: [], kind: "other" }; }
    const list = toMembers(labelsToPerformers(got.lines));
    setDraft(list);
    setPlot({ image: got.image, kind: got.kind, found: list.length });
    setState("ready");
  };
  const close = () => { setOpen(false); setState("idle"); setPlot(null); };
  const use = () => {
    if (members.length && !confirmReplace) { setConfirmReplace(true); return; }
    onApply(draft);
    close();
  };

  const opacity = SHOW.find(([k]) => k === show)?.[2] ?? 0.28;
  // Their plot is usually black lines on white paper: flipped, it reads as
  // light lines on the black stage.
  const underlay = plot?.image && opacity > 0 ? (
    <img src={plot.image} alt="" draggable={false} className="absolute inset-0 w-full h-full rounded-[12px] pointer-events-none select-none"
      style={{ objectFit: "fill", opacity, filter: "invert(1) grayscale(1)", zIndex: 0 }} />
  ) : null;
  const intro = !plot ? "" : plot.found
    ? `We placed ${plot.found} from the labels on their plot. Drag anyone to match the drawing behind, tap to fix what they play, or add who's missing.`
    : plot.image
      ? "Their plot is behind the stage. Add each person and drag them onto where they stand in the drawing."
      : "This file can't be shown behind the stage. Open it beside this window and add each person.";

  return (
    <>
      <button type="button" onClick={start} title="Build the interactive stage plot from this file"
        className="h-10 px-3 rounded-lg border text-[13px] font-semibold flex items-center gap-1.5 shrink-0 hover:bg-[#8CFF3D]/10" style={{ borderColor: G + "66", color: G }}>
        <StageIcon className="w-4 h-4" />Create stage
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[90] bg-black/80 flex items-end sm:items-center justify-center sm:p-4" onClick={close}>
          <div role="dialog" aria-label="Create stage from their stage plot" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] max-h-[94dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#2a2a2a] bg-[#141414] p-4 flex flex-col gap-3">
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-[10px] tracking-[0.18em]" style={{ fontFamily: SCENE_MONO, color: G }}>SHOW PILOT STAGE PLOT</div>
                <div className="text-white text-[17px] font-semibold leading-tight">From their stage plot</div>
                <a href={file.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-[12.5px] text-white/50 hover:text-white max-w-full">
                  <FileText className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{file.name || "Their file"}</span>
                </a>
              </div>
              <button type="button" onClick={close} aria-label="Close" className="w-9 h-9 -mr-1 flex items-center justify-center text-white/50"><X className="w-5 h-5" /></button>
            </div>

            {state === "loading" && (
              <div className="py-14 flex flex-col items-center gap-3 text-center">
                <div className="w-7 h-7 border-2 rounded-full animate-spin" style={{ borderColor: G + "44", borderTopColor: G }} />
                <div className="text-white/80 text-[14px] font-semibold">Opening their stage plot…</div>
              </div>
            )}

            {state === "ready" && (
              <>
                <p className="text-white/55 text-[13px] leading-snug">{intro} Nothing changes on the event until you use it.</p>
                {plot?.image && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] tracking-[0.16em] text-white/40" style={{ fontFamily: SCENE_MONO }}>THEIR PLOT</span>
                    <div className="flex gap-1" role="radiogroup" aria-label="Their plot behind the stage">
                      {SHOW.map(([k, label]) => (
                        <button key={k} type="button" role="radio" aria-checked={show === k} onClick={() => setShow(k)}
                          className="h-8 px-2.5 rounded-lg border text-[12px] font-semibold"
                          style={show === k ? { borderColor: G, color: G, background: G + "14" } : { borderColor: "#333", color: "rgba(255,255,255,0.6)" }}>{label}</button>
                      ))}
                    </div>
                  </div>
                )}
                <StageEditor members={draft} setMembers={setDraft} getInstruments={getInstruments} colors={colors} underlay={underlay} />
                {confirmReplace && (
                  <p className="text-[12.5px] text-[#fca5a5] leading-snug">This replaces the {members.length} {members.length === 1 ? "member" : "members"} on their stage now. Tap again to replace.</p>
                )}
                <div className="flex gap-2 pt-1">
                  <button type="button" onClick={close} className="h-11 px-4 rounded-xl border border-[#333] text-white/70 text-[14px] font-semibold">Cancel</button>
                  <button type="button" onClick={use} disabled={!draft.length} className="flex-1 h-11 rounded-xl font-bold text-[14.5px] disabled:opacity-40" style={{ background: confirmReplace ? "#f87171" : G, color: "#111" }}>
                    {confirmReplace ? `Replace ${members.length} with these ${draft.length}` : "Use this stage plot"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
