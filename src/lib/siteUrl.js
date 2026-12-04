// Show Pilot's one public address (job 523). Every link people copy, send or
// share points here, never at a vercel.app address, whichever address the
// app happens to be open on. Testing on this computer (localhost) keeps its
// own address so links open the test copy.
// Sign-in redirects are NOT built from this: they must come back to the
// address the sign-in started on (AuthContext, Register).
export const SITE = "https://showpilot.space";

export function siteOrigin() {
  if (typeof window === "undefined") return SITE;
  const h = window.location.hostname;
  if (h === "localhost" || h === "127.0.0.1" || h.endsWith(".local")) return window.location.origin;
  return SITE;
}
