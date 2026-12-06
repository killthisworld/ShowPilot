import { supabase } from "@/api/supabaseClient";

// What the Roster web (job 514) shows for each venue or act: its events,
// open tasks, how ready its next show is, and its offers.
export const norm = (s) => String(s || "").trim().toLowerCase();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }; // the phone's date, not UTC
const has = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== "");

// Your events (owned and linked) with their lineup names, and open tasks per event.
export async function loadRosterEvents() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { gigs: [], tasks: {}, taskList: [] };
  const [owned, links, needs] = await Promise.all([
    supabase.from("shows").select("id, share_token, date, venue, event_name, band_name, archived").eq("owner_id", user.id).eq("archived", false),
    supabase.from("linked_gigs").select("share_token").eq("user_id", user.id).eq("archived", false),
    supabase.rpc("get_needs_me"),
  ]);
  const own = (owned.data || []).map((s) => ({ ...s, is_owned: true }));
  const ownIds = own.map((s) => s.id);
  const bands = ownIds.length ? await supabase.from("show_bands").select("show_id, band_name").in("show_id", ownIds) : { data: [] };
  const names = {};
  (bands.data || []).forEach((b) => { (names[b.show_id] = names[b.show_id] || []).push(b.band_name); });
  own.forEach((s) => { s.acts = names[s.id] || (s.band_name ? [s.band_name] : []); });
  const linked = (await Promise.all((links.data || []).map(async (l) => {
    const { data } = await supabase.rpc("get_shared_gig", { p_token: l.share_token });
    return data ? { ...data, share_token: l.share_token, is_owned: false, acts: (data.bands || []).map((b) => b.band_name) } : null;
  }))).filter(Boolean);
  const taskList = needs.data?.tasks || [];
  const tasks = {};
  taskList.forEach((t) => { tasks[t.show_id] = (tasks[t.show_id] || 0) + 1; });
  return { gigs: [...own, ...linked], tasks, taskList };
}

// A venue's or an act's events, soonest first, and the ones still to come.
export function eventsFor(gigs, match) {
  const list = (gigs || []).filter(match).sort((x, y) => String(x.date || "9").localeCompare(String(y.date || "9")));
  return { all: list, upcoming: list.filter((g) => g.date && g.date >= today()) };
}

// How ready a show is, before the day.
//   venue: per act, its info (members or a stage plot) and its set time, and
//          the deal accepted. act: that act's photo, members, stage plot and
//          set time.
// { done, total, waiting: ["deal", "1 stage plot", ...], line } or null.
export async function readinessOf(gig, { kind, actName }) {
  if (!gig?.share_token) return null;
  const { data: full } = await supabase.rpc("get_shared_gig", { p_token: gig.share_token });
  if (!full) return null;
  const acts = (full.bands || []).filter((b) => has(b.band_name));
  const times = (full.manager_info || {}).set_times || {};
  const plotIn = (b) => has(b.stage_plot_url) || has(b.stage_plot_files) || has(b.band_members);
  if (kind === "act") {
    const b = acts.find((x) => norm(x.band_name) === norm(actName));
    if (!b) return null;
    const items = [["photo", has(b.photo_url)], ["members", has(b.band_members)], ["stage plot", has(b.stage_plot_url) || has(b.stage_plot_files)], ["set time", has(times[b.band_name])]];
    const done = items.filter(([, ok]) => ok).length;
    return {
      done, total: items.length, waiting: items.filter(([, ok]) => !ok).map(([k]) => k),
      label: "Your part",
      line: [full.venue, times[b.band_name] ? `on at ${times[b.band_name]}` : "", b.set_length_minutes ? `${b.set_length_minutes} min` : ""].filter(Boolean).join(" · "),
    };
  }
  let dealOk = null;
  if (full.id) {
    const { data: biz } = await supabase.rpc("get_event_business", { p_show: full.id });
    if (biz?.can_view) dealOk = biz.deal?.status === "accepted";
  }
  const noInfo = acts.filter((b) => !plotIn(b)).length;
  const noTime = acts.filter((b) => !has(times[b.band_name])).length;
  const total = acts.length * 2 + (dealOk === null ? 0 : 1);
  const done = total - noInfo - noTime - (dealOk === false ? 1 : 0);
  const waiting = [
    dealOk === false ? "deal" : "",
    noInfo ? `${noInfo} act${noInfo === 1 ? "'s" : "s'"} info` : "",
    noTime ? `${noTime} set time${noTime === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return {
    done, total, waiting, label: "Advance",
    line: [acts.length ? `${acts.length} act${acts.length === 1 ? "" : "s"}` : "No acts yet", full.venue].filter(Boolean).join(" · "),
  };
}

// Offers (Bookings): what's waiting on you and what's out, waiting on them.
//   venue: everything (offers don't say which of your venues they're for).
//   act: the ones for that act, by name.
export function offersFor(bookings, { kind, actName }) {
  if (!bookings) return null;
  const forAct = (p) => kind !== "act" || norm(p.act_name) === norm(actName);
  const onYou = (bookings.needs || []).filter(forAct);
  const out = [
    ...(bookings.sent || []).filter((p) => p.status === "sent"),
    ...(bookings.incoming || []).filter((p) => p.status === "offered"),
  ].filter(forAct);
  return { onYou, out };
}

// A venue's or act's own picture or banner (job 518), set from its Roster
// card. A venue: its page's logo / banner (data.page.look). An act: its photo
// / banner in the act template. Read fresh, so nothing else on the row is lost.
export async function saveEntityImage(kind, id, which, url) {
  const { data: row, error } = await supabase.from("saved_templates").select("data").eq("id", id).maybeSingle();
  if (error) throw error;
  const d = row?.data || {};
  let data;
  if (kind === "venue") {
    const page = d.page && typeof d.page === "object" ? d.page : {};
    const look = page.look && typeof page.look === "object" ? page.look : {};
    data = { ...d, page: { ...page, look: { ...look, [which === "banner" ? "cover_url" : "logo_url"]: url || "" } } };
  } else {
    data = { ...d, [which === "banner" ? "banner_url" : "photo_url"]: url || "" };
  }
  const { error: e2 } = await supabase.from("saved_templates").update({ data, updated_at: new Date().toISOString() }).eq("id", id);
  if (e2) throw e2;
  return data;
}

// Does an event belong to this venue / act (job 518: the app running as one
// of them, Cockpit's Logbook included)?
export function belongsTo(gig, { kind, name }) {
  if (!name) return true;
  if (kind === "venue") return norm(gig.venue) === norm(name);
  const acts = [gig.band_name, ...(Array.isArray(gig.bands) ? gig.bands.map((b) => b?.band_name) : [])];
  return acts.some((a) => norm(a) === norm(name));
}

