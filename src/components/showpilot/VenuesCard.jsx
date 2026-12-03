import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Plus, ChevronDown, ChevronRight, LayoutGrid } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useVenues, VENUE_TYPES, venueTypeLabel, extraVenuePrice, saveVenueDetails, renameVenue, addVenue, forgetVenues, EXTRA_ACT_PRICE } from "@/lib/venues";
import { useActs } from "@/lib/acts";

// Me > Profile for a venue account (jobs 508-510): each venue it runs, with
// its type, capacity and shows a year (set or change them here), and Add a
// venue. The first venue is the plan's own; each one after it shows what it
// adds a month. Nothing is charged until payments go live.
const SANS = { fontFamily: "Inter, system-ui, sans-serif" };
const inputCls = "w-full min-w-0 h-11 px-3 rounded-[10px] bg-[#0b0b0b] border border-[#2a2a2a] text-white text-base outline-none focus:border-white/40 placeholder:text-white/30";
const lbl = "text-[11px] tracking-[0.12em] text-white/50";
const digits = (v) => String(v || "").replace(/[^0-9]/g, "").slice(0, 6);

function TypePicker({ value, other, onChange, color }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Venue type">
        {VENUE_TYPES.map((t) => {
          const on = value === t.key;
          return (
            <button key={t.key} type="button" role="radio" aria-checked={on} onClick={() => onChange({ venue_type: on ? "" : t.key })}
              className="min-h-[38px] px-3 rounded-full border text-[13.5px] font-semibold"
              style={on ? { borderColor: color, color, background: color + "1a" } : { borderColor: "#333", color: "rgba(255,255,255,0.7)" }}>
              {t.label}
            </button>
          );
        })}
      </div>
      {value === "other" && (
        <input value={other || ""} onChange={(e) => onChange({ venue_type_other: e.target.value })} placeholder="What kind of venue?" aria-label="Other venue type" className={inputCls} />
      )}
    </div>
  );
}

function VenueRow({ v, index, color, open, onToggle }) {
  const [d, setD] = useState(v.data);
  const [name, setName] = useState(v.name);
  const [state, setState] = useState(""); // "" | saving | saved | error
  const timer = useRef(null);
  useEffect(() => { setD(v.data); setName(v.name); }, [v.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), []);
  const queue = (fn) => {
    setState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try { await fn(); setState("saved"); } catch (e) { console.error(e); setState("error"); }
    }, 700);
  };
  const patch = (p) => { const next = { ...d, ...p }; setD(next); queue(() => saveVenueDetails(v.id, p)); };
  const price = extraVenuePrice(d.capacity);
  const type = venueTypeLabel(d);
  return (
    <div className="rounded-[14px] border border-[#262626] bg-[#111] overflow-hidden">
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full flex items-center gap-3 p-3 text-left">
        <span className="w-11 h-11 shrink-0 rounded-full overflow-hidden flex items-center justify-center" style={{ background: color + "1f", color }}>
          {v.photo_url ? <img src={v.photo_url} alt="" className="w-full h-full object-cover" /> : <MapPin className="w-5 h-5" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[16px] font-semibold text-white truncate">{name || "Untitled venue"}</span>
          <span className="block text-[12.5px] text-white/50 truncate">{[type || "Set the venue type", d.capacity ? `cap ${d.capacity}` : "", d.shows_per_year ? `${d.shows_per_year} shows a year` : ""].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="shrink-0 text-[12px] text-white/50 text-right">{index === 0 ? "In your plan" : price ? `+$${price}/mo` : "+$10–20/mo"}</span>
        <ChevronDown className={`w-4 h-4 text-white/40 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 flex flex-col gap-3 border-t border-[#1f1f1f] pt-3">
          <label className="flex flex-col gap-1.5"><span className={lbl}>VENUE NAME</span>
            <input value={name} onChange={(e) => { setName(e.target.value); const nm = e.target.value; if (nm.trim()) queue(() => renameVenue(v.id, nm)); }} className={inputCls} aria-label="Venue name" />
          </label>
          <div className="flex flex-col gap-1.5"><span className={lbl}>VENUE TYPE</span>
            <TypePicker value={d.venue_type || ""} other={d.venue_type_other} onChange={patch} color={color} />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1.5"><span className={lbl}>CAPACITY</span>
              <input value={d.capacity || ""} onChange={(e) => patch({ capacity: digits(e.target.value) })} inputMode="numeric" placeholder="350" className={inputCls} aria-label="Capacity" />
            </label>
            <label className="flex flex-col gap-1.5"><span className={lbl}>SHOWS A YEAR</span>
              <input value={d.shows_per_year || ""} onChange={(e) => patch({ shows_per_year: digits(e.target.value) })} inputMode="numeric" placeholder="120" className={inputCls} aria-label="Shows a year" />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 text-[12.5px]">
            <span className="text-white/45">{index === 0 ? "Your plan's venue." : price ? `This venue adds $${price} a month (capacity ${d.capacity}).` : "Put the capacity in to see what this venue adds a month."}</span>
            <span className="text-white/45 shrink-0">{state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? <span className="text-red-400">Couldn't save</span> : ""}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function VenuesCard({ accent = "#60A5FA" }) {
  const navigate = useNavigate();
  const { venue, venues, loaded } = useVenues();
  const [open, setOpen] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", venue_type: "", capacity: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { if (loaded && venues.length === 1 && !open) setOpen(venues[0].id); }, [loaded, venues.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!loaded || !venue) return null;

  const extras = venues.slice(1).map((v) => extraVenuePrice(v.data?.capacity));
  const extraTotal = extras.reduce((s, p) => s + (p || 0), 0);
  const unpriced = extras.filter((p) => p == null).length;
  const formPrice = extraVenuePrice(form.capacity);

  const add = async () => {
    setBusy(true); setErr("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const id = await addVenue(user.id, form);
      setForm({ name: "", venue_type: "", capacity: "" }); setAdding(false); setOpen(id);
    } catch (e) { console.error(e); setErr(e?.message && !/^[A-Z_]+:/.test(e.message) ? e.message : "Couldn't add the venue. Try again."); }
    setBusy(false);
  };

  return (
    <section className="mx-5 lg:mx-0 mt-4 rounded-[16px] border border-[#262626] bg-[#151515] p-4 flex flex-col gap-3" style={SANS} aria-label="Your venues">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-[17px] font-bold text-white">{venues.length > 1 ? "Your venues" : "Your venue"}</h2>
          <p className="m-0 text-[13px] text-white/50">Type, capacity and shows a year{venues.length > 1 ? ", for each venue you run" : ""}.</p>
        </div>
        {venues.length > 1 && (
          <button type="button" onClick={() => navigate("/roster")} className="shrink-0 h-10 px-3 rounded-[10px] border text-[13px] font-semibold flex items-center gap-1.5" style={{ borderColor: accent + "66", color: accent }}>
            <LayoutGrid className="w-4 h-4" />Roster
          </button>
        )}
      </div>

      {venues.length === 0 && <p className="m-0 text-[14px] text-white/55">Your venue's details live in My Templates. Start it there, or add one here.</p>}
      {venues.map((v, i) => (
        <VenueRow key={v.id} v={v} index={i} color={accent} open={open === v.id} onToggle={() => setOpen(open === v.id ? "" : v.id)} />
      ))}

      {adding ? (
        <div className="rounded-[14px] border border-dashed p-3 flex flex-col gap-3" style={{ borderColor: accent + "77" }}>
          <label className="flex flex-col gap-1.5"><span className={lbl}>NEW VENUE'S NAME</span>
            <input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. The Back Room" className={inputCls} aria-label="New venue name" />
          </label>
          <div className="flex flex-col gap-1.5"><span className={lbl}>VENUE TYPE</span>
            <TypePicker value={form.venue_type} other={form.venue_type_other} onChange={(p) => setForm({ ...form, ...p })} color={accent} />
          </div>
          <label className="flex flex-col gap-1.5"><span className={lbl}>CAPACITY</span>
            <input value={form.capacity} onChange={(e) => setForm({ ...form, capacity: digits(e.target.value) })} inputMode="numeric" placeholder="350" className={inputCls} aria-label="New venue capacity" />
          </label>
          <p className="m-0 text-[13px] text-white/60">{venues.length === 0 ? "This is your plan's venue." : formPrice ? `Adds $${formPrice} a month to your plan.` : "An extra venue adds $10 (under 200 cap), $15 (200–499) or $20 (500+) a month."} Billing starts when payments go live; until then it's free.</p>
          {err && <p className="m-0 text-[13px] text-red-400">{err}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={busy || !form.name.trim()} onClick={add} className="h-11 px-4 rounded-[10px] font-bold text-[14px] disabled:opacity-50" style={{ background: accent, color: "#0d0d0d" }}>{busy ? "Adding…" : "Add the venue"}</button>
            <button type="button" onClick={() => { setAdding(false); setErr(""); }} className="h-11 px-3 text-[14px] text-white/60">Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="min-h-[48px] rounded-[12px] border border-dashed text-[14.5px] font-semibold flex items-center justify-center gap-2" style={{ borderColor: accent + "77", color: accent }}>
          <Plus className="w-4 h-4" />{venues.length ? "Add another venue you run" : "Add your venue"}
        </button>
      )}

      {venues.length > 1 && (
        <div className="flex items-center justify-between gap-3 pt-1 text-[13px]">
          <span className="text-white/55">Extra venues: {venues.length - 1}{extraTotal ? ` · +$${extraTotal}/mo` : ""}{unpriced ? ` (${unpriced} without a capacity yet)` : ""}</span>
          <button type="button" onClick={() => { forgetVenues(); navigate("/roster"); }} className="shrink-0 flex items-center gap-1 text-white/60 hover:text-white">See them all<ChevronRight className="w-4 h-4" /></button>
        </div>
      )}
      {venues.length > 1 && <p className="m-0 text-[12px] text-white/40">Billing starts when payments go live. Until then, extra venues are free.</p>}
    </section>
  );
}

// Me > Profile for a manager / artist with two or more acts (job 510): how
// many acts, what the extras add a month, and the way into the Roster. One
// act: nothing (claude/design-principle-one-act-vs-many.md).
export function ActsRosterCard({ accent = "#F87171" }) {
  const navigate = useNavigate();
  const { acts, loaded } = useActs();
  if (!loaded || acts.length < 2) return null;
  const extra = (acts.length - 1) * EXTRA_ACT_PRICE;
  return (
    <section className="mx-5 lg:mx-0 mt-4 rounded-[16px] border border-[#262626] bg-[#151515] p-4 flex flex-col gap-3" style={SANS} aria-label="Your acts">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-[17px] font-bold text-white">Your acts</h2>
          <p className="m-0 text-[13px] text-white/50 truncate">{acts.map((a) => a.name).join(", ")}</p>
        </div>
        <button type="button" onClick={() => navigate("/roster")} className="shrink-0 h-10 px-3 rounded-[10px] border text-[13px] font-semibold flex items-center gap-1.5" style={{ borderColor: accent + "66", color: accent }}>
          <LayoutGrid className="w-4 h-4" />Roster
        </button>
      </div>
      <p className="m-0 text-[12.5px] text-white/45">Your plan includes 1 act; {acts.length - 1} extra: +${extra}/mo. Billing starts when payments go live; until then, extra acts are free. Add acts in My Templates.</p>
    </section>
  );
}
