// The numbers behind a night's keepsake page (job 496). Pure functions: the
// page loads the settlement figures and passes them in.
import { num, isLineup, nightMath, usd } from "@/lib/settlement";
import { peopleOf } from "@/lib/keyFields";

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

const KEYS = ["people", "gross", "house", "perPerson", "fill"];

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
  if (key) {
    const d = n[key] - u[key];
    const unit = key === "fill" ? "points fuller" : "more people";
    const unitLess = key === "fill" ? "points emptier" : "fewer people";
    if (Math.abs(d) >= 1) s += ` That is ${Math.round(Math.abs(d))} ${d > 0 ? unit : unitLess} than your usual.`;
  }
  return s;
}
