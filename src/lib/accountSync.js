import { supabase } from "@/api/supabaseClient";

// Small personal lists that used to stay on one device now follow the
// account (cross-device audit, 2026-12-06, batch B): reminders, Needs me's
// "Got it" changes and hidden event rooms, the roster's "Viewing as" venue
// and act, and the prompts you skipped (door count, ran on time, logbook).
//
// They're still read and written through localStorage, so they work with no
// signal and every screen stays as it is. This copies those keys to the
// account (user_preferences.synced_state, through merge_synced_state) and
// brings the account's copy back when the app opens, when you come back to
// it, and every minute. For each key the newest change wins.

const EXACT = new Set([
  "sp-reminders",
  "showpilot_seen_changes",
  "showpilot_hidden_chats",
  "showpilot_hidden_event_rooms",
  "sp-current-venue",
  "sp-current-act",
]);
const PREFIXES = ["sp_door_count_skip_", "sp_ran_on_time_skip_", "logbook_reminder_dismissed_"];
export const isSynced = (k) => typeof k === "string" && (EXACT.has(k) || PREFIXES.some((p) => k.startsWith(p)));

// What changed when, on this device: { key: ms }.
const META = "sp_sync_meta";
// Whose lists are in this browser now (one browser can switch accounts).
const OWNER = "sp_sync_owner";
export const SYNCED_EVENT = "showpilot:synced";
// The screens that already listen for their own list changing.
const NOTIFY = ["showpilot:reminders-changed", "showpilot:venue-changed", "showpilot:act-changed", SYNCED_EVENT];

let raw = null; // the browser's own setItem / removeItem / getItem
let uid = null;
let queue = {};
let timer = null;
let installed = false;
let pulling = null;

const readMeta = () => { try { return JSON.parse(raw.get(META) || "{}") || {}; } catch { return {}; } };
const writeMeta = (m) => { try { raw.set(META, JSON.stringify(m)); } catch { /* full */ } };
const localKeys = () => {
  const out = [];
  try { for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); if (isSynced(k)) out.push(k); } } catch { /* blocked */ }
  return out;
};

function changed(k, v) {
  const t = Date.now();
  const m = readMeta(); m[k] = t; writeMeta(m);
  if (!uid) return;
  queue[k] = { v, t };
  clearTimeout(timer);
  timer = setTimeout(push, 800);
}

async function push() {
  clearTimeout(timer);
  const patch = queue;
  queue = {};
  if (!uid || !Object.keys(patch).length) return;
  const { error } = await supabase.rpc("merge_synced_state", { p_patch: patch });
  if (error) {
    // Not there yet (before the migration) or no signal: keep it for later.
    if (error.code !== "PGRST202") console.error(error);
    queue = { ...patch, ...queue };
  }
}

function apply(state) {
  if (!state || typeof state !== "object") return false;
  const m = readMeta();
  let any = false;
  Object.entries(state).forEach(([k, e]) => {
    if (!isSynced(k) || !e || typeof e.t !== "number") return;
    if ((m[k] || 0) >= e.t) return;
    try {
      if (e.v === null || e.v === undefined) raw.remove(k); else raw.set(k, String(e.v));
    } catch { /* full */ }
    m[k] = e.t;
    any = true;
  });
  if (any) {
    writeMeta(m);
    NOTIFY.forEach((n) => { try { window.dispatchEvent(new Event(n)); } catch { /* old browser */ } });
  }
  return any;
}

export function pullSynced() {
  if (!uid) return Promise.resolve(false);
  if (pulling) return pulling;
  const me = uid;
  pulling = (async () => {
    try {
      const { data, error } = await supabase.from("user_preferences").select("synced_state").eq("user_id", me).maybeSingle();
      if (error || me !== uid) return false;
      return apply(data?.synced_state || {});
    } catch { return false; } finally { pulling = null; }
  })();
  return pulling;
}

async function signedIn(nextUid) {
  if (nextUid === uid) return;
  if (uid) await push(); // what the last account changed still goes to it
  uid = nextUid || null;
  queue = {};
  if (!uid) return;
  let owner = null;
  try { owner = raw.get(OWNER); } catch { /* blocked */ }
  if (owner && owner !== uid) {
    // Another account's lists are here: take them off, then bring this one's.
    localKeys().forEach((k) => { try { raw.remove(k); } catch { /* ignore */ } });
    writeMeta({});
  } else if (!owner) {
    // First time on this device since lists followed the account: send what's
    // here as old news, so the account's copy wins where it has one.
    const m = readMeta();
    localKeys().forEach((k) => {
      let v = null;
      try { v = raw.get(k); } catch { /* ignore */ }
      if (v !== null) queue[k] = { v, t: m[k] || 1 };
    });
  }
  try { raw.set(OWNER, uid); } catch { /* ignore */ }
  await pullSynced();
  if (Object.keys(queue).length) push();
}

export function installAccountSync() {
  if (installed || typeof window === "undefined" || typeof Storage === "undefined") return;
  installed = true;
  const P = Storage.prototype;
  const set = P.setItem; const remove = P.removeItem; const get = P.getItem;
  raw = {
    set: (k, v) => set.call(window.localStorage, k, v),
    remove: (k) => remove.call(window.localStorage, k),
    get: (k) => get.call(window.localStorage, k),
  };
  P.setItem = function setItem(k, v) {
    set.call(this, k, v);
    try { if (this === window.localStorage && isSynced(k)) changed(String(k), String(v)); } catch { /* ignore */ }
  };
  P.removeItem = function removeItem(k) {
    remove.call(this, k);
    try { if (this === window.localStorage && isSynced(k)) changed(String(k), null); } catch { /* ignore */ }
  };

  supabase.auth.getSession().then(({ data }) => signedIn(data?.session?.user?.id || null)).catch(() => {});
  supabase.auth.onAuthStateChange((_e, session) => { signedIn(session?.user?.id || null); });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") push(); else pullSynced();
  });
  window.addEventListener("focus", () => { pullSynced(); });
  window.addEventListener("online", () => { push(); pullSynced(); });
  window.addEventListener("pagehide", () => { push(); });
  setInterval(() => { if (document.visibilityState === "visible") pullSynced(); }, 60000);
}
