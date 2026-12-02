import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Plus, X } from "lucide-react";
import { usePreferences } from "@/hooks/usePreferences";
import { eventTypesFor, canonicalEventType } from "@/lib/eventTypes";
import {
  TYPE_CATALOG, CUSTOM_ICON_KEYS, CUSTOM_TYPE_COLORS, SECTION_COLORS, SECTION_SHORT,
  typeInfo, subcategoriesFor, createCustomType, createCustomSubcategory, extraSetupChoices,
} from "@/lib/eventTypeCatalog";
import { TYPE_ICONS } from "@/components/showpilot/EventTypeIcon";
import { CalendarDays } from "lucide-react";

// "What kind of event?" (job 481). Pick a type, optionally a subcategory
// (Wedding under Private Event...), or make your own type or subcategory.
// Custom ones go in the maker's own list; an event that uses one carries a
// snapshot (shows.event_type_meta) so everyone on it sees it.
//
// variant "page": a full step (new event), with `nextLabel` / onNext.
// variant "sheet": an overlay (changing an event's type), Done / Cancel.
const MONO = "'JetBrains Mono', monospace";
const COND = "'Barlow Condensed', sans-serif";
const G = "#8CFF3D";
const lbl = "text-[11px] tracking-[0.14em] text-white/55 m-0";

// Wide (md and up): the details sit in a side panel; narrower they sit under
// the grid. Only one copy is ever drawn.
function useWide() {
  const q = "(min-width: 768px)";
  const [on, setOn] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return undefined;
    const f = () => setOn(m.matches);
    m.addEventListener?.("change", f);
    return () => m.removeEventListener?.("change", f);
  }, []);
  return on;
}

function Glyph({ icon, className, style }) {
  const I = TYPE_ICONS[icon] || CalendarDays;
  return <I className={className} style={style} />;
}

export default function EventTypePicker({
  value = { type: "", subtype: "" }, onChange, variant = "page",
  title = "What kind of event?", eyebrow = "NEW EVENT", nextLabel = "Next", onNext, onCancel, onSkip = null,
}) {
  const { preferences, reload } = usePreferences();
  const wide = useWide();
  const [mode, setMode] = useState("pick"); // pick | newtype | newsub
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [nt, setNt] = useState({ name: "", icon: "sparkles", color: CUSTOM_TYPE_COLORS[0], base: "concert" });
  const [ns, setNs] = useState({ name: "", adds: [] });

  const type = canonicalEventType(value.type || "");
  const subtype = value.subtype || "";
  const set = (next) => onChange?.({ type: next.type ?? type, subtype: next.subtype ?? subtype });

  const custom = preferences?.custom_event_types || [];
  const list = useMemo(() => eventTypesFor(preferences, [], type || null), [preferences, type]);
  const cards = list.map((name) => {
    const info = typeInfo(name, null, null, preferences);
    const built = TYPE_CATALOG[info.key];
    return {
      name, info, mine: !built && custom.some((c) => canonicalEventType(c).toLowerCase() === info.key),
      blurb: built ? built.blurb : info.base ? `Starts with ${info.base.name} features.` : "Your own type.",
      subs: subcategoriesFor(name, preferences),
    };
  });
  const sel = type ? typeInfo(type, subtype || null, null, preferences) : null;
  const subs = type ? subcategoriesFor(type, preferences) : [];

  const saveType = async () => {
    if (!nt.name.trim()) { setErr("Give your type a name."); return; }
    setBusy(true); setErr("");
    try {
      const saved = await createCustomType(preferences, nt);
      await reload?.();
      if (saved) set({ type: saved, subtype: "" });
      setNt({ name: "", icon: "sparkles", color: CUSTOM_TYPE_COLORS[0], base: "concert" });
      setMode("pick");
    } catch (e) { console.error(e); setErr("Couldn't save the type. Check your signal and try again."); }
    setBusy(false);
  };
  const saveSub = async () => {
    if (!ns.name.trim()) { setErr("Give the subcategory a name."); return; }
    setBusy(true); setErr("");
    try {
      const saved = await createCustomSubcategory(preferences, type, { name: ns.name, setup: ns.adds });
      await reload?.();
      if (saved) set({ subtype: saved });
      setNs({ name: "", adds: [] });
      setMode("pick");
    } catch (e) { console.error(e); setErr("Couldn't save the subcategory. Check your signal and try again."); }
    setBusy(false);
  };

  const pill = (on, color) => ({
    height: 32, padding: "0 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: "pointer",
    color: on ? "#0d0d0d" : "rgba(255,255,255,0.88)", background: on ? color : "transparent", border: `1.5px solid ${on ? color : "#333"}`,
  });

  const chip = (info) => (
    <span className="inline-flex items-center rounded-full font-bold" style={{ gap: 6, height: 30, padding: "0 12px 0 10px", background: info.color, color: "#0d0d0d", fontFamily: COND, fontSize: 17 }}>
      <Glyph icon={info.icon} style={{ width: 15, height: 15 }} />{info.label}
    </span>
  );

  // ---------- right / lower panel ----------
  let panel = null;
  if (mode === "newtype") {
    const base = TYPE_CATALOG[nt.base];
    panel = (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          {wide ? <p className="m-0 text-white font-bold text-[28px] leading-none" style={{ fontFamily: COND }}>New type</p> : <span />}
          <button type="button" onClick={() => { setMode("pick"); setErr(""); }} className="text-white/70 text-sm">Cancel</button>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className={lbl} style={{ fontFamily: MONO }}>NAME</span>
          <input value={nt.name} onChange={(e) => setNt({ ...nt, name: e.target.value })} placeholder="e.g. Drag brunch" maxLength={40}
            className="h-11 px-3 rounded-[10px] bg-[#0b0b0b] border border-[#333] text-white text-[16px] outline-none focus:border-white/40" />
        </label>
        <div>
          <p className={lbl + " mb-2"} style={{ fontFamily: MONO }}>ICON</p>
          <div className="grid grid-cols-8 gap-1.5">
            {CUSTOM_ICON_KEYS.map((k) => {
              const on = nt.icon === k;
              return (
                <button key={k} type="button" aria-label={k} aria-pressed={on} onClick={() => setNt({ ...nt, icon: k })}
                  className="h-10 rounded-[10px] flex items-center justify-center"
                  style={{ color: on ? "#0d0d0d" : "rgba(255,255,255,0.85)", background: on ? nt.color : "#0b0b0b", border: `1px solid ${on ? nt.color : "#2c2c2c"}` }}>
                  <Glyph icon={k} style={{ width: 18, height: 18 }} />
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className={lbl + " mb-2"} style={{ fontFamily: MONO }}>COLOR</p>
          <div className="flex gap-2 flex-wrap">
            {CUSTOM_TYPE_COLORS.map((c) => (
              <button key={c} type="button" aria-label={c} aria-pressed={nt.color === c} onClick={() => setNt({ ...nt, color: c })}
                className="w-8 h-8 rounded-full" style={{ background: c, boxShadow: nt.color === c ? "0 0 0 2px #0b0b0b, 0 0 0 4px #fff" : "none" }} />
            ))}
          </div>
        </div>
        <div>
          <p className={lbl + " mb-2"} style={{ fontFamily: MONO }}>STARTS WITH THE FEATURES OF</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(TYPE_CATALOG).map(([k, t]) => (
              <button key={k} type="button" aria-pressed={nt.base === k} onClick={() => setNt({ ...nt, base: k })} style={pill(nt.base === k, typeInfo(t.name).color)}>{t.name}</button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0b0b0b] border border-[#222]">
          <span className={lbl} style={{ fontFamily: MONO }}>PREVIEW</span>
          {chip({ color: nt.color, icon: nt.icon, label: nt.name.trim() || "Your type" })}
        </div>
        <p className="m-0 text-[12.5px] leading-relaxed text-white/60">
          Only in your list. Anyone invited to an event that uses it, or sent its intake form, sees it on that event.
          Invite questions stay the same as {base?.name || "the type it starts from"}. Add subcategories after it's made.
        </p>
        {err && <p className="m-0 text-[13px] text-red-300">{err}</p>}
        <button type="button" disabled={busy} onClick={saveType} className="h-12 rounded-xl font-bold text-[16px] disabled:opacity-60" style={{ background: G, color: "#0d0d0d" }}>
          {busy ? "Saving…" : "Create type"}
        </button>
      </div>
    );
  } else if (mode === "newsub" && sel) {
    const choices = extraSetupChoices(type);
    const has = (t) => ns.adds.some(([x]) => x === t);
    panel = (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ color: sel.color, border: `1.5px solid ${sel.color}` }}><Glyph icon={sel.icon} style={{ width: 20, height: 20 }} /></span>
            <div className="min-w-0">
              <p className={lbl} style={{ fontFamily: MONO }}>{sel.name.toUpperCase()}</p>
              {wide && <p className="m-0 text-white font-bold text-[26px] leading-none" style={{ fontFamily: COND }}>New subcategory</p>}
            </div>
          </div>
          <button type="button" onClick={() => { setMode("pick"); setErr(""); }} className="text-white/70 text-sm shrink-0">Cancel</button>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className={lbl} style={{ fontFamily: MONO }}>NAME</span>
          <input value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} placeholder="e.g. Quinceañera" maxLength={40}
            className="h-11 px-3 rounded-[10px] bg-[#0b0b0b] border border-[#333] text-white text-[16px] outline-none focus:border-white/40" />
        </label>
        <div>
          <p className={lbl} style={{ fontFamily: MONO }}>ALSO PUT ON THE BOARD · OPTIONAL</p>
          <p className="m-0 mt-1 mb-2 text-[12.5px] text-white/55">On top of everything {sel.name} already sets up.</p>
          <div className="flex flex-wrap gap-1.5">
            {choices.map(([t, s]) => {
              const on = has(t);
              return (
                <button key={t} type="button" aria-pressed={on} onClick={() => setNs({ ...ns, adds: on ? ns.adds.filter(([x]) => x !== t) : [...ns.adds, [t, s]] })} style={{ ...pill(on, sel.color), height: 30, fontSize: 12.5 }}>
                  {on ? "✓ " : "+ "}{t}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0b0b0b] border border-[#222]">
          <span className={lbl} style={{ fontFamily: MONO }}>SHOWS AS</span>
          {chip({ ...sel, label: ns.name.trim() || "Your subcategory" })}
        </div>
        <p className="m-0 text-[12.5px] leading-relaxed text-white/60">Only in your list. Anyone invited to an event that uses it, or sent its intake form, sees it on that event.</p>
        {err && <p className="m-0 text-[13px] text-red-300">{err}</p>}
        <button type="button" disabled={busy} onClick={saveSub} className="h-12 rounded-xl font-bold text-[16px] disabled:opacity-60" style={{ background: G, color: "#0d0d0d" }}>
          {busy ? "Saving…" : "Save subcategory"}
        </button>
      </div>
    );
  } else if (sel) {
    panel = (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0" style={{ color: sel.color, border: `1.5px solid ${sel.color}` }}><Glyph icon={sel.icon} style={{ width: 24, height: 24 }} /></span>
          <div className="min-w-0">
            <p className={lbl} style={{ fontFamily: MONO }}>{sel.subtype ? sel.name.toUpperCase() : "THIS EVENT SETS UP"}</p>
            <p className="m-0 text-white font-bold text-[30px] leading-none truncate" style={{ fontFamily: COND }}>{sel.label}</p>
          </div>
        </div>
        <div>
          <p className={lbl + " mb-2"} style={{ fontFamily: MONO }}>SUBCATEGORY · OPTIONAL</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!subtype} onClick={() => set({ subtype: "" })} style={pill(!subtype, sel.color)}>None</button>
            {subs.map((s) => (
              <button key={s.name} type="button" aria-pressed={subtype.toLowerCase() === s.name.toLowerCase()} onClick={() => set({ subtype: s.name })} style={pill(subtype.toLowerCase() === s.name.toLowerCase(), sel.color)}>{s.name}</button>
            ))}
            <button type="button" onClick={() => { setMode("newsub"); setErr(""); }} style={{ ...pill(false, G), color: G, border: `1.5px dashed ${G}` }}>+ Add</button>
          </div>
        </div>
        {sel.setup.length > 0 && (
          <div>
            <p className={lbl + " mb-2"} style={{ fontFamily: MONO }}>ON THE BOARD</p>
            <div className="flex flex-col gap-1.5">
              {sel.setup.map((x) => (
                <div key={x.title} className="flex items-center gap-2.5 text-[14px] text-white">
                  <Check className="w-4 h-4 shrink-0" style={{ color: x.fromSub ? sel.color : G }} strokeWidth={2.6} />
                  <span className="min-w-0">{x.title}</span>
                  <span className="ml-auto shrink-0 text-[9.5px] tracking-[0.08em]" style={{ fontFamily: MONO, color: SECTION_COLORS[x.section] }}>{SECTION_SHORT[x.section]}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center gap-2.5 pt-3 border-t border-[#1f1f1f]">
          <span className={lbl} style={{ fontFamily: MONO }}>SHOWS AS</span>
          {chip(sel)}
        </div>
      </div>
    );
  } else {
    panel = <p className="m-0 text-white/50 text-[14px]">Pick a type to see what it sets up.</p>;
  }

  const grid = (
    <div className="grid grid-cols-3 gap-2 md:gap-3">
      {cards.map(({ name, info, mine, blurb, subs: cs }) => {
        const on = info.key === sel?.key;
        return (
          <button key={name} type="button" aria-pressed={on} onClick={() => { set({ type: name, subtype: "" }); setMode("pick"); setErr(""); }}
            className="rounded-[12px] md:rounded-[14px] flex flex-col md:flex-row items-center md:items-start gap-2 md:gap-3.5 p-2 md:p-4 min-h-[92px] md:min-h-[108px] text-center md:text-left"
            style={{ background: on ? "#161616" : "#111", border: on ? `2px solid ${info.color}` : "1px solid #242424" }}>
            <span className="w-9 h-9 md:w-11 md:h-11 rounded-[10px] md:rounded-xl flex items-center justify-center shrink-0" style={{ color: info.color, border: `1px solid ${info.color}`, background: "#0b0b0b" }}>
              <Glyph icon={info.icon} className="w-5 h-5" />
            </span>
            <span className="flex flex-col gap-1 min-w-0">
              <span className="flex items-center gap-2 justify-center md:justify-start">
                <span className="text-white font-bold text-[15px] md:text-[22px] leading-none" style={{ fontFamily: COND }}>{name}</span>
                {mine && <span className="hidden md:inline text-[9.5px] tracking-[0.1em] px-1.5 py-px rounded border" style={{ fontFamily: MONO, color: G, borderColor: G }}>YOURS</span>}
              </span>
              <span className="hidden md:block text-[13px] leading-snug text-white/60">{blurb}</span>
              <span className="hidden md:block text-[10.5px] tracking-[0.06em] text-white/45 truncate" style={{ fontFamily: MONO }}>{cs.length ? cs.map((s) => s.name).join(" · ").toUpperCase() : "NO SUBCATEGORIES YET"}</span>
            </span>
          </button>
        );
      })}
      <button type="button" onClick={() => { setMode("newtype"); setErr(""); }}
        className="rounded-[12px] md:rounded-[14px] flex flex-col md:flex-row items-center justify-center md:justify-start gap-2 md:gap-3 p-2 md:p-4 min-h-[92px] md:min-h-[108px]"
        style={{ color: G, background: mode === "newtype" ? "#141414" : "transparent", border: `1.5px dashed ${mode === "newtype" ? G : "#3a3a3a"}` }}>
        <Plus className="w-5 h-5 shrink-0" />
        <span className="flex flex-col gap-1 text-center md:text-left">
          <span className="font-bold text-[15px] md:text-[22px] leading-none" style={{ fontFamily: COND }}>New type</span>
          <span className="hidden md:block text-[13px] leading-snug text-white/60">Name it, pick an icon and color, and the type it starts like.</span>
        </span>
      </button>
    </div>
  );

  const footer = mode === "pick" && (
    <div className="flex gap-2">
      {onSkip && <button type="button" onClick={onSkip} className="h-12 px-4 rounded-xl border border-[#333] text-white/80 font-semibold text-[15px]">Skip</button>}
      <button type="button" disabled={!type} onClick={() => onNext?.()} className="flex-1 h-12 rounded-xl font-bold text-[16px] disabled:opacity-40" style={{ background: G, color: "#0d0d0d" }}>{nextLabel}</button>
    </div>
  );

  const body = (
    <div className="flex flex-col md:flex-row min-h-0 flex-1">
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto px-4 md:px-10 pt-2 md:pt-8 pb-4 flex flex-col gap-4 md:gap-5">
        <div className="hidden md:flex items-center gap-3.5">
          {onCancel && (
            <button type="button" aria-label="Back" onClick={onCancel} className="w-10 h-10 rounded-[10px] border border-[#2a2a2a] flex items-center justify-center text-white"><ArrowLeft className="w-[18px] h-[18px]" /></button>
          )}
          <div>
            <p className="m-0 text-[12px] tracking-[0.14em]" style={{ fontFamily: MONO, color: G }}>{eyebrow}</p>
            <h1 className="m-0 mt-0.5 text-white font-bold text-[42px] leading-none" style={{ fontFamily: COND }}>{title}</h1>
          </div>
        </div>
        <p className="hidden md:block m-0 max-w-[760px] text-[15px] leading-relaxed text-white/65">The type sets up what the event needs. A subcategory is optional and adds a few more things. Make your own type or subcategory any time.</p>
        {(wide || mode === "pick") && grid}
        {!wide && <div className="rounded-[14px] bg-[#111] border border-[#232323] p-3.5">{panel}</div>}
      </div>
      {wide && (
        <aside className="flex flex-col w-[420px] shrink-0 border-l border-[#1f1f1f] bg-[#101010] min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto px-7 pt-8 pb-4">{panel}</div>
          {footer && <div className="px-7 pb-6 pt-2">{footer}</div>}
        </aside>
      )}
    </div>
  );

  const phoneHead = (
    <div className="md:hidden shrink-0 flex items-center gap-2.5 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2.5">
      {onCancel && (
        <button type="button" aria-label="Back" onClick={onCancel} className="w-9 h-9 rounded-[10px] border border-[#2a2a2a] flex items-center justify-center text-white shrink-0"><ArrowLeft className="w-4 h-4" /></button>
      )}
      <div className="min-w-0">
        <p className="m-0 text-[10.5px] tracking-[0.14em]" style={{ fontFamily: MONO, color: G }}>{eyebrow}</p>
        <h1 className="m-0 mt-0.5 text-white font-bold text-[28px] leading-none truncate" style={{ fontFamily: COND }}>{mode === "newtype" ? "New type" : mode === "newsub" ? "New subcategory" : title}</h1>
      </div>
    </div>
  );
  const phoneFoot = !wide && footer && <div className=" shrink-0 px-4 pt-2.5 pb-[max(16px,env(safe-area-inset-bottom))] border-t border-[#1c1c1c] bg-[#0b0b0b]">{footer}</div>;

  if (variant === "sheet") {
    return (
      <div className="fixed inset-0 z-[80] bg-black/70 flex items-stretch md:items-center justify-center md:p-6" role="dialog" aria-modal="true" aria-label={title}>
        <div className="relative w-full md:max-w-[1240px] h-full md:h-[min(860px,92vh)] bg-[#0b0b0b] md:rounded-2xl md:border md:border-[#262626] flex flex-col overflow-hidden text-white" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
          <button type="button" aria-label="Close" onClick={onCancel} className="hidden md:flex absolute top-4 right-4 z-10 w-9 h-9 rounded-full items-center justify-center text-white/70 hover:text-white bg-[#151515] border border-[#2a2a2a]"><X className="w-4 h-4" /></button>
          {phoneHead}
          {body}
          {phoneFoot}
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 bg-[#0b0b0b] flex flex-col text-white" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {phoneHead}
      {body}
      {phoneFoot}
    </div>
  );
}
