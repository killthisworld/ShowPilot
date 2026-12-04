import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/api/supabaseClient";
import { usd } from "@/lib/settlement";
import { localISO } from "@/lib/needsMe";
import { nightNumbers, artistNumbers, merchNumbers } from "@/lib/keepsakeMath";
import { periodRange, totalsOf, changeOf, trendOf, bestOf } from "@/lib/keepsakePeriod";
import { makePeriodSample } from "@/lib/keepsakeSample";

// Month and Year views of "How it went" (job 496): turnout, money and a trend
// across the account's own nights. Venue: this room's nights. Artist and
// manager: their own nights, own pay only (never the house's figures).

const GREEN = "#8CFF3D", AMBER = "#F5B84B", RED = "#EF4444", BLUE = "#60A5FA";
const norm = (s) => String(s || "").trim().toLowerCase();

// Loads the nights of the period and of the one before it.
export function usePeriodNights({ enabled, mode, user, gig, gigs, artistSide, actName, capacity, sample }) {
  const range = useMemo(() => (gig?.date ? periodRange(gig.date, mode) : null), [gig?.date, mode]);
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!enabled || !range) return undefined;
    setData(null);
    if (sample) { setData(makePeriodSample(artistSide)); return undefined; }
    if (!user) return undefined;
    let off = false;
    (async () => {
      const today = localISO();
      const inRange = (g) => g.date && g.date >= range.prevStart && g.date <= range.end && g.date < today;
      let rows;
      if (artistSide) {
        let all = gigs;
        if (!all) {
          const [{ data: owned }, { data: links }] = await Promise.all([
            supabase.from("shows").select("*").eq("owner_id", user.id),
            supabase.from("linked_gigs").select("share_token").eq("user_id", user.id).eq("archived", false),
          ]);
          const linked = (await Promise.all((links || []).map(async (l) => {
            const { data: d } = await supabase.rpc("get_shared_gig", { p_token: l.share_token });
            return d ? { ...d, is_owned: false } : null;
          }))).filter(Boolean);
          all = [...(owned || []), ...linked];
        }
        const key = norm(actName);
        const onAct = (g) => !key || !Array.isArray(g.bands) || !g.bands.some((b) => norm(b.band_name)) || g.bands.some((b) => norm(b.band_name) === key);
        rows = all.filter((g) => g.id && inRange(g) && onAct(g));
      } else {
        const { data: r } = await supabase.from("shows").select("id, date, venue, venue_info")
          .eq("owner_id", user.id).eq("archived", false).gte("date", range.prevStart).lte("date", range.end);
        rows = (r || []).filter((g) => inRange(g) && norm(g.venue) === norm(gig.venue));
      }
      rows = rows.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 150);
      const ids = rows.map((g) => g.id);
      const figs = [];
      for (let i = 0; i < rows.length; i += 8) {
        // eslint-disable-next-line no-await-in-loop
        figs.push(...(await Promise.all(rows.slice(i, i + 8).map((g) => supabase.rpc("get_event_settlement", { p_show: g.id })))));
      }
      let mi = { data: [] }, mc = { data: [] };
      if (artistSide && ids.length) {
        [mi, mc] = await Promise.all([
          supabase.from("merch_items").select("id, name, price"),
          supabase.from("merch_counts").select("show_id, item_id, count_in, count_out").in("show_id", ids),
        ]);
      }
      if (off) return;
      setData(rows.map((g, i) => {
        const st = figs[i]?.data?.settlement;
        const n = artistSide
          ? artistNumbers(st?.figures, st?.owed, g.venue_info?.capacity, actName, merchNumbers((mc.data || []).filter((c) => c.show_id === g.id), mi.data || []))
          : nightNumbers(st?.figures, capacity);
        return { date: g.date, n };
      }));
    })().catch((e) => { console.error(e); if (!off) setData([]); });
    return () => { off = true; };
  }, [enabled, range, user, artistSide, actName, capacity, sample]); // eslint-disable-line react-hooks/exhaustive-deps
  const split = useMemo(() => {
    if (!data || !range) return null;
    return { now: data.filter((x) => x.date >= range.start && x.date <= range.end), before: data.filter((x) => x.date >= range.prevStart && x.date <= range.prevEnd) };
  }, [data, range]);
  return { range, loading: !split, ...(split || { now: [], before: [] }) };
}

const Chg = ({ c, good = true }) => c ? (
  <span className="text-[11.5px] font-extrabold rounded-full px-2 py-0.5" style={{ color: c.up == null ? "#a1a1aa" : (c.up === good) ? GREEN : AMBER, background: c.up == null ? "#1f1f22" : (c.up === good) ? "#142108" : "#261a05" }}>{c.up == null ? "same" : `${c.up ? "▲" : "▼"} ${Math.abs(c.pct)}%`}</span>
) : null;

function Stat({ label, value, c, color = "#f4f4f5", sub }) {
  return (
    <div className="rounded-[12px] border border-[#26262a] bg-[#141416] px-3 py-2.5 flex flex-col gap-1">
      <span className="text-[12.5px] text-white/55">{label}</span>
      <span className="flex items-center gap-2"><span className="text-[24px] leading-none font-extrabold" style={{ color }}>{value}</span><Chg c={c} /></span>
      {sub && <span className="text-[11.5px] text-white/40">{sub}</span>}
    </div>
  );
}

const Empty = ({ range }) => <p className="m-0 text-[14px] text-white/55">No nights with numbers in {range.label} yet. Once a head count or settlement is in, they show up here.</p>;
const round = (v) => (v == null ? "–" : Math.round(v).toLocaleString("en-US"));

// A small bar chart: one bar per night (month) or per month (year).
function PeriodBars({ points, color, fmt }) {
  if (points.length < 2) return <p className="m-0 text-[13px] text-white/45">A trend needs at least two {points.length ? "points" : "nights"}. It fills in as more nights come in.</p>;
  const hi = Math.max(...points.map((p) => p.value)) || 1;
  const w = 300, h = 130, gap = 4, bw = Math.max(6, Math.min(34, (w - gap * points.length) / points.length));
  const total = points.length * (bw + gap) - gap, x0 = (w - total) / 2;
  const avg = points.reduce((a, p) => a + p.value, 0) / points.length;
  const yy = (v) => h - 4 - (v / hi) * (h - 28);
  return (
    <svg viewBox={`0 0 ${w} ${h + 22}`} width="100%" role="img" aria-label="Trend" className="block">
      <line x1="0" x2={w} y1={yy(avg)} y2={yy(avg)} stroke="#a1a1aa" strokeOpacity="0.6" strokeDasharray="3 4" />
      <text x={w - 2} y={yy(avg) - 4} fontSize="9.5" textAnchor="end" fill="#a1a1aa">average {fmt(avg)}</text>
      {points.map((p, i) => (
        <g key={i}>
          <rect x={x0 + i * (bw + gap)} y={yy(p.value)} width={bw} height={h - 4 - yy(p.value)} rx="3" fill={color} fillOpacity={p.value >= avg ? 1 : 0.55} />
          {points.length <= 14 && <text x={x0 + i * (bw + gap) + bw / 2} y={h + 12} fontSize="9.5" textAnchor="middle" fill="#a1a1aa">{p.label}</text>}
        </g>
      ))}
    </svg>
  );
}

// The pages for a period, in the same { id, kicker, body } shape as the night's.
export function periodPages({ mode, range, now, before, artistSide, accent }) {
  const T = totalsOf(now), P = totalsOf(before);
  const word = mode === "year" ? "YEAR" : "MONTH";
  if (!T.nights) return [{ id: "p-empty", kicker: `THE ${word}`, body: <Empty range={range} /> }];
  const vs = `vs ${range.prevLabel}`;
  const pages = [];
  pages.push({
    id: "p-turnout", kicker: `${range.label.toUpperCase()}`, body: (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[15px] text-white/70">{T.nights} night{T.nights === 1 ? "" : "s"}{T.people != null ? `, ${round(T.people)} people` : ""}. Changes are {vs}.</p>
        <div className="grid grid-cols-2 gap-2.5">
          <Stat label="Nights" value={T.nights} c={changeOf(T.nights, P.nights || null)} color={accent} />
          {T.people != null && <Stat label="People through the door" value={round(T.people)} c={changeOf(T.people, P.people)} color={BLUE} />}
          {T.avgPeople != null && <Stat label="Average a night" value={round(T.avgPeople)} c={changeOf(T.avgPeople, P.avgPeople)} />}
          {T.avgFill != null && <Stat label="Average room full" value={`${Math.round(T.avgFill)}%`} c={changeOf(T.avgFill, P.avgFill)} />}
        </div>
        {(() => { const b = bestOf(now, "people"); return b ? <p className="m-0 text-[13px] text-white/55">Fullest night: <span className="font-bold text-white">{new Date(b.date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span> with {round(b.n.people)} people.</p> : null; })()}
      </div>
    ),
  });
  const money = artistSide
    ? [["My pay", T.pay, P.pay, GREEN], ["Ticket sales", T.tickets, P.tickets, "#f4f4f5"], ["Merch sold", T.merch, P.merch, "#f4f4f5"]]
    : [["Door and online", T.gross, P.gross, GREEN], ["Costs", T.costs, P.costs, RED], ["The house kept", T.house, P.house, GREEN]];
  const shown = money.filter(([, v]) => v != null);
  if (shown.length) {
    pages.push({
      id: "p-money", kicker: "THE MONEY", body: (
        <div className="flex flex-col gap-2.5">
          {shown.map(([k, v, pv, c]) => (
            <div key={k} className="rounded-[12px] border border-[#26262a] bg-[#141416] px-3.5 py-3 flex items-center justify-between gap-3">
              <span className="text-[14.5px] text-white/80">{k}</span>
              <span className="flex items-center gap-2"><span className="text-[22px] font-extrabold" style={{ color: c }}>{usd(Math.round(v))}</span><Chg c={changeOf(v, pv)} good={k !== "Costs"} /></span>
            </div>
          ))}
          <p className="m-0 text-[12px] text-white/40">Only nights with figures are counted. {vs}.</p>
        </div>
      ),
    });
  }
  const key = "people";
  const pts = trendOf(now, mode, key);
  pages.push({
    id: "p-trend", kicker: "THE TREND", body: (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[14px] text-white/65">{mode === "year" ? "Average people a night, month by month." : "People through the door, night by night."}</p>
        <PeriodBars points={pts} color={accent} fmt={(v) => Math.round(v)} />
      </div>
    ),
  });
  return pages;
}
