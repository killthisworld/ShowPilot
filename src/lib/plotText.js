// Create stage without AI (job 482): turn the words on an act's own stage
// plot (a PDF made in an app or a spreadsheet, so "Drums", "Bass Amp",
// "Kish - Vox" are real text with positions) into performers for the
// interactive stage. Tuned on real plots (Lazy Man Dub, Google Sheets).
//   lines: [{ str, x, y, w }] with x / y the label's center and w its width,
//   all 0-1 of the drawing (y from the top = back of the stage).
// Returns [{ name, position, instruments, vocals, x, y }] (the shape
// PlotToStage's toMembers takes). Photos and scans have no text: they get [].
import { positionOfInstrument, positionLabel, STAGE_POSITIONS } from "@/lib/stagePositions";

// Not where someone stands: monitors, power, notes on the plot.
const IGNORE = /monitor|wedge|\bmon\b|\bmon\s?\d|side ?fill|\bsub\b|\bdi\b|\bd\.i\.|power|\bac\b|outlet|xlr|input list|stage plot|audience|front of stage|upstage|downstage|stage left|stage right|\bfoh\b|\bpa\b|contact|scale|^\d+$/i;
const SINGS = /vox|vocal|voice|sing|\bbv\b|bgv|\bmc\b/i;
// An amp or cab sits behind its player: it shows where they are, it isn't one.
const GEAR = /\bamps?\b|\bcabs?\b|cabinet|\bhead\b|\brig\b|pedal|riser/i;
// "Horns" or "Strings" over a big box: an area, unless no one in it is named.
const AREA = /^(horns?|horn section|strings|brass|percussion|band)$/i;
const RADIUS = { drums: 0.22, percussion: 0.14 }; // a kit is labelled piece by piece
// Words that say what someone plays, not who they are.
const PLAY_WORDS = /\b(lead|backing|main|bgv|bv|vox|vocals?|voice|amp|amps|cab|cabinet|head|rig|riser|electric|acoustic|ac|elec|gtr|guitar|bass|keys?|keyboards?|piano|synth|organ|drums?|kit|perc(ussion)?|horns?|sax|saxophone|tenor|alto|bari(tone)?|trumpet|trombone|tpt|tbn|violin|viola|cello|fiddle|dj|tracks?|mic|iem|stand|\d+)\b/gi;
const HORN_OR_STRING = new Set(["horns", "strings", "percussion"]);

const anyPosition = (s) => STAGE_POSITIONS.some((p) => p.re && p.re.test(s));
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

// A person's name in a label like "Kish - Vox / Gtr", "Guitar (Sam)" or
// "Guest Vox" (-> "Guest").
function nameFrom(text) {
  const parts = String(text).split(/[-–—:/|,()+&]+/).map((s) => s.trim()).filter(Boolean);
  const n = parts.find((s) => /[a-z]/i.test(s) && !anyPosition(s) && !IGNORE.test(s) && !/\biem\b/i.test(s) && s.length <= 24 && !/\d{2,}/.test(s));
  if (n) return n;
  const rest = clean(String(text).replace(PLAY_WORDS, " ").replace(/[^a-z' ]/gi, " "));
  return /[a-z]{2,}/i.test(rest) && rest.length <= 20 ? rest : "";
}

// What a label calls the instrument: "Guitar amp 2" -> "Guitar 2", "Tenor Sax".
function roleFrom(text) {
  return clean(String(text).replace(/\b(amps?|cabs?|cabinet|head|rig|riser|vox|vocals?|iem|mic)\b/gi, " ").replace(/[()]/g, " "));
}

// Text pieces on the same line, side by side, read as one label.
export function joinLines(items) {
  const sorted = [...items].filter((i) => String(i.str || "").trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  const out = [];
  for (const it of sorted) {
    const last = out[out.length - 1];
    const lastRight = last ? last.left + last.w : 0;
    if (last && Math.abs(last.y - it.y) < 0.008 && it.x - it.w / 2 - lastRight < 0.012 && it.x - it.w / 2 >= last.left - 0.01) {
      const right = Math.max(lastRight, it.x + it.w / 2);
      last.str = `${last.str} ${it.str}`.replace(/\s+/g, " ").trim();
      last.w = right - last.left;
      last.x = last.left + last.w / 2;
    } else {
      out.push({ str: String(it.str).trim(), x: it.x, y: it.y, w: it.w, left: it.x - it.w / 2 });
    }
  }
  return out.map(({ str, x, y, w }) => ({ str, x, y, w }));
}

// An input list or gear table beside the drawing: a column of 6+ labels
// lined up on the same left edge. Returns { x0, x1, y0, y1 } (0-1) or null.
export function findTable(lines) {
  const cols = [];
  for (const l of lines) {
    const left = l.x - l.w / 2;
    const c = cols.find((k) => Math.abs(k.left - left) < 0.006);
    if (c) c.items.push(l); else cols.push({ left, items: [l] });
  }
  const tall = cols.filter((c) => {
    if (c.items.length < 6) return false;
    const ys = c.items.map((i) => i.y).sort((a, b) => a - b);
    return ys[ys.length - 1] - ys[0] > 0.25;
  });
  if (!tall.length) return null;
  // The table is the tall columns near each other; one side of the page.
  const right = tall.filter((c) => c.left > 0.5);
  const left = tall.filter((c) => c.left <= 0.5);
  const side = right.length >= left.length ? right : left;
  const all = side.flatMap((c) => c.items);
  const x0 = Math.min(...all.map((i) => i.x - i.w / 2));
  const x1 = Math.max(...all.map((i) => i.x + i.w / 2));
  return { x0, x1, y0: Math.min(...all.map((i) => i.y)), y1: Math.max(...all.map((i) => i.y)), side: side === right ? "right" : "left" };
}

export function labelsToPerformers(lines) {
  const people = [];
  const vocalLabels = [];
  const areas = [];
  const rank = (l) => (AREA.test(clean(l.str)) ? 2 : GEAR.test(l.str) ? 1 : 0); // players, then gear, then areas
  const ordered = [...lines].sort((a, b) => rank(a) - rank(b));
  for (const l of ordered) {
    const t = clean(l.str);
    if (t.length < 2 || t.length > 60 || IGNORE.test(t)) continue;
    const pos = positionOfInstrument(t);
    if (pos === "other") continue;
    if (pos === "vocals") { vocalLabels.push({ ...l, t }); continue; }
    if (AREA.test(t)) { areas.push({ ...l, t, pos }); continue; }
    const gear = GEAR.test(t);
    if (gear) {
      const owner = people
        .filter((p) => p.position === pos)
        .map((p) => ({ p, d: Math.hypot(p.x - l.x, p.y - l.y) }))
        .sort((a, b) => a.d - b.d)[0];
      if (owner && owner.d < (pos === "drums" ? 0.3 : 0.25)) continue;
    }
    const r = RADIUS[pos] || 0.06;
    const same = people.find((p) => p.position === pos && Math.hypot(p.x - l.x, p.y - l.y) < r);
    const name = nameFrom(t);
    if (same) {
      if (!same.name && name) same.name = name;
      if (SINGS.test(t)) same.vocals = true;
      continue;
    }
    const role = roleFrom(t);
    const instruments = HORN_OR_STRING.has(pos) && role ? [role.replace(/\b\w/g, (c) => c.toUpperCase())]
      : pos === "guitar" && /acoustic|\bac\.? ?g/i.test(t) ? ["Acoustic Guitar"] : [];
    // A player found from their amp stands in front of it.
    people.push({ name, role, position: pos, instruments, vocals: SINGS.test(t), x: l.x, y: gear && !/riser/i.test(t) ? Math.min(1, l.y + 0.08) : l.y, fromGear: gear && !/riser/i.test(t) });
  }
  // A vocal label next to a player is them singing (a player found only
  // from their amp walks up to the mic in front of it); else a singer.
  for (const v of vocalLabels.sort((a, b) => b.y - a.y)) {
    const name = nameFrom(v.t);
    const near = people
      .filter((p) => p.position !== "vocals" && !p.vocals)
      .map((p) => ({ p, d: Math.hypot(p.x - v.x, p.y - v.y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 0.1) {
      near.p.vocals = true;
      if (!near.p.name && name) near.p.name = name;
      continue;
    }
    const behind = people
      .filter((p) => p.fromGear && !p.vocals && p.position !== "vocals" && Math.abs(p.x - v.x) < 0.07 && v.y > p.y - 0.04 && v.y - p.y < 0.2)
      .sort((a, b) => Math.abs(a.x - v.x) - Math.abs(b.x - v.x))[0];
    if (behind) {
      behind.vocals = true; behind.x = v.x; behind.y = v.y; behind.fromGear = false;
      if (!behind.name && name) behind.name = name;
      continue;
    }
    const other = people.find((p) => p.position === "vocals" && Math.hypot(p.x - v.x, p.y - v.y) < 0.04);
    if (other) { if (!other.name && name) other.name = name; continue; }
    people.push({ name, role: "", position: "vocals", instruments: [], vocals: true, x: v.x, y: v.y });
  }
  // "Horns" over a box: only when no horn player was found near it.
  for (const a of areas) {
    if (people.some((p) => p.position === a.pos && Math.hypot(p.x - a.x, p.y - a.y) < 0.3)) continue;
    people.push({ name: "", role: "", position: a.pos, instruments: [], vocals: false, x: a.x, y: a.y });
  }
  // Names: theirs, else what they play ("Guitar 2", "Tenor Sax"), else the position.
  return people.slice(0, 14).map(({ fromGear, role, ...p }) => {
    // "Guitar 2", "Tenor Sax": worth keeping; "Drum" from "Drum Riser" isn't.
    const useful = role && role.length <= 20 && /[a-z]/i.test(role) && (/\d/.test(role) || HORN_OR_STRING.has(p.position));
    const r = useful ? role.replace(/\b\w/g, (c) => c.toUpperCase()) : "";
    return { ...p, name: p.name || r || positionLabel(p.position) };
  });
}

// Page labels (0-1 of the page) -> labels for the stage drawing: the input
// list / gear table left out, the rest measured against `box` (the drawing's
// edges on the page, 0-1).
export function stageLines(pageLines, table, box) {
  const inTable = (l) => table && (
    (table.side === "right" && l.x - l.w / 2 >= table.x0 - 0.005) ||
    (table.side === "left" && l.x + l.w / 2 <= table.x1 + 0.005));
  return pageLines.filter((l) => !inTable(l)).map((l) => ({
    str: l.str,
    x: (l.x - box.x0) / (box.x1 - box.x0),
    y: (l.y - box.y0) / (box.y1 - box.y0),
    w: l.w / (box.x1 - box.x0),
  })).filter((l) => l.x >= -0.02 && l.x <= 1.02 && l.y >= -0.02 && l.y <= 1.02);
}
