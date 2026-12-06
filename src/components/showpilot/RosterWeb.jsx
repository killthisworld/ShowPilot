import React, { useEffect, useMemo, useRef, useState } from "react";
import useFlushOnLeave from "@/hooks/useFlushOnLeave";
import { useNavigate } from "react-router-dom";
import { MapPin, Music, Plus, ChevronDown, ExternalLink, Send, Inbox, ListChecks, BarChart3, IdCard } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { eventTitle } from "@/lib/eventTitle";
import useBookings, { fmtDay } from "@/lib/useBookings";
import { useVenues, pickVenue, VENUE_TYPES, venueTypeLabel, extraVenuePrice, EXTRA_ACT_PRICE, saveVenueDetails, renameVenue, addVenue, forgetVenues } from "@/lib/venues";
import { pickAct, forgetActs, useActs } from "@/lib/acts";
import { loadRosterEvents, eventsFor, offersFor, norm } from "@/lib/roster";

// Roster (jobs 514, 518, 523): every venue a venue account runs, or every act
// a manager runs, as a web (Jay, 2026-12-03): the main one (the plan's own) is
// the big circle in the middle, the others around it, each circle its profile
// picture. Tap one and its card opens under the web (beside it on a computer):
// banner, open tasks, next show, then Open full profile (run the whole app as
// it) and the quick tasks. A dashed + circle adds another. Managers with one
// act see none of this on Me (their "Add another act" is in My Templates).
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

// The web: main one in the middle, the rest on a ring joined to it, + last.
function Web({ items, selKey, viewingKey, adding, onPick, onAdd, color, isVenue }) {
  const [main, ...rest] = items;
  const ring = onAdd ? [...rest, { key: "__add", add: true }] : rest;
  const n = ring.length;
  const size = n <= 6 ? 22 : n <= 9 ? 18 : 15; // % of the web's width
  const R = 36;
  const pos = (i) => {
    const a = ((n === 1 ? 90 : -90 + (360 / n) * i) * Math.PI) / 180;
    return { x: 50 + R * Math.cos(a), y: 50 + R * Math.sin(a) };
  };
  const Pic = ({ it, big }) => (
    <span className="absolute inset-0 rounded-full overflow-hidden flex items-center justify-center" style={{ background: "#151515", color }}>
      {it.logo ? <img src={it.logo} alt="" className="w-full h-full object-cover" /> : isVenue ? <MapPin className={big ? "w-9 h-9" : "w-5 h-5"} /> : <Music className={big ? "w-9 h-9" : "w-5 h-5"} />}
      <span aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0) 38%, rgba(0,0,0,0.82))" }} />
    </span>
  );
  const node = (it, x, y, w, big) => {
    const on = !adding && it.key === selKey;
    return (
      <button key={it.key} type="button" onClick={() => onPick(it.key)} aria-pressed={on}
        aria-label={`${it.name}${big ? " (main)" : ""}${it.tasks ? `, ${it.tasks} open tasks` : ""}`}
        className="absolute -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full flex flex-col items-center justify-end transition-transform active:scale-95"
        style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, paddingBottom: big ? "13%" : "11%" }}>
        <span className="absolute -inset-[3px] rounded-full" style={{ border: `${big ? 3 : 2}px solid ${on ? color : big ? color + "99" : "#3a3a3a"}`, boxShadow: on ? `0 0 0 4px ${color}33, 0 0 22px ${color}55` : big ? `0 0 26px ${color}33` : "none" }} />
        <Pic it={it} big={big} />
        <span className={`relative px-1.5 text-center leading-[1.05] font-bold text-white line-clamp-2 break-words ${big ? "text-[14px]" : "text-[10.5px]"}`} style={{ textShadow: "0 1px 4px #000" }}>{it.name}</span>
        {it.tasks > 0 && <span aria-hidden="true" className="absolute top-0 right-0 min-w-[20px] h-[20px] px-1 rounded-full text-[10.5px] font-extrabold text-black flex items-center justify-center border-2 border-[#0d0d0d]" style={{ background: O }}>{it.tasks}</span>}
        {it.key === viewingKey && items.length > 1 && <span aria-hidden="true" className="absolute -bottom-2 left-1/2 -translate-x-1/2 h-[16px] px-1.5 rounded-[4px] inline-flex items-center text-[8.5px] tracking-[0.12em] text-[#0d0d0d]" style={{ ...MONO, background: color }}>VIEWING</span>}
      </button>
    );
  };
  return (
    <div className="relative w-full max-w-[380px] mx-auto aspect-square select-none">
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
        <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.35" strokeDasharray="1.2 1.6" />
        {ring.map((it, i) => {
          const p = pos(i);
          const on = !it.add ? !adding && it.key === selKey : adding;
          return <line key={`l-${it.key}`} x1="50" y1="50" x2={p.x} y2={p.y} stroke={color} strokeWidth={on ? 0.7 : 0.4} strokeOpacity={on ? 0.85 : 0.28} strokeDasharray={it.add ? "1.4 1.4" : undefined} />;
        })}
      </svg>
      {ring.map((it, i) => {
        const p = pos(i);
        if (it.add) {
          return (
            <button key="__add" type="button" onClick={onAdd} aria-label={isVenue ? "Add a venue" : "Add an act"}
              className="absolute -translate-x-1/2 -translate-y-1/2 aspect-square rounded-full border-2 border-dashed flex flex-col items-center justify-center gap-0.5 bg-[#0d0d0d]"
              style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${size}%`, borderColor: adding ? color : color + "77", color }}>
              <Plus className="w-5 h-5" /><span className="text-[9.5px] font-semibold">{isVenue ? "Venue" : "Act"}</span>
            </button>
          );
        }
        return node(it, p.x, p.y, size, false);
      })}
      {main && node(main, 50, 50, 34, true)}
    </div>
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
  // A manager / artist with one act (job 550): the Roster page shows the
  // same web as venues, with adding an act right there. Me keeps the plain
  // one-act layout (one act vs many).
  if (!isVenue && items.length < 2 && !full) return null;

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

  // Its card (job 523): the banner with its picture, name, open tasks and next
  // show, then what you'd do with it.
  const panel = (it) => {
    const off = offersFor(bookings, { kind, actName: it.name });
    const offerLine = !off ? "…" : off.onYou.length ? `${off.onYou.length} waiting on you` : off.out.length ? `${off.out.length} out, waiting` : "None waiting";
    return (
      <div className="rounded-[16px] border bg-[#131313] overflow-hidden flex flex-col" style={{ borderColor: color + "55", ...SANS }}>
        <div className="relative h-[92px] lg:h-[110px] overflow-hidden" style={{ background: `linear-gradient(120deg, ${color}40, #151515 70%)` }}>
          {it.banner && <img src={it.banner} alt="" className="w-full h-full object-cover block" />}
          <span aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(19,19,19,0) 30%, rgba(19,19,19,0.95))" }} />
          {many && it.key === viewingKey && <span className="absolute top-2.5 left-2.5 h-5 px-1.5 rounded-[5px] inline-flex items-center text-[9.5px] tracking-[0.12em] text-[#0d0d0d]" style={{ ...MONO, background: color }}>VIEWING</span>}
        </div>
        <div className="p-4 pt-0 flex flex-col gap-3">
        <div className="flex items-end gap-3 -mt-[30px] relative">
          <span className="w-[60px] h-[60px] shrink-0 rounded-full overflow-hidden flex items-center justify-center" style={{ border: `2px solid ${color}`, color, background: "#151515" }}>
            {it.logo ? <img src={it.logo} alt="" className="w-full h-full object-cover" /> : isVenue ? <MapPin className="w-6 h-6" /> : <Music className="w-6 h-6" />}
          </span>
          <span className="flex-1 min-w-0 pb-0.5">
            {isVenue ? <VenueName it={it} /> : <span className="block text-[19px] font-bold text-white truncate">{it.name}</span>}
            <span className="block text-[12.5px] text-white/55 truncate">{[it.sub, priceOf(it)].filter(Boolean).join(" · ")}</span>
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="h-[24px] px-2 rounded-md inline-flex items-center text-[12px] font-semibold" style={{ color: it.tasks ? O : G, background: (it.tasks ? O : G) + "1f" }}>{it.tasks ? `${it.tasks} open task${it.tasks === 1 ? "" : "s"}` : "All clear"}</span>
          <span className="h-[24px] px-2 rounded-md inline-flex items-center text-[12px] text-white/75 bg-[#1c1c1c] truncate max-w-full">{it.next ? `Next: ${fmtDay(it.next.date)}${it.next.event_name || it.next.venue ? ` · ${eventTitle(it.next) || it.next.venue}` : ""}` : "No shows coming up"}</span>
        </div>
        {many && (
          <button type="button" onClick={() => { runAs(it); navigate("/"); }} className="h-12 w-full rounded-[12px] inline-flex items-center justify-center gap-2 font-bold text-[15px]" style={{ background: color, color: "#0d0d0d" }}>
            <ExternalLink className="w-4 h-4" />{it.key === viewingKey ? "Back to its profile" : "Open full profile"}
          </button>
        )}
        <p className="m-0 text-[10.5px] tracking-[0.14em] text-white/55" style={MONO}>QUICK TASKS</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <Quick label="Send a booking package" line={isVenue ? "To an act or agent" : "To a venue or promoter"} Icon={Send} color={color} onClick={() => { runAs(it); navigate("/book"); }} />
          <Quick label="Packages sent to you" line={offerLine} Icon={Inbox} warn={!!off?.onYou.length} color={color} onClick={() => { runAs(it); navigate("/bookings"); }} />
          <Quick label="Tasks" line={it.tasks ? `${it.tasks} open` : "All clear"} Icon={ListChecks} warn={it.tasks > 0} color={color} onClick={() => { runAs(it); navigate("/?view=needs&tasks=1"); }} />
          <Quick label="Share card" line={isVenue ? "This venue\u2019s own card and link" : "This act\u2019s own card and link"} Icon={IdCard} color={color} onClick={() => { runAs(it); navigate("/experience?tab=pilot"); }} />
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
      </div>
    );
  };

  const addPanel = isVenue
    ? <AddVenue color={color} first={items.length === 0} onDone={(id) => { setAdding(false); if (id) setSel(id); }} />
    : <AddActButton color={color} first={items.length === 0} onClick={() => navigate("/my-templates?act=new")} />;

  return (
    <section className={full ? "" : "mx-5 lg:mx-0 mt-4"} aria-label="Roster" style={SANS}>
      <div className="flex items-baseline gap-3 mb-3">
        <h2 className="m-0 text-[28px] leading-none font-bold tracking-[0.03em] text-white" style={{ fontFamily: SCENE_FONT }}>ROSTER</h2>
        <span className="text-[10.5px] tracking-[0.12em] text-white/55" style={MONO}>{items.length} {isVenue ? (items.length === 1 ? "VENUE" : "VENUES") : (items.length === 1 ? "ACT" : "ACTS")}{many ? " · TAP A CIRCLE" : ""}</span>
      </div>
      {/* Phone: the web, its card under it. Computer: side by side. */}
      <div className={`grid gap-4 ${full ? "lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]" : "xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]"} lg:items-start`}>
        <Web items={items} selKey={current?.key} viewingKey={viewingKey} adding={adding} color={color} isVenue={isVenue}
          onPick={(k) => { setAdding(false); setSel(k); setDetails(false); }}
          onAdd={() => (isVenue ? setAdding(true) : navigate("/my-templates?act=new"))} />
        <div className="flex flex-col gap-3">
          {!isVenue && items.length > 0 && addPanel}
          {adding || !items.length ? addPanel : current ? panel(current) : null}
        </div>
      </div>
    </section>
  );
}

// Adding an act (job 550): a big dashed button on the Roster; the act's
// details are filled in on its My Templates page.
function AddActButton({ color, first, onClick }) {
  return (
    <button type="button" onClick={onClick}
      className="w-full min-h-[54px] px-4 rounded-[14px] border-[1.5px] border-dashed flex items-center justify-center gap-2 text-[15px] font-bold"
      style={{ borderColor: color + "99", color, background: color + "0d", ...SANS }}>
      <Plus className="w-[18px] h-[18px]" />{first ? "Add your act" : "Add another act"}
      {!first && <span className="font-normal text-white/50">· +${EXTRA_ACT_PRICE}/mo</span>}
    </button>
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
  // Every field changed since the last save goes together (two quick edits
  // used to keep only the second), and leaving saves what's waiting.
  const waiting = useRef(null);
  const send = async () => {
    const p = waiting.current;
    waiting.current = null;
    if (!p) return;
    try { await saveVenueDetails(it.key, p); setState("saved"); } catch (e) { console.error(e); setState("error"); }
  };
  useFlushOnLeave(() => { clearTimeout(t.current); return send(); });
  const patch = (p) => {
    setD((x) => ({ ...x, ...p })); setState("saving");
    waiting.current = { ...(waiting.current || {}), ...p };
    clearTimeout(t.current);
    t.current = setTimeout(send, 700);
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
