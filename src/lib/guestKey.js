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

let current = (() => {
  try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; }
})();

export function setGuestKey(k) {
  current = k ? { invite: k.invite, share: k.share, role: k.role, granted: k.granted || [] } : null;
  try {
    if (current) sessionStorage.setItem(KEY, JSON.stringify(current));
    else sessionStorage.removeItem(KEY);
  } catch { /* private mode: it lasts while the page is open */ }
}

// The key for this event (by its share token), if one is held.
export function guestKeyFor(share) {
  return current && share && current.share === share ? current : null;
}

// The key for the page that's open (its ?token= or ?invite=), if any.
export function guestKeyHere() {
  if (!current || typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  return q.get("token") === current.share || q.get("invite") === current.invite ? current : null;
}

// What a guest's role is called as an account type, for layouts.
export const guestAccountType = (role) => (role === "manager" ? "manager" : role);

// Signing in drops the key: from then on the account is the key.
supabase.auth.onAuthStateChange((_e, session) => {
  if (session?.user && current) setGuestKey(null);
});

const rawRpc = supabase.rpc.bind(supabase);
supabase.rpc = (fn, args, opts) => {
  const k = current && args && ROUTED.has(fn) ? guestKeyFor(args.p_token) : null;
  if (k) return rawRpc("guest_gig_call", { p_invite: k.invite, p_fn: fn, p_args: args }, opts);
  return rawRpc(fn, args, opts);
};
