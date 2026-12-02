// Settlement maths (job 73; per act, job 493).
//
// One act (as before): the event's deal and the night's numbers in
// figures { gross_door, door_costs, buyout, deposit_paid, merch_cut, other }.
//
// Several acts: figures {
//   money_in: { online, door, other },   // tickets online (Opendate...), cash at the door, anything else
//   door_costs,                          // taken off before any door split
//   acts: [{ key, name, billing, user_id, deal_type, guarantee, door_percent,
//            buyout, deposit_paid, merch_cut, other, paid, paid_at, paid_by }],
//   payouts: [{ id, name, amount, paid, paid_at, paid_by }],  // promoters, engineer, security...
// }
// An act's user_id is the account that sent the act's details (the lineup's
// submitter_card_user_id); the server shows each act only its own line.
import { dealSummary } from "@/lib/eventBusiness";

export const num = (v) => {
  const n = Number(String(v ?? "").replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const has = (v) => v != null && String(v).trim() !== "";
export const cents = (n) => Math.round(n * 100) / 100;
export const usd = (n) => `${n < 0 ? "−" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

// What a deal pays from the net door.
export function dealBase(terms = {}, net = 0) {
  const pct = num(terms.door_percent) / 100;
  const g = num(terms.guarantee);
  if (terms.deal_type === "flat") return g;
  if (terms.deal_type === "door") return net * pct;
  if (terms.deal_type === "vs") return Math.max(g, net * pct);
  return g;
}

// One act (job 73): what the act is owed from the deal and the night's numbers.
export function owedFrom(terms = {}, f = {}) {
  const net = Math.max(0, num(f.gross_door) - num(f.door_costs));
  const base = dealBase(terms, net);
  const total = base + num(f.buyout) - num(f.deposit_paid) - num(f.merch_cut) + num(f.other);
  return { base, net, total: cents(total) };
}

// Is this a per-act settlement?
export const isLineup = (f) => Array.isArray(f?.acts);
export const namedActs = (gig) => (gig?.bands || []).filter((b) => has(b.band_name));

// One act's line: from the deal, earned (deal + buyout + other), and owed
// tonight (earned less the deposit already paid and the venue's merch cut).
export function actMath(line = {}, net = 0) {
  const base = cents(dealBase(line, net));
  const earned = cents(base + num(line.buyout) + num(line.other));
  const owed = cents(earned - num(line.deposit_paid) - num(line.merch_cut));
  return { base, earned, owed };
}

export function nightMath(f = {}) {
  const mi = f.money_in || {};
  const gross = cents(num(mi.online) + num(mi.door) + num(mi.other));
  const costs = cents(num(f.door_costs));
  const net = Math.max(0, cents(gross - costs));
  const acts = (f.acts || []).map((a) => ({ ...a, ...actMath(a, net) }));
  const payouts = (f.payouts || []).map((p) => ({ ...p, amount_n: cents(num(p.amount)) }));
  const actsEarned = cents(acts.reduce((s, a) => s + a.earned, 0));
  const actsOwed = cents(acts.reduce((s, a) => s + a.owed, 0));
  const deposits = cents(acts.reduce((s, a) => s + num(a.deposit_paid), 0));
  const merchIn = cents(acts.reduce((s, a) => s + num(a.merch_cut), 0));
  const payoutsTotal = cents(payouts.reduce((s, p) => s + p.amount_n, 0));
  // Everything to hand over tonight, and what's still not marked paid.
  const toPay = cents(actsOwed + payoutsTotal);
  const unpaid = cents(acts.filter((a) => !a.paid).reduce((s, a) => s + a.owed, 0) + payouts.filter((p) => !p.paid).reduce((s, p) => s + p.amount_n, 0));
  // What the house keeps: money in, less show costs, what the acts earned and
  // the other payouts, plus the venue's merch cut.
  const house = cents(gross - costs - actsEarned - payoutsTotal + merchIn);
  const allPaid = acts.length + payouts.length > 0 && acts.every((a) => a.paid) && payouts.every((p) => p.paid);
  return { gross, costs, net, acts, payouts, actsEarned, actsOwed, deposits, merchIn, payoutsTotal, toPay, unpaid, house, allPaid };
}

const keyOf = (name) => String(name || "").trim().toLowerCase();

// The act lines in lineup order: an existing line keeps its numbers, a new
// act gets an empty line, and a line whose act left the lineup stays at the
// end while it has anything on it. user_id and billing follow the lineup.
export function syncActs(bands = [], acts = []) {
  const byKey = new Map((acts || []).map((a) => [a.key || keyOf(a.name), a]));
  const used = new Set();
  const out = [];
  (bands || []).filter((b) => has(b.band_name)).forEach((b) => {
    const key = keyOf(b.band_name);
    if (used.has(key)) return;
    used.add(key);
    const prev = byKey.get(key) || {};
    out.push({ ...prev, key, name: b.band_name, billing: b.role && b.role !== "N/A" ? b.role : "", user_id: b.submitter_card_user_id || prev.user_id || null });
  });
  (acts || []).forEach((a) => {
    const key = a.key || keyOf(a.name);
    if (used.has(key)) return;
    const hasNumbers = ["guarantee", "door_percent", "buyout", "deposit_paid", "merch_cut", "other"].some((k) => has(a[k])) || a.paid;
    if (hasNumbers) out.push({ ...a, key, gone: true });
  });
  return out;
}

const n2 = (v) => cents(num(v));

// The settlement as spreadsheet rows (one act or several).
export function settlementCsvRows({ gig, figures, terms, title }) {
  const f = figures || {};
  const head = [["Settlement", title || ""], ["Date", gig?.date || ""], ["Venue", gig?.venue || ""], []];
  if (!isLineup(f)) {
    const c = owedFrom(terms || {}, f);
    return [
      ...head,
      ["Deal", dealSummary(terms || {})],
      ["Gross door", n2(f.gross_door)], ["Show costs", n2(f.door_costs)], ["Net door", c.net],
      ["From the deal", cents(c.base)], ["Buyout", n2(f.buyout)], ["Deposit already paid", n2(f.deposit_paid)],
      ["Venue merch cut", n2(f.merch_cut)], ["Other", n2(f.other)], ["Owed", c.total],
    ];
  }
  const m = nightMath(f);
  const mi = f.money_in || {};
  const at = (iso) => (iso ? new Date(iso).toLocaleString("en-US") : "");
  return [
    ...head,
    ["Money in"],
    ["Online tickets", n2(mi.online)], ["Door cash", n2(mi.door)], ["Other money in", n2(mi.other)],
    ["Gross", m.gross], ["Show costs", m.costs], ["Net door", m.net],
    [],
    ["Act", "Billing", "Deal", "Guarantee", "Door %", "From the deal", "Buyout", "Other", "Earned", "Deposit paid", "Venue merch cut", "Owed tonight", "Paid", "Paid at", "Paid by"],
    ...m.acts.map((a) => [a.name + (a.gone ? " (off the lineup)" : ""), a.billing || "", dealSummary(a) || (has(a.guarantee) ? "Agreed amount" : ""), n2(a.guarantee), has(a.door_percent) ? num(a.door_percent) : "", a.base, n2(a.buyout), n2(a.other), a.earned, n2(a.deposit_paid), n2(a.merch_cut), a.owed, a.paid ? "yes" : "", at(a.paid_at), a.paid_by || ""]),
    [],
    ["Other payouts", "Amount", "Paid", "Paid at", "Paid by"],
    ...m.payouts.map((p) => [p.name || "Payout", p.amount_n, p.paid ? "yes" : "", at(p.paid_at), p.paid_by || ""]),
    [],
    ["Totals"],
    ["Acts earned", m.actsEarned], ["Deposits already paid", m.deposits], ["Acts owed tonight", m.actsOwed],
    ["Other payouts", m.payoutsTotal], ["Venue merch cut", m.merchIn],
    ["To pay out tonight", m.toPay], ["Still unpaid", m.unpaid], ["Left for the house", m.house],
  ];
}
