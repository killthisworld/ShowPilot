import React, { useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { usePreferences } from "@/hooks/usePreferences";
import { typeInfo, SECTION_COLORS, SECTION_SHORT } from "@/lib/eventTypeCatalog";
import { TYPE_ICONS } from "@/components/showpilot/EventTypeIcon";
import { CalendarDays } from "lucide-react";

// "Set up for <type>" on the event Board (job 481): what this kind of event
// (and its subcategory) needs, each for the profile that handles it. The
// owner puts any or all of it on the Board as tasks; everyone else sees the
// list and what's already on the Board. Nothing is added on its own, so an
// event never fills up with tasks nobody asked for.
const MONO = "'JetBrains Mono', monospace";
const COND = "'Barlow Condensed', sans-serif";
const G = "#8CFF3D";

const FOLD_KEY = (id) => `sp_type_setup_folded_${id}`;

export default function EventTypeSetup({ gig, isOwner = false, onAddTask }) {
  const { preferences } = usePreferences();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [folded, setFolded] = useState(() => { try { return localStorage.getItem(FOLD_KEY(gig?.id)) === "1"; } catch { return false; } });
  if (!gig?.event_type) return null;
  const info = typeInfo(gig.event_type, gig.event_subtype, gig.event_type_meta, isOwner ? preferences : null);
  if (!info.setup.length) return null;

  const tasks = gig.tasks || [];
  const onBoard = (t) => tasks.find((x) => (x.title || "").trim().toLowerCase() === t.title.toLowerCase());
  const missing = info.setup.filter((t) => !onBoard(t));
  const Icon = TYPE_ICONS[info.icon] || CalendarDays;

  const fold = (v) => { setFolded(v); try { localStorage.setItem(FOLD_KEY(gig.id), v ? "1" : "0"); } catch {} };
  const add = async (items) => {
    if (!onAddTask || busy) return;
    setBusy(items.length > 1 ? "all" : items[0].title); setErr("");
    try {
      for (const t of items) await onAddTask(t.section, t.title);
    } catch (e) {
      console.error(e);
      setErr("Couldn't add that to the Board. Check your signal and try again.");
    }
    setBusy("");
  };

  return (
    <section aria-label={`Set up for ${info.label}`} className="rounded-xl border border-[#262626] bg-[#121212] mb-3">
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ color: info.color, border: `1px solid ${info.color}66`, background: info.color + "1a" }}>
          <Icon className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[10.5px] tracking-[0.14em] text-white/55" style={{ fontFamily: MONO }}>SET UP FOR</p>
          <p className="m-0 text-white font-bold text-[19px] leading-tight truncate" style={{ fontFamily: COND }}>{info.label}</p>
        </div>
        <span className="text-[11px] text-white/55 shrink-0" style={{ fontFamily: MONO }}>{info.setup.length - missing.length}/{info.setup.length} ON THE BOARD</span>
        <button type="button" aria-label={folded ? "Show" : "Hide"} aria-expanded={!folded} onClick={() => fold(!folded)} className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white shrink-0">
          <ChevronDown className="w-4 h-4 transition-transform" style={{ transform: folded ? "rotate(-90deg)" : "none" }} />
        </button>
      </div>
      {!folded && (
        <div className="px-3.5 pb-3.5 flex flex-col gap-1.5 border-t border-[#1f1f1f] pt-3">
          {info.setup.map((t) => {
            const task = onBoard(t);
            return (
              <div key={t.title} className="flex items-center gap-2.5 min-h-[34px]">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: SECTION_COLORS[t.section] }} />
                <span className="flex-1 min-w-0 text-[14px] text-white/90">{t.title}</span>
                {t.fromSub && <span className="hidden sm:inline shrink-0 text-[9.5px] tracking-[0.08em] px-1.5 py-px rounded border" style={{ fontFamily: MONO, color: info.color, borderColor: info.color }}>{(info.subtype || "").toUpperCase()}</span>}
                <span className="hidden sm:inline shrink-0 text-[9.5px] tracking-[0.08em] w-[92px] text-right" style={{ fontFamily: MONO, color: SECTION_COLORS[t.section] }}>{SECTION_SHORT[t.section]}</span>
                {task ? (
                  <span className="shrink-0 inline-flex items-center gap-1 text-[12px] font-semibold w-[76px] justify-end" style={{ color: task.status === "done" ? G : "rgba(255,255,255,0.6)" }}>
                    <Check className="w-3.5 h-3.5" />{task.status === "done" ? "Done" : "Added"}
                  </span>
                ) : isOwner && onAddTask ? (
                  <button type="button" disabled={!!busy} onClick={() => add([t])} className="shrink-0 w-[76px] h-8 rounded-lg text-[12.5px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50" style={{ color: G, border: `1px solid ${G}55` }}>
                    {busy === t.title ? "…" : <><Plus className="w-3.5 h-3.5" />Add</>}
                  </button>
                ) : <span className="shrink-0 w-[76px]" />}
              </div>
            );
          })}
          {isOwner && onAddTask && missing.length > 1 && (
            <button type="button" disabled={!!busy} onClick={() => add(missing)} className="mt-1.5 h-10 rounded-lg text-[14px] font-bold disabled:opacity-50" style={{ color: "#0d0d0d", background: G }}>
              {busy === "all" ? "Adding…" : `Add all ${missing.length} to the Board`}
            </button>
          )}
          {err && <p className="m-0 text-[12.5px] text-red-300">{err}</p>}
        </div>
      )}
    </section>
  );
}
