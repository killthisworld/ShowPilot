// Backline on the performer intake (job 470).
// The engineer sets it on a link: null (not asked), { none: true } (no
// backline available), or { items: [{ name }] } (what the venue has).
// The act picks what they'll use: [{ name, note? }].

export const BACKLINE_SUGGESTIONS = [
  "Drum kit", "Drum kit (shells only)", "Snare", "Cymbals", "Kick pedal", "Drum throne",
  "Bass amp", "Bass cab", "Guitar amp", "Guitar cab",
  "Keyboard", "Keyboard stand", "Piano", "DI boxes", "Mic stands",
];

const clean = (s) => String(s || "").trim().slice(0, 80);

// The offer, tidied: null, { none: true }, or { items } (no blanks or doubles).
export function normalizeOffer(v) {
  if (!v || typeof v !== "object") return null;
  if (v.none) return { none: true };
  const seen = new Set();
  const items = (Array.isArray(v.items) ? v.items : [])
    .map((i) => clean(typeof i === "string" ? i : i?.name))
    .filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))
    .slice(0, 30)
    .map((name) => ({ name }));
  return items.length ? { items } : null;
}

export const sameOffer = (a, b) => JSON.stringify(normalizeOffer(a)) === JSON.stringify(normalizeOffer(b));

// A line for a button or a link row.
export function offerSummary(v) {
  const o = normalizeOffer(v);
  if (!o) return "Not asked";
  if (o.none) return "No backline";
  const n = o.items.length;
  return n <= 2 ? o.items.map((i) => i.name).join(", ") : `${o.items[0].name} + ${n - 1} more`;
}

// The venue's free-text backline (Venue info), split into items to start from.
export function itemsFromText(text) {
  return String(text || "").split(/[\n,;•]+/).map(clean).filter(Boolean).slice(0, 30);
}

// What the act picked, tidied.
export function normalizeUse(v) {
  return (Array.isArray(v) ? v : [])
    .map((i) => ({ name: clean(i?.name), ...(String(i?.note || "").trim() ? { note: String(i.note).trim().slice(0, 200) } : {}) }))
    .filter((i) => i.name)
    .slice(0, 30);
}
