// Month and year views for "How it went" (job 496). Pure functions: the sheet
// loads the nights and passes them in. A "night" here is { date, n } where n is
// what nightNumbers() or artistNumbers() returned for it.

const pad = (n) => String(n).padStart(2, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// The calendar month or year the night sits in, and the one before it.
export function periodRange(date, mode) {
  const y = parseInt(date.slice(0, 4), 10), m = parseInt(date.slice(5, 7), 10);
  if (mode === "year") {
    return { start: `${y}-01-01`, end: `${y}-12-31`, prevStart: `${y - 1}-01-01`, prevEnd: `${y - 1}-12-31`, label: String(y), prevLabel: String(y - 1) };
  }
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
  const last = (yy, mm) => new Date(yy, mm, 0).getDate();
  return {
    start: `${y}-${pad(m)}-01`, end: `${y}-${pad(m)}-${pad(last(y, m))}`,
    prevStart: `${py}-${pad(pm)}-01`, prevEnd: `${py}-${pad(pm)}-${pad(last(py, pm))}`,
    label: `${MONTHS[m - 1]} ${y}`, prevLabel: MONTHS[pm - 1],
  };
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const has = (n) => !!(n.people || n.gross || n.pay || n.merch || n.tickets);

// Totals for a set of nights. A night with no numbers at all is not counted.
export function totalsOf(nights) {
  const ns = nights.map((x) => x.n).filter(has);
  const pick = (k) => ns.map((n) => n[k]).filter((v) => v != null);
  const people = pick("people"), fill = pick("fill");
  const t = (k) => { const v = pick(k); return v.length ? Math.round(sum(v) * 100) / 100 : null; };
  return {
    nights: ns.length,
    people: people.length ? sum(people) : null,
    avgPeople: people.length ? sum(people) / people.length : null,
    avgFill: fill.length ? sum(fill) / fill.length : null,
    gross: t("gross"), costs: t("costs"), house: t("house"),
    pay: t("pay"), tickets: t("tickets"), merch: t("merch"),
  };
}

// Percent change against the earlier period; null with nothing to compare.
export function changeOf(now, before) {
  if (now == null || before == null || before === 0) return null;
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  return { pct, up: pct > 0 ? true : pct < 0 ? false : null };
}

// Points for the trend chart: a month is one point per night (people through
// the door); a year is one point per month (the month's average).
export function trendOf(nights, mode, key = "people") {
  const ns = nights.filter((x) => x.n && x.n[key] != null).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (mode === "month") return ns.map((x) => ({ label: String(parseInt(x.date.slice(8), 10)), value: x.n[key] }));
  const by = new Map();
  ns.forEach((x) => { const m = parseInt(x.date.slice(5, 7), 10); by.set(m, [...(by.get(m) || []), x.n[key]]); });
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([m, vs]) => ({ label: MONTHS[m - 1].slice(0, 3), value: sum(vs) / vs.length }));
}

// The best night of the set by the given number.
export function bestOf(nights, key) {
  let best = null;
  nights.forEach((x) => { if (x.n && x.n[key] != null && (!best || x.n[key] > best.n[key])) best = x; });
  return best;
}
