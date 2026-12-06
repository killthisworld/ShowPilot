// Look shared by the routing / scene-select home that the audio and
import { eventTitle } from "@/lib/eventTitle";
import { isLiveOrUpcoming } from "@/lib/showDay";
// lighting profiles use (Home.jsx): console-style status banks, a scene
// list, and cue pads.
export const SCENE_FONT = "'Barlow Condensed', 'Inter', sans-serif";
export const SCENE_MONO = "'IBM Plex Mono', ui-monospace, monospace";

export const SCENE_COLORS = {
  not_started: "#9A9A9A",
  in_progress: "#60A5FA",
  complete: "#8CFF3D",
  starred: "#FF6A00",
  linked: "#F472B6",
};

// Same order and wording as the old status tabs, just styled like console
// banks. `id` matches the activeTab values Home.jsx already uses.
export const SCENE_BANKS = [
  { id: "not_started", label: "NEW", color: SCENE_COLORS.not_started },
  { id: "in_progress", label: "FREQ", color: SCENE_COLORS.in_progress },
  { id: "complete", label: "WORKED", color: SCENE_COLORS.complete },
  { id: "starred", label: "STAR", color: SCENE_COLORS.starred },
  { id: "linked", label: "LINK", color: SCENE_COLORS.linked },
];

// NEW / FREQ / WORKED (job 161): an event that hasn't been checked as done is
// NEW, whatever its status says. Once done it's FREQ (marked Frequent) or
// WORKED. (Past events get done automatically each night, job 131.)
export function sceneStatus(show) {
  if (!show.done) return "not_started";
  // Tonight's (and any coming) event stays NEW even once it's checked done,
  // so it never drops off the list you're looking at mid-show (job 570).
  if (isLiveOrUpcoming(show.date)) return "not_started";
  return show.status === "in_progress" ? "in_progress" : "complete";
}

export function sceneAccent(show) {
  if (show.is_owned === false) return SCENE_COLORS.linked;
  if (show.starred) return SCENE_COLORS.starred;
  return SCENE_COLORS[sceneStatus(show)] || SCENE_COLORS.not_started;
}

export function sceneBankOf(show) {
  if (show.is_owned === false) return "linked";
  if (show.starred) return "starred";
  return sceneStatus(show);
}

export function scenePlace(show) {
  const city = [show.city, show.state].filter(Boolean).join(", ") || show.location || "";
  return [show.venue, city].filter(Boolean).join(", ");
}

export function sceneDate(show) {
  if (!show.date) return "";
  return new Date(show.date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase();
}

export function sceneTitle(show) {
  return eventTitle(show);
}
