import React, { useState } from "react";
import { createPortal } from "react-dom";
import { ScanLine, X, FileText, RotateCcw } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import StageEditor from "@/components/showpilot/StageEditor";
import { setMemberVocals } from "@/components/showpilot/VocalsQuestion";
import { starterInstrument } from "@/lib/stagePositions";
import { SCENE_MONO } from "@/lib/sceneStyle";

const G = "#8CFF3D";

// What the reader found, as Show Pilot stage members.
function toMembers(performers) {
  return (performers || []).map((p) => {
    let insts = (p.instruments || []).map((name) => ({ name, mic_di: "", phantom_power: false }));
    if (!insts.length && p.position !== "vocals") insts = [{ ...starterInstrument(p.position), phantom_power: false }].filter((x) => x.name);
    const m = { name: p.name || "", position: p.position || "other", instruments: insts, stage_x: Math.min(0.9, Math.max(0.1, Number(p.x) || 0.5)), stage_y: Math.min(0.8, Math.max(0.12, Number(p.y) || 0.5)), bus_color: "", bus_type: "" };
    return setMemberVocals(m, insts, !!p.vocals || p.position === "vocals");
  });
}

// Create Show Pilot stage plot (job 477): an act's own stage plot (PDF or
// photo) read and turned into the interactive stage. The engineer checks it
// (drag, fix, add) before it goes on the act.
//   file: { url, name, type }; members: the act's stage now; onApply(list)
export default function PlotToStage({ file, members = [], onApply, getInstruments, colors }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState("idle"); // reading | ready | error
  const [draft, setDraft] = useState([]);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);

  const read = async () => {
    setState("reading"); setErr(""); setNotes(""); setConfirmReplace(false);
    const { data, error } = await supabase.functions.invoke("read-stage-plot", { body: { url: file.url } });
    if (error || data?.error) {
      let msg = data?.error || "";
      try { msg = msg || (await error?.context?.json())?.error || ""; } catch { /* keep the default */ }
      setErr(msg || "Couldn't read the stage plot. Try again.");
      setState("error");
      return;
    }
    const list = toMembers(data?.performers);
    setDraft(list);
    setNotes(data?.notes || "");
    if (!list.length) { setErr(data?.notes || "No one was found on this stage plot."); setState("error"); return; }
    setState("ready");
  };
  const start = () => { setOpen(true); read(); };
  const close = () => { setOpen(false); setState("idle"); };
  const use = () => {
    if (members.length && !confirmReplace) { setConfirmReplace(true); return; }
    onApply(draft);
    close();
  };

  return (
    <>
      <button type="button" onClick={start} title="Read this file and build the interactive stage plot from it"
        className="h-8 px-2.5 rounded-lg border text-[12px] font-semibold flex items-center gap-1.5 shrink-0 hover:bg-[#8CFF3D]/10" style={{ borderColor: G + "66", color: G }}>
        <ScanLine className="w-3.5 h-3.5" /><span className="hidden sm:inline">Create Show Pilot stage plot</span><span className="sm:hidden">Create stage plot</span>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[90] bg-black/80 flex items-end sm:items-center justify-center sm:p-4" onClick={close}>
          <div role="dialog" aria-label="Create Show Pilot stage plot" onClick={(e) => e.stopPropagation()}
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

            {state === "reading" && (
              <div className="py-14 flex flex-col items-center gap-3 text-center">
                <div className="w-7 h-7 border-2 rounded-full animate-spin" style={{ borderColor: G + "44", borderTopColor: G }} />
                <div className="text-white/80 text-[14px] font-semibold">Reading their stage plot…</div>
                <div className="text-white/45 text-[12.5px]">Finding who's on stage, what they play and where they stand.</div>
              </div>
            )}

            {state === "error" && (
              <div className="py-8 flex flex-col items-center gap-3 text-center">
                <p className="text-white/70 text-[14px] leading-snug max-w-[360px]">{err}</p>
                <button type="button" onClick={read} className="h-10 px-4 rounded-xl border border-[#333] text-white/80 text-[13.5px] font-semibold flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />Try again</button>
              </div>
            )}

            {state === "ready" && (
              <>
                <p className="text-white/55 text-[13px] leading-snug">
                  Here's what we read: {draft.length} on stage. Drag anyone to move them, or tap to fix what they play. Nothing changes on the event until you use it.
                </p>
                {notes && <p className="text-[12.5px] leading-snug rounded-lg border border-[#3a3420] bg-[#1a170c] text-[#e9d9a0] px-3 py-2">{notes}</p>}
                <StageEditor members={draft} setMembers={setDraft} getInstruments={getInstruments} colors={colors} />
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
