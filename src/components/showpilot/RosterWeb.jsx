import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Music, Plus, ChevronDown, ExternalLink, Send, Inbox, ListChecks, BarChart3 } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { eventTitle } from "@/lib/eventTitle";
import useBookings, { fmtDay } from "@/lib/useBookings";
import { useVenues, pickVenue, VENUE_TYPES, venueTypeLabel, extraVenuePrice, EXTRA_ACT_PRICE, saveVenueDetails, renameVenue, addVenue, forgetVenues } from "@/lib/venues";
import { pickAct, forgetActs, useActs } from "@/lib/acts";
import { loadRosterEvents, eventsFor, offersFor, norm } from "@/lib/roster";

// Roster (jobs 514, 518): every venue a venue account runs, or every act a
// manager runs, as cards with each one's own picture and banner. Pick one for
// its quick tasks, its picture / banner and (venues) details, or Open full
// profile to run the whole app as it. Managers with one act see none of this.
const SANS = { fontFamily: "Inter, system-ui, sans-serif" };
const MONO = { fontFamily: SCENE_MONO };
const G = "#8CFF3D"; const O = "#F97316";
const inputCls = "w-full min-w-0 h-11 px-3 rounded-[10px] bg-[#0b0b0b] border border-[#2a2a2a] text-white text-[15px] outline-none focus:border-white/40 placeholder:text-white/30";
const lbl = "block text-[10.5px] tracking-[0.12em] text-white/50 mb-1.5";
const digits = (v) => String(v || "").replace(/[^0-9]/g, "").slice(0, 6);
const has = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== "");
const STATE = { done: G, partial: O, empty: "#555" };

function TypeSelect({ value, other, onChange, id }) {
  return (
    <div className="flex flex-col gap-2">
      <select id={id} value={value || ""} onChange={(e) => onChange({ venue_type: e.target.value })} className={`${inputCls} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22><path d=%22M1 1l5 5 5-5%22 stroke=%22%23999%22 fill=%22none%22 stroke-width=%221.6%22/></svg>')] bg-no-repeat bg-[right_12px_center] pr-8`} aria-label="Venue type">
        <option value="">Pick a type</option>
        {VENUE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
      </select>
      {value === "other" && <input value={other || ""} onChange={(e) => onChange({ venue_type_other: e.target.value })} placeholder="What kind of venue?" aria-label="Other venue type" className={inputCls} />}
    </div>
  );
}

// One card per venue / act (job 518): its banner, its picture in the circle,
// open tasks and the next show. The one you pick is highlighted and gets a
// panel: Open full profile (the whole app runs as it), quick tasks, and for a
// venue its details. Its picture and banner are changed from Settings' first
// card while viewing it (Jay, 2026-12-03).
function Card({ it, on, color, viewing, onPick }) {
  return (
    <button type="button" onClick={onPick} aria-pressed={on} aria-label={`${it.name}${it.tasks ? `, ${it.tasks} open tasks` : ""}`}
      className="block w-full p-0 rounded-[14px] overflow-hidden text-left bg-[#141414] transition-shadow"
      style={{ border: on ? `2px solid ${color}` : "1px solid #262626", boxShadow: on ? `0 0 0 4px ${color}26` : "none" }}>
      <span className="relative block h-[84px] lg:h-[96px] overflow-hidden" style={{ background: `linear-gradient(120deg, ${color}40, #151515 70%)` }}>
        {it.banner && <img src={it.banner} alt="" className="w-full h-full object-cover block" />}
        <span aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(13,13,13,0) 35%, rgba(13,13,13,0.85))" }} />
        {viewing && <span className="absolute top-2 left-2 h-5 px-1.5 rounded-[5px] inline-flex items-center text-[9.5px] tracking-[0.12em] text-[#0d0d0d]" style={{ ...MONO, background: color }}>VIEWING</span>}
      </span>
      <span className="relative flex items-end gap-2.5 px-3 -mt-[26px]">
        <span className="w-[52px] h-[52px] shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-[#151515]" style={{ border: `2px solid ${color}`, color }}>
          {it.logo ? <img src={it.logo} alt="" className="w-full h-full object-cover" /> : it.kind === "venue" ? <MapPin className="w-5 h-5" /> : <Music className="w-5 h-5" />}
        </span>
        <span className="min-w-0 pb-0.5">
          <span className="block text-[16px] font-bold text-white truncate">{it.name}</span>
          <span className="block text-[12px] text-white/60 truncate">{it.sub || " "}</span>
        </span>
      </span>
      <span className="flex flex-wrap gap-1.5 px-3 pt-2.5 pb-3">
        <span className="h-[22px] px-2 rounded-md inline-flex items-center text-[11.5px] font-semibold" style={{ color: it.tasks ? O : G, background: (it.tasks ? O : G) + "1f" }}>{it.tasks ? `${it.tasks} open task${it.tasks === 1 ? "" : "s"}` : "All clear"}</span>
        <span className="h-[22px] px-2 rounded-md inline-flex items-center text-[11.5px] text-white/70 bg-[#1a1a1a] truncate max-w-full">{it.next ? `Next: ${fmtDay(it.next.date)}` : "No shows coming up"}</span>
      </span>
    </button>
  );
}

function Quick({ label, line, Icon, warn, color, onClick }) {
  return (
    <button type="button" onClick={onClick} className="text-left min-h-[64px] lg:min-h-[92px] rounded-[12px] border bg-[#101010] p-3 flex flex-col gap-1" style={{ borderColor: warn ? O + "66" : "#262626" }}>
      <Icon className="hidden lg:block w-5 h-5" style={{ color: warn ? O : color }} />
      <span className="text-[14px] font-semibold text-white">{label}</span>
      <span className="text-[12px]" style={{ color: warn ? O : "rgba(255,255,255,0.6)" }}>{line}</span>
    </button>
  );
}

export default function RosterWeb({ kind = "venue", color = "#60A5FA", full = false }) {
  const navigate = useNavigate();
  const isVenue = kind === "venue";
  const v = useVenues();
  const actsNow = useActs();
  const { data: bookings } = useBookings();
  const [actRows, setActRows] = useState(null);
  const [actRev, setActRev] = useState(0);
  const [ev, setEv] = useState(null);
  const [sel, setSel] = useState("");
  const [adding, setAdding] = useState(false);
  const [details, setDetails] = useState(false);

  useEffect(() => { loadRosterEvents().then(setEv).catch((e) => { console.error(e); setEv({ gigs: [], tasks: {}, taskList: [] }); }); }, []);
  useEffect(() => {
    if (isVenue) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("saved_templates").select("id, name, data, created_at").eq("owner_id", user.id).eq("category", "artist").order("created_at", { ascending: true });
      setActRows((data || []).filter((t) => (t.name || "").trim()));
    })();
  }, [isVenue, actRev]);

  const items = useMemo(() => {
    const base = isVenue
      ? v.venues.map((x, i) => {
        const d = x.data || {};
        return { kind: "venue", key: x.id, name: x.name, logo: x.logo, banner: x.banner, data: d, index: i,
          sub: [venueTypeLabel(d), d.capacity ? `cap ${d.capacity}` : ""].filter(Boolean).join(" · ") || "Set the type and capacity",
          match: (g) => norm(g.venue) === norm(x.name) };
      })
      : (actRows || []).map((t, i) => {
        const d = t.data || {};
        return { kind: "act", key: t.id, name: t.name.trim(), logo: d.photo_url || "", banner: d.banner_url || "", data: d, index: i,
          sub: [(d.genre_tags || []).slice(0, 2).join(" / "), d.band_members?.length ? `${d.band_members.length} member${d.band_members.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · "),
          match: (g) => (g.acts || []).some((a) => norm(a) === norm(t.name)) };
      });
    return base.map((it) => {
      const e = eventsFor(ev?.gigs, it.match);
      const ids = new Set(e.all.map((g) => g.id));
      const tl = (ev?.taskList || []).filter((t) => ids.has(t.show_id));
      return { ...it, next: e.upcoming[0] || null, taskList: tl, tasks: tl.length };
    });
  }, [isVenue, v.venues, actRows, ev]);

  const loaded = isVenue ? v.loaded && v.venue : actRows !== null;
  if (!loaded) return null;
  // A manager / artist with one act: the plain layout, no roster (one act vs
  // many), just a way to add another (job 521). Adding the second one is
  // what brings the Roster in.
  if (!isVenue && items.length < 2) {
    return (
      <button type="button" onClick={() => navigate("/my-templates?act=new")}
        className={`${full ? "w-full" : "mx-5 lg:mx-0 mt-4 w-[calc(100%-2.5rem)] lg:w-full"} min-h-[52px] px-4 rounded-[14px] border-[1.5px] border-dashed flex items-center justify-center gap-2 text-[14.5px] font-semibold`}
        style={{ borderColor: color + "77", color, ...SANS }}>
        <Plus className="w-4 h-4" />{items.length ? "Add another act" : "Add your act"}
        {items.length > 0 && <span className="font-normal text-white/50">· +${EXTRA_ACT_PRICE}/mo</span>}
      </button>
    );
  }

  const viewingKey = isVenue ? v.current : (items.find((it) => norm(it.name) === norm(actsNow.current))?.key || "");
  const current = items.find((it) => it.key === sel) || items.find((it) => it.key === viewingKey) || items[0] || null;
  const many = items.length > 1;
  const extras = Math.max(0, items.length - 1);
  const extraTotal = isVenue ? items.slice(1).reduce((s, it) => s + (extraVenuePrice(it.data.capacity) || 0), 0) : extras * EXTRA_ACT_PRICE;
  const priceOf = (it) => (it.index === 0 ? "In your plan" : isVenue ? (extraVenuePrice(it.data.capacity) ? `extra venue +$${extraVenuePrice(it.data.capacity)}/mo` : "extra venue +$10–20/mo") : `extra act +$${EXTRA_ACT_PRICE}/mo`);
  const priceFoot = extras ? `${extras} extra ${isVenue ? (extras === 1 ? "venue" : "venues") : (extras === 1 ? "act" : "acts")} · +$${extraTotal}/mo · free until payments go live` : `Your plan includes 1 ${isVenue ? "venue" : "act"}.`;

  // Running as one (job 518): the same pick that narrows Calendar, Dates and
  // Needs me, now the whole app (its bar and Cockpit too).
  const runAs = (it) => { if (isVenue) pickVenue(it.key); else { forgetActs(); pickAct(it.name); } };

  const panel = (it) => {
    const off = offersFor(bookings, { kind, actName: it.name });
    const offerLine = !off ? "…" : off.onYou.length ? `${off.onYou.length} waiting on you` : off.out.length ? `${off.out.length} out, waiting` : "None waiting";
    return (
      <div className="rounded-[16px] border bg-[#131313] p-4 flex flex-col gap-3" style={{ borderColor: color + "55", ...SANS }}>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="w-11 h-11 shrink-0 rounded-full overflow-hidden flex items-center justify-center" style={{ border: `2px solid ${color}`, color, background: "#151515" }}>
            {it.logo ? <img src={it.logo} alt="" className="w-full h-full object-cover" /> : isVenue ? <MapPin className="w-5 h-5" /> : <Music className="w-5 h-5" />}
          </span>
          <span className="flex-1 min-w-[160px]">
            {isVenue ? <VenueName it={it} /> : <span className="block text-[19px] font-bold text-white truncate">{it.name}</span>}
            <span className="block text-[12.5px] text-white/55 truncate">{[it.sub, priceOf(it)].filter(Boolean).join(" · ")}</span>
          </span>
          {many && (
            <button type="button" onClick={() => { runAs(it); navigate("/"); }} className="h-11 px-4 rounded-[11px] inline-flex items-center gap-2 font-bold text-[15px]" style={{ background: color, color: "#0d0d0d" }}>
              <ExternalLink className="w-4 h-4" />{it.key === viewingKey ? "Back to its profile" : "Open full profile"}
            </button>
          )}
        </div>
        <p className="m-0 text-[10.5px] tracking-[0.14em] text-white/55" style={MONO}>QUICK TASKS</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <Quick label="Send a booking package" line={isVenue ? "To an act or agent" : "To a venue or promoter"} Icon={Send} color={color} onClick={() => { runAs(it); navigate("/book"); }} />
          <Quick label="Packages sent to you" line={offerLine} Icon={Inbox} warn={!!off?.onYou.length} color={color} onClick={() => { runAs(it); navigate("/bookings"); }} />
          <Quick label="Tasks" line={it.tasks ? `${it.tasks} open` : "All clear"} Icon={ListChecks} warn={it.tasks > 0} color={color} onClick={() => { runAs(it); navigate("/?view=needs&tasks=1"); }} />
          <Quick label="Analytics" line={isVenue ? "Nights, door, settlements" : "Shows, draw, money"} Icon={BarChart3} color={color} onClick={() => { runAs(it); navigate(`/analytics?${isVenue ? "venue" : "act"}=${encodeURIComponent(it.key)}`); }} />
        </div>
        {isVenue && (
          <div>
            <button type="button" onClick={() => setDetails((o) => !o)} aria-expanded={details} className="min-h-[36px] text-[13.5px] font-semibold flex items-center gap-1.5" style={{ color }}>
              Venue details <ChevronDown className="w-3.5 h-3.5 transition-transform" style={{ transform: details ? "rotate(180deg)" : "none" }} />
            </button>
            {details && <div className="mt-2"><VenueFields it={it} /></div>}
          </div>
        )}
        <p className="m-0 pt-2 border-t border-[#1f1f1f] text-[12px] text-white/45">{priceFoot}</p>
      </div>
    );
  };

  const addPanel = isVenue && <AddVenue color={color} first={items.length === 0} onDone={(id) => { setAdding(false); if (id) setSel(id); }} />;

  return (
    <section className={full ? "" : "mx-5 lg:mx-0 mt-4"} aria-label="Roster" style={SANS}>
      <div className="flex items-baseline gap-3 mb-3">
        <h2 className="m-0 text-[28px] leading-none font-bold tracking-[0.03em] text-white" style={{ fontFamily: SCENE_FONT }}>ROSTER</h2>
        <span className="text-[10.5px] tracking-[0.12em] text-white/55" style={MONO}>{items.length} {isVenue ? (items.length === 1 ? "VENUE" : "VENUES") : "ACTS"}{many ? " · TAP ONE" : ""}</span>
      </div>
      {/* The picked one's panel sits right after its card (under it on a
          phone, under its row on a computer: the grid packs the cards after
          it back into that row). */}
      <div className={`grid grid-flow-row-dense grid-cols-1 sm:grid-cols-2 ${full ? "lg:grid-cols-3" : "xl:grid-cols-3"} gap-3`}>
        {items.map((it) => (
          <React.Fragment key={it.key}>
            <Card it={it} color={color} on={!adding && current?.key === it.key} viewing={many && it.key === viewingKey} onPick={() => { setAdding(false); setSel(it.key); setDetails(false); }} />
            {!adding && current?.key === it.key && <div className="col-span-full">{panel(it)}</div>}
          </React.Fragment>
        ))}
        {!adding && (
          <button type="button" onClick={() => (isVenue ? setAdding(true) : navigate("/my-templates"))}
            className="min-h-[64px] sm:min-h-[180px] rounded-[14px] border-[1.5px] border-dashed flex sm:flex-col items-center justify-center gap-1.5 text-[14px] font-semibold" style={{ borderColor: color + "77", color }}>
            <Plus className="w-5 h-5" />{isVenue ? (items.length ? "Add a venue" : "Add your venue") : "Add an act"}
            {items.length > 0 && <span className="text-[12px] font-normal text-white/50">{isVenue ? "+$10–20/mo" : `+$${EXTRA_ACT_PRICE}/mo`}</span>}
          </button>
        )}
      </div>
      {adding && <div className="mt-3">{addPanel}</div>}
    </section>
  );
}

// A venue's name, changed in place (saves after a pause).
function VenueName({ it }) {
  const [name, setName] = useState(it.name);
  const t = useRef(null);
  useEffect(() => { setName(it.name); }, [it.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <input value={name} onChange={(e) => { const nm = e.target.value; setName(nm); clearTimeout(t.current); if (nm.trim()) t.current = setTimeout(() => renameVenue(it.key, nm).catch(console.error), 800); }}
      aria-label="Venue name" className="w-full bg-transparent text-[18px] font-bold text-white outline-none border-b border-transparent focus:border-white/30" />
  );
}

// Type (its own line, so it's never cut off), then capacity and shows a year.
function VenueFields({ it }) {
  const [d, setD] = useState(it.data);
  const [state, setState] = useState("");
  const t = useRef(null);
  useEffect(() => { setD(it.data); }, [it.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(t.current), []);
  const patch = (p) => {
    setD((x) => ({ ...x, ...p })); setState("saving");
    clearTimeout(t.current);
    t.current = setTimeout(async () => { try { await saveVenueDetails(it.key, p); setState("saved"); } catch (e) { console.error(e); setState("error"); } }, 700);
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0 col-span-2"><span className={lbl} style={MONO}>TYPE</span><TypeSelect value={d.venue_type} other={d.venue_type_other} onChange={patch} id={`type-${it.key}`} /></label>
        <label className="min-w-0"><span className={lbl} style={MONO}>CAPACITY</span><input value={d.capacity || ""} onChange={(e) => patch({ capacity: digits(e.target.value) })} inputMode="numeric" placeholder="350" aria-label="Capacity" className={inputCls} /></label>
        <label className="min-w-0"><span className={lbl} style={MONO}>SHOWS/YR</span><input value={d.shows_per_year || ""} onChange={(e) => patch({ shows_per_year: digits(e.target.value) })} inputMode="numeric" placeholder="120" aria-label="Shows a year" className={inputCls} /></label>
      </div>
      <span className="block mt-1 h-4 text-right text-[11.5px] text-white/40">{state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? <span className="text-red-400">Couldn't save</span> : ""}</span>
    </div>
  );
}

function AddVenue({ color, first, onDone }) {
  const [form, setForm] = useState({ name: "", venue_type: "", capacity: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const price = extraVenuePrice(form.capacity);
  const add = async () => {
    setBusy(true); setErr("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const id = await addVenue(user.id, form);
      forgetVenues(); onDone(id);
    } catch (e) { console.error(e); setErr(e?.message && !/^[A-Z_]+:/.test(e.message) ? e.message : "Couldn't add the venue. Try again."); }
    setBusy(false);
  };
  return (
    <div className="rounded-[16px] border border-dashed p-4 flex flex-col gap-3 bg-[#111]" style={{ borderColor: color + "77", ...SANS }}>
      <span className="text-[16px] font-bold text-white">{first ? "Your venue" : "Add a venue you run"}</span>
      <label><span className={lbl} style={MONO}>NAME</span><input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. The Back Room" aria-label="New venue name" className={inputCls} /></label>
      <div className="grid grid-cols-[1.5fr_1fr] gap-2">
        <label className="min-w-0"><span className={lbl} style={MONO}>TYPE</span><TypeSelect value={form.venue_type} other={form.venue_type_other} onChange={(p) => setForm({ ...form, ...p })} /></label>
        <label className="min-w-0"><span className={lbl} style={MONO}>CAPACITY</span><input value={form.capacity} onChange={(e) => setForm({ ...form, capacity: digits(e.target.value) })} inputMode="numeric" placeholder="350" aria-label="New venue capacity" className={inputCls} /></label>
      </div>
      <p className="m-0 text-[12.5px] text-white/55">{first ? "Your plan's venue." : price ? `Adds $${price} a month.` : "Adds $10 (under 200 cap), $15 (200–499) or $20 (500+) a month."} {first ? "" : "Free until payments go live."}</p>
      {err && <p className="m-0 text-[13px] text-red-400">{err}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy || !form.name.trim()} onClick={add} className="h-11 px-4 rounded-[10px] font-bold text-[14px] disabled:opacity-50" style={{ background: color, color: "#0d0d0d" }}>{busy ? "Adding…" : "Add the venue"}</button>
        <button type="button" onClick={() => onDone(null)} className="h-11 px-3 text-[14px] text-white/60">Cancel</button>
      </div>
    </div>
  );
}
