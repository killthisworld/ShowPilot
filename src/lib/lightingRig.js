import { STAGE_POSITIONS } from "@/lib/stagePositions";
import { normalizeStageCues } from "@/lib/cueLooks";
// An LD's lighting rig for a venue's stage (job 377): trusses and single
// fixtures laid out on the same 4:3 stage as the stage plot. Kept on the LD's
// venue template (data.lighting_rig) and shown, look-only, under the members
// on the stage plot their intake links send.
//
// { width_ft, depth_ft, items: [{ id, type, x, y, rot, len, h, color, label }] }
//   x, y   centre on the stage, 0..1 (0,0 = back left, 1,1 = front right)
//   rot    degrees, clockwise
//   len    trusses: straight = length as a share of the stage width;
//          box = width share (depth is len * 0.6); circle = diameter share
//   h      trim height in feet (fixtures on the floor: 0)
//   on     lights hung on a truss: the truss's id - they go where it goes (job 388)
//   tilt   lights: degrees off straight down (floor lights: off straight up),
//          toward the front of the stage at 0 turn; -90..90 (job 387)
// rig.cues: the LD's own cues for the stage (lib/cueLooks newStageCue).

export const TRUSS_TYPES = [
  { type: "truss_straight", label: "Straight" },
  { type: "truss_box", label: "Box" },
  { type: "truss_circle", label: "Circle" },
  // A pipe hung overhead (job 501).
  { type: "truss_pipe", label: "Pipe" },
];

export const FIXTURE_TYPES = [
  { type: "spot", label: "Spot", color: "#FFFFFF" },
  { type: "wash", label: "Wash", color: "#60A5FA" },
  { type: "beam", label: "Beam", color: "#C084FC" },
  { type: "par", label: "Par", color: "#F59E0B" },
  { type: "strobe", label: "Strobe", color: "#FFFFFF" },
  { type: "blinder", label: "Blinder", color: "#FBBF24" },
  { type: "led_bar", label: "LED bar", color: "#22D3EE" },
];
// Fog / haze is gone from the palette (job 398); older stages may still have one.
const OLD_FIXTURES = [{ type: "fog", label: "Fog / haze", color: "#9CA3AF" }];

export const RIG_COLORS = ["#FFFFFF", "#FDE047", "#F59E0B", "#EF4444", "#EC4899", "#C084FC", "#60A5FA", "#22D3EE", "#8CFF3D"];

export const isTruss = (t) => String(t || "").startsWith("truss_");
// People on the stage (job 389): { type: "person", label: name, part, color }.
export const isPerson = (t) => t === "person";
// Risers (job 392): { type: "riser", rw, rd, rh } - width, depth, height in feet.
export const isRiser = (t) => t === "riser";
// An instrument on its own, no one at it (job 394): { type: "instrument", part }.
export const isInstrument = (t) => t === "instrument";
// An LED screen (job 398): { type: "screen", sw, sh } - width and height in
// feet; h is its centre's height; it turns, tilts and rolls all the way round.
export const isScreen = (t) => t === "screen";
// Turns, tilts and rolls all the way round, not just aims.
export const spinsFully = (t) => isTruss(t) || isScreen(t);
export const isLight = (t) => !isTruss(t) && !isPerson(t) && !isRiser(t) && !isInstrument(t) && !isScreen(t);
export const fixtureInfo = (t) => FIXTURE_TYPES.find((f) => f.type === t) || OLD_FIXTURES.find((f) => f.type === t) || null;
export const rigTypeLabel = (t) => (t === "person" ? "Person" : t === "riser" ? "Riser" : t === "instrument" ? "Instrument" : t === "screen" ? "LED screen" : null) || (TRUSS_TYPES.find((x) => x.type === t) || FIXTURE_TYPES.find((x) => x.type === t) || { label: "Item" }).label;

const newId = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const emptyRig = () => ({ width_ft: 32, depth_ft: 24, items: [], cues: [] });

export function normalizeRig(r) {
  if (!r || typeof r !== "object") return emptyRig();
  return {
    width_ft: clamp(Number(r.width_ft) || 32, 8, 200),
    depth_ft: clamp(Number(r.depth_ft) || 24, 6, 150),
    items: (Array.isArray(r.items) ? r.items : []).filter((i) => i && i.type).slice(0, 300).map((i) => ({
      id: i.id || newId(),
      type: String(i.type),
      // A 0 stays 0 (job 405: it was saved as 0.5, the middle). A light hung
      // on a truss may sit a little past the stage's edge, with its truss.
      x: clamp(Number.isFinite(Number(i.x)) && i.x !== null && i.x !== "" ? Number(i.x) : 0.5, i.on ? -0.5 : 0, i.on ? 1.5 : 1),
      y: clamp(Number.isFinite(Number(i.y)) && i.y !== null && i.y !== "" ? Number(i.y) : 0.5, i.on ? -0.5 : 0, i.on ? 1.5 : 1),
      rot: Number(i.rot) || 0,
      len: clamp(Number(i.len) || (i.type === "truss_straight" ? 0.6 : 0.3), 0.04, 3), // job 505: a truss longer than the stage is wide stays that long
      h: clamp(Number(i.h ?? (isTruss(i.type) ? 18 : 0)) || 0, 0, 80),
      color: i.color || fixtureInfo(i.type)?.color || "#FFFFFF",
      label: String(i.label || "").slice(0, 40),
      // Trusses tilt and roll all the way round (job 392); lights tilt to 90.
      tilt: spinsFully(i.type) ? ((((Number(i.tilt) || 0) + 180) % 360 + 360) % 360) - 180 : clamp(Number(i.tilt) || 0, -90, 90),
      ...(spinsFully(i.type) && Number(i.roll) ? { roll: ((((Number(i.roll) || 0) + 180) % 360 + 360) % 360) - 180 } : {}),
      ...(i.off ? { off: true } : {}),
      // Which way a light faces (job 419): set by Flip; unset = hung lights
      // face down, lights on the floor face up.
      ...(typeof i.aimUp === "boolean" && isLight(i.type) ? { aimUp: i.aimUp } : {}),
      ...(i.group ? { group: String(i.group).slice(0, 40) } : {}),
      ...(i.type === "screen" ? { sw: clamp(Number(i.sw) || 16, 1, 120), sh: clamp(Number(i.sh) || 9, 1, 60) } : {}),
      ...(i.type === "riser" ? { rw: clamp(Number(i.rw) || 8, 1, 60), rd: clamp(Number(i.rd) || 8, 1, 60), rh: clamp(Number(i.rh) || 1, 0.25, 10) } : {}),
      ...(i.on ? { on: String(i.on) } : {}),
      // part: a stage plot position key (older ones were saved by label).
      ...(i.type === "person" || i.type === "instrument" ? { part: (STAGE_POSITIONS.find((p) => p.key === i.part || p.label === i.part) || {}).key || "" } : {}),
    })),
    cues: normalizeStageCues(r.cues),
    // Lights on / off as set in the editor (job 422): saved with the stage
    // so its picture matches.
    ...(r.dark ? { dark: true } : {}),
    // The stage's name on an event (job 458): the template it came from.
    ...(typeof r.name === "string" && r.name.trim() ? { name: r.name.trim().slice(0, 80) } : {}),
  };
}

export const rigHasItems = (r) => !!(r && Array.isArray(r.items) && r.items.length);

// Will an act's lighting fit (job 505)? Their truss, screens, risers and floor
// lights against the stage's edges and the venue's own truss, screens and
// risers. `house` = the venue's item ids. -> [{ id, text }], one per problem.
export function actFit(rig, house, who = "Your") {
  const W = rig?.width_ft || 32, D = rig?.depth_ft || 24;
  const isHouse = (i) => house.has(i.id);
  const ft = (v) => Math.round(v);
  // Its outline from above (feet, centered on the stage) and its height span.
  const shape = (i) => {
    let w, d, lo, hi;
    const tilt = Math.abs(Math.cos(((i.tilt || 0) * Math.PI) / 180));
    if (i.type === "truss_circle") { w = d = (i.len || 0.35) * W; lo = (i.h || 0) - 1; hi = (i.h || 0) + 1; }
    else if (i.type === "truss_box") { w = (i.len || 0.5) * W; d = (i.len || 0.5) * 0.8 * D; lo = (i.h || 0) - 1; hi = (i.h || 0) + 1; }
    else if (isTruss(i.type)) { const L = (i.len || 0.6) * W; w = Math.max(1, L * tilt); d = 1; lo = (i.h || 0) - Math.max(0.75, (L * (1 - tilt)) / 2); hi = (i.h || 0) + Math.max(0.75, (L * (1 - tilt)) / 2); }
    else if (i.type === "screen") { w = i.sw || 16; d = 1; lo = (i.h || 0) - (i.sh || 9) / 2; hi = (i.h || 0) + (i.sh || 9) / 2; }
    else if (i.type === "riser") { w = i.rw || 8; d = i.rd || 8; lo = 0; hi = i.rh || 1; }
    else if (isLight(i.type) && !i.on && (i.h || 0) <= 4) { w = d = 1.5; lo = 0; hi = (i.h || 0) + 1.5; }
    else return null;
    const a = ((i.rot || 0) * Math.PI) / 180;
    const bw = Math.abs(w * Math.cos(a)) + Math.abs(d * Math.sin(a)), bd = Math.abs(w * Math.sin(a)) + Math.abs(d * Math.cos(a));
    const cx = (i.x - 0.5) * W, cy = (i.y - 0.5) * D;
    return { i, w, cx, cy, x0: cx - bw / 2, x1: cx + bw / 2, y0: cy - bd / 2, y1: cy + bd / 2, lo, hi };
  };
  const nameOf = (s) => {
    const i = s.i;
    if (i.label) return i.label;
    if (i.type === "truss_circle") return `${ft(s.w)} ft circle truss`;
    if (i.type === "truss_box") return `${ft(s.w)} ft box truss`;
    if (i.type === "truss_pipe") return `${ft(s.w)} ft pipe`;
    if (isTruss(i.type)) return `${ft((i.len || 0.6) * W)} ft truss`;
    if (i.type === "screen") return `${ft(i.sw || 16)} ft screen`;
    if (i.type === "riser") return `${ft(i.rw || 8)}×${ft(i.rd || 8)} riser`;
    return (fixtureInfo(i.type)?.label || "light").toLowerCase();
  };
  const items = (rig?.items || []).map(shape).filter(Boolean);
  const mine = items.filter((s) => !isHouse(s.i)), theirs = items.filter((s) => isHouse(s.i));
  const out = [];
  mine.forEach((s) => {
    const name = nameOf(s);
    const wide = s.x1 - s.x0, deep = s.y1 - s.y0;
    if (wide > W + 0.5) out.push({ id: s.i.id, text: `${who} ${name} is wider than the ${ft(W)} ft stage.` });
    else if (deep > D + 0.5) out.push({ id: s.i.id, text: `${who} ${name} is deeper than the ${ft(D)} ft stage.` });
    else if (s.x0 < -W / 2 - 0.5 || s.x1 > W / 2 + 0.5 || s.y0 < -D / 2 - 0.5 || s.y1 > D / 2 + 0.5) out.push({ id: s.i.id, text: `${who} ${name} hangs off the stage's edge.` });
    const hit = theirs.find((t) => Math.min(s.x1, t.x1) - Math.max(s.x0, t.x0) > 0.3 && Math.min(s.y1, t.y1) - Math.max(s.y0, t.y0) > 0.3 && Math.min(s.hi, t.hi) - Math.max(s.lo, t.lo) > 0);
    if (hit) out.push({ id: s.i.id, text: `${who} ${name} runs into the venue's ${isTruss(hit.i.type) ? "truss" : hit.i.type === "screen" ? "screen" : hit.i.type === "riser" ? "riser" : "lights"}.` });
  });
  return out;
}

// A new item, near the middle (a little lower each time so they don't stack).
export function newRigItem(type, rig) {
  const n = (rig?.items || []).length;
  const truss = isTruss(type);
  return {
    id: newId(),
    type,
    // Trusses across the middle, lights spread left to right along the
    // front-most truss line, so new ones don't land on top of each other.
    x: truss ? 0.5 : [0.2, 0.8, 0.35, 0.65, 0.5, 0.1, 0.9][n % 7],
    y: truss ? clamp(0.22 + (n % 4) * 0.16, 0.1, 0.9) : clamp(0.22 + Math.floor(n / 7) * 0.16, 0.1, 0.9),
    rot: 0,
    len: type === "truss_straight" || type === "truss_pipe" ? 0.7 : type === "truss_box" ? 0.5 : type === "truss_circle" ? 0.35 : 0.1,
    h: truss ? 18 : type === "fog" || type === "person" || type === "riser" || type === "instrument" ? 0 : 18,
    ...(type === "riser" ? { rw: 8, rd: 8, rh: 1 } : {}),
    ...(type === "screen" ? { sw: 16, sh: 9, h: 9, x: 0.5, y: 0.06 } : {}),
    color: fixtureInfo(type)?.color || "#FFFFFF",
    label: "",
    tilt: 0,
  };
}

export const newRigId = newId;

// Lights hung on a truss (job 387): `count` of `type`, spread evenly along a
// straight truss, along the front of a box, around a circle - just under it.
// A truss's own frame, as the 3D stage draws it (turn, then tilt, then roll):
// a point along / under the truss <-> feet from its centre on the stage.
// [x across, y up, z toward the front], feet. (job 398)
const R = (d) => (d * Math.PI) / 180;
const rx = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const ry = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rz = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
export const trussToStage = (t, v) => ry(rx(rz(v, R(t.roll || 0)), R(t.tilt || 0)), -R(t.rot || 0));
export const stageToTruss = (t, v) => rz(rx(ry(v, R(t.rot || 0)), -R(t.tilt || 0)), -R(t.roll || 0));

// Lights hung on a truss (jobs 387, 398): `count` of `type`, spread evenly
// along a straight truss, along the front of a box, around a circle - just
// under it, however the truss is turned, tilted and rolled.
// `type` can also be a sequence (job 499): ["par", "wash", { type: "spot",
// group: "Sharpy" }, ...] hangs exactly that order, stage left to right,
// one light per spot along the truss.
export function lightsOnTruss(truss, type, count, rig) {
  const W = rig?.width_ft || 32, D = rig?.depth_ft || 24;
  const seq = Array.isArray(type) ? type.slice(0, 48).map((t) => (typeof t === "string" ? { type: t } : t)) : null;
  const n = seq ? Math.max(1, seq.length) : clamp(Math.round(count) || 1, 1, 24);
  const L = (truss.len || 0.5) * W; // ft
  const circle = truss.type === "truss_circle";
  // Hang (job 403): each light goes under the truss however it's angled -
  // straight down from it, off its side. When the truss stands up there's no
  // "under" along it, so they hang off its front face instead.
  const flat = (v) => (circle ? [0, v[1], 0] : [0, v[1], v[2]]);
  const unit = (v) => { const m = Math.hypot(...v); return m ? v.map((c) => c / m) : v; };
  let d = flat(stageToTruss(truss, [0, -1, 0]));
  if (Math.hypot(...d) < 0.35) {
    d = flat(stageToTruss(truss, [0, 0, 1]));
    // A circle stood up: off its face, toward the audience.
    if (Math.hypot(...d) < 0.35) d = circle ? [0, trussToStage(truss, [0, 1, 0])[2] >= 0 ? 1 : -1, 0] : [0, 0, 1];
  }
  d = unit(d);
  const local = [];
  for (let k = 0; k < n; k++) {
    let b;
    if (circle) {
      const a = (k / n) * Math.PI * 2;
      b = [Math.cos(a) * L / 2, 0, Math.sin(a) * L / 2];
    } else {
      b = [-L / 2 + (L * (k + 0.5)) / n, 0, truss.type === "truss_box" ? (truss.len * 0.8 * D) / 2 : 0];
    }
    local.push([b[0] + d[0], b[1] + d[1], b[2] + d[2]]);
  }
  return local.map((v, k) => {
    const [dx, dy, dz] = trussToStage(truss, v);
    const slot = seq ? seq[k] : null;
    return {
      ...newRigItem(slot ? slot.type : type, rig), id: newId(),
      ...(slot?.group ? { group: slot.group } : {}),
      x: clamp(truss.x + dx / W, -0.5, 1.5), y: clamp(truss.y + dz / D, -0.5, 1.5), h: clamp((truss.h || 0) + dy, 0, 80),
      rot: truss.rot || 0, on: truss.id,
    };
  });
}

// A truss's new length (jobs 502, 503): the lights hung on it re-spaced
// evenly along it, in the same order, at the same drop below / off it.
// Straight truss and pipe: along it. Circle: evenly around it (the first
// light keeps its angle). Box: along each face they're on.
//   truss = the truss as it is now, len = its new length, kids = its lights
//   -> { [lightId]: { x, y, h } }
export function respaceOnTruss(truss, len, kids, rig) {
  const W = rig?.width_ft || 32, D = rig?.depth_ft || 24;
  const out = {};
  if (!kids.length) return out;
  const t2 = { ...truss, len };
  const L0 = (truss.len || 0.5) * W, L1 = len * W;
  const loc = kids.map((c) => ({ c, v: stageToTruss(truss, [(c.x - truss.x) * W, (c.h || 0) - (truss.h || 0), (c.y - truss.y) * D]) }));
  const put = (c, v) => {
    const [dx, dy, dz] = trussToStage(t2, v);
    out[c.id] = { x: clamp(truss.x + dx / W, -0.5, 1.5), y: clamp(truss.y + dz / D, -0.5, 1.5), h: clamp((truss.h || 0) + dy, 0, 80) };
  };
  const even = (n, k, span) => -span / 2 + (span * (k + 0.5)) / n;
  if (truss.type === "truss_circle") {
    const ang = (v) => Math.atan2(v[2], v[0]);
    const a0 = ang(loc[0].v);
    const ring = loc.map((o) => ({ ...o, a: (((ang(o.v) - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) })).sort((p, q) => p.a - q.a);
    ring.forEach((o, k) => {
      const a = a0 + (k / ring.length) * Math.PI * 2;
      const r = Math.max(0, Math.hypot(o.v[0], o.v[2]) - L0 / 2 + L1 / 2); // keeps any reach off the ring
      put(o.c, [Math.cos(a) * r, o.v[1], Math.sin(a) * r]);
    });
  } else if (truss.type === "truss_box") {
    const Z0 = (truss.len || 0.5) * 0.8 * D, Z1 = len * 0.8 * D;
    const faces = {};
    loc.forEach((o) => {
      const [x, , z] = o.v;
      const fb = Math.abs(z) / (Z0 / 2 || 1) >= Math.abs(x) / (L0 / 2 || 1);
      const key = (fb ? "z" : "x") + (fb ? Math.sign(z || 1) : Math.sign(x || 1));
      (faces[key] = faces[key] || []).push(o);
    });
    Object.entries(faces).forEach(([key, list]) => {
      const along = key[0] === "z" ? 0 : 2, side = 2 - along, s = Number(key.slice(1));
      const [S0, S1] = key[0] === "z" ? [Z0, Z1] : [L0, L1];
      const [A1] = key[0] === "z" ? [L1] : [Z1];
      list.sort((p, q) => p.v[along] - q.v[along]).forEach((o, k) => {
        const v = [...o.v];
        v[along] = even(list.length, k, A1);
        v[side] = s * S1 / 2 + (o.v[side] - s * S0 / 2); // same reach off the face
        put(o.c, v);
      });
    });
  } else {
    loc.sort((p, q) => p.v[0] - q.v[0]).forEach((o, k) => put(o.c, [even(loc.length, k, L1), o.v[1], o.v[2]]));
  }
  return out;
}

// The lights on the stage by kind, for the Rig tab: [{ type, label, color, ids }].
export function rigGroups(rig) {
  const out = [];
  (rig?.items || []).forEach((i) => {
    const key = i.type === "truss_pipe" ? "pipe" : isTruss(i.type) ? "truss" : i.type;
    let g = out.find((x) => x.type === key);
    if (!g) { g = { type: key, label: key === "truss" ? "Truss" : key === "pipe" ? "Pipe" : key === "person" ? "People" : rigTypeLabel(i.type), color: key === "truss" || key === "pipe" ? "#8CFF3D" : key === "person" ? "#E5E7EB" : key === "riser" ? "#6b7280" : key === "screen" ? "#38BDF8" : fixtureInfo(i.type)?.color || "#fff", ids: [] }; out.push(g); }
    g.ids.push(i.id);
  });
  return out.sort((a, b) => (a.type === "truss" ? -1 : b.type === "truss" ? 1 : 0));
}

// A short summary for template rows: "2 trusses · 14 lights".
export function rigSummary(r) {
  const items = r?.items || [];
  const t = items.filter((i) => isTruss(i.type)).length;
  const p = items.filter((i) => isPerson(i.type)).length;
  const f = items.filter((i) => isLight(i.type)).length;
  return [t ? `${t} truss${t === 1 ? "" : "es"}` : "", f ? `${f} light${f === 1 ? "" : "s"}` : "", p ? `${p} ${p === 1 ? "person" : "people"}` : ""].filter(Boolean).join(" · ");
}

// Click to place, lined up (job 399): a truss or screen being placed at x, y
// snaps (within 1.5 ft) to the middle of the stage, its quarter lines, and
// the trusses / screens already there - in line with them, level with them,
// or mirrored across the middle from them. -> { x, y, gx, gy } (gx / gy: the
// line it snapped to, for a guide; null when it didn't).
// Every other item lines up too (job 491): a light, riser, person or
// instrument snaps (within 1 ft) to the stage's middle and quarter lines and
// to everything else on the stage, a truss's line included.
export function snapPlace(x, y, rig, skip = [], lead = null) {
  const W = rig?.width_ft || 32, D = rig?.depth_ft || 24;
  const big = !lead || spinsFully(lead.type);
  const others = (rig?.items || []).filter((i) => !skip.includes(i.id) && (big ? spinsFully(i.type) : true) && i.x >= 0 && i.x <= 1 && i.y >= 0 && i.y <= 1);
  const xs = [0.5, 0.25, 0.75, ...others.map((o) => o.x), ...others.map((o) => 1 - o.x)];
  const ys = [0.5, ...(big ? [] : [0.25, 0.75]), ...others.map((o) => o.y)];
  const near = (v, list, tol) => list.reduce((best, c) => (Math.abs(v - c) <= tol && (best === null || Math.abs(v - c) < Math.abs(v - best)) ? c : best), null);
  const tol = big ? 1.5 : 1;
  const gx = near(x, xs, tol / W);
  const gy = near(y, ys, tol / D);
  return { x: gx ?? x, y: gy ?? y, gx, gy };
}

// Line the picked items up (job 491): "row" (one line across, level with
// each other), "column" (one line front to back) or "even" (spaced evenly
// along the way they're spread). -> { [id]: { x, y } }, or {} for < 2.
export function alignItems(list, how) {
  if (!list || list.length < 2) return {};
  const out = {};
  const avg = (k) => list.reduce((n, i) => n + i[k], 0) / list.length;
  const span = (k) => Math.max(...list.map((i) => i[k])) - Math.min(...list.map((i) => i[k]));
  // Along one way: kept where they are, unless they'd sit on top of each
  // other - then spread evenly over the middle of the stage.
  const along = (k, fixed, at) => {
    const sorted = [...list].sort((a, b) => a[k] - b[k] || a[fixed] - b[fixed]);
    const tight = span(k) < 0.04 * (list.length - 1);
    const [lo, hi] = tight ? [0.5 - Math.min(0.35, 0.08 * (list.length - 1)), 0.5 + Math.min(0.35, 0.08 * (list.length - 1))] : [sorted[0][k], sorted[sorted.length - 1][k]];
    sorted.forEach((i, n) => {
      const v = at === "even" || tight ? lo + ((hi - lo) * n) / (sorted.length - 1) : i[k];
      out[i.id] = { x: i.x, y: i.y, [k]: v, ...(at === "even" ? {} : { [fixed]: at }) };
    });
    return out;
  };
  if (how === "row") return along("x", "y", avg("y"));       // one line across
  if (how === "column") return along("y", "x", avg("x"));    // one line front to back
  // Evenly: along the way they're spread most; ends stay put.
  return along(span("x") >= span("y") ? "x" : "y", null, "even");
}

// Groups the LD named (job 402) - "Front spots", "Back wash" - for picking
// them all at once: [{ type: "grp:<name>", label, color, ids, named: true }].
export function rigNamedGroups(rig) {
  const out = [];
  (rig?.items || []).forEach((i) => {
    const name = String(i.group || "").trim();
    if (!name) return;
    let g = out.find((x) => x.label.toLowerCase() === name.toLowerCase());
    if (!g) { g = { type: `grp:${name.toLowerCase()}`, label: name, color: i.color || "#fff", ids: [], named: true, kind: i.type }; out.push(g); }
    g.ids.push(i.id);
  });
  return out;
}
