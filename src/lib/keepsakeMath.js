// The numbers behind a night's keepsake page (job 496). Pure functions: the
// page loads the settlement figures and passes them in.
import { num, isLineup, nightMath, usd } from "@/lib/settlement";
import { peopleOf, lateOf } from "@/lib/keyFields";

export const capacityOf = (v) => {
  const n = parseInt(String(v ?? "").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

// One night's numbers from its settlement figures. Anything missing is null.
export function nightNumbers(figures, capacity) {
  const f = figures || {};
  const lineup = isLineup(f);
  const m = lineup ? nightMath(f) : null;
  const gross = lineup ? m.gross : num(f.gross_door);
  const people = peopleOf(f);
  const cap = capacityOf(capacity);
  return {
    people,
    late: lateOf(f),
    gross: gross > 0 ? gross : null,
    house: lineup && gross > 0 ? m.house : null,
    perPerson: people && gross > 0 ? Math.round((gross / people) * 100) / 100 : null,
    fill: people && cap ? Math.round((people / cap) * 100) : null,
    capacity: cap,
    costs: lineup ? m.costs : num(f.door_costs) || null,
    actsEarned: lineup ? m.actsEarned : null,
    lineup,
  };
}

const KEYS = ["people", "gross", "house", "perPerson", "fill", "pay", "merch", "tickets"];

// An artist's or manager's side of a night: the turnout (what the venue entered
// and they can already see) and their own pay. Never the house's figures.
// A lineup settlement already arrives with only the viewer's own act lines;
// actName narrows it to one act for a manager who runs several.
export function artistNumbers(figures, owed, capacity, actName = "", merch = null) {
  const f = figures || {};
  const people = peopleOf(f);
  const cap = capacityOf(capacity);
  let pay = null;
  // Ticket sales (door and online): the night's money in, which the settlement already shows to every side.
  const tix = isLineup(f) ? nightMath(f).gross : num(f.gross_door);
  if (isLineup(f)) {
    const key = String(actName || "").trim().toLowerCase();
    const lines = nightMath(f).acts.filter((a) => !key || String(a.name || "").trim().toLowerCase() === key);
    const earned = lines.reduce((t, a) => t + (a.earned || 0), 0);
    pay = lines.length && earned > 0 ? Math.round(earned * 100) / 100 : null;
  } else if (owed != null && Number(owed) > 0) {
    pay = Number(owed);
  }
  return { people, late: lateOf(f), tickets: tix > 0 ? tix : null, merch: merch?.revenue ?? null, merchUnits: merch?.units ?? null, merchBest: merch?.best ?? null, pay, capacity: cap, fill: people && cap ? Math.round((people / cap) * 100) : null, gross: null, house: null, perPerson: null, costs: null, actsEarned: null, lineup: false };
}

// Your usual: the average of the earlier nights that have the number. Needs
// two nights or more, otherwise null (never a guess from one).
export function usualOf(nights) {
  const out = { n: nights.length };
  KEYS.forEach((k) => {
    const vals = nights.map((x) => x[k]).filter((v) => v != null);
    out[k] = vals.length >= 2 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  });
  return out;
}

// "▲ 25" / "▼ 7" against the usual, with a unit formatter. null when there is nothing to compare.
export function deltaOf(now, usual, fmt = (n) => String(Math.round(n))) {
  if (now == null || usual == null) return null;
  const d = now - usual;
  if (Math.abs(d) < 0.005) return { up: null, text: "same as usual" };
  return { up: d > 0, text: `${d > 0 ? "▲" : "▼"} ${fmt(Math.abs(d))}` };
}

// A projected range from the recent nights (needs 3 or more).
export function rangeOf(values) {
  const v = values.filter((x) => x != null);
  if (v.length < 3) return null;
  return { lo: Math.min(...v), hi: Math.max(...v), mid: v.reduce((a, b) => a + b, 0) / v.length };
}

// The acts as a strip: width in proportion to the set length (30 minutes when unknown).
export function actStrip(bands = []) {
  const acts = bands.filter((b) => String(b.band_name || "").trim());
  const mins = acts.map((b) => parseInt(b.set_length_minutes, 10) || 30);
  const total = mins.reduce((a, b) => a + b, 0) || 1;
  return acts.map((b, i) => ({ name: b.band_name, minutes: mins[i], pct: Math.max(8, Math.round((mins[i] / total) * 100)), headliner: b.is_headliner }));
}

// One plain sentence about the night.
export function storyOf(n, u) {
  if (!n.people && !n.gross) return "";
  const parts = [];
  if (n.people && n.capacity) parts.push(`${n.people} people came to your ${n.capacity}-person room, ${n.fill}% full`);
  else if (n.people) parts.push(`${n.people} people came through the door`);
  if (n.gross) parts.push(`the door brought in ${usd(n.gross)}`);
  let s = parts.join(", and ");
  s = s.charAt(0).toUpperCase() + s.slice(1) + ".";
  const key = n.fill != null && u.fill != null ? "fill" : n.people != null && u.people != null ? "people" : null;
  if (key && u[key] > 0) {
    const pct = Math.round((Math.abs(n[key] - u[key]) / u[key]) * 100);
    const up = n[key] > u[key];
    if (pct >= 1) s += ` That is ${pct}% ${key === "fill" ? (up ? "fuller" : "emptier") : (up ? "more people" : "fewer people")} than your usual.`;
  }
  return s;
}

// What the merch table sold on one night, from the account's own counts
// (merch_counts: what went out and what came back) and item prices.
// counts: [{ item_id, count_in, count_out }]; items: [{ id, name, price }].
// null when nothing was counted. Revenue only counts items that have a price.
export function merchNumbers(counts, items) {
  const byId = new Map((items || []).map((i) => [i.id, i]));
  const sold = new Map();
  (counts || []).forEach((c) => {
    const n = Math.max(0, (parseInt(c.count_in, 10) || 0) - (parseInt(c.count_out, 10) || 0));
    if (n > 0) sold.set(c.item_id, (sold.get(c.item_id) || 0) + n);
  });
  if (!sold.size) return null;
  let units = 0, revenue = 0, priced = false, best = null;
  sold.forEach((n, id) => {
    const it = byId.get(id) || {};
    units += n;
    const price = Number(it.price);
    if (it.price != null && Number.isFinite(price)) { revenue += n * price; priced = true; }
    if (!best || n > best.units) best = { name: it.name || "an item", units: n };
  });
  return { units, revenue: priced ? Math.round(revenue * 100) / 100 : null, best };
}
