import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Music, Plus, ChevronRight, ChevronDown } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { eventTitle } from "@/lib/eventTitle";
import useBookings, { fmtDay } from "@/lib/useBookings";
import { useVenues, pickVenue, VENUE_TYPES, venueTypeLabel, extraVenuePrice, EXTRA_ACT_PRICE, saveVenueDetails, renameVenue, addVenue, forgetVenues } from "@/lib/venues";
import { pickAct, forgetActs } from "@/lib/acts";
import { loadRosterEvents, eventsFor, readinessOf, offersFor, norm } from "@/lib/roster";

// Your venues / your acts (job 514). One venue: a single line. Two or more:
// a web, one circle each (its picture, a dot for how complete its details
// are, a badge for open tasks) and a short panel for the one you tap: the
// next show as a ticket (tap: the event) with how ready it is, Tasks (tap:
// Needs me for it), Offers waiting (tap: Bookings), and for a venue its
// type, capacity and shows a year. Managers with one act see none of this.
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

// The ring: one circle per item, + to add, around the middle.
function Ring({ items, active, onPick, color, title, sub, onAdd }) {
  const all = onAdd ? [...items, { key: "__add", add: true }] : items;
  const n = all.length;
  return (
    <div className="relative w-full max-w-[340px] mx-auto aspect-square" style={SANS}>
      <span aria-hidden="true" className="absolute inset-[14%] rounded-full border border-dashed border-white/10" />
      {all.map((it, i) => {
        const a = (-90 + (360 / n) * i) * (Math.PI / 180);
        const x = 50 + 36 * Math.cos(a); const y = 50 + 36 * Math.sin(a);
        return <span key={`l-${it.key}`} aria-hidden="true" className="absolute h-[1.5px] origin-left" style={{ left: "50%", top: "50%", width: "30%", transform: `rotate(${(-90 + (360 / n) * i)}deg)`, background: color, opacity: it.key === active ? 0.7 : 0.2 }} data-x={x} data-y={y} />;
      })}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[34%] aspect-square rounded-full flex flex-col items-center justify-center text-center" style={{ background: `radial-gradient(circle at 50% 35%, ${color}33, #0d0d0d 75%)`, border: `2px solid ${color}`, boxShadow: `0 0 28px ${color}44` }}>
        <span className="text-[21px] leading-[0.95] font-bold tracking-[0.03em]" style={{ fontFamily: SCENE_FONT, color }}>{title}</span>
        <span className="mt-1 text-[9.5px] tracking-[0.14em] text-white/70" style={MONO}>{sub}</span>
      </div>
      {all.map((it, i) => {
        const a = (-90 + (360 / n) * i) * (Math.PI / 180);
        const x = 50 + 36 * Math.cos(a); const y = 50 + 36 * Math.sin(a);
        const on = it.key === active;
        if (it.add) {
          return (
            <button key="__add" type="button" onClick={onAdd} aria-label="Add one" className="absolute -translate-x-1/2 -translate-y-1/2 w-[21%] aspect-square rounded-full border-2 border-dashed flex items-center justify-center bg-[#0d0d0d]" style={{ left: `${x}%`, top: `${y}%`, borderColor: on ? color : color + "77", color }}>
              <Plus className="w-6 h-6" />
            </button>
          );
        }
        return (
          <button key={it.key} type="button" onClick={() => onPick(it.key)} aria-pressed={on} aria-label={`${it.name}${it.tasks ? `, ${it.tasks} open tasks` : ""}`}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-[21%] aspect-square rounded-full flex flex-col items-center justify-end pb-[12%] overflow-visible"
            style={{ left: `${x}%`, top: `${y}%` }}>
            <span className="absolute inset-0 rounded-full overflow-hidden" style={{ background: "#151515", border: `2px solid ${on ? color : "#333"}`, boxShadow: on ? `0 0 0 3px ${color}44` : "none" }}>
              {it.photo && <img src={it.photo} alt="" className="w-full h-full object-cover" />}
              <span aria-hidden="true" className="absolute inset-0" style={{ background: it.photo ? "linear-gradient(to bottom, rgba(0,0,0,0) 30%, rgba(0,0,0,0.8))" : "none" }} />
            </span>
            <span className="relative px-1 text-center text-[10.5px] leading-[1.05] font-bold text-white line-clamp-2 break-words" style={{ textShadow: "0 1px 4px #000" }}>{it.name}</span>
            <span aria-hidden="true" className="absolute top-[8%] right-[12%] w-2.5 h-2.5 rounded-full border border-black" style={{ background: STATE[it.state] }} />
            {it.tasks > 0 && <span aria-hidden="true" className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold text-black flex items-center justify-center" style={{ background: O }}>{it.tasks}</span>}
          </button>
        );
      })}
    </div>
  );
}

function Ticket({ gig, ready, color, onOpen }) {
  if (!gig) {
    return <div className="rounded-[14px] border border-dashed border-[#333] px-4 py-3.5 text-[14px] text-white/50">No shows coming up.</div>;
  }
  const d = gig.date ? new Date(gig.date + "T00:00:00") : null;
  const pct = ready && ready.total ? Math.round((ready.done / ready.total) * 100) : 0;
  return (
    <button type="button" onClick={onOpen} className="relative w-full flex rounded-[14px] overflow-hidden text-left border" style={{ borderColor: color + "55", background: `linear-gradient(135deg, ${color}26, #0f0f0f)` }} aria-label={`Next show: ${eventTitle(gig)}, ${fmtDay(gig.date)}. Open the event.`}>
      <span className="w-[74px] shrink-0 flex flex-col items-center justify-center py-2.5 border-r-2 border-dashed" style={{ borderColor: color + "44" }}>
        <span className="text-[10.5px] tracking-[0.12em] text-white/65" style={MONO}>{d ? d.toLocaleDateString("en-US", { month: "short" }).toUpperCase() : "TBD"}</span>
        <span className="text-[30px] leading-none font-bold" style={{ fontFamily: SCENE_FONT, color }}>{d ? d.getDate() : "?"}</span>
        <span className="text-[10.5px] tracking-[0.12em] text-white/65" style={MONO}>{d ? d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase() : ""}</span>
      </span>
      <span className="flex-1 min-w-0 px-3.5 py-2.5 pr-8">
        <span className="block text-[16px] font-bold text-white truncate">{eventTitle(gig)}</span>
        <span className="block text-[12px] text-white/60 truncate">{ready?.line || gig.venue || " "}</span>
        {ready === undefined ? (
          <span className="block mt-2 text-[11.5px] text-white/40">Checking how ready it is…</span>
        ) : ready && ready.total > 0 ? (
          <>
            <span className="block mt-2 h-[5px] rounded-full bg-white/10 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: G }} /></span>
            <span className="mt-1 flex items-center justify-between gap-2 text-[11.5px]">
              <span className="text-white/65 shrink-0">{ready.label} {ready.done} of {ready.total} in</span>
              <span className="truncate" style={{ color: ready.waiting.length ? O : G }}>{ready.waiting.length ? `waiting: ${ready.waiting.join(", ")}` : "all in"}</span>
            </span>
          </>
        ) : null}
      </span>
      <ChevronRight className="absolute right-3 top-3 w-4 h-4 text-white/45" />
    </button>
  );
}

function Tile({ label, big, line, color, warn, onClick }) {
  return (
    <button type="button" onClick={onClick} className="relative text-left rounded-[12px] border bg-[#101010] px-3 py-2.5 min-h-[78px]" style={{ borderColor: warn ? O + "66" : "#232323" }}>
      <span className="block text-[10.5px] tracking-[0.12em] text-white/50" style={MONO}>{label}</span>
      <span className="block mt-1 text-[15px] font-bold" style={{ color: warn ? O : color || "#fff" }}>{big}</span>
      <span className="block text-[11.5px] text-white/55 line-clamp-2">{line}</span>
      <ChevronRight className="absolute right-2.5 top-2.5 w-4 h-4 text-white/35" />
    </button>
  );
}

export default function RosterWeb({ kind = "venue", color = "#60A5FA", full = false }) {
  const navigate = useNavigate();
  const isVenue = kind === "venue";
  const v = useVenues();
  const { data: bookings } = useBookings();
  const [actRows, setActRows] = useState(null);
  const [ev, setEv] = useState(null);
  const [sel, setSel] = useState("");
  const [adding, setAdding] = useState(false);
  const [open1, setOpen1] = useState(false); // one venue: the panel under its line
  const [ready, setReady] = useState({}); // key -> readiness (undefined while checking)

  useEffect(() => { loadRosterEvents().then(setEv).catch((e) => { console.error(e); setEv({ gigs: [], tasks: {}, taskList: [] }); }); }, []);
  useEffect(() => {
    if (isVenue) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("saved_templates").select("id, name, data, created_at").eq("owner_id", user.id).eq("category", "artist").order("created_at", { ascending: true });
      setActRows((data || []).filter((t) => (t.name || "").trim()));
    })();
  }, [isVenue]);

  const items = useMemo(() => {
    const base = isVenue
      ? v.venues.map((x, i) => {
        const d = x.data || {};
        const n = [d.venue_type, d.capacity, d.shows_per_year].filter(has).length;
        return { key: x.id, name: x.name, photo: x.photo_url, data: d, index: i, state: n === 3 ? "done" : n ? "partial" : "empty", match: (g) => norm(g.venue) === norm(x.name) };
      })
      : (actRows || []).map((t, i) => {
        const d = t.data || {};
        const n = [d.photo_url, d.genre_tags, d.band_members].filter(has).length;
        return { key: t.id, name: t.name.trim(), photo: d.photo_url || "", data: d, index: i, state: n === 3 ? "done" : n ? "partial" : "empty", match: (g) => (g.acts || []).some((a) => norm(a) === norm(t.name)) };
      });
    return base.map((it) => {
      const e = eventsFor(ev?.gigs, it.match);
      const ids = new Set(e.all.map((g) => g.id));
      const tl = (ev?.taskList || []).filter((t) => ids.has(t.show_id));
      return { ...it, upcoming: e.upcoming, next: e.upcoming[0] || null, taskList: tl, tasks: tl.length };
    });
  }, [isVenue, v.venues, actRows, ev]);

  const current = items.find((it) => it.key === sel) || items[0] || null;
  // How ready the picked one's next show is (fetched when it's picked).
  useEffect(() => {
    if (!current?.next || ready[current.key] !== undefined) return;
    let off = false;
    readinessOf(current.next, { kind, actName: current.name }).then((r) => { if (!off) setReady((m) => ({ ...m, [current.key]: r })); }).catch(() => setReady((m) => ({ ...m, [current.key]: null })));
    return () => { off = true; };
  }, [current?.key, current?.next?.share_token]); // eslint-disable-line react-hooks/exhaustive-deps

  const loaded = isVenue ? v.loaded && v.venue : actRows !== null;
  if (!loaded) return null;
  // A manager with one act: the plain layout, no roster (one act vs many).
  if (!isVenue && items.length < 2) return null;

  const extras = Math.max(0, items.length - 1);
  const extraTotal = isVenue ? items.slice(1).reduce((s, it) => s + (extraVenuePrice(it.data.capacity) || 0), 0) : extras * EXTRA_ACT_PRICE;
  const priceOf = (it) => (it.index === 0 ? (isVenue ? "In your plan" : "In your plan") : isVenue ? (extraVenuePrice(it.data.capacity) ? `extra venue +$${extraVenuePrice(it.data.capacity)}/mo` : "extra venue +$10–20/mo") : `extra act +$${EXTRA_ACT_PRICE}/mo`);
  const priceFoot = extras ? `${extras} extra ${isVenue ? (extras === 1 ? "venue" : "venues") : (extras === 1 ? "act" : "acts")} · +$${extraTotal}/mo · free until payments go live` : `Your plan includes 1 ${isVenue ? "venue" : "act"}.`;

  const pick = (it) => { if (isVenue) pickVenue(it.key); else { forgetActs(); pickAct(it.name); } };
  const openTasks = (it) => { pick(it); navigate("/?view=needs&tasks=1"); };
  const openCalendar = (it) => { pick(it); navigate("/band/calendar"); };
  const openTemplate = (it) => { if (isVenue) pickVenue(it.key); navigate(isVenue ? "/my-templates" : `/my-templates?act=${encodeURIComponent(it.key)}`); };

  const panel = (it) => {
    const r = ready[it.key];
    const off = offersFor(bookings, { kind, actName: it.name });
    const offerBig = !off ? "…" : off.onYou.length ? `${off.onYou.length} waiting on you` : off.out.length ? `${off.out.length} out, waiting` : "None waiting";
    const first = off ? off.onYou[0] || off.out[0] : null;
    const offerLine = first ? [isVenue ? first.act_name || first.sender_name : first.to_name || first.sender_name, first.picked_date ? fmtDay(first.picked_date) : first.need || ""].filter(Boolean).join(" · ") : isVenue && v.multi ? "Across all your venues" : "Nothing to answer";
    const typeLine = isVenue ? [venueTypeLabel(it.data), it.data.capacity ? `cap ${it.data.capacity}` : ""].filter(Boolean).join(" · ") : [(it.data.genre_tags || []).slice(0, 2).join(" / "), it.data.band_members?.length ? `${it.data.band_members.length} member${it.data.band_members.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ");
    return (
      <div className="rounded-[16px] border border-[#262626] bg-[#141414] p-4 flex flex-col gap-3" style={SANS}>
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 shrink-0 rounded-full overflow-hidden flex items-center justify-center" style={{ background: color + "1f", color, border: `1.5px solid ${color}55` }}>
            {it.photo ? <img src={it.photo} alt="" className="w-full h-full object-cover" /> : isVenue ? <MapPin className="w-5 h-5" /> : <Music className="w-5 h-5" />}
          </span>
          <span className="flex-1 min-w-0">
            {isVenue ? <VenueName it={it} /> : <span className="block text-[18px] font-bold text-white truncate">{it.name}</span>}
            <span className="block text-[12.5px] text-white/50 truncate">{[typeLine, priceOf(it)].filter(Boolean).join(" · ")}</span>
          </span>
        </div>
        <Ticket gig={it.next} ready={it.next ? r : null} color={color} onOpen={() => it.next?.share_token && navigate(`/gig/web?token=${it.next.share_token}`)} />
        <div className="grid grid-cols-2 gap-2">
          <Tile label="TASKS" big={it.tasks ? `${it.tasks} open` : "All clear"} line={it.tasks ? it.taskList.slice(0, 2).map((t) => t.title).join(" · ") : "Nothing waiting on you"} warn={it.tasks > 0} color={G} onClick={() => openTasks(it)} />
          <Tile label="OFFERS" big={offerBig} line={offerLine} warn={!!off?.onYou.length} onClick={() => navigate("/bookings")} />
        </div>
        {isVenue && <VenueFields it={it} />}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => openCalendar(it)} className="h-11 px-4 rounded-[10px] font-bold text-[14px]" style={{ background: color, color: "#0d0d0d" }}>Calendar</button>
          <button type="button" onClick={() => openTemplate(it)} className="h-11 px-4 rounded-[10px] border text-[14px] font-semibold" style={{ borderColor: color + "66", color }}>Template</button>
        </div>
        <p className="m-0 pt-2 border-t border-[#1f1f1f] text-[12px] text-white/45">{priceFoot}</p>
      </div>
    );
  };

  const addPanel = isVenue && <AddVenue color={color} first={items.length === 0} onDone={(id) => { setAdding(false); if (id) setSel(id); }} />;

  // One venue (or none yet): a single line; Edit opens its panel.
  if (items.length < 2) {
    const it = items[0];
    return (
      <section className={full ? "" : "mx-5 lg:mx-0 mt-4"} aria-label="Your venue" style={SANS}>
        {it ? (
          <div className="rounded-[16px] border border-[#262626] bg-[#141414] p-3.5">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 shrink-0 rounded-full overflow-hidden flex items-center justify-center" style={{ background: color + "1f", color }}>
                {it.photo ? <img src={it.photo} alt="" className="w-full h-full object-cover" /> : <MapPin className="w-5 h-5" />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[16px] font-bold text-white truncate">{it.name}</span>
                <span className="block text-[12.5px] text-white/50 truncate">{[venueTypeLabel(it.data), it.data.capacity ? `cap ${it.data.capacity}` : "", it.data.shows_per_year ? `${it.data.shows_per_year} shows a year` : ""].filter(Boolean).join(" · ") || "Set your venue type and capacity"}</span>
              </span>
              <button type="button" onClick={() => setOpen1((o) => !o)} aria-expanded={open1} className="shrink-0 h-10 px-3.5 rounded-[10px] border text-[13.5px] font-semibold flex items-center gap-1" style={{ borderColor: color + "66", color }}>
                {open1 ? "Done" : "Edit"}{open1 && <ChevronDown className="w-3.5 h-3.5 rotate-180" />}
              </button>
            </div>
            {open1 && <div className="mt-3 pt-3 border-t border-[#1f1f1f]"><VenueFields it={it} /></div>}
            {!adding && (
              <button type="button" onClick={() => setAdding(true)} className="mt-2 min-h-[36px] text-[13px] font-semibold flex items-center gap-1.5" style={{ color }}>
                <Plus className="w-3.5 h-3.5" />Add another venue <span className="text-white/45 font-normal">· $10–20/mo</span>
              </button>
            )}
          </div>
        ) : !adding && (
          <button type="button" onClick={() => setAdding(true)} className="w-full min-h-[52px] rounded-[14px] border border-dashed text-[14.5px] font-semibold flex items-center justify-center gap-2" style={{ borderColor: color + "77", color }}><Plus className="w-4 h-4" />Add your venue</button>
        )}
        {adding && <div className="mt-3">{addPanel}</div>}
      </section>
    );
  }

  // Two or more: the web and the picked one's panel.
  const title = isVenue ? "YOUR VENUES" : "YOUR ACTS";
  return (
    <section className={full ? "lg:grid lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-10 lg:items-start" : "mx-5 lg:mx-0 mt-4 flex flex-col gap-3"} aria-label={isVenue ? "Your venues" : "Your acts"} style={SANS}>
      <div>
        <Ring items={items} active={adding ? "__add" : current?.key} color={color} title={<>{title.split(" ")[0]}<br />{title.split(" ")[1]}</>} sub={`${items.length} ${isVenue ? "VENUES" : "ACTS"}`}
          onPick={(k) => { setAdding(false); setSel(k); }}
          onAdd={isVenue ? () => setAdding(true) : () => navigate("/my-templates")} />
        <p className="m-0 mt-1 text-center text-[11.5px] text-white/40">Dot: <span style={{ color: G }}>all set</span> · <span style={{ color: O }}>something to fill in</span> · grey, not started</p>
      </div>
      <div className={full ? "mt-4 lg:mt-0" : ""}>{adding ? addPanel : current && panel(current)}</div>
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
