// Create stage without AI (job 482): turn the words on an act's own stage
// plot (a PDF made in an app, so "Drums", "Bass", "Kish - Vox" are real text
// with positions) into performers for the interactive stage.
//   lines: [{ str, x, y, w }] with x / y the label's center and w its width,
//   all 0-1 of the plot (y from the top = back of the stage).
// Returns [{ name, position, instruments, vocals, x, y }] (the shape
// PlotToStage's toMembers takes). Photos and scans have no text: they get [].
import { positionOfInstrument, positionLabel, STAGE_POSITIONS } from "@/lib/stagePositions";

// Not where someone stands: gear and power on the plot.
const IGNORE = /monitor|wedge|\bmon\b|\bmon\s?\d|side ?fill|\bdi\b|\bd\.i\.|power|\bac\b|outlet|xlr|riser|input list|stage plot|audience|front of stage|upstage|downstage|stage left|stage right|\bfoh\b|\bpa\b|^\d+$/i;
const SINGS = /vox|vocal|voice|sing|\bbv\b|bgv|\bmc\b/i;
const RADIUS = { drums: 0.22, percussion: 0.14 }; // a kit is labelled piece by piece

const anyPosition = (s) => STAGE_POSITIONS.some((p) => p.re && p.re.test(s));

// A person's name in a label like "Kish - Vox / Gtr" or "Guitar (Sam)".
function nameFrom(text) {
  const parts = String(text).split(/[-–—:/|,()+&]+/).map((s) => s.trim()).filter(Boolean);
  const n = parts.find((s) => /[a-z]/i.test(s) && !anyPosition(s) && !IGNORE.test(s) && s.length <= 24 && !/\d{2,}/.test(s));
  return n || "";
}

// Text pieces on the same line, side by side, read as one label.
export function joinLines(items) {
  const sorted = [...items].filter((i) => String(i.str || "").trim()).sort((a, b) => a.y - b.y || a.x - b.x);
  const out = [];
  for (const it of sorted) {
    const last = out[out.length - 1];
    const lastRight = last ? last.left + last.w : 0;
    if (last && Math.abs(last.y - it.y) < 0.012 && it.x - it.w / 2 - lastRight < 0.025 && it.x - it.w / 2 >= last.left - 0.01) {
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

// An amp or cab sits behind its player: it joins them, it isn't a person.
const GEAR = /\bamps?\b|\bcabs?\b|cabinet|\bhead\b|\brig\b|pedal/i;

export function labelsToPerformers(lines) {
  const people = [];
  const vocalLabels = [];
  const ordered = [...lines].sort((a, b) => GEAR.test(a.str) - GEAR.test(b.str)); // people first
  for (const l of ordered) {
    const t = String(l.str || "").trim();
    if (t.length < 2 || t.length > 60 || IGNORE.test(t)) continue;
    const pos = positionOfInstrument(t);
    if (pos === "other") continue;
    if (pos === "vocals") { vocalLabels.push({ ...l, t }); continue; }
    if (GEAR.test(t) && pos !== "drums") {
      const owner = people
        .filter((p) => p.position === pos)
        .map((p) => ({ p, d: Math.hypot(p.x - l.x, p.y - l.y) }))
        .sort((a, b) => a.d - b.d)[0];
      if (owner && owner.d < 0.4) continue;
    }
    const r = RADIUS[pos] || 0.09;
    const same = people.find((p) => p.position === pos && Math.hypot(p.x - l.x, p.y - l.y) < r);
    const name = nameFrom(t);
    if (same) {
      if (!same.name && name) same.name = name;
      if (SINGS.test(t)) same.vocals = true;
      continue;
    }
    const instruments = pos === "guitar" && /acoustic|\bac\.? ?g/i.test(t) ? ["Acoustic Guitar"] : [];
    people.push({ name, position: pos, instruments, vocals: SINGS.test(t), x: l.x, y: l.y });
  }
  // A vocal label next to a player is them singing; on its own, a singer.
  for (const v of vocalLabels) {
    const near = people
      .filter((p) => p.position !== "vocals")
      .map((p) => ({ p, d: Math.hypot(p.x - v.x, p.y - v.y) }))
      .sort((a, b) => a.d - b.d)[0];
    const name = nameFrom(v.t);
    if (near && near.d < 0.1) {
      near.p.vocals = true;
      if (!near.p.name && name) near.p.name = name;
      continue;
    }
    const other = people.find((p) => p.position === "vocals" && Math.hypot(p.x - v.x, p.y - v.y) < 0.09);
    if (other) { if (!other.name && name) other.name = name; continue; }
    people.push({ name, position: "vocals", instruments: [], vocals: true, x: v.x, y: v.y });
  }
  return people.slice(0, 12).map((p) => ({ ...p, name: p.name || positionLabel(p.position) }));
}
