import React, { Suspense, lazy, useMemo, useState } from "react";
import { Lightbulb, ChevronRight, AlertTriangle } from "lucide-react";
import { normalizeRig, isRiser, isTruss, isLight, isScreen, actFit } from "@/lib/lightingRig";

const Stage3D = lazy(() => import("@/components/showpilot/Stage3D"));
const StageBuilder = lazy(() => import("@/components/showpilot/StageBuilder"));

// The venue's stage on an act's intake (job 505): the space and the venue's
// own truss, lights, risers and screens (gray), with the lighting the act is
// bringing on it - so they find out before the show if it fits, and the
// lighting tech knows what's coming. Kept on the form as `stage_gear`.
//   stage: the venue's 3D stage from the link; gear / onChange: the act's items
export default function ActLightsStage({ stage, venue = "", gear = [], onChange }) {
  const [open, setOpen] = useState(false);
  // The house: the stage without anyone standing on it (an LD's rig has people).
  const house = useMemo(() => { const r = normalizeRig(stage); return { ...r, items: r.items.filter((i) => i.type !== "person" && i.type !== "instrument") }; }, [stage]);
  const houseIds = useMemo(() => house.items.map((i) => i.id), [house]);
  const houseSet = useMemo(() => new Set(houseIds), [houseIds]);
  const mine = useMemo(() => normalizeRig({ ...house, items: (Array.isArray(gear) ? gear : []).filter((i) => i && !houseSet.has(i.id)) }).items, [gear, house, houseSet]);
  const rig = useMemo(() => ({ ...house, items: [...house.items, ...mine] }), [house, mine]);
  const fit = useMemo(() => actFit(rig, houseSet), [rig, houseSet]);
  const ft = (v) => `${Math.round((Number(v) || 0) * 10) / 10}`;
  const count = (list, f, one, many = `${one}s`) => { const n = list.filter(f).length; return n ? `${n} ${n === 1 ? one : many}` : ""; };
  const says = (list) => [count(list, (i) => isTruss(i.type), "truss", "trusses"), count(list, (i) => isLight(i.type), "light"), count(list, (i) => isScreen(i.type), "screen"), count(list, (i) => isRiser(i.type), "riser")].filter(Boolean).join(", ");
  const houseHas = says(house.items);
  const mineHas = says(mine);

  return (
    <div className="rounded-[12px] border border-[#2a2a2a] bg-[#101010] overflow-hidden">
      <div className="px-3 pt-3 pb-2">
        <div className="text-[10.5px] tracking-[0.18em] font-bold text-[#8CFF3D]" style={{ fontFamily: '"JetBrains Mono", ui-monospace, monospace' }}>THE VENUE'S STAGE</div>
        <div className="text-white text-[15px] font-semibold mt-0.5">{ft(house.width_ft)} × {ft(house.depth_ft)} ft{venue ? ` at ${venue}` : ""}</div>
        <p className="text-white/55 text-[12.5px] leading-snug mt-0.5">
          {houseHas ? `The venue has ${houseHas} (gray). ` : ""}Bringing your own lighting? Put it on the stage to see it fits before the show, and so the lighting tech knows what's coming.
        </p>
      </div>
      <button type="button" onClick={() => setOpen(true)} className="relative block w-full bg-black border-y border-[#222]" style={{ height: 220 }} aria-label="Open the venue's stage to add your lighting">
        <Suspense fallback={<span className="absolute inset-0 flex items-center justify-center text-white/40 text-[13px]">Loading the stage…</span>}>
          <Stage3D rig={rig} mode="view" locked={houseIds} className="pointer-events-none" />
        </Suspense>
        <span className="absolute left-2 bottom-2 flex items-center gap-2 text-[11px] text-white/75 bg-black/60 rounded-[6px] px-2 py-1 pointer-events-none">
          <span className="inline-block w-2.5 h-2.5 rounded-[2px]" style={{ background: "#5b6270" }} />Venue's
          <span className="inline-block w-2.5 h-2.5 rounded-[2px] ml-1" style={{ background: "#57B82B" }} />Yours
        </span>
      </button>
      {fit.length > 0 && (
        <div className="mx-3 mt-3 rounded-[8px] border px-2.5 py-2 text-[12.5px] leading-snug flex gap-2" style={{ borderColor: "#b45309", background: "#1f1405", color: "#fbbf24" }} role="status">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-0.5">{fit.map((f, k) => <span key={k}>{f.text}</span>)}</div>
        </div>
      )}
      <div className="p-3 flex items-center gap-2">
        <div className="flex-1 min-w-0 text-[13px] text-white/70">{mineHas ? `Yours: ${mineHas}` : "Nothing of yours on it yet"}</div>
        <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] px-3.5 rounded-[10px] font-semibold text-[14px] flex items-center gap-1.5 shrink-0" style={{ background: "#8CFF3D", color: "#0d0d0d" }}>
          <Lightbulb className="w-4 h-4" />{mine.length ? "Edit your lighting" : "Add your lighting"}<ChevronRight className="w-4 h-4" />
        </button>
      </div>
      {open && (
        <Suspense fallback={null}>
          <StageBuilder
            name={venue ? `${venue} stage` : "The venue's stage"}
            rig={rig}
            title="YOUR LIGHTING ON THE STAGE"
            actMode
            locked={houseIds}
            offerTemplates={false}
            onClose={() => setOpen(false)}
            onSave={({ rig: r }) => { onChange((r.items || []).filter((i) => !houseSet.has(i.id))); setOpen(false); }}
          />
        </Suspense>
      )}
    </div>
  );
}
