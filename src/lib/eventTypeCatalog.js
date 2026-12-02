// What each event type sets up (job 481). Every event keeps the same three
// profiles (Venue, Artist / Mgmt, Audio / Lighting); the type decides what's
// put on the Board to start (as tasks for the right profile), the run of
// show it starts from, and what people are asked when they're invited. An
// optional subcategory (Wedding under Private Event, Podcast under
// Livestream...) adds a few more items. Anything can still be added later.
//
// Custom types and subcategories live in the maker's
// user_preferences.event_type_settings. A custom type starts from a built-in
// type here ("base") and never changes the invite questions. When an event
// uses one, a snapshot goes on the event (shows.event_type_meta) so everyone
// on it sees it the same way.
import { supabase } from "@/api/supabaseClient";
import { canonicalEventType, eventTypeColor, defaultEventTypeColor, addCustomEventType, saveMyEventTypeColor, getMyEventTypeSettings, setMyEventTypeSettings } from "@/lib/eventTypes";

// Sections match gig_tasks.section: venue | manager (Artist / Mgmt) | engineer (Audio / Lighting).
export const SECTION_COLORS = { venue: "#60A5FA", manager: "#F87171", engineer: "#8CFF3D" };
export const SECTION_SHORT = { venue: "VENUE", manager: "ARTIST / MGMT", engineer: "AUDIO / LIGHTS" };

const v = (t) => [t, "venue"];
const m = (t) => [t, "manager"];
const e = (t) => [t, "engineer"];

export const TYPE_CATALOG = {
  "concert": {
    name: "Concert", icon: "concert", blurb: "Live music: a lineup on a stage, techs running sound and lights.",
    setup: [m("Lineup and set times"), m("Stage plot and input list"), v("Tech rider, backline and hospitality"), v("Deal, door split and settlement"), v("Tickets and fan page"), e("Lighting cues")],
    subs: [
      { name: "Tour stop", setup: [m("Advance the tour (day sheet, travel, parking)")] },
      { name: "Album release", setup: [v("Merch table"), e("Livestream or recording")] },
      { name: "Showcase", setup: [e("Quick changeovers between acts")] },
    ],
    ros: ["Load-in", "Soundcheck", "Doors", "Opener", "Headliner", "Curfew"],
    asks: ["Members and inputs", "Stage plot", "Set length", "Tracks", "Hospitality rider", "Lighting cues"],
  },
  "club / dj night": {
    name: "Club / DJ Night", icon: "club", blurb: "DJs back to back: set times, set files and the booth.",
    setup: [m("DJ running order and set links"), v("Booth gear (players, mixer, monitors)"), v("Door, cover and guest list"), e("Visuals for the screens"), v("Door deal and settlement")],
    subs: [
      { name: "Residency", setup: [v("Repeats weekly: same booth, same door")] },
      { name: "Guest DJ", setup: [m("Travel and hotel")] },
      { name: "Day party", setup: [v("Outdoor power and sound limits")] },
    ],
    ros: ["Doors", "Opening DJ", "Second DJ", "Headliner", "Lights up", "Close"],
    asks: ["Slot and set length", "Set files", "USB or laptop", "Booth needs", "Logo for the screens"],
  },
  "festival": {
    name: "Festival", icon: "festival", blurb: "Many stages and acts over a day or more, on a site.",
    setup: [v("Stages and changeovers"), m("Advancing for every act"), v("Credentials and wristbands"), v("Vendors and site map"), v("Tickets and fan page")],
    subs: [
      { name: "Single day", setup: [] },
      { name: "Multi-day", setup: [m("Hotels and shuttles"), v("Day-by-day schedule")] },
      { name: "Block party", setup: [v("Permits and street closure")] },
    ],
    ros: ["Gates open", "First act", "Changeover", "Co-headliner", "Headliner", "Curfew"],
    asks: ["Everything a concert asks", "Travel and arrival", "Hotel names", "Credential names", "Guest list"],
  },
  "comedy show": {
    name: "Comedy Show", icon: "comedy", blurb: "A host and comics with set lengths, and the light.",
    setup: [m("Lineup: host, feature, headliner"), e("The light (time signals)"), v("Stage: mic, stand, stool, water"), v("House rules and content rating"), v("Tickets and door split")],
    subs: [
      { name: "Stand-up", setup: [] },
      { name: "Improv", setup: [m("Scene list and suggestions")] },
      { name: "Showcase", setup: [m("Short sets, many comics")] },
    ],
    ros: ["Doors", "Host", "Feature", "Headliner", "Close"],
    asks: ["Set length", "How to introduce you", "Clean or adult", "Walk-on song", "Merch"],
  },
  "theatre": {
    name: "Theatre", icon: "theatre", blurb: "A production with a run of shows, rehearsals and cues.",
    setup: [m("Performance run and rehearsals"), e("Lighting and sound cue sheets"), e("Mic plot by scene"), m("Cast and crew calls"), v("Box office")],
    subs: [
      { name: "Play", setup: [] },
      { name: "Musical", setup: [m("Band and pit"), e("Songs in the mic plot")] },
      { name: "Dance", setup: [e("Music cues"), v("Floor and wings")] },
    ],
    ros: ["Crew call", "Cast call", "House open", "Act 1", "Intermission", "Curtain"],
    asks: ["Script or cue script", "Scene list", "Mic assignments", "Run dates", "Cast list"],
  },
  "corporate event": {
    name: "Corporate Event", icon: "corporate", blurb: "A client, an agenda, speakers and their slides.",
    setup: [v("Agenda and speakers"), e("Slides and AV needs"), v("Branding and signage"), v("Catering and headcount"), v("Invoice, PO and deposit")],
    subs: [
      { name: "Conference", setup: [v("Breakout rooms")] },
      { name: "Product launch", setup: [e("Reveal moment"), v("Press list")] },
      { name: "Gala / Holiday party", setup: [m("Entertainment"), v("Timeline of moments")] },
    ],
    ros: ["Load-in", "AV check", "Registration", "Welcome", "Lunch", "Close"],
    asks: ["Agenda", "Speakers and slides", "AV needs", "Logo files", "Billing contact and PO", "Headcount"],
  },
  "private event": {
    name: "Private Event", icon: "private", blurb: "A host, a timeline of moments, music and vendors.",
    setup: [v("Timeline and special moments"), m("Must-play and do-not-play"), v("Vendors (photo, catering, florist)"), m("Deposit and balance")],
    subs: [
      { name: "Wedding", setup: [e("Ceremony audio"), m("Announcements and name pronunciations"), m("Couple's questionnaire")] },
      { name: "Birthday", setup: [v("Surprise moment")] },
      { name: "Anniversary", setup: [e("Slideshow")] },
      { name: "Fundraiser", setup: [v("Auction and donation ask")] },
    ],
    ros: ["Setup", "Guests arrive", "Dinner", "Toasts", "Open floor", "Last song"],
    asks: ["Songs for each moment", "Must-play / do-not-play", "Names to announce", "Vendor contacts", "Timeline"],
  },
  "open mic": {
    name: "Open Mic", icon: "openmic", blurb: "Performers sign up for slots on the night.",
    setup: [v("Sign-up list and slots"), v("Slot length and rules"), e("House gear"), m("Featured performer")],
    subs: [
      { name: "Music", setup: [] },
      { name: "Comedy", setup: [e("The light (time signals)")] },
      { name: "Poetry", setup: [v("Quiet room rules")] },
    ],
    ros: ["Sign-up opens", "First slots", "Break", "More slots", "Featured act", "End"],
    asks: ["Name", "What you do", "Songs", "What you plug in"],
  },
  "livestream": {
    name: "Livestream", icon: "livestream", blurb: "Mics and cameras, a stream, and files delivered after.",
    setup: [e("Mics and cameras"), e("Stream and file delivery"), v("Studio or room"), m("Run of show to the minute")],
    subs: [
      { name: "Podcast", setup: [m("Episode outline"), m("Guests and releases")] },
      { name: "Live session", setup: [m("Set list"), e("Multitrack per input")] },
      { name: "Talk / panel", setup: [v("Agenda and speakers"), v("Audience Q&A")] },
    ],
    ros: ["Load-in", "Setup and line check", "Guests arrive", "Mic and camera check", "Live", "Wrap"],
    asks: ["Bio and headshot", "Links", "Topics to avoid", "Release form", "Mic or headset"],
  },
};

export const CATALOG_KEYS = Object.keys(TYPE_CATALOG);

// Icons a custom type can use (the built-in ones are offered too).
export const CUSTOM_ICON_KEYS = ["sparkles", "star", "music", "heart", "trophy", "camera", "utensils", "book", "flag", "game", "church", "sun", "concert", "comedy", "private", "livestream"];
export const CUSTOM_TYPE_COLORS = ["#FF5FA2", "#FB923C", "#FACC15", "#4ADE80", "#38BDF8", "#818CF8", "#C084FC", "#94A3B8"];

const key = (t) => canonicalEventType(t).toLowerCase();
const settingsOf = (prefs) => (prefs && prefs.event_type_settings && typeof prefs.event_type_settings === "object" ? prefs.event_type_settings : getMyEventTypeSettings()) || {};

// The person's own custom subcategories for a type.
export function mySubsFor(prefs, type) {
  const list = settingsOf(prefs).subs?.[key(type)];
  return Array.isArray(list) ? list.filter((s) => s && typeof s.name === "string" && s.name.trim()) : [];
}

// Everything needed to show and set up an event's type. `prefs` is the
// signed-in person's preferences (for their own custom types); `meta` is the
// event's snapshot (shows.event_type_meta), which wins so everyone on an
// event sees the owner's custom type the same way.
export function typeInfo(type, subtype = null, meta = null, prefs = null) {
  const name = canonicalEventType(type || "");
  const k = name.toLowerCase();
  const built = TYPE_CATALOG[k];
  const mine = settingsOf(prefs).types?.[k] || null;
  const baseKey = built ? k : (meta?.base && TYPE_CATALOG[meta.base] ? meta.base : (mine?.base && TYPE_CATALOG[mine.base] ? mine.base : null));
  const base = baseKey ? TYPE_CATALOG[baseKey] : null;
  const icon = built ? built.icon : (meta?.icon || mine?.icon || base?.icon || null);
  const color = (!built && meta?.color) || eventTypeColor(name) || defaultEventTypeColor(name) || "#CBD5E1";
  const sub = (subtype || "").trim() || null;
  let subSetup = [];
  if (sub) {
    const fromCatalog = (built || null)?.subs?.find((s) => s.name.toLowerCase() === sub.toLowerCase());
    const fromMine = mySubsFor(prefs, name).find((s) => s.name.trim().toLowerCase() === sub.toLowerCase());
    subSetup = (Array.isArray(meta?.sub_setup) ? meta.sub_setup : null) || fromCatalog?.setup || fromMine?.setup || [];
  }
  return {
    name, key: k, builtIn: !!built, baseKey, base, icon, color, subtype: sub,
    label: sub || name || "",
    setup: (base?.setup || []).map(([t, s]) => ({ title: t, section: s, fromSub: false }))
      .concat(subSetup.filter((x) => Array.isArray(x) && x[0]).map(([t, s]) => ({ title: t, section: ["venue", "manager", "engineer"].includes(s) ? s : "venue", fromSub: true }))),
    ros: base?.ros || [],
    asks: base?.asks || [],
  };
}

// Subcategories offered for a type: the catalog's plus the person's own.
export function subcategoriesFor(type, prefs) {
  const built = TYPE_CATALOG[key(type)];
  const list = (built?.subs || []).map((s) => ({ name: s.name, setup: s.setup, mine: false }));
  for (const s of mySubsFor(prefs, type)) {
    if (!list.some((x) => x.name.toLowerCase() === s.name.trim().toLowerCase())) list.push({ name: s.name.trim(), setup: s.setup || [], mine: true });
  }
  return list;
}

// The snapshot saved on an event so invitees see a custom type / subcategory.
// Built-in type + built-in (or no) subcategory needs none.
export function metaFor(type, subtype, prefs) {
  const k = key(type);
  const built = TYPE_CATALOG[k];
  const out = {};
  if (!built) {
    const mine = settingsOf(prefs).types?.[k];
    if (mine?.base) out.base = mine.base;
    if (mine?.icon) out.icon = mine.icon;
    const c = eventTypeColor(type);
    if (c) out.color = c;
  }
  const sub = (subtype || "").trim().toLowerCase();
  if (sub && !(built?.subs || []).some((s) => s.name.toLowerCase() === sub)) {
    const mine = mySubsFor(prefs, type).find((s) => s.name.trim().toLowerCase() === sub);
    if (mine) out.sub_setup = mine.setup || [];
  }
  return Object.keys(out).length ? out : null;
}

// Saving a custom type / subcategory (the maker's own list only).

async function saveSettings(prefs, next) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not logged in");
  const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, event_type_settings: next }, { onConflict: "user_id" });
  if (error) throw error;
  setMyEventTypeSettings(next);
  return next;
}

export async function createCustomType(prefs, { name, icon, color, base }) {
  const saved = await addCustomEventType(prefs, name);
  if (!saved) return null;
  const cur = settingsOf(prefs);
  const next = { ...cur, types: { ...(cur.types || {}), [saved.toLowerCase()]: { base: TYPE_CATALOG[base] ? base : "concert", icon: icon || "sparkles" } } };
  await saveSettings(prefs, next);
  if (color) await saveMyEventTypeColor({ ...prefs, event_type_settings: next }, saved, color);
  return saved;
}

export async function createCustomSubcategory(prefs, type, { name, setup }) {
  const nm = (name || "").trim();
  if (!nm) return null;
  const k = key(type);
  const cur = settingsOf(prefs);
  const list = mySubsFor(prefs, type);
  if (list.some((s) => s.name.trim().toLowerCase() === nm.toLowerCase())) return nm;
  const next = { ...cur, subs: { ...(cur.subs || {}), [k]: [...list, { name: nm, setup: (setup || []).filter((x) => Array.isArray(x) && x[0]) }] } };
  await saveSettings(prefs, next);
  return nm;
}

// Board items a subcategory can add, for "Also put on the board".
export function extraSetupChoices(type) {
  const k = key(type);
  const own = new Set((TYPE_CATALOG[k]?.setup || TYPE_CATALOG.concert.setup).map(([t]) => t.toLowerCase()));
  const seen = new Map();
  for (const c of Object.values(TYPE_CATALOG)) {
    for (const [t, s] of [...c.setup, ...c.subs.flatMap((x) => x.setup)]) {
      const lk = t.toLowerCase();
      if (!own.has(lk) && !seen.has(lk)) seen.set(lk, [t, s]);
    }
  }
  return [...seen.values()].slice(0, 24);
}
