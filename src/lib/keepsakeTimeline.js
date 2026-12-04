// The night as a vertical line (job 496), and percent against your usual.
// No imports on purpose: plain functions the keepsake page and its checks share.

// "7:00 PM", "7pm", "19:00", "7:30" to minutes after midnight, or null.
export function parseClock(t) {
  const m = String(t ?? "").trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  if (h > 24 || min > 59) return null;
  if (m[3] === "p" && h < 12) h += 12;
  if (m[3] === "a" && h === 12) h = 0;
  return h * 60 + min;
}
// After-midnight times (before 6 am) sort last.
const sortKey = (v) => (v < 360 ? v + 1440 : v);

export function clockText(min) {
  const m = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60), mm = m % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(mm).padStart(2, "0")}`;
}

const has = (v) => String(v ?? "").trim() !== "";

// Stops in time order, with a break between two sets when there is a gap.
// A stop is { time, label, kind: "stop" }; a break is { time, label: "Break", minutes, kind: "break", long }.
// Sets without a time are left out; a night with no times at all returns [].
export function timelineOf(gig, longBreak = 20) {
  const vi = gig?.venue_info || {}, mi = gig?.manager_info || {};
  const rows = [];
  (vi.schedule || []).forEach((r) => {
    const v = parseClock(r.time);
    if (v != null && has(r.label)) rows.push({ v, label: String(r.label).trim(), set: false });
  });
  (gig?.bands || []).forEach((b) => {
    const v = parseClock((mi.set_times || {})[b.band_name]);
    if (v != null && has(b.band_name)) rows.push({ v, label: String(b.band_name).trim(), set: true, len: parseInt(b.set_length_minutes, 10) || null });
  });
  rows.sort((a, b) => sortKey(a.v) - sortKey(b.v));
  const out = [];
  rows.forEach((r, i) => {
    out.push({ time: clockText(r.v), label: r.label, kind: "stop" });
    const nx = rows[i + 1];
    if (r.set && r.len && nx && nx.set) {
      const gap = sortKey(nx.v) - (sortKey(r.v) + r.len);
      if (gap > 0) out.push({ time: clockText(r.v + r.len), label: "Break", minutes: gap, kind: "break", long: gap >= longBreak });
    }
  });
  return out;
}

// Against your usual, as a percentage: { up, text } like "▲ 15%". null with nothing to compare.
export function pctOver(now, usual) {
  if (now == null || usual == null || !(usual > 0)) return null;
  const p = Math.round((Math.abs(now - usual) / usual) * 100);
  if (p === 0) return { up: null, text: "same as usual", pct: 0 };
  return { up: now > usual, text: `${now > usual ? "▲" : "▼"} ${p}%`, pct: now > usual ? p : -p };
}
