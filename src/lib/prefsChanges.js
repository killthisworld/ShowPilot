// Only the profile settings changed on this screen, compared with the copy it
// opened with (cross-device audit, 2026-12-06). Settings and My Pilot used to
// save the whole profile row back, so a screen left open on one device put
// its old copy of everything (input lists, stage layouts, event types,
// synced lists) over what the other device had saved since.
const SKIP = new Set(["id", "user_id", "created_at", "updated_at"]);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function prefsChanges(before, after) {
  const out = {};
  Object.keys(after || {}).forEach((k) => {
    if (SKIP.has(k)) return;
    if (!same((before || {})[k], after[k])) out[k] = after[k];
  });
  if ("username" in out && !out.username) out.username = null;
  return out;
}
