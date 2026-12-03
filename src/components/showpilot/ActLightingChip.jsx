import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Lightbulb, AlertTriangle, X } from "lucide-react";
import { normalizeRig, emptyRig, rigHasItems, isRiser, isTruss, isLight, isScreen, actFit, rigNamedGroups, rigGroups } from "@/lib/lightingRig";

const Stage3D = lazy(() => import("@/components/showpilot/Stage3D"));
const AMBER = "#fbbf24";

// The lighting an act is bringing (jobs 505, 512), on the event: a chip by
// the act - "Own lighting", or "Won't fit" when something doesn't fit the
// stage - that opens it on the event's 3D stage (the venue's gray), what
// won't fit, and a list of what's coming. Nothing when they're not bringing any.
//   act: the lineup row (stage_gear, brings_lighting); stage: the event's 3D stage
export default function ActLightingChip({ act, stage }) {
  const [open, setOpen] = useState(false);
  const theirs = useMemo(() => (Array.isArray(act?.stage_gear) ? act.stage_gear : []), [act?.stage_gear]);
  const hasStage = rigHasItems(stage);
  const house = useMemo(() => {
    const r = hasStage ? normalizeRig(stage) : emptyRig();
    return { ...r, items: r.items.filter((i) => i.type !== "person" && i.type !== "instrument") };
  }, [stage, hasStage]);
  const houseSet = useMemo(() => new Set(house.items.map((i) => i.id)), [house]);
  const mine = useMemo(() => normalizeRig({ ...house, items: theirs.filter((i) => i && !houseSet.has(i.id)) }).items, [theirs, house, houseSet]);
  const rig = useMemo(() => ({ ...house, items: [...house.items, ...mine] }), [house, mine]);
  const fit = useMemo(() => (hasStage ? actFit(rig, houseSet, "Their") : []), [rig, houseSet, hasStage]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (act?.brings_lighting !== true && !mine.length) return null;

  const count = (f, one, many = `${one}s`) => { const n = mine.filter(f).length; return n ? `${n} ${n === 1 ? one : many}` : ""; };
  const says = [count((i) => isTruss(i.type), "truss", "trusses"), count((i) => isLight(i.type), "light"), count((i) => isScreen(i.type), "screen"), count((i) => isRiser(i.type), "riser")].filter(Boolean).join(", ");
  const bad = fit.length > 0;
  const mineRig = { ...house, items: mine };
  const list = [...rigNamedGroups(mineRig), ...rigGroups({ items: mine.filter((i) => !String(i.group || "").trim()) })];
  const name = act?.band_name || "This act";

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={bad ? fit.map((f) => f.text).join(" ") : says || "Bringing their own lighting"}
        className="h-8 px-2.5 rounded-lg border text-[12px] font-semibold flex items-center gap-1.5"
        style={bad ? { borderColor: AMBER + "aa", color: AMBER, background: "#1f1405" } : { borderColor: "#8CFF3D66", color: "#8CFF3D", background: "#8CFF3D12" }}>
        {bad ? <AlertTriangle className="w-3.5 h-3.5" /> : <Lightbulb className="w-3.5 h-3.5" />}
        {bad ? "Own lighting · won't fit" : "Own lighting"}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/70" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label={`${name}'s lighting`} onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[620px] max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#141414] border border-[#2a2a2a] overflow-hidden">
            <div className="flex items-center gap-3 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3 border-b border-[#222]">
              <div className="flex-1 min-w-0">
                <div className="text-[10.5px] tracking-[0.18em] font-bold text-[#8CFF3D]" style={{ fontFamily: '"JetBrains Mono", ui-monospace, monospace' }}>THEIR LIGHTING</div>
                <div className="text-white text-[17px] font-semibold truncate">{name}</div>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-10 h-10 rounded-lg border border-[#333] flex items-center justify-center text-white/70"><X className="w-4 h-4" /></button>
            </div>
            <div className="relative w-full bg-black shrink-0" style={{ height: "min(46dvh, 380px)" }}>
              <Suspense fallback={<span className="absolute inset-0 flex items-center justify-center text-white/40 text-[13px]">Loading the stage…</span>}>
                <Stage3D rig={rig} mode="view" locked={[...houseSet]} />
              </Suspense>
              <span className="absolute left-2 bottom-2 flex items-center gap-2 text-[11px] text-white/75 bg-black/60 rounded-[6px] px-2 py-1 pointer-events-none">
                <span className="inline-block w-2.5 h-2.5 rounded-[2px]" style={{ background: "#5b6270" }} />Venue's
                <span className="inline-block w-2.5 h-2.5 rounded-[2px] ml-1" style={{ background: "#57B82B" }} />Theirs
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3">
              {!hasStage && <p className="text-white/50 text-[13px] leading-snug">There's no 3D stage for this event yet, so the fit isn't checked. Build one in Venue Info to see it.</p>}
              {bad && (
                <div className="rounded-[10px] border px-3 py-2.5 text-[13.5px] leading-snug flex gap-2" style={{ borderColor: "#b45309", background: "#1f1405", color: AMBER }} role="status">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-0.5"><span className="font-semibold">Won't fit as they sent it</span>{fit.map((f, k) => <span key={k}>{f.text}</span>)}</div>
                </div>
              )}
              {hasStage && !bad && mine.length > 0 && <p className="text-[13.5px] text-[#8CFF3D]">It all fits on the stage.</p>}
              <div>
                <div className="text-[10.5px] tracking-[0.18em] text-white/45 mb-1.5" style={{ fontFamily: '"JetBrains Mono", ui-monospace, monospace' }}>WHAT THEY'RE BRINGING</div>
                {mine.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {list.map((g) => (
                      <span key={g.type} className="h-8 px-2.5 rounded-lg border border-[#333] bg-[#1a1a1a] text-[12.5px] font-semibold text-white/85 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: g.color }} />{g.label}<span className="text-white/50 tabular-nums">×{g.ids.length}</span>
                      </span>
                    ))}
                  </div>
                ) : <p className="text-white/50 text-[13px]">They said they're bringing lighting but haven't put any on the stage yet.</p>}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
