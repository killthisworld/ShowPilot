import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { eventTitle } from "@/lib/eventTitle";
import { SCENE_FONT } from "@/lib/sceneStyle";
import { useVenues } from "@/lib/venues";
import { localISO, addDaysISO } from "@/lib/needsMe";
import { usd } from "@/lib/settlement";
import { nightNumbers, artistNumbers, merchNumbers, usualOf, rangeOf, actStrip, storyOf, capacityOf } from "@/lib/keepsakeMath";
import { usePreferences } from "@/hooks/usePreferences";
import { accountTypeOf } from "@/lib/accountTypeStyle";
import { useActs } from "@/lib/acts";
import { timelineOf, pctOver } from "@/lib/keepsakeTimeline";
import { winsAndSlips } from "@/lib/keepsakeWins";
import { ideasFor, checkGoal, goalForNight, worthSaving, snapshotOf, EXCEED_PCT } from "@/lib/keepsakeIdeas";
import { makeSample } from "@/lib/keepsakeSample";
import { GoalPage, IdeasPage, KeepPage } from "@/components/showpilot/KeepsakeGoals";
import { usePeriodNights, periodPages } from "@/components/showpilot/KeepsakePeriod";

// The event sheet imports this file, so it is loaded lazily to avoid a loop.
const EventOverviewSheet = lazy(() => import("@/components/showpilot/EventOverviewSheet"));

// How it went (job 496): the keepsake page for a finished night, venue side
// first. On a phone each section is its own page with Next; on a computer the
// sections sit together. Everything comes from what the app already holds
// (the settlement, the head count, the capacity, the lineup) and is compared
// with this venue's own earlier nights. A section with nothing to show is left out.

const BLUE = "#60A5FA", GREEN = "#8CFF3D", AMBER = "#F5B84B", RED = "#EF4444", MUTE = "rgba(255,255,255,0.55)";
const norm = (s) => String(s || "").trim().toLowerCase();
const dow = (d) => new Date(d + "T00:00:00").getDay();

function useWide() {
  const q = "(min-width: 1024px)";
  const [w, setW] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setW(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return w;
}

const Card = ({ kicker, accent = BLUE, children }) => (
  <section className="rounded-[20px] border border-[#26262a] bg-[#101012] p-5 flex flex-col gap-4">
    <div className="text-[11px] font-extrabold tracking-[0.14em]" style={{ color: accent }}>{kicker}</div>
    {children}
  </section>
);

// The recap ring: blue up to your usual, green for what you gained over it
// (or amber for what you fell short), a white mark where your usual is.
function Ring({ now, usual }) {
  const C = 301.6, a = (p) => (Math.max(0, Math.min(100, p)) / 100) * C;
  const hasU = usual != null;
  const up = hasU && now >= usual;
  const base = hasU ? Math.min(now, usual) : now;
  const gap = hasU ? Math.abs(now - usual) : 0;
  const ang = hasU ? (usual / 100) * 2 * Math.PI : 0;
  const tx = (r) => 60 + r * Math.sin(ang), ty = (r) => 60 - r * Math.cos(ang);
  const pct = hasU ? pctOver(now, usual) : null;
  return (
    <svg viewBox="-40 0 196 120" className="block w-full max-w-[300px] mx-auto" role="img" aria-label={`${Math.round(now)} percent of the room full`} style={{ filter: "drop-shadow(0 0 10px rgba(96,165,250,0.45))" }}>
      <circle cx="60" cy="60" r="48" fill="none" stroke="#26303f" strokeWidth="11" />
      <circle cx="60" cy="60" r="48" fill="none" stroke={BLUE} strokeWidth="11" strokeDasharray={`${a(base)} ${C}`} transform="rotate(-90 60 60)" />
      {hasU && gap > 0 && <circle cx="60" cy="60" r="48" fill="none" stroke={up ? GREEN : AMBER} strokeOpacity={up ? 1 : 0.55} strokeWidth="11" strokeDasharray={`${a(gap)} ${C}`} strokeDashoffset={-a(base)} transform="rotate(-90 60 60)" />}
      {hasU && <>
        <line x1={tx(42)} y1={ty(42)} x2={tx(56)} y2={ty(56)} stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
        <text x={usual > 50 ? -2 : 118} y="80" fontSize="10.5" fontWeight="800" textAnchor={usual > 50 ? "end" : "start"} fill="#fff">usual</text>
        <text x={usual > 50 ? -2 : 118} y="92" fontSize="10.5" textAnchor={usual > 50 ? "end" : "start"} fill="#a1a1aa">{Math.round(usual)}%</text>
        {pct && pct.up != null && <text x={usual > 50 ? -2 : 118} y="42" fontSize="13" fontWeight="800" textAnchor={usual > 50 ? "end" : "start"} fill={pct.up ? GREEN : AMBER}>{pct.up ? "+" : "−"}{Math.abs(pct.pct)}%</text>}
      </>}
      <text x="60" y="64" fontSize="32" fontWeight="800" textAnchor="middle" fill="#f4f4f5">{Math.round(now)}%</text>
      <text x="60" y="80" fontSize="10" textAnchor="middle" fill="#a1a1aa">of the room full</text>
    </svg>
  );
}

// One number against your usual: this night's bar over a gray usual bar.
function CompareRow({ label, now, usual, show, color }) {
  const p = pctOver(now, usual);
  const top = Math.max(Math.abs(now), usual || 0) || 1;
  return (
    <div className="rounded-[12px] border border-[#26262a] bg-[#141416] px-3 py-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-white/55 min-w-0">{label}{usual != null && <span className="text-white/40"> · usual {show(usual)}</span>}</span>
        <span className="flex items-center gap-2 flex-shrink-0">
          <span className="text-[17px] font-extrabold" style={{ color }}>{show(now)}</span>
          {p && <span className="text-[11.5px] font-extrabold rounded-full px-2 py-0.5" style={{ color: p.up == null ? MUTE : p.up ? GREEN : AMBER, background: p.up ? "#142108" : p.up == null ? "#1f1f22" : "#261a05" }}>{p.text}</span>}
        </span>
      </div>
      <span className="block h-[6px] rounded" style={{ width: `${Math.max(3, (Math.abs(now) / top) * 100)}%`, background: color }} />
      {usual != null && <span className="block h-[6px] rounded bg-[#52525b]" style={{ width: `${Math.max(3, (usual / top) * 100)}%` }} />}
    </div>
  );
}

// The night as a vertical line: a dot per stop, a small gray dot per break.
function Timeline({ rows }) {
  return (
    <div className="flex flex-col">
      {rows.map((r, i) => {
        const br = r.kind === "break";
        const last = i === rows.length - 1;
        return (
          <div key={i} className="flex gap-3">
            <span className="w-[46px] pt-px text-[12.5px] font-bold text-white/50 text-right flex-shrink-0">{r.time}</span>
            <span className="relative w-[14px] flex justify-center flex-shrink-0">
              <span className="w-[2px] h-full bg-[#3f3f46]" />
              <span className="absolute rounded-full" style={{ top: 3, width: br ? 9 : 12, height: br ? 9 : 12, background: br ? "#71717a" : BLUE }} />
            </span>
            <span className="min-w-0" style={{ paddingBottom: last ? 2 : br ? 14 : 18, fontSize: br ? 12.5 : 16, fontWeight: br ? 600 : 700, lineHeight: 1.2, color: br ? (r.long ? AMBER : "#a1a1aa") : "#f4f4f5" }}>
              {br ? `Break · ${r.minutes} min` : r.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// Your recent nights, this one, and where the next ones are likely to land.
function TrendChart({ values, usual, range, fmt }) {
  const all = [...values, ...(range ? [range.lo, range.hi] : []), ...(usual != null ? [usual] : [])];
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.12; lo -= pad; hi += pad;
  const y = (v) => 138 - ((v - lo) / (hi - lo)) * 120;
  const x0 = 44, x1 = 204, n = values.length;
  const x = (i) => (n === 1 ? x1 : x0 + (i * (x1 - x0)) / (n - 1));
  const last = n - 1, lastY = y(values[last]);
  const ticks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * k) / 3);
  const hw = range ? Math.max(range.hi - range.mid, range.mid - range.lo) : 0;
  const bx = [230.7, 257.3, 284], grow = [0.5, 0.75, 1];
  const up = range ? bx.map((px, k) => `${px},${y(range.mid + hw * grow[k])}`) : [];
  const dn = range ? bx.map((px, k) => `${px},${y(range.mid - hw * grow[k])}`).reverse() : [];
  return (
    <svg viewBox="0 0 300 170" width="100%" role="img" aria-label="Your recent nights and where the next ones are heading" className="block">
      {ticks.map((t, k) => <g key={k}><line x1="34" y1={y(t)} x2="292" y2={y(t)} stroke={k === 0 ? "#3f3f46" : "#26262a"} /><text x="28" y={y(t) + 3} fontSize="10" textAnchor="end" fill="#a1a1aa">{fmt(t)}</text></g>)}
      {range && <rect x="190.7" y="14" width="101.3" height="124" fill={BLUE} fillOpacity="0.06" />}
      {range && <line x1="190.7" y1="14" x2="190.7" y2="138" stroke="#52525b" strokeDasharray="2 3" />}
      {range && <polygon points={`${x1},${lastY} ${up.join(" ")} ${dn.join(" ")}`} fill={BLUE} fillOpacity="0.24" />}
      {usual != null && <line x1="34" y1={y(usual)} x2={range ? 190.7 : 292} y2={y(usual)} stroke="#a1a1aa" strokeOpacity="0.7" strokeDasharray="3 4" />}
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={GREEN} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {range && <polyline points={`${x1},${lastY} ${bx.map((px) => `${px},${y(range.mid)}`).join(" ")}`} fill="none" stroke={BLUE} strokeWidth="2.5" strokeDasharray="5 4" />}
      {values.map((v, i) => i < last && <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill={GREEN} />)}
      <circle cx={x(last)} cy={lastY} r="6.5" fill={GREEN} stroke="#0b0b0c" strokeWidth="2" />
      <text x={x(last)} y={lastY - 12} fontSize="11" fontWeight="800" textAnchor="middle" fill={GREEN}>{fmt(values[last])}</text>
      {range && <circle cx="284" cy={y(range.mid)} r="4" fill={BLUE} />}
      <text x={n > 1 ? 44 : 60} y="157" fontSize="10" textAnchor="middle" fill="#a1a1aa">{n > 1 ? "earlier" : ""}</text>
      <text x={x1} y="157" fontSize="10" fontWeight="800" textAnchor="middle" fill="#f4f4f5">this night</text>
      {range && <text x="278" y="157" fontSize="10" textAnchor="middle" fill="#a1a1aa">next</text>}
    </svg>
  );
}

// Wins (what went right) and slips (what cost you), set apart by a line.
function WinsSlips({ wins, slips }) {
  const Head = ({ n, word, c }) => (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-extrabold tracking-[0.12em]" style={{ color: c }}>{n} {word}{n === 1 ? "" : "S"}</span>
      <span className="flex-1 h-[2px] rounded" style={{ background: c, opacity: 0.5 }} />
    </div>
  );
  const Item = ({ r, c, bg, mark }) => (
    <div className="flex items-center gap-3 rounded-[14px] px-3 py-2.5" style={{ background: bg }}>
      <span className="w-[28px] h-[28px] rounded-full flex items-center justify-center text-[15px] font-extrabold flex-shrink-0" style={{ background: c, color: "#0b0b0c" }}>{mark}</span>
      <span className="flex flex-col flex-1 min-w-0"><span className="text-[13.5px] font-bold text-white leading-tight">{r.t}</span><span className="text-[12px] text-white/55 leading-tight">{r.d}</span></span>
      <span className="text-[16px] font-extrabold whitespace-nowrap" style={{ color: r.money ? RED : c }}>{r.big}</span>
    </div>
  );
  return (
    <div className="flex flex-col gap-1.5">
      {wins.length > 0 ? <><Head n={wins.length} word="WIN" c={GREEN} />{wins.map((r) => <Item key={r.t} r={r} c={GREEN} bg="#142108" mark="✓" />)}</> : <p className="m-0 text-[13px] text-white/45">Nothing stood out as a win this time.</p>}
      <div className="h-px bg-[#3f3f46] my-2.5" />
      {slips.length > 0 ? <><Head n={slips.length} word="SLIP" c={AMBER} />{slips.map((r) => <Item key={r.t} r={r} c={AMBER} bg="#261a05" mark="!" />)}</> : <p className="m-0 text-[14px] font-bold" style={{ color: GREEN }}>No slips. Nothing cost you tonight.</p>}
    </div>
  );
}

const Legend = ({ items }) => (
  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-white/50">
    {items.map(([c, t, kind]) => <span key={t} className="flex items-center gap-1.5">{kind === "dash" ? <span className="w-3.5 border-t-2 border-dashed" style={{ borderColor: c }} /> : kind === "dot" ? <span className="w-3.5 border-t-2 border-dotted" style={{ borderColor: c }} /> : kind === "band" ? <span className="w-2.5 h-2 rounded-sm" style={{ background: c, opacity: 0.4 }} /> : <span className="w-2 h-2 rounded-full" style={{ background: c }} />}{t}</span>)}
  </div>
);

const MoneyLine = ({ k, v, c, big }) => (
  <div className="flex items-baseline justify-between py-2.5 border-b border-[#26262a]">
    <span className="text-[14.5px] text-white/80">{k}</span>
    <span className="font-extrabold" style={{ color: c, fontSize: big ? 24 : 16 }}>{v}</span>
  </div>
);

const signed = (n, plus = true) => `${n < 0 ? "−" : plus ? "+" : ""}${usd(Math.abs(Math.round(n)))}`;

export default function KeepsakeSheet({ gig: realGig, gigs, onClose, onOpenSettlement }) {
  const { user } = useAuth();
  const { venues } = useVenues();
  const { preferences } = usePreferences();
  // Artist and manager accounts see their own side of the night: the turnout
  // and their own pay, compared with their own earlier nights (never the
  // house's figures). A manager with several acts gets one per act.
  const artistSide = ["band", "manager"].includes(accountTypeOf(preferences));
  const ACC = artistSide ? RED : BLUE;
  const { multi: multiAct, current: currentAct } = useActs();
  const actName = artistSide && multiAct ? currentAct : "";
  // A made-up night, so every page can be seen before there are real numbers. Never saved.
  const [demo, setDemo] = useState(false);
  const sample = useMemo(() => (demo ? makeSample(artistSide) : null), [demo, artistSide]);
  const gig = sample ? sample.gig : realGig;
  const wide = useWide();
  const navigate = useNavigate();
  const swipe = useRef(null);
  const [load, setLoad] = useState(null); // { thisFig, pool: [{ row, fig }], upcoming: [rows] }
  const [idx, setIdx] = useState(0);
  const [view, setView] = useState("night"); // night | month | year
  const touch = useRef(null);
  const [openGig, setOpenGig] = useState(null);
  const [goals, setGoals] = useState(null); // this account's goals (null while loading)
  const [savedRow, setSavedRow] = useState(null);
  const [busy, setBusy] = useState(false);
  const [goalErr, setGoalErr] = useState("");
  const persisted = useRef("");
  useEffect(() => {
    if (sample) { setGoals(sample.goals); setSavedRow(null); return undefined; }
    if (!user || !gig?.id) return undefined;
    let off = false;
    (async () => {
      const [g, sv] = await Promise.all([
        supabase.from("keepsake_goals").select("*").order("created_at", { ascending: true }),
        supabase.from("saved_nights").select("*").eq("show_id", gig.id).maybeSingle(),
      ]);
      if (off) return;
      if (g.error) console.error(g.error);
      setGoals(g.data || []);
      setSavedRow(sv.data || null);
    })();
    return () => { off = true; };
  }, [user, gig?.id, sample]);
  const addGoal = async (i) => {
    if (demo) { setGoals((cur) => [...(cur || []), { ...i, id: `d${Date.now()}`, idea_key: i.key || i.idea_key, source_show: gig.id, source_date: gig.date, status: "open" }]); return; }
    setBusy(true); setGoalErr("");
    const { data, error } = await supabase.from("keepsake_goals").insert({ idea_key: i.key || i.idea_key, title: i.title, metric: i.metric, target: i.target, comparator: i.comparator, source_show: gig.id, source_date: gig.date }).select().single();
    setBusy(false);
    if (error) { console.error(error); setGoalErr("Couldn't save that goal. Try again."); return; }
    setGoals((cur) => [...(cur || []), data]);
  };
  const openNight = async (r) => {
    if (demo) return;
    if (r.venue_info !== undefined) { setOpenGig(r); return; } // a whole event already
    const { data, error } = await supabase.from("shows").select("*").eq("id", r.id).maybeSingle();
    if (error) console.error(error);
    if (data) setOpenGig({ ...data, is_owned: true });
  };

  useEffect(() => {
    if (sample) { setLoad(sample.load); return undefined; }
    if (!user || !gig?.id) return undefined;
    let off = false;
    if (artistSide) {
      (async () => {
        // The account's own events plus the ones it is linked to.
        let all = gigs;
        if (!all) {
          const [{ data: owned }, { data: links }] = await Promise.all([
            supabase.from("shows").select("*").eq("owner_id", user.id),
            supabase.from("linked_gigs").select("share_token").eq("user_id", user.id).eq("archived", false),
          ]);
          const linked = (await Promise.all((links || []).map(async (l) => {
            const { data } = await supabase.rpc("get_shared_gig", { p_token: l.share_token });
            return data ? { ...data, share_token: l.share_token, is_owned: false } : null;
          }))).filter(Boolean);
          all = [...(owned || []).map((x) => ({ ...x, is_owned: true })), ...linked];
        }
        const nm = (b) => String(b?.band_name || "").trim().toLowerCase();
        const onAct = (g) => !actName || !Array.isArray(g.bands) || !g.bands.some((b) => nm(b)) || g.bands.some((b) => nm(b) === actName.trim().toLowerCase());
        const mine = (all || []).filter((g) => g.id && g.id !== gig.id && g.date && onAct(g)).sort((a, b) => (a.date < b.date ? -1 : 1));
        const today = localISO();
        const past = mine.filter((g) => g.date < gig.date && g.date < today);
        const sameRoom = past.filter((g) => norm(g.venue) === norm(gig.venue));
        const pool = (sameRoom.length >= 2 ? sameRoom : past).slice(-6);
        const upcoming = mine.filter((g) => g.date >= today && g.date > gig.date).slice(0, 3);
        const ids = [gig, ...pool].map((g) => g.id);
        const [got, mi, mc] = await Promise.all([
          Promise.all([gig, ...pool].map((g) => supabase.rpc("get_event_settlement", { p_show: g.id }))),
          supabase.from("merch_items").select("id, name, price"),
          supabase.from("merch_counts").select("show_id, item_id, count_in, count_out").in("show_id", ids),
        ]);
        if (off) return;
        const merchOf = (g) => merchNumbers((mc.data || []).filter((c) => c.show_id === g.id), mi.data || []);
        const numsOf = (g, r) => artistNumbers(r.data?.settlement?.figures, r.data?.settlement?.owed, g.venue_info?.capacity, actName, merchOf(g));
        setLoad({ artist: true, now: numsOf(gig, got[0]), prior: pool.map((g, i) => numsOf(g, got[i + 1])).filter((n) => n.people || n.pay || n.merch || n.tickets), upcoming });
      })();
      return () => { off = true; };
    }
    (async () => {
      const { data: rows, error } = await supabase.from("shows").select("id, date, venue, event_name, band_name, icon_url, event_type")
        .eq("owner_id", user.id).eq("archived", false).order("date", { ascending: true });
      if (error) console.error(error);
      const same = (rows || []).filter((r) => r.id !== gig.id && r.date && norm(r.venue) === norm(gig.venue));
      const past = same.filter((r) => r.date < gig.date);
      const sameDay = past.filter((r) => dow(r.date) === dow(gig.date));
      const pool = (sameDay.length >= 2 ? sameDay : past).slice(-6);
      const today = localISO();
      const upcoming = same.filter((r) => r.date >= today && r.date > gig.date).slice(0, 3);
      const got = await Promise.all([gig, ...pool].map((r) => supabase.rpc("get_event_settlement", { p_show: r.id })));
      if (off) return;
      // Open nights: the same weekday, the next few weeks, nothing booked at this venue.
      const taken = new Set((rows || []).filter((r) => norm(r.venue) === norm(gig.venue)).map((r) => r.date));
      const open = [];
      for (let i = 1; i <= 84 && open.length < 2; i += 1) {
        const d = addDaysISO(i, new Date(`${(today > gig.date ? today : gig.date)}T00:00:00`));
        if (dow(d) === dow(gig.date) && !taken.has(d)) open.push(d);
      }
      setLoad({
        open,
        thisFig: got[0].data?.settlement?.figures || null,
        pool: pool.map((row, i) => ({ row, fig: got[i + 1].data?.settlement?.figures || null })),
        upcoming,
      });
    })();
    return () => { off = true; };
  }, [user, gig?.id, gig?.venue, gig?.date, artistSide, actName, sample]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const model = useMemo(() => {
    if (!load) return null;
    if (load.artist) {
      const now = load.now, prior = load.prior;
      const capacity = now.capacity;
      const usual = usualOf(prior);
      const metric = capacity && now.fill != null && prior.filter((n) => n.fill != null).length >= 2 ? "fill" : "people";
      const series = [...prior.map((n) => n[metric]).filter((v) => v != null), ...(now[metric] != null ? [now[metric]] : [])];
      const payVals = [...prior.map((n) => n.pay), now.pay].filter((v) => v != null);
      const merchVals = [...prior.map((n) => n.merch), now.merch].filter((v) => v != null);
      const ticketVals = [...prior.map((n) => n.tickets), now.tickets].filter((v) => v != null);
      return { capacity, now, usual, metric, series, range: rangeOf([...prior.map((n) => n[metric]), now[metric]]), acts: actStrip(gig.bands || []), timeline: timelineOf(gig), grossRange: null, houseRange: null, payRange: rangeOf(payVals), merchRange: rangeOf(merchVals), ticketRange: rangeOf(ticketVals) };
    }
    const venueRow = sample ? null : venues.find((v) => norm(v.name) === norm(gig.venue)) || (venues.length === 1 ? venues[0] : null);
    const capacity = capacityOf(venueRow?.data?.capacity) || capacityOf(gig.venue_info?.capacity);
    const now = nightNumbers(load.thisFig, capacity);
    const prior = load.pool.map((p) => nightNumbers(p.fig, capacity)).filter((n) => n.people || n.gross);
    const usual = usualOf(prior);
    const metric = capacity && now.fill != null && prior.filter((n) => n.fill != null).length >= 2 ? "fill" : "people";
    const series = [...prior.map((n) => n[metric]).filter((v) => v != null), ...(now[metric] != null ? [now[metric]] : [])];
    const rangeVals = [...prior.map((n) => n[metric]), now[metric]];
    const grossVals = [...prior.map((n) => n.gross), now.gross].filter((v) => v != null);
    const houseVals = [...prior.map((n) => n.house), now.house].filter((v) => v != null);
    return { capacity, now, usual, metric, series, range: rangeOf(rangeVals), acts: actStrip(gig.bands || []), timeline: timelineOf(gig), grossRange: rangeOf(grossVals), houseRange: rangeOf(houseVals) };
  }, [load, venues, gig]);

  const period = usePeriodNights({ enabled: view !== "night" && !!model, mode: view === "year" ? "year" : "month", user, gig, gigs, artistSide, actName, capacity: model?.capacity, sample });
  const title = eventTitle(gig);
  const dateText = gig.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "";

  const pages = [];
  let goalCtx = null; // { goal, status } for the keepsake
  let toPersist = null; // an open goal this night can settle
  if (model) {
    const { now, usual, capacity, metric, series, range, acts } = model;
    const hasNumbers = !!(now.people || now.gross || now.pay || now.merch || now.tickets);
    const fmt = metric === "fill" ? (v) => `${Math.round(v)}%` : (v) => `${Math.round(v)}`;
    const { timeline, grossRange, houseRange, payRange, merchRange, ticketRange } = model;
    const money$ = (n) => usd(Math.round(n));
    const kShort = (v) => (Math.abs(v) >= 1000 ? `$${(v / 1000).toFixed(1).replace(/\.0$/, "")}k` : `$${Math.round(v)}`);
    // 1. Recap
    const pctNow = metric === "fill" ? pctOver(now.fill, usual.fill) : pctOver(now.people, usual.people);
    const headline = !pctNow ? "How it went." : pctNow.pct >= 10 ? "A strong night." : pctNow.pct <= -10 ? "A quieter night." : "About a usual night.";
    const headColor = !pctNow || (pctNow.pct > -10 && pctNow.pct < 10) ? "#f4f4f5" : pctNow.pct >= 10 ? GREEN : AMBER;
    pages.push({
      id: "recap", kicker: "RECAP",
      body: !hasNumbers ? (
        <>
          <p className="m-0 text-[16px] leading-snug text-white/80">There are no numbers for this night yet. {artistSide ? "Once the venue adds the head count in Settlement, this page fills in." : "Add the head count and the door money in Settlement and this page fills in."}</p>
          <button type="button" onClick={() => { setIdx(0); setDemo(true); }} className="h-12 rounded-full text-[15px] font-bold border border-[#F5B84B]/60" style={{ color: AMBER }}>See a sample night</button>
          {onOpenSettlement && <button type="button" onClick={onOpenSettlement} className="h-12 rounded-full text-[15px] font-bold" style={{ background: BLUE, color: "#0d0d0d" }}>Open Settlement</button>}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <div className="text-[30px] leading-[1.05] font-extrabold tracking-tight" style={{ color: headColor, fontFamily: SCENE_FONT }}>{headline}</div>
            <p className="m-0 text-[14px] leading-snug text-white/60">{storyOf(now, usual)}</p>
          </div>
          {now.fill != null ? (
            <div className="rounded-[20px] border border-[#60A5FA]/45 py-3 px-2" style={{ background: "linear-gradient(180deg, #112340 0%, #141416 100%)" }}>
              <Ring now={now.fill} usual={usual.fill} />
            </div>
          ) : (
            <div className="rounded-[20px] border border-[#60A5FA]/45 py-5 px-4 flex items-baseline gap-3 flex-wrap" style={{ background: "linear-gradient(180deg, #112340 0%, #141416 100%)" }}>
              <span className="text-[56px] leading-none font-extrabold" style={{ color: BLUE, fontFamily: SCENE_FONT }}>{now.people != null ? now.people : money$(artistSide ? now.pay : now.gross)}</span>
              <span className="text-[15px] text-white/60">{now.people != null ? (artistSide ? "came to see the night" : "people came") : artistSide ? "your pay" : "at the door"}</span>
            </div>
          )}
          <div className="flex flex-col gap-2">
            {now.people != null && <CompareRow label={artistSide ? "People who came" : "People through the door"} now={now.people} usual={usual.people} show={(v) => `${Math.round(v)}`} color={BLUE} />}
            {artistSide && now.pay != null && <CompareRow label="Your pay" now={now.pay} usual={usual.pay} show={money$} color={GREEN} />}
            {artistSide && now.tickets != null && <CompareRow label="Ticket sales" now={now.tickets} usual={usual.tickets} show={money$} color={GREEN} />}
            {artistSide && now.merch != null && <CompareRow label="Merch sold" now={now.merch} usual={usual.merch} show={money$} color={GREEN} />}
            {now.gross != null && <CompareRow label="Door money" now={now.gross} usual={usual.gross} show={money$} color={GREEN} />}
            {now.house != null && <CompareRow label="Left for the house" now={now.house} usual={usual.house} show={money$} color={now.house >= 0 ? GREEN : RED} />}
          </div>
          {now.people != null && !capacity && <p className="m-0 text-[13px] text-white/45">Add your capacity on your venue profile (Me) to see how full the room got.</p>}
          {usual.n < 2 && <p className="m-0 text-[13px] text-white/45">Comparisons appear once two earlier nights at this venue have numbers.</p>}
        </>
      ),
    });
    // 2. The night
    const lineRows = timeline.length ? timeline : acts.map((a) => ({ time: "", label: a.name, kind: "stop" }));
    const showMoney = artistSide ? (now.pay != null || now.merch != null) : now.gross != null;
    if (lineRows.length || showMoney || now.late != null) {
      pages.push({
        id: "night", kicker: "THE NIGHT",
        body: (
          <>
            {lineRows.length > 0 && <Timeline rows={lineRows} />}
            {now.late != null && (
              <div className="rounded-[12px] px-3 py-2 text-[13.5px] font-bold" style={now.late === 0 ? { background: "#142108", color: GREEN } : { background: "#261a05", color: AMBER }}>
                {now.late === 0 ? "The night ran on time." : `The night finished ${now.late} minutes behind the plan.`}
              </div>
            )}
            {showMoney && (
              <div className="border-t border-[#26262a]">
                {artistSide ? (
                  <>
                    {now.pay != null && <MoneyLine k="Your pay" v={signed(now.pay)} c={GREEN} big={now.merch == null} />}
                    {now.merch != null && <MoneyLine k={`Merch sold${now.merchUnits ? ` · ${now.merchUnits} item${now.merchUnits === 1 ? "" : "s"}` : ""}`} v={signed(now.merch)} c={GREEN} big={now.pay == null} />}
                    {now.merchBest && now.merchUnits > 1 && <p className="m-0 pt-2 text-[12.5px] text-white/50">Best seller: {now.merchBest.name}, {now.merchBest.units} sold.</p>}
                  </>
                ) : now.lineup ? (
                  <>
                    <MoneyLine k="Costs" v={signed(-(now.costs || 0))} c={RED} />
                    <MoneyLine k={acts.length > 1 ? `The ${acts.length} acts` : "The act"} v={signed(-(now.actsEarned || 0))} c={RED} />
                    <MoneyLine k="Left for you" v={signed(now.house || 0)} c={(now.house || 0) >= 0 ? GREEN : RED} big />
                  </>
                ) : (
                  <>
                    <MoneyLine k="Door money" v={signed(now.gross)} c={GREEN} />
                    {now.costs != null && <MoneyLine k="Door costs" v={signed(-now.costs)} c={RED} />}
                  </>
                )}
              </div>
            )}
          </>
        ),
      });
    }
    // 3. Goal (only when an earlier night's goal can be checked on this one)
    const nightTasks = artistSide ? (gig.tasks || []).filter((t) => t.section === "manager") : gig.tasks;
    const goalNow = goals ? goalForNight(goals, gig, now, nightTasks) || goals.find((g) => g.checked_show === gig.id && g.status !== "open" && g.status !== "retired") || null : null;
    const goalRes = goalNow ? (goalNow.status === "open" ? checkGoal(goalNow, now, nightTasks) : { value: Number(goalNow.result), status: goalNow.status }) : null;
    if (goalNow && goalRes) {
      goalCtx = { ...goalNow, status: goalRes.status };
      if (goalNow.status === "open") toPersist = { id: goalNow.id, status: goalRes.status, value: goalRes.value };
      const again = () => addGoal({ ...goalNow, key: goalNow.idea_key });
      const raise = () => addGoal({ ...goalNow, key: goalNow.idea_key, target: Math.ceil(Number(goalNow.target) * (1 + EXCEED_PCT / 100)) });
      pages.push({ id: "goal", kicker: "YOUR GOAL", body: <GoalPage goal={goalNow} result={goalRes} busy={busy} onAgain={again} onRaise={raise} onPick={() => { const i = pages.findIndex((p) => p.id === "ideas"); if (i >= 0) setIdx(i); }} /> });
    }
    // 4. Wins and slips
    {
      const ws = winsAndSlips({ now, usual, role: artistSide ? "artist" : "venue", tasks: artistSide ? (gig.tasks || []).filter((t) => t.section === "manager") : gig.tasks });
      if (ws.wins.length || ws.slips.length) pages.push({ id: "wins", kicker: "WINS AND SLIPS", body: <WinsSlips wins={ws.wins} slips={ws.slips} /> });
    }
    // 4. Projection
    if (series.length >= 3) {
      const moneyRows = artistSide ? [
        payRange && { k: "Your pay", s: "What nights like this have paid you", v: `+${kShort(payRange.lo)} to ${kShort(payRange.hi)}`, c: GREEN },
        ticketRange && { k: "Ticket sales", s: "Door and online on nights like this", v: `+${kShort(ticketRange.lo)} to ${kShort(ticketRange.hi)}`, c: GREEN },
        merchRange && { k: "Merch", s: "What the table has sold on nights like this", v: `+${kShort(merchRange.lo)} to ${kShort(merchRange.hi)}`, c: GREEN },
      ].filter(Boolean) : [
        grossRange && { k: "Door brings in", s: "Money coming in", v: `+${kShort(grossRange.lo)} to ${kShort(grossRange.hi)}`, c: GREEN },
        now.lineup && now.costs != null && { k: "Costs and acts", s: "Money going out, about what it was this night", v: signed(-((now.costs || 0) + (now.actsEarned || 0))), c: RED },
        houseRange && { k: "Left for you", s: "Profit after everything is paid", v: `${houseRange.lo < 0 ? "−" : "+"}${kShort(Math.abs(houseRange.lo))} to ${houseRange.hi < 0 ? "−" : "+"}${kShort(Math.abs(houseRange.hi))}`, c: houseRange.mid >= 0 ? GREEN : RED },
      ].filter(Boolean);
      pages.push({
        id: "trend", kicker: "PROJECTION",
        body: (
          <>
            <p className="m-0 text-[14px] text-white/70">{metric === "fill" ? "How full the room got" : artistSide ? "How many came" : "People through the door"}, night by night, and where the next ones are heading.</p>
            <div className="rounded-[14px] border border-[#26262a] bg-[#141416] pt-2.5 px-1.5 pb-1">
              <TrendChart values={series} usual={usual[metric]} range={range} fmt={fmt} />
            </div>
            <Legend items={[[GREEN, "Your nights"], ...(usual[metric] != null ? [["#a1a1aa", `Your usual ${fmt(usual[metric])}`, "dot"]] : []), ...(range ? [[BLUE, "Expected", "dash"], [BLUE, `Likely range ${fmt(range.lo)} to ${fmt(range.hi)}`, "band"]] : [])]} />
            {moneyRows.length > 0 && (
              <>
                <div className="text-[11px] font-extrabold tracking-[0.12em] text-white/45 mt-1">NEXT SIMILAR NIGHT, IN DOLLARS</div>
                <div className="flex flex-col gap-1.5">
                  {moneyRows.map((r) => (
                    <div key={r.k} className="flex items-center gap-2.5 rounded-[12px] border border-[#26262a] bg-[#141416] px-3 py-2">
                      <span className="flex flex-col flex-1 min-w-0"><span className="text-[13px] font-bold text-white">{r.k}</span><span className="text-[11.5px] text-white/50">{r.s}</span></span>
                      <span className="text-[15px] font-extrabold whitespace-nowrap" style={{ color: r.c }}>{r.v}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            <p className="m-0 text-[12.5px] text-white/40">{range ? "The shaded range comes from your own recent nights. It is not a promise." : "Needs three nights with numbers for a range."}</p>
          </>
        ),
      });
    }
    // 5. Ideas for next time
    const ideas = ideasFor({ now, usual, role: artistSide ? "artist" : "venue", tasks: nightTasks, goals: goals || [] });
    const mineHere = (goals || []).filter((g) => g.source_show === gig.id);
    if (goals && ideas.length) {
      pages.push({ id: "ideas", kicker: "IDEAS FOR NEXT TIME", body: (<>
        <IdeasPage ideas={ideas} accent={ACC} pickedKeys={new Set(mineHere.map((g) => g.idea_key))} onPick={addGoal} />
        {goalErr && <p className="m-0 text-[13px]" style={{ color: RED }}>{goalErr}</p>}
      </>) });
    }
    // 6. Looking ahead
    if (load.upcoming.length || (load.open || []).length) {
      const items = [...load.upcoming.map((r) => ({ kind: "booked", date: r.date, r })), ...(load.open || []).map((d) => ({ kind: "open", date: d }))].sort((a, b) => (a.date < b.date ? -1 : 1));
      pages.push({
        id: "ahead", kicker: "LOOKING AHEAD",
        body: (
          <div className="flex flex-col gap-2.5">
            {(load.open || []).length > 0 && <p className="m-0 text-[13px] text-white/55">Swipe an open night left to start a booking package for it.</p>}
            {items.map((it) => {
              const r = it.r;
              const d = new Date(it.date + "T00:00:00");
              if (it.kind === "open") {
                const book = () => navigate(`/book?date=${it.date}`);
                return (
                  <div key={it.date} role="button" tabIndex={0} aria-label={`Open night ${it.date}. Book it.`} onClick={book} onKeyDown={(e) => { if (e.key === "Enter") book(); }}
                    onTouchStart={(e) => { e.stopPropagation(); swipe.current = e.touches[0].clientX; }}
                    onTouchEnd={(e) => { e.stopPropagation(); if (swipe.current == null) return; const dx = e.changedTouches[0].clientX - swipe.current; swipe.current = null; if (dx < -70) book(); }}
                    className="relative h-[84px] rounded-[16px] border border-dashed cursor-pointer flex items-center gap-3 px-3.5" style={{ borderColor: AMBER + "99", background: "#17130a" }}>
                    <span className="flex flex-col">
                      <span className="text-[11px] font-extrabold tracking-[0.1em] text-white/60">{d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()}</span>
                      <span className="text-[26px] leading-none font-extrabold text-white" style={{ fontFamily: SCENE_FONT }}>{d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                    </span>
                    <span className="flex flex-col flex-1 min-w-0"><span className="text-[10px] font-extrabold tracking-[0.08em]" style={{ color: AMBER }}>OPEN NIGHT</span><span className="text-[13px] text-white/70">Nothing booked yet</span></span>
                    <span className="text-[12.5px] font-bold whitespace-nowrap flex items-center" style={{ color: AMBER }}>Book it<ChevronRight className="w-4 h-4" /></span>
                  </div>
                );
              }
              return (
                <div key={r.id} role="button" tabIndex={0} onClick={() => openNight(r)} onKeyDown={(e) => { if (e.key === "Enter") openNight(r); }} className="relative h-[112px] rounded-[16px] overflow-hidden border border-[#26262a] bg-[#1d3550] cursor-pointer"
                  style={r.icon_url ? { backgroundImage: `url(${r.icon_url})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
                  <span className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(11,11,12,0.92) 0%, rgba(11,11,12,0.55) 55%, rgba(11,11,12,0.2) 100%)" }} />
                  <div className="absolute left-3 top-2.5 flex flex-col">
                    <span className="text-[11px] font-extrabold tracking-[0.1em] text-white/60">{d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase()}</span>
                    <span className="text-[32px] leading-none font-extrabold text-white" style={{ fontFamily: SCENE_FONT }}>{d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                  </div>
                  <div className="absolute left-3 right-3 bottom-2.5 flex items-end gap-2">
                    <span className="flex flex-col flex-1 min-w-0">
                      <span className="text-[10px] font-extrabold tracking-[0.08em]" style={{ color: GREEN }}>BOOKED</span>
                      <span className="text-[14px] font-bold text-white truncate">{eventTitle(r)}</span>
                    </span>
                    {range && dow(r.date) === dow(gig.date) && <span className="text-[12px] font-extrabold whitespace-nowrap" style={{ color: BLUE }}>{fmt(range.lo)} to {fmt(range.hi)}</span>}
                  </div>
                  <ChevronRight className="absolute right-2.5 top-2.5 w-4 h-4 text-white/50" />
                </div>
              );
            })}
          </div>
        ),
      });
    }
  }

  useEffect(() => {
    if (demo || !toPersist || persisted.current === toPersist.id) return;
    persisted.current = toPersist.id;
    supabase.from("keepsake_goals").update({ status: toPersist.status, result: toPersist.value, checked_show: gig.id, checked_at: new Date().toISOString() }).eq("id", toPersist.id).then(({ error }) => {
      if (error) { console.error(error); persisted.current = ""; return; }
      setGoals((cur) => (cur || []).map((g) => (g.id === toPersist.id ? { ...g, status: toPersist.status, result: toPersist.value, checked_show: gig.id } : g)));
    });
  }, [toPersist?.id, toPersist?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // 7. Keep this night (venue and artist alike); suggested when it beat the usual or met a goal
  if (model && model.now && (model.now.people || model.now.gross || model.now.pay || model.now.merch || model.now.tickets)) {
    const m = model;
    const pctK = m.metric === "fill" ? pctOver(m.now.fill, m.usual.fill) : pctOver(m.now.people, m.usual.people);
    const gs = goalCtx;
    const gres = gs ? { status: gs.status } : null;
    const suggested = worthSaving({ pctNow: pctK, goalStatus: gres?.status });
    const keep = async () => {
      if (demo) { setSavedRow({ sample: true }); return; }
      setBusy(true); setGoalErr("");
      const ws = winsAndSlips({ now: m.now, usual: m.usual, role: artistSide ? "artist" : "venue", tasks: gig.tasks });
      const { data, error } = await supabase.from("saved_nights").upsert({ show_id: gig.id, title: title, event_date: gig.date, snapshot: snapshotOf({ gig, now: m.now, usual: m.usual, wins: ws.wins, goal: gs }) }, { onConflict: "owner_id,show_id" }).select().single();
      setBusy(false);
      if (error) { console.error(error); setGoalErr("Couldn't keep this night. Try again."); return; }
      setSavedRow(data);
    };
    pages.push({ id: "keep", kicker: "KEEP THIS NIGHT", body: (<>
      <KeepPage saved={!!savedRow} suggested={suggested} busy={busy} onKeep={keep} accent={ACC} />
      {goalErr && <p className="m-0 text-[13px]" style={{ color: RED }}>{goalErr}</p>}
    </>) });
  }

  const shown = view === "night" ? pages : (period.loading ? [] : periodPages({ mode: view, range: period.range, now: period.now, before: period.before, artistSide, accent: ACC }));
  const last = shown.length - 1;
  const goto = (i) => setIdx(Math.max(0, Math.min(last, i)));
  const page = shown[Math.min(idx, Math.max(0, last))];

  return createPortal(
    <div className="fixed inset-0 z-[65] bg-[#0d0d0d] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="How it went" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="max-w-lg lg:max-w-[1360px] mx-auto pb-16">
        <div className="flex items-center px-3 pt-[max(14px,env(safe-area-inset-top))] gap-2">
          <button type="button" onClick={onClose} aria-label="Back" className="w-11 h-11 flex items-center justify-center text-white"><ArrowLeft className="w-[22px] h-[22px]" /></button>
        </div>
        <div className="px-6 pt-1 pb-4 flex flex-col gap-1">
          <h1 className="m-0 text-[36px] leading-none tracking-[0.04em] font-bold text-white" style={{ fontFamily: SCENE_FONT }}>HOW IT WENT</h1>
          <p className="m-0 text-[15px] text-white/60">{[dateText, title, actName].filter(Boolean).join(" · ")}</p>
          {demo && (
            <div className="mt-2 flex items-center gap-3 rounded-[12px] px-3 py-2" style={{ background: "#261a05", border: "1px solid #F5B84B66" }}>
              <span className="text-[11px] font-extrabold tracking-[0.1em] rounded-full px-2 py-1" style={{ background: AMBER, color: "#0b0b0c" }}>SAMPLE DATA</span>
              <span className="flex-1 text-[13px] text-white/70">Made-up numbers. Nothing here is saved.</span>
              <button type="button" onClick={() => { setIdx(0); setLoad(null); setDemo(false); }} className="text-[13px] font-bold" style={{ color: AMBER }}>Back to my night</button>
            </div>
          )}
        </div>

        {model && (
          <div className="px-6 pb-4">
            <div className="inline-flex rounded-full border border-[#333] p-1 gap-1" role="tablist" aria-label="Night, month or year">
              {[["night", "Night"], ["month", "Month"], ["year", "Year"]].map(([k, t]) => (
                <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => { setView(k); setIdx(0); }} className="px-4 h-9 rounded-full text-[14px] font-bold" style={view === k ? { background: ACC, color: "#0d0d0d" } : { color: "rgba(255,255,255,0.6)" }}>{t}</button>
              ))}
            </div>
          </div>
        )}

        {!model || (view !== "night" && period.loading) ? (
          <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: BLUE + "40", borderTopColor: BLUE }} /></div>
        ) : wide ? (
          // Board 18: the whole keepsake on one screen, three cards across, in rows.
          <div className="px-10 flex flex-col gap-5">
            {Array.from({ length: Math.ceil(shown.length / 3) }, (_, r) => shown.slice(r * 3, r * 3 + 3)).map((row) => {
              return (
                <div key={row[0].id} className="grid gap-5 items-start" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
                  {row.map((p) => <Card key={p.id} accent={ACC} kicker={`${shown.indexOf(p) + 1} · ${p.kicker}`}>{p.body}</Card>)}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-4" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 60) goto(idx + (dx < 0 ? 1 : -1)); }}>
            {page && <Card accent={ACC} kicker={`${idx + 1} OF ${shown.length} · ${page.kicker}`}>{page.body}</Card>}
            {shown.length > 1 && (
              <div className="flex items-center gap-3 pt-4">
                <button type="button" onClick={() => goto(idx - 1)} disabled={idx === 0} aria-label="Previous page" className="w-12 h-12 rounded-full border border-[#333] text-white flex items-center justify-center disabled:opacity-30"><ChevronLeft className="w-5 h-5" /></button>
                <div className="flex-1 flex items-center justify-center gap-1.5">
                  {shown.map((p, i) => <span key={p.id} className="h-1.5 rounded-full" style={{ width: i === idx ? 18 : 6, background: i === idx ? ACC : "#3f3f46" }} />)}
                </div>
                <button type="button" onClick={() => goto(idx + 1)} disabled={idx === last} aria-label="Next page" className="h-12 px-5 rounded-full text-[15px] font-bold flex items-center gap-1 disabled:opacity-30" style={{ background: ACC, color: "#0d0d0d" }}>Next<ChevronRight className="w-4 h-4" /></button>
              </div>
            )}
          </div>
        )}
      </div>
      {openGig && (
        <div className="relative z-[70]">
          <Suspense fallback={null}><EventOverviewSheet gig={openGig} onClose={() => setOpenGig(null)} /></Suspense>
        </div>
      )}
    </div>,
    document.body
  );
}

export { Ring, CompareRow, Timeline, TrendChart };
