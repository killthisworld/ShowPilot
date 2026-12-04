// A made-up night so someone can see every page of "How it went" before they
// have real numbers (job 496). Nothing here is saved or read from the database.
import { localISO, addDaysISO } from "@/lib/needsMe";
import { artistNumbers, nightNumbers } from "@/lib/keepsakeMath";

const lineupFig = (door, online, costs, guarantee, people, late) => ({
  money_in: { door, online, other: 0 }, door_costs: costs, payouts: [], people, ...(late != null ? { late_min: late } : {}),
  acts: [{ key: "headliner", name: "The Late Fees", deal_type: "flat", guarantee }],
});

export function makeSample(artistSide) {
  const date = addDaysISO(-3);
  const gig = {
    id: "sample", date, venue: "Sample Room", event_name: "Sample night", band_name: "The Late Fees", event_type: "Concert",
    venue_info: { capacity: "250", schedule: [{ time: "7:00 PM", label: "Doors open" }, { time: "10:45 PM", label: "Show end" }] },
    manager_info: { set_times: { Mara: "8:00 PM", "The Late Fees": "8:40 PM", Headliner: "9:30 PM" } },
    bands: [{ band_name: "Mara", set_length_minutes: 30 }, { band_name: "The Late Fees", set_length_minutes: 40 }, { band_name: "Headliner", set_length_minutes: 60 }],
    tasks: [
      { title: "Load in the backline", status: "done", due_date: date, completed_at: `${date}T15:00:00Z` },
      { title: "Print the guest list", status: "done", due_date: date, completed_at: `${date}T16:00:00Z` },
      { title: "Settle the bar tab", status: "open", due_date: date },
    ],
  };
  const upcoming = [{ id: "sample-next", date: addDaysISO(6), event_name: "Sample booked night", venue: "Sample Room", venue_info: {} }];
  const goals = [{ id: "sample-goal", idea_key: "fuller_room", title: "Fill the room more", metric: "fill", target: 75, comparator: "gte", source_show: "sample-old", source_date: addDaysISO(-10), status: "open", created_at: "2026-01-01" }];
  const prior = [[3300, 120, 650, 1500, 175], [3550, 150, 650, 1500, 184], [3700, 100, 650, 1600, 190], [3600, 130, 650, 1600, 186], [3450, 140, 650, 1500, 181]];
  if (artistSide) {
    const mk = (door, online, _c, _g, people, owed, units, rev) => artistNumbers({ gross_door: door + online, people }, owed, 250, "", units ? { units, revenue: rev, best: { name: "Tour tee", units: Math.ceil(units / 2) } } : null);
    const now = mk(3200, 980, 0, 0, 212, 1250, 18, 540);
    const pri = [[2800, 700, 0, 0, 170, 1050, 12, 360], [3000, 650, 0, 0, 182, 1100, 14, 420], [3100, 600, 0, 0, 188, 1150, 13, 390]].map((r) => mk(...r));
    return { gig, goals, load: { artist: true, now, prior: pri, upcoming } };
  }
  return {
    gig, goals,
    load: {
      thisFig: lineupFig(3200, 980, 650, 1600, 212, 15),
      pool: prior.map(([d, o, c, g, p], i) => ({ row: { id: `s${i}`, date: addDaysISO(-14 * (i + 2)) }, fig: lineupFig(d, o, c, g, p, 0) })),
      upcoming,
      open: [addDaysISO(11), addDaysISO(18)],
    },
  };
}
export const sampleDateLabel = () => localISO();

// Made-up nights across the last two years, for the Month and Year views.
// Same shape the real loader makes: [{ date, n }] where n is a night's numbers.
export function makePeriodSample(artistSide) {
  const out = [];
  const today = new Date();
  for (let m = 0; m < 26; m += 1) {
    const base = new Date(today.getFullYear(), today.getMonth() - m, 1);
    [6, 13, 20, 27].slice(0, m % 3 === 0 ? 3 : 4).forEach((day, i) => {
      const d = new Date(base.getFullYear(), base.getMonth(), day);
      if (d > today) return;
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const people = Math.round(150 + (25 - m) * 2.2 + ((m * 7 + i * 13) % 40));
      const gross = people * 17;
      if (artistSide) {
        out.push({ date, n: artistNumbers({ gross_door: gross, people }, Math.round(people * 5.6), 250, "", i % 2 ? { units: 8 + (m % 9), revenue: (8 + (m % 9)) * 30, best: { name: "Tour tee", units: 4 } } : null) });
      } else {
        out.push({ date, n: nightNumbers(lineupFig(gross - 900, 900, 650, 1500, people, 0), 250) });
      }
    });
  }
  return out;
}
