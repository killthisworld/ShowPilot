// Goals for "How it went" (job 496). Pure: no imports. A goal is one
// measurable number on a future night (metric, target, gte|lte). The idea
// list is hand-written, never invented by a model, and every idea says what
// in the night it came from.

export const EXCEED_PCT = 10; // beating the target by this much counts as exceeded

const roundTo = (n, step) => Math.round(n / step) * step;
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;

const METRICS = {
  fill: { label: "how full the room got", show: (v) => `${Math.round(v)}%` },
  people: { label: "people through the door", show: (v) => `${Math.round(v)}` },
  tickets: { label: "ticket sales", show: usd },
  merch: { label: "merch sold", show: usd },
  pay: { label: "your pay", show: usd },
  house: { label: "left for the house", show: usd },
  late: { label: "minutes behind the plan", show: (v) => `${Math.round(v)} min` },
  tasks_open: { label: "tasks left open", show: (v) => `${Math.round(v)}` },
};
export const metricLabel = (m) => METRICS[m]?.label || m;
export const showMetric = (m, v) => (v == null ? "" : (METRICS[m]?.show || String)(v));

// What this night measured for a goal's metric, or null when it did not.
export function valueOf(metric, now, tasks = []) {
  if (metric === "tasks_open") {
    const list = Array.isArray(tasks) ? tasks : [];
    return list.length ? list.filter((t) => t.status !== "done" && t.status !== "complete" && !t.completed_at).length : null;
  }
  const v = now?.[metric];
  return v == null || Number.isNaN(Number(v)) ? null : Number(v);
}

// One sentence for the boxed goal on the goal page.
export function goalSentence(g) {
  const t = showMetric(g.metric, g.target);
  switch (g.metric) {
    case "late": return "Finish on time.";
    case "tasks_open": return "Leave no task open.";
    case "fill": return `Fill the room to ${t}.`;
    case "people": return `Get ${t} people through the door.`;
    case "tickets": return `Sell ${t} in tickets.`;
    case "merch": return `Sell ${t} in merch.`;
    case "pay": return `Take home ${t}.`;
    case "house": return `Leave ${t} for the house.`;
    default: return g.title || "";
  }
}

// Met, exceeded or missed for one night. null when the night cannot say.
export function checkGoal(goal, now, tasks) {
  const value = valueOf(goal.metric, now, tasks);
  if (value == null || goal.target == null) return null;
  const t = Number(goal.target);
  const hit = goal.comparator === "lte" ? value <= t : value >= t;
  if (!hit) return { value, status: "missed" };
  const beat = goal.comparator === "lte"
    ? t > 0 && value <= t * (1 - EXCEED_PCT / 100)
    : t > 0 && value >= t * (1 + EXCEED_PCT / 100);
  return { value, status: beat ? "exceeded" : "met" };
}

// The goal a night should be judged against: open, set on an earlier night,
// and measurable here. Oldest first.
export function goalForNight(goals, gig, now, tasks) {
  return (goals || [])
    .filter((g) => g.status === "open" && g.source_date && gig?.date && gig.date > g.source_date && g.source_show !== gig.id)
    .sort((a, b) => (a.created_at || "") < (b.created_at || "") ? -1 : 1)
    .find((g) => valueOf(g.metric, now, tasks) != null) || null;
}

const bump = (v, pct = 10) => v * (1 + pct / 100);

// Up to three ideas for the next night. role: "venue" | "artist".
export function ideasFor({ now, usual, role = "venue", tasks = [], goals = [] }) {
  const open = new Set((goals || []).filter((g) => g.status === "open").map((g) => g.idea_key));
  const out = [];
  const add = (i) => { if (!open.has(i.key) && out.length < 8) out.push(i); };
  const late = now?.late;
  if (late != null && late > 0) add({ key: "on_time", metric: "late", target: 0, comparator: "lte", title: "Finish on time", because: `This night ran ${late} minutes behind.`, effort: "EASY TO TRY", idea: "Start the first act on time and watch the clock between sets." });
  const left = valueOf("tasks_open", now, tasks);
  if (left != null && left > 0) add({ key: "close_tasks", metric: "tasks_open", target: 0, comparator: "lte", title: "Close every task", because: `${left} task${left === 1 ? " was" : "s were"} still open after this night.`, effort: "EASY TO TRY", idea: "Check the task list the day before and finish what is left." });
  const lift = (metric, key, title, idea, step, cap) => {
    const base = usual?.[metric] != null && usual.n >= 2 ? usual[metric] : valueOf(metric, now);
    if (base == null || base <= 0) return;
    let target = step === 1 ? Math.ceil(bump(base)) : roundTo(bump(base), step);
    if (cap) target = Math.min(cap, target);
    if (target <= base && step !== 1) target = roundTo(base, step) + step;
    if (cap && target <= Math.floor(base) && base >= cap) return;
    const because = usual?.[metric] != null && usual.n >= 2 ? `Your usual is ${showMetric(metric, usual[metric])}.` : `This night came in at ${showMetric(metric, base)}.`;
    add({ key, metric, target, comparator: "gte", title, because, effort: "A BIT OF WORK", idea });
  };
  if (role === "artist") {
    lift("people", "more_people", "Bring more people", "Post the night twice as often in the two weeks before.", 1);
    lift("tickets", "more_tickets", "Sell more tickets", "Share the ticket link with your list a week out.", 50);
    lift("merch", "more_merch", "Sell more merch", "Put the table where people walk out and mention it from the stage.", 25);
    lift("pay", "more_pay", "Take home more", "Ask for a better door split on your best nights.", 50);
  } else {
    if (now?.fill != null) lift("fill", "fuller_room", "Fill the room more", "Promote the night to last time's crowd a week ahead.", 1, 100);
    else lift("people", "more_people", "Get more people in", "Promote the night to last time's crowd a week ahead.", 1);
    lift("house", "more_house", "Keep more for the house", "Look at the costs line first. Small cuts add up fast.", 50);
  }
  return out.slice(0, 3);
}

// When a night is worth keeping without being asked twice.
export function worthSaving({ pctNow, goalStatus }) {
  if (goalStatus === "met" || goalStatus === "exceeded") return true;
  return !!(pctNow && pctNow.pct >= EXCEED_PCT);
}

// Small card of numbers kept with a saved night.
export function snapshotOf({ gig, now, usual, wins, goal }) {
  const pick = {};
  ["fill", "people", "tickets", "merch", "pay", "house", "gross", "late"].forEach((k) => { if (now?.[k] != null) pick[k] = now[k]; });
  return { numbers: pick, usual: usual ? { fill: usual.fill ?? null, people: usual.people ?? null } : null, wins: (wins || []).slice(0, 3).map((w) => w.t || String(w)), goal: goal ? { sentence: goalSentence(goal), status: goal.status } : null, venue: gig?.venue || "" };
}
