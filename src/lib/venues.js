import { useEffect, useState } from "react";
import { supabase } from "@/api/supabaseClient";

// The venues a venue account runs (jobs 508-510). Each venue is one venue
// template (saved_templates, category "venue"): its name, and in its data
// the address, photo, house info, and (job 508) its type, capacity and
// shows a year. A venue starts with one; adding another is one more row.
//
// With two or more, the switcher on Calendar, Dates and Needs me narrows
// them to one venue's events (the event's venue name), like a manager's
// acts (lib/acts.js). Events with no venue name stay in every view. The
// pick is remembered on this device.

const KEY = "sp-current-venue";
export const VENUE_CHANGED = "showpilot:venue-changed";
const norm = (s) => String(s || "").trim().toLowerCase();

export const VENUE_TYPES = [
  { key: "bar", label: "Bar / club" },
  { key: "music_hall", label: "Music hall / theater" },
  { key: "listening_room", label: "Listening room" },
  { key: "restaurant", label: "Restaurant / brewery / winery" },
  { key: "arena", label: "Arena / amphitheater" },
  { key: "outdoor", label: "Outdoor / festival grounds" },
  { key: "event_space", label: "Event space / ballroom" },
  { key: "house", label: "House show / DIY" },
  { key: "church", label: "Church / community hall" },
  { key: "other", label: "Other" },
];
export const venueTypeLabel = (d = {}) => {
  if (!d.venue_type) return "";
  if (d.venue_type === "other") return String(d.venue_type_other || "").trim() || "Other";
  return (VENUE_TYPES.find((t) => t.key === d.venue_type) || {}).label || "";
};

// What an extra venue costs a month (Jay 2026-12-03): by capacity. null
// until the capacity is in.
export function extraVenuePrice(capacity) {
  const c = Number(String(capacity ?? "").replace(/[^0-9]/g, ""));
  if (!c) return null;
  return c < 200 ? 10 : c < 500 ? 15 : 20;
}
// Acts (pricing.md): the plan includes one; each extra is $5 a month.
export const EXTRA_ACT_PRICE = 5;

function readPick() {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}
export function pickVenue(id) {
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(VENUE_CHANGED));
}

const toVenue = (r) => ({
  id: r.id,
  name: String(r.name || "").trim() || "Untitled venue",
  data: r.data || {},
  photo_url: r.data?.venue_photo_url || "",
  // Its own picture and banner (job 518): the page's logo / banner, else the
  // room photo.
  logo: r.data?.page?.look?.logo_url || r.data?.venue_photo_url || "",
  banner: r.data?.page?.look?.cover_url || r.data?.venue_photo_url || "",
  type: venueTypeLabel(r.data || {}),
  updated_at: r.updated_at,
});

export async function loadVenueRows(userId) {
  const { data, error } = await supabase.from("saved_templates")
    .select("id, name, data, updated_at, created_at").eq("owner_id", userId).eq("category", "venue")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

// { venue: true only for venue accounts, multi, venues, current (id, "" = all), currentVenue, loaded }
let cache = null;
const listeners = new Set();
export function forgetVenues() { cache = null; listeners.forEach((f) => f()); }

async function load() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { venue: false, multi: false, venues: [], loaded: true };
  const { data: prefs } = await supabase.from("user_preferences").select("account_type").eq("user_id", user.id).maybeSingle();
  if (prefs?.account_type !== "venue") return { venue: false, multi: false, venues: [], loaded: true };
  const rows = await loadVenueRows(user.id).catch((e) => { console.error(e); return []; });
  const venues = rows.map(toVenue);
  return { venue: true, multi: venues.length > 1, venues, loaded: true, userId: user.id };
}

export function useVenues() {
  const [state, setState] = useState(cache || { venue: false, multi: false, venues: [], loaded: false });
  const [pick, setPick] = useState(readPick);
  useEffect(() => {
    const on = () => setPick(readPick());
    window.addEventListener(VENUE_CHANGED, on);
    return () => window.removeEventListener(VENUE_CHANGED, on);
  }, []);
  useEffect(() => {
    let off = false;
    const run = () => {
      if (cache) { setState(cache); return; }
      load().then((s) => { cache = s; if (!off) setState(s); });
    };
    run();
    listeners.add(run);
    return () => { off = true; listeners.delete(run); };
  }, []);
  const currentVenue = state.multi ? state.venues.find((v) => v.id === pick) || null : null;
  return { ...state, current: currentVenue ? currentVenue.id : "", currentVenue };
}

// The events at the current venue (by the event's venue name). Events with
// no venue name stay.
export function filterVenueGigs(gigs, venue) {
  if (!venue) return gigs;
  const want = norm(venue.name);
  return (gigs || []).filter((g) => !norm(g.venue) || norm(g.venue) === want);
}

// The venue row a venue account works from now: the picked one, else the
// first. For the code that used to load "the" venue template.
export async function currentVenueRow(userId) {
  const rows = await loadVenueRows(userId);
  if (!rows.length) return null;
  const pick = readPick();
  return rows.find((r) => r.id === pick) || rows[0];
}

// Change a venue's details without touching the rest of its template (its
// house info, named offer / event templates...): merged onto a fresh read.
export async function saveVenueDetails(id, patch) {
  const { data: row, error } = await supabase.from("saved_templates").select("data").eq("id", id).maybeSingle();
  if (error) throw error;
  const data = { ...(row?.data || {}), ...patch };
  const { error: e2 } = await supabase.from("saved_templates").update({ data, updated_at: new Date().toISOString() }).eq("id", id);
  if (e2) throw e2;
  forgetVenues();
  return data;
}

export async function renameVenue(id, name) {
  const nm = String(name || "").trim();
  if (!nm) throw new Error("Give the venue a name.");
  const { error } = await supabase.from("saved_templates").update({ name: nm, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
  forgetVenues();
}

// A new venue to manage (job 509).
export async function addVenue(userId, { name, venue_type = "", capacity = "", city = "", state = "" }) {
  const nm = String(name || "").trim();
  if (!nm) throw new Error("Give the venue a name.");
  const { emptyVenueTemplate } = await import("@/lib/showTemplates");
  const { data, error } = await supabase.from("saved_templates")
    .insert({ owner_id: userId, category: "venue", name: nm, data: { ...emptyVenueTemplate(), venue_type, capacity, city, state } })
    .select("id").single();
  if (error) {
    if (/TEMPLATE_LIMIT/.test(error.message || "")) throw new Error("Adding venues needs the latest update on the server. Try again in a minute.");
    throw error;
  }
  forgetVenues();
  return data.id;
}
