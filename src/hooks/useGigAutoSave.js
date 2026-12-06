import { useCallback, useEffect, useRef, useState } from "react";

// Every edit saves by itself, and the page catches up with the other device
// (cross-device audit, 2026-12-06). People swap between phone and desktop all
// the time: an edit that waited for SAVE stayed on the device it was typed
// on, and a page left open showed what the event looked like when it opened.
//
// - An edit saves about a second after the last keystroke, and right away
//   when the page is hidden (switching apps or tabs, locking the phone).
// - After each save the page reloads the event, so the next save compares
//   against what is really there now (job 569's fingerprints stay current
//   and never put this device's older copy back over the other's).
// - Coming back to the page (or every minute while it's open and nothing is
//   unsaved), it reloads, so what the other device saved shows here.
//
// value: what the page edits (the event). setValue: its setter.
// fetchFresh(): the latest copy from the server, shaped like value (or null).
// save(before, now): saves what changed between the two (returns a promise;
//   it should throw when the save fails).
// dirtyOf(before, now): true when there is something to save.
// enabled: false while loading, or when this person can't edit.
export default function useGigAutoSave({ value, setValue, fetchFresh, save, dirtyOf, enabled = true, delay = 1000, poll = 60000 }) {
  const [status, setStatus] = useState("idle"); // idle | dirty | saving | saved | error
  const base = useRef(null); // what the server had, as this page last saw it
  const latest = useRef(value);
  latest.current = value;
  const timer = useRef(null);
  const busy = useRef(null); // the save running now
  const again = useRef(false);
  const fns = useRef({});
  fns.current = { fetchFresh, save, dirtyOf, setValue, enabled };

  // The first copy the page loaded is the starting point.
  if (value && !base.current) base.current = value;

  const isDirty = () => !!(base.current && latest.current && latest.current !== base.current
    && fns.current.dirtyOf(base.current, latest.current));

  const refresh = useCallback(async () => {
    if (busy.current || isDirty()) return;
    let fresh = null;
    try { fresh = await fns.current.fetchFresh(); } catch { return; }
    // Something was typed while it loaded: keep it, it saves next.
    if (!fresh || busy.current || isDirty()) return;
    base.current = fresh;
    latest.current = fresh;
    fns.current.setValue(fresh);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (busy.current) { again.current = true; return busy.current; }
    if (!fns.current.enabled || !isDirty()) return undefined;
    const before = base.current;
    const sent = latest.current;
    setStatus("saving");
    const run = (async () => {
      try {
        // Put only what changed here onto the latest copy, field by field
        // (inside the audio / lighting blocks too), so nothing the other
        // device saved meanwhile is put back to this page's older copy.
        let from = before;
        let to = sent;
        try {
          const fresh = await fns.current.fetchFresh();
          if (fresh) { from = fresh; to = rebase(fresh, before, sent); }
        } catch { /* offline: the save below fails and tries again */ }
        await fns.current.save(from, to);
      } catch (e) {
        console.error(e);
        setStatus("error");
        return false;
      }
      base.current = sent;
      // Read it back: fresh fingerprints, and anything the other device saved.
      try {
        const fresh = await fns.current.fetchFresh();
        if (fresh && latest.current === sent) { base.current = fresh; latest.current = fresh; fns.current.setValue(fresh); }
      } catch { /* the save went through; the next one reads again */ }
      setStatus("saved");
      return true;
    })();
    busy.current = run;
    const ok = await run;
    busy.current = null;
    if (again.current || (ok && isDirty())) { again.current = false; if (ok) return flush(); }
    return ok;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // An edit: save shortly after the last one.
  useEffect(() => {
    if (!enabled || !base.current) return undefined;
    if (!isDirty()) return undefined;
    setStatus((s) => (s === "saving" ? s : "dirty"));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { flush(); }, delay);
    return undefined;
  }, [value, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Saved ✓" for a moment, then back to quiet.
  useEffect(() => {
    if (status !== "saved") return undefined;
    const t = setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 2000);
    return () => clearTimeout(t);
  }, [status]);

  // Leaving or hiding the page saves now; coming back catches up.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") flush();
      else refresh();
    };
    const onHide = () => { flush(); };
    const onFocus = () => refresh();
    const onOnline = () => { if (isDirty()) flush(); else refresh(); };
    const onUnload = (e) => {
      if (!isDirty() && !busy.current) return undefined;
      flush();
      e.preventDefault();
      e.returnValue = "";
      return "";
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onUnload);
    // The app's new-version reload waits while something here is unsaved.
    const unsaved = () => isDirty() || !!busy.current;
    window.__spUnsaved = window.__spUnsaved || new Set();
    window.__spUnsaved.add(unsaved);
    const t = poll ? setInterval(() => { if (document.visibilityState === "visible") refresh(); }, poll) : null;
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onUnload);
      window.__spUnsaved?.delete(unsaved);
      if (t) clearInterval(t);
    };
  }, [flush, refresh, poll]);

  // Leaving the page inside the app (another screen) saves too.
  useEffect(() => () => { flush(); }, [flush]);

  // A failed save tries again after a while (bad signal at the venue).
  useEffect(() => {
    if (status !== "error") return undefined;
    const t = setTimeout(() => { if (isDirty()) flush(); }, 8000);
    return () => clearTimeout(t);
  }, [status, flush]); // eslint-disable-line react-hooks/exhaustive-deps

  // A save that happened elsewhere on this page (a photo, a pin): its result
  // is the new starting point, so it isn't saved a second time.
  const markSynced = useCallback((v) => { base.current = v; }, []);

  return { status, flush, refresh, markSynced, saving: status === "saving", saved: status === "saved", dirty: status === "dirty" || status === "error" };
}

// Three-way: the latest copy, plus the changes made here between before and
// now. Objects merge key by key; acts (arrays with ids) merge act by act;
// any other value is taken whole. Fingerprints (_base, _loaded) stay the
// latest copy's.
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const SKIP = new Set(["_base", "_loaded", "_bands_loaded"]);
const eq = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const byId = (arr) => Array.isArray(arr) && arr.length > 0 && arr.every((x) => isObj(x) && x.id);
export function rebase(fresh, before, now) {
  if (eq(before, now)) return fresh;
  if (isObj(fresh) && isObj(before) && isObj(now)) {
    const out = { ...fresh };
    const keys = new Set([...Object.keys(before), ...Object.keys(now)]);
    keys.forEach((k) => {
      if (SKIP.has(k) || eq(before[k], now[k])) return;
      if (!(k in now)) { delete out[k]; return; }
      out[k] = rebase(fresh[k], before[k], now[k]);
    });
    return out;
  }
  // A lineup: each act merges on its own; acts added or removed here are too.
  if (Array.isArray(fresh) && Array.isArray(now) && Array.isArray(before) && (byId(fresh) || byId(before))) {
    const was = new Map(before.filter((x) => x?.id).map((x) => [x.id, x]));
    const mine = new Map(now.filter((x) => x?.id).map((x) => [x.id, x]));
    const out = [];
    fresh.forEach((f) => {
      if (f?.id && was.has(f.id) && !mine.has(f.id)) return; // removed here
      out.push(f?.id && mine.has(f.id) ? rebase(f, was.get(f.id) || f, mine.get(f.id)) : f);
    });
    now.forEach((n) => { if (!n?.id || !was.has(n.id)) { if (!n?.id || !out.some((o) => o?.id === n.id)) out.push(n); } });
    // Keep this page's order when it changed it.
    const order = now.map((n) => n?.id).filter(Boolean);
    if (!eq(before.map((b) => b?.id), now.map((n) => n?.id))) {
      out.sort((a, b) => {
        const ia = order.indexOf(a?.id); const ib = order.indexOf(b?.id);
        return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib);
      });
    }
    return out;
  }
  return now;
}

// Section helpers for the event (get_shared_gig's shape).
const VENUE_FIELDS = ["venue", "city", "state", "wifi_network", "wifi_password", "console", "power_notes", "venue_checklist", "venue_documents", "venue_info"];
// Fingerprints aren't edits.
const plain = (k, v) => (k === "_base" || k === "_loaded" || k === "_bands_loaded" ? undefined : v);
const same = (a, b) => JSON.stringify(a ?? null, plain) === JSON.stringify(b ?? null, plain);
export const gigChanged = {
  venue: (a, b) => VENUE_FIELDS.some((k) => !same(a?.[k], b?.[k])),
  manager: (a, b) => !same(a?.manager_info, b?.manager_info),
  bands: (a, b) => !same(a?.bands, b?.bands),
  engineer: (a, b) => !same(a?.engineer_info, b?.engineer_info),
};
export const venueUpdates = (gig) => ({
  venue: gig.venue, city: gig.city, state: gig.state,
  wifi_network: gig.wifi_network, wifi_password: gig.wifi_password,
  console: gig.console, power_notes: gig.power_notes, venue_checklist: gig.venue_checklist,
  venue_documents: gig.venue_documents, venue_info: gig.venue_info || {},
  ...(gig._base ? { _base: gig._base } : {}),
});
