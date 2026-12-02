import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Plus, X } from "lucide-react";
import NightSky from "@/components/showpilot/NightSky";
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
  // Phones: what the picked type sets up opens under its summary (job 488).
  const [details, setDetails] = useState(false);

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
        {(() => { const b = cards.find((c) => c.info.key === sel.key)?.blurb; return b ? <p className="m-0 -mt-1 text-[14px] leading-relaxed text-white/70">{b}</p> : null; })()}
        <div>
          <p className={lbl + " mb-2"} style={{ fontFamily: MONO }}>{`KIND OF ${sel.name.toUpperCase()} · OPTIONAL`}</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!subtype} onClick={() => set({ subtype: "" })} style={pill(!subtype, sel.color)}>None</button>
            {subs.map((s) => (
              <button key={s.name} type="button" aria-pressed={subtype.toLowerCase() === s.name.toLowerCase()} onClick={() => set({ subtype: s.name })} style={pill(subtype.toLowerCase() === s.name.toLowerCase(), sel.color)}>{s.name}</button>
            ))}
            <button type="button" onClick={() => { setMode("newsub"); setErr(""); }} style={{ ...pill(false, G), color: G, border: `1.5px dashed ${G}` }}>+ Add</button>
          </div>
        </div>
        {(wide || details) && <TypeDetails sel={sel} />}
        {!wide && (
          <button type="button" onClick={() => setDetails(!details)} aria-expanded={details} className="min-h-[44px] -mt-1 flex items-center justify-center gap-1.5 text-[13.5px] font-semibold text-white/75">
            {details ? "Less" : "What it sets up"}<ChevronDown className={`w-4 h-4 transition-transform ${details ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
    );
  } else {
    panel = <p className="m-0 text-white/60 text-[14px]">Tap a type on the web to see what it sets up.</p>;
  }

  // The types as a web (job 488): the picked one sits in the middle, each
  // type a circle in its own color, New type a dashed circle at the end.
  const grid = (
    <TypeWeb cards={cards} sel={sel} wide={wide} newOn={mode === "newtype"}
      onPick={(name) => { set({ type: name, subtype: "" }); setMode("pick"); setErr(""); setDetails(false); }}
      onNew={() => { setMode("newtype"); setErr(""); }} />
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
        <p className="hidden md:block m-0 max-w-[760px] text-[15px] leading-relaxed text-white/65">Tap a type and it moves to the middle. It sets up what the event needs; a subcategory is optional and adds a few more things.</p>
        {(wide || mode === "pick") && <div className="flex-1 flex items-center justify-center min-h-0">{grid}</div>}
        {!wide && <div className="rounded-[18px] bg-[#0b0b0b]/95 border border-[#262626] p-4">{panel}</div>}
      </div>
      {wide && (
        <aside className="flex flex-col w-[460px] shrink-0 border-l border-[#1f1f1f] bg-[#0b0b0b]/95 min-h-0">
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
  const phoneFoot = !wide && footer && <div className="shrink-0 px-4 pt-2.5 pb-[max(16px,env(safe-area-inset-bottom))] border-t border-[#1c1c1c] bg-[#0b0b0b]/95">{footer}</div>;

  if (variant === "sheet") {
    return (
      <div className="fixed inset-0 z-[80] bg-black/70 flex items-stretch md:items-center justify-center md:p-6" role="dialog" aria-modal="true" aria-label={title}>
        <div className="relative isolate w-full md:max-w-[1240px] h-full md:h-[min(900px,94vh)] bg-black md:rounded-2xl md:border md:border-[#262626] flex flex-col overflow-hidden text-white" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
          <NightSky seed="event-types" dim={0.35} />
          <button type="button" aria-label="Close" onClick={onCancel} className="hidden md:flex absolute top-4 right-4 z-10 w-9 h-9 rounded-full items-center justify-center text-white/70 hover:text-white bg-[#151515] border border-[#2a2a2a]"><X className="w-4 h-4" /></button>
          {phoneHead}
          {body}
          {phoneFoot}
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 isolate bg-black flex flex-col text-white" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <NightSky seed="event-types" dim={0.35} />
      {phoneHead}
      {body}
      {phoneFoot}
    </div>
  );
}

// ---------- the type web (job 488) ----------
// Each type a circle on a ring in its own color; the picked one lit, and the
// middle shows it (icon, name, subcategory). Phones and laptops share it; it
// sizes itself to its box (square, up to 620px).
function TypeWeb({ cards, sel, wide, newOn, onPick, onNew }) {
  const nodes = [...cards.map((c) => ({ ...c, key: c.info.key })), { key: "__new", isNew: true }];
  const N = nodes.length;
  const node = N > 12 ? 13.5 : N > 10 ? 15 : 16.5; // % of the web
  const R = 39;
  const pos = (i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
    return { x: 50 + R * Math.cos(a), y: 50 + R * Math.sin(a) };
  };
  const pts = nodes.map((_, i) => pos(i));
  const SelIcon = sel ? (TYPE_ICONS[sel.icon] || CalendarDays) : null;
  return (
    <div className="relative mx-auto" style={{ width: wide ? "min(620px, 100%, calc(100vh - 250px))" : "min(100%, 400px)", aspectRatio: "1 / 1" }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        {pts.map((p, i) => <line key={`s${i}`} x1="50" y1="50" x2={p.x} y2={p.y} stroke="rgba(140,255,61,0.16)" strokeWidth="0.25" />)}
        {pts.map((p, i) => { const q = pts[(i + 1) % N]; return <line key={`r${i}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="rgba(140,255,61,0.12)" strokeWidth="0.25" />; })}
      </svg>
      {nodes.map((n, i) => {
        const p = pts[i];
        const style = { left: `${p.x}%`, top: `${p.y}%`, width: `${node}%`, height: `${node}%` };
        if (n.isNew) {
          return (
            <button key={n.key} type="button" onClick={onNew} aria-pressed={newOn} aria-label="New type"
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center"
              style={{ ...style, color: G, border: `1.5px dashed ${G}`, background: newOn ? "rgba(140,255,61,0.12)" : "rgba(8,8,8,0.85)" }}>
              <Plus className="w-[40%] h-[40%]" />
              <span className={`absolute left-1/2 top-full mt-1 -translate-x-1/2 w-[160%] text-center font-semibold leading-tight ${wide ? "text-[14px]" : "text-[11px]"}`} style={{ fontFamily: COND, color: G }}>New type</span>
            </button>
          );
        }
        const on = sel?.key === n.info.key;
        const c = n.info.color;
        return (
          <button key={n.key} type="button" onClick={() => onPick(n.name)} aria-pressed={on} aria-label={n.name}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center transition-[box-shadow,background-color] duration-200"
            style={{ ...style, background: on ? c : "rgba(10,10,10,0.9)", border: `${on ? 2 : 1.5}px solid ${on ? c : `${c}88`}`, color: on ? "#0d0d0d" : c, boxShadow: on ? `0 0 0 5px ${c}33, 0 0 30px ${c}66` : "none" }}>
            <Glyph icon={n.info.icon} className="w-[40%] h-[40%]" />
            {n.mine && <span aria-hidden="true" className="absolute -top-[3%] -right-[3%] w-[24%] h-[24%] rounded-full border-2 border-black" style={{ background: G }} />}
            <span className={`absolute left-1/2 top-full mt-1 -translate-x-1/2 w-[170%] text-center font-semibold leading-[1.05] ${wide ? "text-[14.5px]" : "text-[11px]"}`}
              style={{ fontFamily: COND, color: on ? "#fff" : "rgba(255,255,255,0.75)", textShadow: "0 1px 4px rgba(0,0,0,0.9)" }}>{n.name}</span>
          </button>
        );
      })}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full flex flex-col items-center justify-center text-center pointer-events-none"
        style={{ width: "26%", height: "26%", background: "rgba(10,10,10,0.92)", border: `2px solid ${sel ? sel.color : "#333"}`, boxShadow: sel ? `0 0 50px ${sel.color}33` : "none" }}>
        {sel ? (
          <>
            <SelIcon className="w-[30%] h-[30%]" style={{ color: sel.color }} />
            <span className={`mt-1 px-2 font-bold leading-none text-white ${wide ? "text-[22px]" : "text-[15px]"} line-clamp-2`} style={{ fontFamily: COND }}>{sel.subtype || sel.name}</span>
            {sel.subtype && <span className={`mt-1 tracking-[0.1em] ${wide ? "text-[10px]" : "text-[8.5px]"}`} style={{ fontFamily: MONO, color: sel.color }}>{sel.name.toUpperCase()}</span>}
          </>
        ) : (
          <span className={`px-3 tracking-[0.12em] leading-snug ${wide ? "text-[11px]" : "text-[9px]"} text-white/60`} style={{ fontFamily: MONO }}>PICK A TYPE</span>
        )}
      </div>
    </div>
  );
}

// What a picked type sets up (job 488): the Board items by profile, the run of
// show it starts from, and what invites ask.
function TypeDetails({ sel }) {
  const lanes = ["venue", "manager", "engineer"].map((sec) => ({ sec, items: sel.setup.filter((x) => x.section === sec) })).filter((l) => l.items.length);
  return (
    <>
      {lanes.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className={lbl} style={{ fontFamily: MONO }}>STARTS THE BOARD WITH · YOU PICK WHAT STAYS</p>
          {lanes.map((l) => (
            <div key={l.sec} className="flex flex-col gap-1.5 rounded-xl bg-[#0e0e0e] border border-[#1e1e1e] px-3 py-2.5" style={{ borderLeft: `3px solid ${SECTION_COLORS[l.sec]}` }}>
              <p className="m-0 text-[10px] tracking-[0.12em]" style={{ fontFamily: MONO, color: SECTION_COLORS[l.sec] }}>{SECTION_SHORT[l.sec]}</p>
              {l.items.map((x) => (
                <div key={x.title} className="flex items-start gap-2 text-[13.5px] leading-snug text-white">
                  <Check className="w-4 h-4 mt-px shrink-0" style={{ color: x.fromSub ? sel.color : G }} strokeWidth={2.6} />
                  <span className="min-w-0 flex-1">{x.title}</span>
                  {x.fromSub && <span className="shrink-0 text-[9.5px] tracking-[0.08em] pt-0.5" style={{ fontFamily: MONO, color: sel.color }}>{(sel.subtype || "").toUpperCase()}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {sel.ros.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <p className={lbl} style={{ fontFamily: MONO }}>RUN OF SHOW STARTS AS</p>
          <div className="relative flex gap-1">
            <span aria-hidden="true" className="absolute left-[8%] right-[8%] top-[5px] h-[2px]" style={{ background: `${sel.color}55` }} />
            {sel.ros.map((t, i) => (
              <div key={t} className="relative flex-1 min-w-0 flex flex-col items-center gap-1.5">
                <span className="w-3 h-3 rounded-full border-2" style={{ borderColor: sel.color, background: i === 0 ? sel.color : "#0b0b0b" }} />
                <span className="text-[13px] font-semibold leading-[1.05] text-center text-white/80" style={{ fontFamily: COND }}>{t}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {sel.asks.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className={lbl} style={{ fontFamily: MONO }}>INVITES ASK</p>
          <div className="flex flex-wrap gap-1.5">
            {sel.asks.map((a) => <span key={a} className="h-7 px-2.5 rounded-lg border border-[#2a2a2a] bg-[#101010] inline-flex items-center text-[12.5px] text-white/85">{a}</span>)}
          </div>
        </div>
      )}
    </>
  );
}

// Tech phones (job 488): the types as pads, like the lighting desk's cue pads.
// One tap sets it; the lit pad is the event's type. "More" opens the full
// picker for subcategories and your own types. Under it, the tech's side of
// that type: their Board items and the run of show it starts from.
export function TypePads({ value, onChange, onMore, preferences }) {
  const type = canonicalEventType(value || "");
  const list = eventTypesFor(preferences, [], type || null);
  const sel = type ? typeInfo(type, null, null, preferences) : null;
  const mine = sel ? sel.setup.filter((x) => x.section === "engineer") : [];
  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-3 gap-2">
        {list.map((name) => {
          const info = typeInfo(name, null, null, preferences);
          const on = info.key === sel?.key;
          return (
            <button key={name} type="button" aria-pressed={on} onClick={() => onChange(name)}
              className="min-h-[76px] rounded-xl p-2.5 flex flex-col justify-between items-start text-left"
              style={{ background: on ? info.color : "#0e0e0e", border: `1.5px solid ${on ? info.color : `${info.color}66`}`, color: on ? "#0d0d0d" : "#fff", boxShadow: on ? `0 0 22px ${info.color}55` : "none" }}>
              <span className="w-full flex items-center justify-between">
                <Glyph icon={info.icon} className="w-5 h-5" style={{ color: on ? "#0d0d0d" : info.color }} />
                <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ background: on ? "#0d0d0d" : "#333" }} />
              </span>
              <span className="text-[15px] font-bold leading-none" style={{ fontFamily: COND }}>{name}</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={onMore} className="min-h-[44px] rounded-xl border border-dashed border-[#3a3a3a] text-[13.5px] font-semibold text-white/80">More: kind of event, or your own type</button>
      {sel && (mine.length > 0 || sel.ros.length > 0) && (
        <div className="rounded-xl bg-[#0b0b0b] border border-[#222] px-3 py-2.5 flex flex-col gap-1">
          <p className="m-0 text-[10px] tracking-[0.12em]" style={{ fontFamily: MONO, color: SECTION_COLORS.engineer }}>{`YOUR SIDE OF ${(sel.subtype || sel.name).toUpperCase()}`}</p>
          {mine.map((x) => <span key={x.title} className="text-[14px] text-white">{x.title}</span>)}
          {sel.ros.length > 0 && <span className="text-[12.5px] text-white/60 leading-snug">Run of show: {sel.ros.join(" · ")}</span>}
        </div>
      )}
    </div>
  );
}
