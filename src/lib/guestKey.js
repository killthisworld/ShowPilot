import { supabase } from "@/api/supabaseClient";

// The guest key (job 528). An event invite opened by someone without an
// account works as a key to that one event: they get the same event page
// as an account holding that role (the event web, their section, its
// tasks), just for this event. Nothing else in Show Pilot opens.
//
// The key is kept for this browser tab session ({ invite, share, role,
// granted }). While it's held and nobody is signed in, the event's calls
// that need it go through guest_gig_call, which checks the key and passes
// them to the same functions and permission checks as everyone else.
// Signing in (or making an account) drops it: the invite becomes theirs.

const KEY = "sp_guest_key";

// Calls that act as the invite's role. The server allows exactly these.
const ROUTED = new Set([
  "get_gig_section_permissions",
  "update_gig_section",
  "update_shared_gig",
  "add_show_requirement",
  "update_show_requirement",
  "delete_show_requirement",
  "set_act_lighting_cues",
  "set_stage_positions",
  "set_gig_task_status",
  "submit_gig_task",
]);

// Job 531: keys are kept on this device (localStorage), one per event by its
// share token, not just for the one tab. Before, closing the tab, a restored
// browser, a new tab or a refresh from history opened the event view-only:
// every field disabled, so clicking only highlighted. The invite also stays
// in the address (&invite=), so a refresh or a copied link finds it again.
const keys = (() => {
  const out = {};
  try { Object.assign(out, JSON.parse(localStorage.getItem(KEY) || "{}") || {}); } catch { /* none kept */ }
  try {
    const old = JSON.parse(sessionStorage.getItem(KEY) || "null"); // the job 528 tab-only key
    if (old?.share && !out[old.share]) out[old.share] = old;
  } catch { /* none */ }
  // A key needs its device secret (job 536); older keys (link only) are dropped.
  Object.keys(out).forEach((s) => { if (!out[s]?.secret) delete out[s]; });
  return out;
})();
const held = () => Object.keys(keys).length > 0;
const keep = () => {
  try {
    if (held()) localStorage.setItem(KEY, JSON.stringify(keys));
    else localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch { /* private mode: it lasts while the page is open */ }
};
keep();

// Set one event's key, or (null) drop every key held on this device.
export function setGuestKey(k) {
  if (k?.share) keys[k.share] = { invite: k.invite, share: k.share, role: k.role, granted: k.granted || [], secret: k.secret };
  else Object.keys(keys).forEach((s) => delete keys[s]);
  keep();
}

// The key for this event (by its share token), if one is held.
export function guestKeyFor(share) {
  return (share && keys[share]) || null;
}

// The key for the page that's open (its ?token= or ?invite=), if any.
export function guestKeyHere() {
  if (!held() || typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const invite = q.get("invite");
  return guestKeyFor(q.get("token")) || (invite && Object.values(keys).find((k) => k.invite === invite)) || null;
}

// What a guest's role is called as an account type, for layouts.
export const guestAccountType = (role) => (role === "manager" ? "manager" : role);

// Signed in on this device? (Supabase keeps its session in localStorage.)
const hasSession = () => {
  try { return Object.keys(localStorage).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token")); } catch { return false; }
};

// An event page whose address carries &invite= but this device holds no key
// for it (another browser, cleared storage): go through the invite link
// again, which checks the invite and hands the key back (job 531).
if (typeof window !== "undefined" && !hasSession()) {
  const q = new URLSearchParams(window.location.search);
  const invite = q.get("invite");
  if (invite && !window.location.pathname.startsWith("/gig/shared") && !Object.values(keys).some((k) => k.invite === invite)) {
    window.location.replace(`/gig/shared?invite=${encodeURIComponent(invite)}`);
  }
}

// Signing in drops the key: from then on the account is the key.
supabase.auth.onAuthStateChange((_e, session) => {
  if (session?.user && held()) setGuestKey(null);
});

// Drop one event's key (its keyword was reset, or the invite closed).
export function dropGuestKey(share) {
  if (share && keys[share]) { delete keys[share]; keep(); }
}

const rawRpc = supabase.rpc.bind(supabase);
supabase.rpc = (fn, args, opts) => {
  const k = held() && args && ROUTED.has(fn) ? guestKeyFor(args.p_token) : null;
  if (!k) return rawRpc(fn, args, opts);
  // The device's secret goes with every call (job 536). If the server no
  // longer takes it (the sender reset the keyword), go back to the invite
  // link, which asks for the keyword again.
  return rawRpc("guest_gig_call", { p_invite: k.invite, p_fn: fn, p_args: args, p_secret: k.secret || null }, opts).then((res) => {
    if (res?.error && /invite keyword needed/i.test(res.error.message || "") && typeof window !== "undefined") {
      dropGuestKey(k.share);
      window.location.replace(`/gig/shared?invite=${encodeURIComponent(k.invite)}`);
    }
    return res;
  });
};
