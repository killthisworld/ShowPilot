import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { eventTitle } from "@/lib/eventTitle";
import { SCENE_FONT } from "@/lib/sceneStyle";
import { useVenues } from "@/lib/venues";
import { localISO } from "@/lib/needsMe";
import { usd } from "@/lib/settlement";
import { nightNumbers, usualOf, deltaOf, rangeOf, actStrip, storyOf, capacityOf } from "@/lib/keepsakeMath";

// The event sheet imports this file, so it is loaded lazily to avoid a loop.
const EventOverviewSheet = lazy(() => import("@/components/showpilot/EventOverviewSheet"));
const RED = "#EF4444";

// How it went (job 496): the keepsake page for a finished night, venue side
// first. On a phone each section is its own page with Next; on a computer the
// sections sit together. Everything comes from what the app already holds
// (the settlement, the head count, the capacity, the lineup) and is compared
// with this venue's own earlier nights. A section with nothing to show is left out.

const BLUE = "#60A5FA", GREEN = "#8CFF3D", AMBER = "#F5B84B", MUTE = "rgba(255,255,255,0.55)";
const norm = (s) => String(s || "").trim().toLowerCase();
const dow = (d) => new Date(d + "T00:00:00").getDay();
const ACT_COLORS = ["#EF4444", "#F87171", "#FB923C", "#EF4444"];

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

const Card = ({ kicker, children }) => (
  <section className="rounded-[20px] border border-[#26262a] bg-[#101012] p-5 flex flex-col gap-4">
    <div className="text-[11px] font-extrabold tracking-[0.14em]" style={{ color: BLUE }}>{kicker}</div>
    {children}
  </section>
);

const Delta = ({ d }) => d ? <span className="text-[12.5px] font-bold" style={{ color: d.up == null ? MUTE : d.up ? GREEN : AMBER }}>{d.text}</span> : null;

function Tile({ k, v, d, c }) {
  return (
    <div className="rounded-[14px] border border-[#26262a] bg-[#141416] px-3 py-3 flex flex-col gap-0.5 min-w-0">
      <span className="text-[12px] text-white/50">{k}</span>
      <span className="text-[19px] font-extrabold text-white truncate" style={c ? { color: c } : undefined}>{v}</span>
      <Delta d={d} />
    </div>
  );
}

function Bar({ segs }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-[3px] h-[34px]">
        {segs.map((s, i) => (
          <div key={i} className="rounded-md flex items-center justify-center text-[11px] font-bold overflow-hidden whitespace-nowrap px-1" style={{ width: `${s.pct}%`, background: s.bg, color: s.fg || "#0b0b0c" }}>{s.top}</div>
        ))}
      </div>
      <div className="flex gap-[3px]">
        {segs.map((s, i) => <div key={i} className="text-[11px] text-white/50 text-center leading-tight overflow-hidden" style={{ width: `${s.pct}%` }}>{s.bottom}</div>)}
      </div>
    </div>
  );
}

function TrendChart({ values, usual, range, fmt }) {
  const W = 300, H = 190, x0 = 18, x1 = 178;
  const all = [...values, ...(range ? [range.lo, range.hi] : []), ...(usual != null ? [usual] : [])];
  const lo = Math.min(...all), hi = Math.max(...all);
  const y = (v) => 150 - ((v - lo) / (hi - lo || 1)) * 110;
  const x = (i) => (values.length === 1 ? x1 : x0 + (i * (x1 - x0)) / (values.length - 1));
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const last = values.length - 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Your recent nights and where the next ones are heading" className="block">
      {range && <rect x="196" y={y(range.hi)} width="96" height={Math.max(8, y(range.lo) - y(range.hi))} rx="6" fill={BLUE} fillOpacity="0.16" />}
      {usual != null && <>
        <line x1="8" y1={y(usual)} x2="292" y2={y(usual)} stroke="#f4f4f5" strokeOpacity="0.35" strokeDasharray="3 4" />
        <text x="10" y={y(usual) - 5} fontSize="9" fill="#a1a1aa">your usual {fmt(usual)}</text>
      </>}
      <line x1="190" y1="14" x2="190" y2="160" stroke="#3f3f46" strokeDasharray="2 3" />
      <polyline points={pts} fill="none" stroke={BLUE} strokeWidth="3" strokeLinejoin="round" />
      {range && <polyline points={`${x(last)},${y(values[last])} 210,${y(range.mid)} 242,${y(range.mid)} 274,${y(range.mid)}`} fill="none" stroke={BLUE} strokeWidth="2.5" strokeDasharray="5 4" />}
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === last ? 6 : 3.5} fill={BLUE} stroke={i === last ? "#0b0b0c" : "none"} strokeWidth="2" />)}
      <text x={x(last)} y={y(values[last]) - 12} fontSize="10" fontWeight="700" textAnchor="middle" fill="#f4f4f5">{fmt(values[last])}</text>
      {range && <text x="242" y={y(range.hi) - 6} fontSize="9.5" fontWeight="700" textAnchor="middle" fill={BLUE}>{fmt(range.lo)} to {fmt(range.hi)}</text>}
      {range && <text x="242" y="176" fontSize="9" textAnchor="middle" fill="#a1a1aa">next nights</text>}
      <text x="98" y="176" fontSize="9" textAnchor="middle" fill="#a1a1aa">your recent nights</text>
    </svg>
  );
}

export default function KeepsakeSheet({ gig, onClose, onOpenSettlement }) {
  const { user } = useAuth();
  const { venues } = useVenues();
  const wide = useWide();
  const [load, setLoad] = useState(null); // { thisFig, pool: [{ row, fig }], upcoming: [rows] }
  const [idx, setIdx] = useState(0);
  const touch = useRef(null);
  const [openGig, setOpenGig] = useState(null);
  const openNight = async (id) => {
    const { data, error } = await supabase.from("shows").select("*").eq("id", id).maybeSingle();
    if (error) console.error(error);
    if (data) setOpenGig({ ...data, is_owned: true });
  };

  useEffect(() => {
    if (!user || !gig?.id) return undefined;
    let off = false;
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
      setLoad({
        thisFig: got[0].data?.settlement?.figures || null,
        pool: pool.map((row, i) => ({ row, fig: got[i + 1].data?.settlement?.figures || null })),
        upcoming,
      });
    })();
    return () => { off = true; };
  }, [user, gig?.id, gig?.venue, gig?.date]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const model = useMemo(() => {
    if (!load) return null;
    const venueRow = venues.find((v) => norm(v.name) === norm(gig.venue)) || (venues.length === 1 ? venues[0] : null);
    const capacity = capacityOf(venueRow?.data?.capacity) || capacityOf(gig.venue_info?.capacity);
    const now = nightNumbers(load.thisFig, capacity);
    const prior = load.pool.map((p) => nightNumbers(p.fig, capacity)).filter((n) => n.people || n.gross);
    const usual = usualOf(prior);
    const metric = capacity && now.fill != null && prior.filter((n) => n.fill != null).length >= 2 ? "fill" : "people";
    const series = [...prior.map((n) => n[metric]).filter((v) => v != null), ...(now[metric] != null ? [now[metric]] : [])];
    const rangeVals = [...prior.map((n) => n[metric]), now[metric]];
    return { capacity, now, usual, metric, series, range: rangeOf(rangeVals), acts: actStrip(gig.bands || []) };
  }, [load, venues, gig]);

  const title = eventTitle(gig);
  const dateText = gig.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "";

  const pages = [];
  if (model) {
    const { now, usual, capacity, metric, series, range, acts } = model;
    const hasNumbers = !!(now.people || now.gross);
    const fmt = metric === "fill" ? (v) => `${Math.round(v)}%` : (v) => `${Math.round(v)}`;
    // 1. Recap
    pages.push({
      id: "recap", kicker: "RECAP",
      body: !hasNumbers ? (
        <>
          <p className="m-0 text-[16px] leading-snug text-white/80">There are no numbers for this night yet. Add the head count and the door money in Settlement and this page fills in.</p>
          {onOpenSettlement && <button type="button" onClick={onOpenSettlement} className="h-12 rounded-full text-[15px] font-bold" style={{ background: BLUE, color: "#0d0d0d" }}>Open Settlement</button>}
        </>
      ) : (
        <>
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="text-[64px] leading-none font-extrabold tracking-tight" style={{ color: BLUE, fontFamily: SCENE_FONT }}>
              {now.fill != null ? `${now.fill}%` : now.people != null ? now.people : usd(now.gross)}
            </span>
            <span className="text-[15px] text-white/60">{now.fill != null ? "of the room full" : now.people != null ? "people came" : "at the door"}</span>
            <Delta d={now.fill != null ? deltaOf(now.fill, usual.fill, (n) => `${Math.round(n)}`) : now.people != null ? deltaOf(now.people, usual.people) : null} />
          </div>
          <p className="m-0 text-[16px] leading-snug text-white/85">{storyOf(now, usual)}</p>
          <div className="grid grid-cols-2 gap-2.5">
            {now.people != null && <Tile k="People through the door" v={now.people} d={deltaOf(now.people, usual.people)} />}
            {now.gross != null && <Tile c={now.gross > 0 ? GREEN : undefined} k="Door money" v={usd(now.gross)} d={deltaOf(now.gross, usual.gross, (n) => usd(Math.round(n)))} />}
            {now.perPerson != null && <Tile c={now.perPerson > 0 ? GREEN : undefined} k="Per person" v={usd(now.perPerson)} d={deltaOf(now.perPerson, usual.perPerson, (n) => usd(Math.round(n * 100) / 100))} />}
            {now.house != null && <Tile c={now.house >= 0 ? GREEN : RED} k="Left for the house" v={usd(now.house)} d={deltaOf(now.house, usual.house, (n) => usd(Math.round(n)))} />}
          </div>
          {now.people != null && !capacity && <p className="m-0 text-[13px] text-white/45">Add your capacity on your venue profile (Me) to see how full the room got.</p>}
          {usual.n < 2 && <p className="m-0 text-[13px] text-white/45">Comparisons appear once two earlier nights at this venue have numbers.</p>}
        </>
      ),
    });
    // 2. The night
    const money = now.lineup && now.gross ? (() => {
      const total = now.gross || 1; const costs = now.costs || 0; const acts$ = now.actsEarned || 0; const house = Math.max(0, now.house || 0);
      return [
        { pct: Math.max(8, Math.round((costs / total) * 100)), top: usd(costs), bottom: "Costs", bg: "#991B1B", fg: "#f4f4f5" },
        { pct: Math.max(8, Math.round((acts$ / total) * 100)), top: usd(acts$), bottom: "The acts", bg: RED, fg: "#f4f4f5" },
        { pct: Math.max(8, Math.round((house / total) * 100)), top: usd(house), bottom: "Left for you", bg: GREEN },
      ];
    })() : null;
    if (acts.length || money) {
      pages.push({
        id: "night", kicker: "THE NIGHT",
        body: (
          <>
            {acts.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-extrabold tracking-[0.12em] text-white/45">THE ACTS, IN ORDER</span>
                <Bar segs={acts.map((a, i) => ({ pct: a.pct, top: `${a.minutes}m`, bottom: a.name, bg: ACT_COLORS[i % ACT_COLORS.length] }))} />
                <span className="text-[13px] text-white/45">Width follows each set's length.</span>
              </div>
            )}
            {money && (
              <div className="flex flex-col gap-2">
                <span className="text-[11px] font-extrabold tracking-[0.12em] text-white/45">WHERE THE DOOR MONEY WENT</span>
                <Bar segs={money} />
              </div>
            )}
          </>
        ),
      });
    }
    // 3. Projection
    if (series.length >= 3) {
      pages.push({
        id: "trend", kicker: "PROJECTION",
        body: (
          <>
            <p className="m-0 text-[15px] text-white/80">{metric === "fill" ? "How full the room got" : "People through the door"}, night by night.</p>
            <div className="rounded-[14px] border border-[#26262a] bg-[#141416] p-2">
              <TrendChart values={series} usual={usual[metric]} range={range} fmt={fmt} />
            </div>
            <p className="m-0 text-[13px] text-white/45">{range ? "The shaded range comes from your own recent nights. It is not a promise." : "Needs three nights with numbers for a range."}</p>
          </>
        ),
      });
    }
    // 4. Looking ahead
    if (load.upcoming.length) {
      pages.push({
        id: "ahead", kicker: "LOOKING AHEAD",
        body: (
          <div className="flex flex-col gap-2.5">
            {load.upcoming.map((r) => {
              const d = new Date(r.date + "T00:00:00");
              return (
                <div key={r.id} role="button" tabIndex={0} onClick={() => openNight(r.id)} onKeyDown={(e) => { if (e.key === "Enter") openNight(r.id); }} className="relative h-[112px] rounded-[16px] overflow-hidden border border-[#26262a] bg-[#1d3550] cursor-pointer"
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

  const last = pages.length - 1;
  const goto = (i) => setIdx(Math.max(0, Math.min(last, i)));
  const page = pages[Math.min(idx, Math.max(0, last))];

  return createPortal(
    <div className="fixed inset-0 z-[65] bg-[#0d0d0d] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="How it went" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="max-w-lg lg:max-w-5xl mx-auto pb-16">
        <div className="flex items-center px-3 pt-[max(14px,env(safe-area-inset-top))] gap-2">
          <button type="button" onClick={onClose} aria-label="Back" className="w-11 h-11 flex items-center justify-center text-white"><ArrowLeft className="w-[22px] h-[22px]" /></button>
        </div>
        <div className="px-6 pt-1 pb-4 flex flex-col gap-1">
          <h1 className="m-0 text-[36px] leading-none tracking-[0.04em] font-bold text-white" style={{ fontFamily: SCENE_FONT }}>HOW IT WENT</h1>
          <p className="m-0 text-[15px] text-white/60">{[dateText, title].filter(Boolean).join(" · ")}</p>
        </div>

        {!model ? (
          <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: BLUE + "40", borderTopColor: BLUE }} /></div>
        ) : wide ? (
          <div className="px-6 grid grid-cols-2 gap-4 items-start">
            {pages.map((p) => <Card key={p.id} kicker={p.kicker}>{p.body}</Card>)}
          </div>
        ) : (
          <div className="px-4" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 60) goto(idx + (dx < 0 ? 1 : -1)); }}>
            {page && <Card kicker={`${idx + 1} OF ${pages.length} · ${page.kicker}`}>{page.body}</Card>}
            {pages.length > 1 && (
              <div className="flex items-center gap-3 pt-4">
                <button type="button" onClick={() => goto(idx - 1)} disabled={idx === 0} aria-label="Previous page" className="w-12 h-12 rounded-full border border-[#333] text-white flex items-center justify-center disabled:opacity-30"><ChevronLeft className="w-5 h-5" /></button>
                <div className="flex-1 flex items-center justify-center gap-1.5">
                  {pages.map((p, i) => <span key={p.id} className="h-1.5 rounded-full" style={{ width: i === idx ? 18 : 6, background: i === idx ? BLUE : "#3f3f46" }} />)}
                </div>
                <button type="button" onClick={() => goto(idx + 1)} disabled={idx === last} aria-label="Next page" className="h-12 px-5 rounded-full text-[15px] font-bold flex items-center gap-1 disabled:opacity-30" style={{ background: BLUE, color: "#0d0d0d" }}>Next<ChevronRight className="w-4 h-4" /></button>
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
