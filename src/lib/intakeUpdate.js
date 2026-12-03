// Updating an intake that was already sent (job 472): the link hands back
// the act's last answers (`act`), which fill the form again.

const str = (v) => (v === null || v === undefined ? "" : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);

export function actToForm(act) {
  if (!act || typeof act !== "object") return {};
  const out = {
    band_name: str(act.band_name),
    genre_tags: arr(act.genre_tags),
    band_members: arr(act.band_members),
    set_length_minutes: str(act.set_length_minutes),
    general_notes: str(act.general_notes),
    stage_plot_url: str(act.stage_plot_url),
    stage_plot_files: arr(act.stage_plot_files),
    submitter_name: str(act.submitter_name),
    submitter_phone: str(act.submitter_phone),
    submitter_email: str(act.submitter_email),
    requested_order: str(act.requested_order),
    backline_use: arr(act.backline_use),
    stage_gear: arr(act.stage_gear), // job 505
  };
  if (typeof act.brings_lighting === "boolean") out.brings_lighting = act.brings_lighting; // job 511
  if (act.role) out.role = act.role;
  if (act.lighting_cues) out.lighting_cues = act.lighting_cues;
  return out;
}

export function sentWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Updating (job 472): a part with answers counts as done, on any phone.
export const SEEN_ALL = new Proxy({}, { get: () => true });
