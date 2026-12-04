import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/api/supabaseClient";
import { useVenues, filterVenueGigs } from "@/lib/venues";

// The act you're working on (job 73, "one act vs many" stage 2; rule in
// claude/design-principle-one-act-vs-many.md). Only for accounts that can
// manage more than one act (the plan's acts_limit isn't 1) and have saved
// two or more acts in My Templates. One-act accounts never see any of it.
//
// Picking an act narrows Calendar, Dates and Needs me to the events that act
// is on (its name in the event's lineup). Events with no lineup yet stay in
// every act's view so nothing goes missing. The pick is remembered on this
// device.

const KEY = "sp-current-act";
export const ACT_CHANGED = "showpilot:act-changed";
const norm = (s) => String(s || "").trim().toLowerCase();

function readPick() {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}
export function pickAct(name) {
  try { if (name) localStorage.setItem(KEY, name); else localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(ACT_CHANGED));
}

// { multi, acts: [{ name, photo_url }], current } - current is "" for all acts.
let cache = null; // one load per page visit, shared by every screen
// My Templates calls this after saving or deleting a template, so a new act
// shows up in the switcher.
export function forgetActs() { cache = null; }
export function useActs() {
  const [state, setState] = useState(cache || { multi: false, acts: [], loaded: false });
  const [pick, setPick] = useState(readPick);
  useEffect(() => {
    const on = () => setPick(readPick());
    window.addEventListener(ACT_CHANGED, on);
    return () => window.removeEventListener(ACT_CHANGED, on);
  }, []);
  useEffect(() => {
    if (cache) return undefined;
    let off = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [plan, tpls] = await Promise.all([
        supabase.rpc("get_my_template_plan"),
        supabase.from("saved_templates").select("id, name, data").eq("owner_id", user.id).eq("category", "artist"),
      ]);
      const limit = plan.data ? plan.data.acts_limit : 1;
      const acts = (tpls.data || [])
        .filter((t) => (t.name || "").trim())
        // Each act's own picture and banner (job 518).
        .map((t) => ({ id: t.id, name: t.name.trim(), photo_url: t.data?.photo_url || "", banner_url: t.data?.banner_url || "" }))
        .sort((a, b) => a.name.localeCompare(b.name));
      // Acts can be added past the plan now (job 509: added freely, priced per
      // act), so two or more saved acts is enough.
      cache = { multi: acts.length > 1, acts, loaded: true, limit };
      if (!off) setState(cache);
    })();
    return () => { off = true; };
  }, []);
  const current = state.multi && state.acts.some((a) => norm(a.name) === norm(pick)) ? pick : "";
  return { ...state, current };
}

// The events the current act is on. Linked events carry their lineup
// (get_shared_gig's bands); your own events' act names come from show_bands.
// A venue account with several venues (job 509): the events at the picked
// venue instead.
export function useActGigs(gigs) {
  const { multi, current } = useActs();
  const { currentVenue } = useVenues();
  const [ownNames, setOwnNames] = useState({}); // show id -> [names]
  const ownedIds = useMemo(() => (gigs || []).filter((g) => g.is_owned !== false && g.id && !Array.isArray(g.bands)).map((g) => g.id), [gigs]);
  const idsKey = ownedIds.join(",");
  useEffect(() => {
    if (!multi || !ownedIds.length) return undefined;
    let off = false;
    supabase.from("show_bands").select("show_id, band_name").in("show_id", ownedIds).then(({ data, error }) => {
      if (error) { console.error(error); return; }
      if (off) return;
      const map = {};
      (data || []).forEach((r) => { (map[r.show_id] = map[r.show_id] || []).push(r.band_name); });
      setOwnNames(map);
    });
    return () => { off = true; };
  }, [multi, idsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    if (currentVenue) return filterVenueGigs(gigs, currentVenue);
    if (!multi || !current) return gigs;
    const want = norm(current);
    return (gigs || []).filter((g) => {
      const names = Array.isArray(g.bands) ? g.bands.map((b) => b.band_name) : ownNames[g.id] || [];
      const named = names.filter((n) => norm(n));
      return !named.length || named.some((n) => norm(n) === want);
    });
  }, [gigs, multi, current, ownNames, currentVenue]);
}

// The acts on an event (its lineup), and whether a row tied to an act (a
// party member, a merch item; null = every act) belongs there. An event with
// no lineup yet takes everything.
export const actsOnGig = (gig) => (gig?.bands || []).map((b) => b.band_name).filter((n) => norm(n));
export function forActs(actName, names) {
  if (!actName || !names || !names.length) return true;
  return names.some((n) => norm(n) === norm(actName));
}
