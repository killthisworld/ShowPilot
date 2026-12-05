// Short links for everything Show Pilot hands out (Jay, 2026-12-04).
// shortenUrl("/pilot/<long token>") -> "https://showpilot.space/l/7KQ2M4P".
// If the short link can't be made (offline, not signed in), the long link is
// returned, so sharing never breaks. shortFor() is the same for places that
// need the answer at once: it returns the short link if it is already known
// (and starts making it), otherwise the long one; useShortLinks() re-renders
// when more become known.
import { useEffect, useState } from "react";
import { supabase } from "@/api/supabaseClient";
import { siteOrigin } from "@/lib/siteUrl";

const known = new Map(); // path -> code
const asking = new Map(); // path -> promise
const listeners = new Set();
const longUrl = (path) => `${siteOrigin()}${path}`;
const shortUrlOf = (code) => `${siteOrigin()}/l/${code}`;

export function shortenUrl(path) {
  if (known.has(path)) return Promise.resolve(shortUrlOf(known.get(path)));
  if (!asking.has(path)) {
    asking.set(path, supabase.rpc("make_short_link", { p_path: path }).then(({ data, error }) => {
      asking.delete(path);
      if (error || !data) { if (error) console.error(error); return null; }
      known.set(path, data);
      listeners.forEach((fn) => fn());
      return data;
    }, () => { asking.delete(path); return null; }));
  }
  return asking.get(path).then((code) => (code ? shortUrlOf(code) : longUrl(path)));
}

export function shortFor(path) {
  if (known.has(path)) return shortUrlOf(known.get(path));
  shortenUrl(path);
  return longUrl(path);
}

export function useShortLinks() {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);
}

// Copy text that may still be on its way. Safari only lets a copy happen
// straight after a tap, so the clipboard is handed the promise right away.
export async function copyLater(textPromise) {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": Promise.resolve(textPromise).then((t) => new Blob([t], { type: "text/plain" })) })]);
      return true;
    }
    await navigator.clipboard.writeText(await textPromise);
    return true;
  } catch {
    try { await navigator.clipboard.writeText(await textPromise); return true; } catch { return false; }
  }
}
