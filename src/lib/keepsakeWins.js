// Wins and slips for a night (job 496). Jay's rule: a win is something that
// went right (profit, ahead of your usual, tasks done on time); a slip is
// something that cost you (lost money, a quieter room, tasks left undone or
// late). Only what the data can show: nothing here guesses about time lost,
// because actual start times are not recorded yet.
// No imports on purpose: plain functions, checked on their own.

const money = (n) => `$${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
const dayOf = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const pct = (now, usual) => (usual > 0 ? Math.round(((now - usual) / usual) * 100) : null);
const MIN_PCT = 10; // how far past your usual counts as a win or a slip
const list = (titles) => {
  const t = titles.filter(Boolean).slice(0, 2).map((x) => String(x).trim());
  return t.join(", ") + (titles.length > 2 ? ` and ${titles.length - 2} more` : "");
};

// now / usual: the night's numbers and the venue's usual (nightNumbers / usualOf).
// tasks: the event's tasks ({ title, status, due_date, completed_at }).
export function winsAndSlips({ now, usual, tasks, role }) {
  const wins = [], slips = [];
  const n = now || {}, u = usual || {};
  // An artist or manager sees their own pay, never the house's figures.
  if (role === "artist") {
    const dPay = n.pay != null && u.pay != null ? pct(n.pay, u.pay) : null;
    if (dPay != null && dPay >= MIN_PCT) wins.push({ t: "Paid more than your usual", d: `${money(n.pay)} against ${money(u.pay)}`, big: `+${money(n.pay - u.pay)}`, w: 3 });
    if (dPay != null && dPay <= -MIN_PCT) slips.push({ t: "Paid less than your usual", d: `${money(n.pay)} against ${money(u.pay)}`, big: `−${money(u.pay - n.pay)}`, money: true, w: 4 });
  }
  // Merch (artist and manager): what the table sold against your usual.
  if (role === "artist") {
    const dM = n.merch != null && u.merch != null ? pct(n.merch, u.merch) : null;
    if (dM != null && dM >= MIN_PCT) wins.push({ t: "Merch beat your usual", d: `${money(n.merch)} against ${money(u.merch)}${n.merchBest ? `, ${n.merchBest.name} led` : ""}`, big: `+${money(n.merch - u.merch)}`, w: 3 });
    if (dM != null && dM <= -MIN_PCT) slips.push({ t: "Merch under your usual", d: `${money(n.merch)} against ${money(u.merch)}`, big: `−${money(u.merch - n.merch)}`, money: true, w: 3 });
  }
  // Ticket sales (artist and manager): door and online money in against your usual.
  if (role === "artist") {
    const dT = n.tickets != null && u.tickets != null ? pct(n.tickets, u.tickets) : null;
    if (dT != null && dT >= MIN_PCT) wins.push({ t: "Ticket sales beat your usual", d: `${money(n.tickets)} against ${money(u.tickets)}`, big: `+${dT}%`, w: 3 });
    if (dT != null && dT <= -MIN_PCT) slips.push({ t: "Ticket sales under your usual", d: `${money(n.tickets)} against ${money(u.tickets)}`, big: `−${Math.abs(dT)}%`, money: true, w: 3 });
  }
  // Schedule: asked once the morning after.
  if (n.late === 0) wins.push({ t: "Ran on schedule", d: "The night finished on the plan", big: "On time", w: 3 });
  else if (n.late > 0) slips.push({ t: "Ran behind schedule", d: "The night finished behind the plan", big: `−${n.late} min`, w: 4 });
  // Money
  if (role !== "artist" && n.house != null) {
    if (n.house > 0) wins.push({ t: "Money left for the house", d: u.house != null ? `Your usual is ${money(u.house)}` : "After costs and the acts were paid", big: `+${money(n.house)}`, w: 3 });
    else if (n.house < 0) slips.push({ t: "Lost money on the night", d: "Costs and the acts came to more than the door", big: `−${money(n.house)}`, money: true, w: 5 });
  }
  const dGross = role !== "artist" && n.gross != null && u.gross != null ? pct(n.gross, u.gross) : null;
  if (dGross != null && dGross >= MIN_PCT) wins.push({ t: "Door money beat your usual", d: `${money(n.gross)} against ${money(u.gross)}`, big: `+${dGross}%`, w: 2 });
  if (dGross != null && dGross <= -MIN_PCT) slips.push({ t: "Door money under your usual", d: `${money(n.gross)} against ${money(u.gross)}`, big: `−${money(u.gross - n.gross)}`, money: true, w: 4 });
  // The room
  const useFill = n.fill != null && u.fill != null;
  const dRoom = useFill ? pct(n.fill, u.fill) : n.people != null && u.people != null ? pct(n.people, u.people) : null;
  const roomText = useFill ? `${n.fill}% against ${Math.round(u.fill)}%` : `${n.people} against ${Math.round(u.people ?? 0)}`;
  if (dRoom != null && dRoom >= MIN_PCT) wins.push({ t: useFill ? "Fuller than usual" : "More people than usual", d: roomText, big: `+${dRoom}%`, w: 2 });
  if (dRoom != null && dRoom <= -MIN_PCT) slips.push({ t: useFill ? "Quieter than usual" : "Fewer people than usual", d: roomText, big: `−${Math.abs(dRoom)}%`, w: 3 });
  // Tasks
  const all = (tasks || []).filter((t) => t && String(t.title || "").trim());
  if (all.length) {
    const done = all.filter((t) => t.status === "done");
    const open = all.filter((t) => t.status !== "done");
    const onTime = done.filter((t) => t.due_date && t.completed_at && dayOf(t.completed_at) && dayOf(t.completed_at) <= t.due_date);
    const late = done.filter((t) => t.due_date && t.completed_at && dayOf(t.completed_at) > t.due_date);
    if (!open.length) wins.push({ t: "Every task done", d: all.length === 1 ? all[0].title : "Nothing left on the board", big: `${all.length} of ${all.length}`, w: 2 });
    else if (done.length && done.length / all.length >= 0.75) wins.push({ t: "Most tasks done", d: `${done.length} of ${all.length} finished`, big: `${done.length} of ${all.length}`, w: 1 });
    if (onTime.length >= 2 || (onTime.length === 1 && !late.length)) wins.push({ t: "Tasks done by their due date", d: list(onTime.map((t) => t.title)), big: `${onTime.length}`, w: 1 });
    if (open.length) slips.push({ t: "Tasks not finished", d: list(open.map((t) => t.title)), big: `${open.length} left`, w: 3 });
    if (late.length) slips.push({ t: "Tasks done after their due date", d: list(late.map((t) => t.title)), big: `${late.length} late`, w: 2 });
  }
  const top = (a) => a.sort((x, y) => y.w - x.w).slice(0, 3).map(({ w, ...r }) => r);
  return { wins: top(wins), slips: top(slips) };
}
