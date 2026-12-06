// The show day (job 570): a night doesn't end at midnight. Until 6am the
// phone counts it as still the day before, so tonight's event stays tonight's
// (upcoming lists, "today" cards, NEW on the console) while the show runs
// past midnight, and only becomes past / done after that.
export const SHOW_DAY_ENDS_HOUR = 6;

export function showDayISO(now = new Date()) {
  const d = new Date(now.getTime() - SHOW_DAY_ENDS_HOUR * 3600 * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Still on or still coming (an event with no date counts as coming).
export const isLiveOrUpcoming = (date, now = new Date()) => !date || date >= showDayISO(now);
