// Shared by api/preview.js (page tags) and api/card.js (the picture): the
// lookup for a link, the profile colors and the invitation-type wording.
// Colors match ACCOUNT_TYPE_STYLES in src/lib/accountTypeStyle.js.
const COLORS = { venue: "#60A5FA", manager: "#EF4444", band: "#EF4444", engineer: "#8CFF3D", lighting: "#8CFF3D", fan: "#E4E0FF" };
export const DEFAULT_COLOR = "#8CFF3D";
const ROLE_NAME = { venue: "Venue", manager: "Manager", band: "Artist", engineer: "Audio engineer", lighting: "Lighting tech", fan: "Fan" };

export const colorFor = (role) => COLORS[role] || DEFAULT_COLOR;

// What kind of link this is, in words: "Audio engineer invite", "Venue event link"...
export function typeLabel(kind, info) {
  if (kind === "v") return "Venue event link";
  if (kind === "intake") return info?.form === "opener" ? "Opener set info form" : "Performer info form";
  if (kind === "invite") return `${ROLE_NAME[info?.role] || "Event"} invite`;
  // A fan page link (job 220): RSVP, or Tickets when the page sells tickets.
  if (kind === "rsvp") return info?.entry === "rsvp" ? "RSVP" : "Tickets";
  return "Event web";
}

export function prettyDate(d, long = false) {
  const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return dt.toLocaleDateString("en-US", { weekday: long ? "long" : "short", month: "short", day: "numeric", year: long ? undefined : "numeric", timeZone: "UTC" });
}

export async function lookup(kind, key) {
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anon || !kind || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/get_link_preview`, {
      method: "POST",
      headers: { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_kind: kind, p_key: String(key).slice(0, 80) }),
    });
    if (!res.ok) return null;
    const info = await res.json();
    if (info && !info.title && info.from) info.title = `Event info for ${info.from}`;
    return info && info.title ? info : null;
  } catch {
    return null;
  }
}

// What an invite gives access to: the invited profile plus any extra sections the
// invite grants. Each is { icon, label, color } for the card to draw.
const SECTION = { venue: { icon: "venue", label: "Venue" }, manager: { icon: "manager", label: "Manager / Artist" }, engineer: { icon: "engineer", label: "Audio / Lighting" } };
const HOME = { venue: "venue", manager: "manager", band: "manager", engineer: "engineer", lighting: "engineer" };
export function extraAccess(kind, info) {
  if (kind !== "invite") return [];
  const home = HOME[info?.role];
  return (info?.sections || []).filter((k) => SECTION[k] && k !== home).map((k) => ({ ...SECTION[k], color: colorFor(k) }));
}
// The icon beside the invitation type: the profile the link is for.
export const typeIcon = (kind, info) => (kind === "v" ? "venue" : kind === "intake" ? "band" : kind === "invite" ? info?.role : kind === "rsvp" ? "fan" : null);

// ---- Digital cards and short links (Bugs chat, Jay Dec 4) ----
async function rpc(fn, body) {
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// A person's (or a venue's / act's) digital card, by its share token.
export async function lookupCard(token) {
  if (!/^[0-9a-f-]{36}$/i.test(String(token || ""))) return null;
  const data = await rpc("get_pilot_card_by_token", { p_token: token });
  const c = Array.isArray(data) ? data[0] : data;
  return c && (c.display_name || c.user_id) ? c : null;
}

// /l/<code>: the full address it stands for, then which preview that is.
export async function resolveShort(code) {
  const path = await rpc("resolve_short_link", { p_code: String(code || "").slice(0, 40) });
  return typeof path === "string" && path.startsWith("/") ? path : null;
}
export function routeOf(path) {
  let u;
  try { u = new URL(path, "https://showpilot.space"); } catch { return null; }
  const p = u.pathname, q = u.searchParams;
  let m;
  if ((m = p.match(/^\/pilot\/([^/]+)\/?$/))) return { kind: "card", key: m[1] };
  if ((m = p.match(/^\/v\/([^/]+)\/?$/))) return { kind: "v", key: m[1] };
  if ((m = p.match(/^\/intake\/([^/]+)\/?$/))) return { kind: "intake", key: m[1] };
  if ((m = p.match(/^\/(?:rsvp|e)\/([^/]+)\/?$/))) return { kind: "rsvp", key: m[1] };
  if (p === "/gig/shared" && q.get("invite")) return { kind: "invite", key: q.get("invite") };
  if ((p === "/gig/shared" || p === "/gig/web") && q.get("token")) return { kind: "share", key: q.get("token") };
  return null;
}
