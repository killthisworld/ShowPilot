import React, { useId, useState } from "react";
import { useBackClose } from "@/lib/useBackClose";
import { createPortal } from "react-dom";
import { Check, ChevronRight, Plus, TriangleAlert, X } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_MONO } from "@/lib/sceneStyle";
import { rigHasItems } from "@/lib/lightingRig";
import { actInputRows } from "@/lib/inputRouting";
import LdStageWindow from "@/components/showpilot/LdStageWindow";

// The venue's House gear (jobs 544, 545). Simple on purpose (Jay, Dec 4):
//   - Before load-in (what the engineer must know: dead cables, stage, power,
//     hookup) beside the check against the act's inputs, both on top.
//   - Console: the console picture and its name (FOH), plus an optional
//     monitor console the venue or the engineer adds.
//   - PA & monitors: the only picture. The PA drawn as its kind (flown or
//     stacked line array, tops on subs, columns, speakers on stands), the
//     wedges on the lip. Tap either for its window. If the event has a 3D
//     stage, it glows behind the stage like a screen; tap it to open it.
//   - Mics, then cables / DI / stands / anything else: plain lists, a count
//     beside each.
//   - Backline: one short line.
// Kept in venue_info.house_gear; the FOH console stays in the event's
// `console` and power in `power_notes`. Every save also writes short
// pa / backline / mics_monitors lines for the day sheet, PDFs and event link.
//
// house_gear: {
//   pa: { kind, model, per_side, subs, fills, delays },
//   mons: { wedges, iem, drum_fill },
//   mics: [{ id, name, qty }],
//   gear: [{ id, name, desc, qty }],
//   backline: { none, drums, guitar_amps, bass, piano, other: [string] },
//   before: { dead: [{ id, text }], stagebox, stage_w, stage_d, foh_ft, hookup },
//   mon_console,
// }
// An engineer's own monitor console is engineer_info.monitor_console.

const uid = () => Math.random().toString(36).slice(2, 9);
const n = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0);
const mono = { fontFamily: SCENE_MONO };
const join = (xs) => xs.filter(Boolean).join(" · ");
const plural = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
const has = (v) => v !== undefined && v !== null && String(v).trim() !== "";

export const PA_KINDS = [
  ["flown", "Line array, flown"],
  ["stacked", "Line array, stacked"],
  ["tops", "Tops on subs"],
  ["columns", "Columns"],
  ["stands", "On stands"],
];
const PA_LABEL = Object.fromEntries(PA_KINDS);

// ---------- the data ----------
const firstNum = (s) => { const m = String(s || "").match(/\d+/); return m ? +m[0] : 0; };
// "12 SM58, 6 SM57" -> [{ name: "SM58", qty: 12 }, ...]
function itemsFromText(s) {
  const out = [];
  String(s || "").split(/[,;\n]+/).forEach((part) => {
    const m = part.trim().match(/^(\d+)\s*[x×]?\s*(.+)$/i) || part.trim().match(/^(.+?)\s*[x×]\s*(\d+)$/i);
    if (!m) return;
    const [qty, name] = /^\d+$/.test(m[1]) ? [+m[1], m[2]] : [+m[2], m[1]];
    if (name.trim()) out.push({ id: uid(), name: name.trim().slice(0, 30), qty });
  });
  return out;
}

// The gear as saved, filled out so every part is there. A venue that never
// saved one starts from its older Venue Provides notes (and job 544's
// shape), so nothing already entered is lost.
export function houseGearOf(vi = {}, gig = {}) {
  const raw = vi.house_gear && typeof vi.house_gear === "object" ? vi.house_gear : null;
  const vc = gig.venue_checklist || {};
  const note = (k) => (vc[k]?.checked ? vc[k].notes || "" : "");
  const src = raw || (() => {
    const monsNote = note("onstage_monitors");
    return {
      pa: { model: note("pa_house_monitors"), subs: vc.sub?.checked ? firstNum(vc.sub.notes) || 0 : 0, fills: !!vc.fills_delays?.checked },
      mons: { wedges: +((monsNote.match(/(\d+)\s*wedge/i) || [])[1] || 0) },
      mics: itemsFromText(note("mics")),
      di: firstNum(note("di_boxes")),
      xlr: firstNum(note("xlrs")),
      old_notes: [vi.pa, vi.backline, vi.mics_monitors].filter(has).join("\n"),
    };
  })();
  const pa = src.pa || {};
  const bl = src.backline || {};
  // Job 544 kept DI / XLR / stands as plain numbers: they become list rows.
  const gear = Array.isArray(src.gear) ? src.gear : [
    n(src.xlr) && { id: uid(), name: "XLR", desc: "", qty: n(src.xlr) },
    n(src.di) && { id: uid(), name: "DI", desc: "", qty: n(src.di) },
    n(src.stands) && { id: uid(), name: "Stands", desc: "", qty: n(src.stands) },
  ].filter(Boolean);
  const before = src.before || {
    dead: src.heads_up ? [{ id: uid(), text: src.heads_up }] : [],
  };
  return {
    pa: { kind: pa.kind || (n(pa.per_side) > 2 ? "flown" : "tops"), model: pa.model || "", per_side: pa.per_side, subs: pa.subs, fills: !!pa.fills, delays: !!pa.delays },
    mons: { wedges: src.mons?.wedges, iem: src.mons?.iem, drum_fill: !!src.mons?.drum_fill },
    mics: Array.isArray(src.mics) ? src.mics : [],
    gear,
    backline: { none: !!bl.none, drums: !!bl.drums, guitar_amps: bl.guitar_amps, bass: !!bl.bass, piano: !!bl.piano, other: Array.isArray(bl.other) ? bl.other : [] },
    before: { dead: Array.isArray(before.dead) ? before.dead : [], stagebox: before.stagebox, stage_w: before.stage_w, stage_d: before.stage_d, foh_ft: before.foh_ft, hookup: before.hookup || "" },
    mon_console: src.mon_console || "",
    old_notes: src.old_notes || "",
    _saved: !!raw,
  };
}

const micTotal = (hg) => (hg.mics || []).reduce((a, m) => a + n(m.qty), 0);
const diTotal = (hg) => (hg.gear || []).filter((g) => /\bd\.?i\b|direct box/i.test(g.name || "")).reduce((a, g) => a + n(g.qty), 0);
const backlineList = (bl) => [bl.drums && "Drums", n(bl.guitar_amps) && plural(n(bl.guitar_amps), "guitar amp"), bl.bass && "Bass amp", bl.piano && "Piano", ...(bl.other || [])].filter(Boolean);
const beforeCount = (b) => (b.dead || []).filter((d) => has(d.text)).length + (has(b.hookup) ? 1 : 0);
const beforeAny = (b, power) => beforeCount(b) > 0 || n(b.stagebox) || n(b.stage_w) || n(b.foh_ft) || has(power);

// The one-line totals, also used for the text copies and the page's summary.
export function gearLines(hg = {}, gig = {}) {
  const pa = hg.pa || {}, mons = hg.mons || {}, bl = hg.backline || {};
  const mon = hg.mon_console || gig.engineer_info?.monitor_console || "";
  return {
    console: join([gig.console, mon && `monitors ${mon}`]),
    pa: (pa.model || n(pa.per_side) || n(pa.subs)) ? join([pa.model || PA_LABEL[pa.kind], n(pa.per_side) && `${n(pa.per_side)} a side`, n(pa.subs) && plural(n(pa.subs), "sub"), pa.fills && "front fills", pa.delays && "delays"]) : "",
    mons: join([n(mons.wedges) && plural(n(mons.wedges), "wedge"), n(mons.iem) && `${n(mons.iem)} IEM`, mons.drum_fill && "drum fill"]),
    mics: join((hg.mics || []).filter((m) => n(m.qty)).map((m) => `${n(m.qty)} ${m.name}`)),
    gear: join((hg.gear || []).filter((g) => n(g.qty)).map((g) => `${n(g.qty)} ${g.name}${g.desc ? ` (${g.desc})` : ""}`)),
    backline: bl.none ? "No backline" : join(backlineList(bl)),
  };
}

// Short text copies for the pages that still read plain lines.
export function gearText(hg, gig) {
  const l = gearLines(hg, gig);
  return {
    pa: l.pa,
    backline: l.backline,
    mics_monitors: [l.mics && `Mics: ${l.mics}`, l.gear && `Gear: ${l.gear}`, l.mons && `Monitors: ${l.mons}`].filter(Boolean).join("\n"),
  };
}

// The act's inputs: mics vs DIs, from its stage plot members.
const instrumentsOf = (m) => (Array.isArray(m?.instruments) ? m.instruments : m?.instrument ? [{ name: m.instrument, mic_di: "Mic" }] : []);
function actNeeds(act) {
  let mics = 0, di = 0;
  actInputRows(act?.band_members || [], instrumentsOf).forEach((r) => { if (/\bdi\b|direct|line|d\.i/i.test(r.mic || "")) di += 1; else mics += 1; });
  return { mics, di };
}
// One line per act whose inputs are known: covered, or what's short.
export function coverage(hg, gig) {
  const haveMics = micTotal(hg), haveDi = diTotal(hg);
  if (!haveMics && !haveDi) return [];
  return (gig.bands || []).map((a) => {
    const need = actNeeds(a);
    if (!need.mics && !need.di) return null;
    const short = [need.mics > haveMics && `${need.mics - haveMics} mic${need.mics - haveMics === 1 ? "" : "s"}`, need.di > haveDi && `${need.di - haveDi} DI`].filter(Boolean);
    return { act: a.band_name || "The act", need, short, haveMics, haveDi };
  }).filter(Boolean);
}

// ---------- the drawings (front of the stage, from the crowd) ----------
const BODY = "#24262B", EDGE = "#5E636D", GR = "#3A3D44", DOT = "#6B707A", SIL = "#B9BFC8";
const meshDef = (id, s = 2.4) => `<defs><pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><rect width="${s}" height="${s}" fill="${GR}"/><circle cx="${s / 2}" cy="${s / 2}" r="${s * 0.26}" fill="${DOT}"/></pattern></defs>`;
const f1 = (v) => Math.round(v * 10) / 10;
function subBox(x, y, id, w = 80, h = 44) {
  return `${meshDef(id)}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${BODY}" stroke="${EDGE}"/><rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" rx="2" fill="url(#${id})"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.36}" fill="#1a1b1f" opacity=".75"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.12}" fill="#2a2d33"/>`;
}
// A line array side on: boxes chained, each splayed a bit more, so it curves
// into a J. Flown hangs from a bumper; stacked stands on the subs.
function lineArray(cx, top, count, id, face, flown = true) {
  const d = 46, h = 13;
  let s = meshDef(id);
  if (flown) {
    s += `<line x1="${cx}" y1="0" x2="${cx}" y2="${top}" stroke="${SIL}" stroke-width="1.2"/><line x1="${cx + face * d * 0.8}" y1="0" x2="${cx + face * d * 0.8}" y2="${top}" stroke="${SIL}" stroke-width="1.2"/>`;
    s += `<rect x="${Math.min(cx, cx + face * (d + 6))}" y="${top}" width="${d + 6}" height="6" rx="1.5" fill="#3a3d44" stroke="${EDGE}"/>`;
  }
  const splay = flown ? [0, 1, 1.5, 2, 3, 4, 6, 8, 10, 12, 14, 16] : [0, 0.5, 0.5, 1, 1, 1.5, 1.5, 2, 2, 2, 2, 2];
  let ang = 0, fx = cx + face * d, fy = top + 7;
  for (let i = 0; i < count; i++) {
    ang += splay[Math.min(i, splay.length - 1)];
    const a = (ang * Math.PI) / 180;
    const ux = Math.cos(a) * face, uy = Math.sin(a);
    const vx = -Math.sin(a) * face, vy = Math.cos(a);
    const ft = [fx, fy], fb = [fx + vx * h, fy + vy * h];
    const bt = [fx - ux * d, fy - uy * d], bb = [bt[0] + vx * (h - 3), bt[1] + vy * (h - 3)];
    s += `<polygon points="${[ft, fb, bb, bt].map((p) => `${f1(p[0])},${f1(p[1])}`).join(" ")}" fill="${BODY}" stroke="${EDGE}" stroke-width=".8"/>`;
    s += `<line x1="${f1(ft[0])}" y1="${f1(ft[1])}" x2="${f1(fb[0])}" y2="${f1(fb[1])}" stroke="${SIL}" stroke-width="3"/>`;
    fx = fb[0] + vx * 1.2; fy = fb[1] + vy * 1.2;
  }
  return s;
}
function topBox(cx, base, id) {
  const w = 52, h = 72, x = cx - w / 2, y = base - h;
  return `${meshDef(id)}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${BODY}" stroke="${EDGE}"/><rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" fill="url(#${id})"/><path d="M${cx - 14} ${y + 8} H${cx + 14} L${cx + 8} ${y + 24} H${cx - 8} Z" fill="#15161a"/><circle cx="${cx}" cy="${y + 48}" r="15" fill="#1a1b1f" opacity=".8"/>`;
}
function columnSpk(cx, base, id, h = 130) {
  return `${meshDef(id, 2)}<rect x="${cx - 9}" y="${base - h}" width="18" height="${h}" rx="7" fill="${BODY}" stroke="${EDGE}"/><rect x="${cx - 6}" y="${base - h + 5}" width="12" height="${h - 10}" rx="5" fill="url(#${id})"/>`;
}
function onStand(cx, floor, id) {
  const top = floor - 128, w = 44, h = 58, x = cx - w / 2;
  const leg = (x2) => `<line x1="${cx}" y1="${floor - 26}" x2="${x2}" y2="${floor}" stroke="#6b707a" stroke-width="3"/>`;
  return `<line x1="${cx}" y1="${top + 56}" x2="${cx}" y2="${floor - 26}" stroke="#6b707a" stroke-width="3"/>${leg(cx - 24)}${leg(cx + 24)}${leg(cx)}${meshDef(id)}<rect x="${x}" y="${top}" width="${w}" height="${h}" rx="4" fill="${BODY}" stroke="${EDGE}"/><rect x="${x + 4}" y="${top + 4}" width="${w - 8}" height="${h - 8}" fill="url(#${id})"/><path d="M${cx - 11} ${top + 7} H${cx + 11} L${cx + 7} ${top + 19} H${cx - 7} Z" fill="#15161a"/><circle cx="${cx}" cy="${top + 39}" r="11" fill="#1a1b1f" opacity=".8"/>`;
}
// A floor wedge side on: tall at the back, the grille sloping to the front.
function wedgeShape(cx, floor, id, flip, w = 40, faint = false) {
  const x = cx - w / 2, h = 30;
  let pts = [[0, 0], [0, -h], [w * 0.26, -h], [w, -9], [w, 0]];
  let g = [[w * 0.26, -h], [w, -9]];
  if (flip) { pts = pts.map(([px, py]) => [w - px, py]); g = g.map(([px, py]) => [w - px, py]); }
  const [[ax, ay], [bx, by]] = g;
  if (faint) return `<polygon points="${pts.map(([px, py]) => `${x + px},${floor + py}`).join(" ")}" fill="none" stroke="#4b5563" stroke-dasharray="3 3"/>`;
  return `${meshDef(id, 2)}<polygon points="${pts.map(([px, py]) => `${x + px},${floor + py}`).join(" ")}" fill="${BODY}" stroke="${EDGE}"/><polygon points="${x + ax},${floor + ay + 3} ${x + bx},${floor + by + 3} ${x + bx},${floor + by + 9} ${x + ax},${floor + ay + 9}" fill="url(#${id})"/><line x1="${x + ax}" y1="${floor + ay}" x2="${x + bx}" y2="${floor + by}" stroke="${SIL}" stroke-width="1.4"/>`;
}
const badge = (x, y, t) => { const w = 10 + 7.2 * t.length; return `<rect x="${x - w / 2}" y="${y - 9}" width="${w}" height="18" rx="9" fill="#60A5FA"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="11" font-weight="800" fill="#000">${t}</text>`; };

// One side's PA, drawn in its kind. Returns its markup.
function paSide(pa, cx, floor, face, pre) {
  const per = Math.min(Math.max(n(pa.per_side) || (pa.kind === "flown" || pa.kind === "stacked" ? 6 : 1), 1), 12);
  const subs = Math.min(Math.ceil(n(pa.subs) / 2), pa.kind === "flown" ? 1 : 2); // drawn; the badge has the count
  const sx = cx - 40;
  let s = "";
  for (let i = 0; i < subs; i++) s += subBox(sx, floor - 44 * (i + 1) - 2 * i, `${pre}s${i}`);
  const onTop = floor - 46 * subs - 2;
  const room = Math.max(3, Math.floor((onTop - 30) / 14.6));
  if (pa.kind === "flown") s += lineArray(cx - face * 23, 8, Math.min(per, room), `${pre}l`, face, true);
  else if (pa.kind === "stacked") { const k = Math.min(per, room + 1); s += lineArray(cx - face * 23, onTop - k * 14.2 - 8, k, `${pre}l`, face, false); }
  else if (pa.kind === "columns") s += columnSpk(cx, subs ? onTop : floor, `${pre}c`, subs ? 110 : 150);
  else if (pa.kind === "stands") s += onStand(cx, floor, `${pre}o`);
  else s += topBox(cx, subs ? onTop : floor, `${pre}t`);
  return s;
}
// A small drawing of each kind of PA, for the picker.
function paMini(kind, pre) {
  const pa = { kind, per_side: kind === "flown" || kind === "stacked" ? 5 : 1, subs: kind === "stands" || kind === "flown" ? 0 : 2 };
  return `<svg viewBox="0 0 120 200" width="100%" height="100%"><rect width="120" height="200" fill="#000"/>${paSide(pa, 60, 192, 1, pre)}</svg>`;
}

function Scene({ hg, gig, editable, onPa, onWedges, onRig }) {
  const pre = useId().replace(/[^a-zA-Z0-9]/g, "");
  const W = 640, H = 210, floor = H - 12, deck = floor - 30, L = 150, R = W - 150;
  const pa = hg.pa, mons = hg.mons;
  const rig = rigHasItems(gig.lighting_rig);
  const wedges = n(mons.wedges);
  let s = `<rect width="${W}" height="${H}" fill="#000"/>`;
  // The 3D stage, behind the stage like a lit screen.
  if (rig) {
    s += `<defs><linearGradient id="${pre}scr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8CFF3D" stop-opacity=".28"/><stop offset=".55" stop-color="#60A5FA" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient></defs>`;
    s += `<rect x="${L + 18}" y="22" width="${R - L - 36}" height="${deck - 40}" rx="4" fill="url(#${pre}scr)" stroke="#8CFF3D" stroke-opacity=".55"/>`;
    s += `<line x1="${L + 10}" y1="16" x2="${R - 10}" y2="16" stroke="#8CFF3D" stroke-opacity=".7" stroke-width="3" stroke-dasharray="6 4"/>`;
    s += `<text x="${W / 2}" y="${(deck + 22) / 2 + 4}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="800" fill="#8CFF3D" letter-spacing="1.5">3D STAGE ›</text>`;
  }
  s += `<rect x="${L}" y="${deck}" width="${R - L}" height="${floor - deck}" fill="#141414" stroke="#333"/><line x1="${L}" y1="${deck}" x2="${R}" y2="${deck}" stroke="#fff" stroke-width="2.5"/><line x1="0" y1="${floor}" x2="${W}" y2="${floor}" stroke="#2a2a2a"/>`;
  s += paSide(pa, 62, floor, 1, `${pre}a`) + paSide(pa, W - 62, floor, -1, `${pre}b`);
  const per = n(pa.per_side), subs = n(pa.subs);
  if (per > 1) s += badge(pa.kind === "flown" ? 126 : 120, 18, `×${per}`);
  if (subs) s += badge(118, floor - 54, `×${subs} sub${subs === 1 ? "" : "s"}`);
  const k = Math.min(wedges, 6);
  if (k) {
    const xs = Array.from({ length: k }, (_, i) => (k === 1 ? W / 2 : L + 44 + i * ((R - L - 88) / (k - 1))));
    s += xs.map((x, i) => wedgeShape(x, deck, `${pre}w${i}`, i >= k / 2)).join("");
    s += badge(W / 2, deck - 46, join([plural(wedges, "wedge"), n(mons.iem) && `${n(mons.iem)} IEM`]));
  } else if (editable) {
    s += [L + 90, R - 90].map((x, i) => wedgeShape(x, deck, "", i === 1, 40, true)).join("");
    s += `<text x="${W / 2}" y="${deck - 12}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="12" fill="#9aa0ab">+ Wedges</text>`;
  } else if (n(mons.iem)) {
    s += badge(W / 2, deck - 20, `${n(mons.iem)} IEM`);
  }
  const hit = "cursor-pointer outline-none focus-visible:[outline:2px_solid_#60A5FA]";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto rounded-xl" role="img" aria-label="PA and monitors">
      <g dangerouslySetInnerHTML={{ __html: s }} />
      <rect x="0" y="0" width={L - 4} height={H} fill="transparent" className={hit} role="button" tabIndex={0} aria-label="PA" onClick={onPa} onKeyDown={(e) => e.key === "Enter" && onPa()} />
      <rect x={R + 4} y="0" width={W - R - 4} height={H} fill="transparent" className={hit} role="button" tabIndex={0} aria-label="PA" onClick={onPa} onKeyDown={(e) => e.key === "Enter" && onPa()} />
      <rect x={L} y={deck - 60} width={R - L} height={floor - deck + 60} fill="transparent" className={hit} role="button" tabIndex={0} aria-label="Wedges and in-ears" onClick={onWedges} onKeyDown={(e) => e.key === "Enter" && onWedges()} />
      {rig && <rect x={L + 18} y="10" width={R - L - 36} height={deck - 72} fill="transparent" className={hit} role="button" tabIndex={0} aria-label="Open the 3D stage" onClick={onRig} onKeyDown={(e) => e.key === "Enter" && onRig()} />}
    </svg>
  );
}

// ---------- small pieces ----------
const box = "flex items-center gap-2 bg-[#181818] border border-[#2a2a2a] rounded-lg pl-3 pr-1.5 py-1.5 text-[14px]";
function Stepper({ value, onChange, label }) {
  const v = n(value);
  return (
    <span className="flex items-center rounded-md overflow-hidden border border-[#333] shrink-0">
      <button type="button" onClick={() => onChange(Math.max(0, v - 1))} aria-label={`One less ${label}`} className="w-8 h-8 flex items-center justify-center bg-[#1f1f1f] text-white/60 hover:text-white">−</button>
      <input value={v || ""} placeholder="0" inputMode="numeric" onChange={(e) => onChange(n(e.target.value.replace(/\D/g, "").slice(0, 4)))} aria-label={label} className="w-10 h-8 bg-transparent text-center text-[16px] sm:text-[14px] font-bold outline-none" style={mono} />
      <button type="button" onClick={() => onChange(v + 1)} aria-label={`One more ${label}`} className="w-8 h-8 flex items-center justify-center bg-[#1f1f1f] text-white/60 hover:text-white">+</button>
    </span>
  );
}
function Field({ label, value, onChange }) {
  return <span className={box}><span className="text-white/80">{label}</span><Stepper value={value} onChange={onChange} label={label} /></span>;
}
function Switch({ label, on, onChange, color }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} onClick={() => onChange(!on)} className={`${box} pr-3`}>
      <span className="relative w-8 h-[18px] rounded-full transition-colors shrink-0" style={{ background: on ? color : "#333" }}>
        <span className="absolute top-[2px] w-[14px] h-[14px] rounded-full transition-all" style={{ left: on ? 16 : 2, background: on ? "#fff" : "#888" }} />
      </span>
      <span className={on ? "text-white" : "text-white/70"}>{label}</span>
    </button>
  );
}
const inputCls = "h-10 px-3 rounded-lg bg-[#181818] border border-[#2a2a2a] text-white text-[16px] sm:text-[14px] placeholder:text-white/30 outline-none focus:border-white/40 min-w-0";
function Section({ title, right, children, color }) {
  return (
    <section className="rounded-xl border border-[#262626] bg-[#101010] px-3.5 py-3 flex flex-col gap-2 min-w-0">
      <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.14em]" style={{ ...mono, color }}>{title}{right && <span className="ml-auto text-white text-[12px] tracking-normal">{right}</span>}</div>
      {children}
    </section>
  );
}
// A small window: a sheet from the bottom on a phone, centred on a computer.
function Sheet({ title, onClose, children }) {
  useBackClose(onClose); // back closes the window, not the page (job 562)
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60" onClick={onClose} role="dialog" aria-label={title}>
      <div className="w-full sm:max-w-[460px] max-h-[85dvh] overflow-y-auto bg-[#181818] border border-[#333] rounded-t-2xl sm:rounded-2xl p-4 pb-[max(16px,env(safe-area-inset-bottom))] flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2"><h3 className="text-[17px] font-bold">{title}</h3><button type="button" onClick={onClose} aria-label="Close" className="ml-auto p-1.5 text-white/50 hover:text-white"><X className="w-5 h-5" /></button></div>
        {children}
      </div>
    </div>,
    document.body
  );
}
const Big = ({ items }) => (
  <div className="flex flex-wrap gap-x-6 gap-y-2">
    {items.filter(([v]) => n(v)).map(([v, w], i) => <div key={i} className="flex flex-col"><b className="text-[22px] leading-none" style={mono}>{n(v)}</b><span className="text-[12px] text-white/55 mt-1">{w}</span></div>)}
  </div>
);

// A list with a count beside each row; the venue steps the counts and adds rows.
function CountList({ rows, editable, onChange, withDesc = false, addLabel }) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const add = () => {
    const raw = name.trim();
    if (!raw) return;
    const m = raw.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
    const nm = (m ? m[2] : raw).trim().slice(0, 40);
    const qty = m ? Math.min(+m[1], 9999) : 1;
    const hit = rows.find((r) => r.name.toLowerCase() === nm.toLowerCase() && (r.desc || "") === desc.trim());
    onChange(hit ? rows.map((r) => (r === hit ? { ...r, qty: n(r.qty) + qty } : r)) : [...rows, { id: uid(), name: nm, ...(withDesc ? { desc: desc.trim().slice(0, 40) } : {}), qty }]);
    setName(""); setDesc("");
  };
  const shown = editable ? rows : rows.filter((r) => n(r.qty));
  return (
    <div className="flex flex-col">
      {shown.map((r) => (
        <div key={r.id} className="flex items-center gap-2 py-1.5 border-b border-[#1e1e1e] last:border-b-0 min-w-0">
          <span className="min-w-0 flex-1 flex flex-col text-[15px]"><b className="font-semibold truncate">{r.name}</b>
            {withDesc && editable && <input value={r.desc || ""} onChange={(e) => onChange(rows.map((x) => (x.id === r.id ? { ...x, desc: e.target.value.slice(0, 40) } : x)))} placeholder="details" aria-label={`${r.name} details`} className="w-full bg-transparent text-[16px] sm:text-[13px] text-white/60 placeholder:text-white/25 outline-none" />}
            {withDesc && !editable && r.desc && <span className="text-[13px] text-white/50 truncate">{r.desc}</span>}
          </span>
          {editable
            ? <Stepper value={r.qty} label={r.name} onChange={(v) => onChange(v ? rows.map((x) => (x.id === r.id ? { ...x, qty: v } : x)) : rows.filter((x) => x.id !== r.id))} />
            : <b className="text-[17px] shrink-0" style={mono}>{n(r.qty)}</b>}
        </div>
      ))}
      {!shown.length && !editable && <p className="text-[14px] text-white/35 py-1">None listed</p>}
      {editable && (
        <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex flex-wrap gap-2 pt-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={addLabel} className={`${inputCls} flex-1 basis-[140px]`} />
          {withDesc && <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Details (25 ft, boom…)" className={`${inputCls} flex-1 basis-[120px]`} />}
          <button type="submit" disabled={!name.trim()} className="h-10 px-4 rounded-lg font-bold text-[14px] text-[#0d0d0d] disabled:opacity-40" style={{ background: "#60A5FA" }}>Add</button>
        </form>
      )}
    </div>
  );
}

// ---------- the windows ----------
function PaSheet({ hg, editable, set, color, onClose }) {
  const pa = hg.pa;
  const put = (patch) => set({ ...hg, pa: { ...pa, ...patch } });
  const lineArr = pa.kind === "flown" || pa.kind === "stacked";
  return (
    <Sheet title="PA" onClose={onClose}>
      {editable ? (
        <>
          <div className="grid grid-cols-5 gap-1.5">
            {PA_KINDS.map(([k, label]) => (
              <button key={k} type="button" onClick={() => put({ kind: k })} aria-pressed={pa.kind === k} className="flex flex-col items-center gap-1 rounded-lg border p-1 pb-1.5" style={pa.kind === k ? { borderColor: color, background: `${color}1a` } : { borderColor: "#333", background: "#111" }}>
                <span className="w-full aspect-[3/5] rounded overflow-hidden" dangerouslySetInnerHTML={{ __html: paMini(k, `pk${k}`) }} />
                <span className={`text-[10.5px] leading-tight text-center ${pa.kind === k ? "text-white font-bold" : "text-white/60"}`}>{label}</span>
              </button>
            ))}
          </div>
          <input value={pa.model} onChange={(e) => put({ model: e.target.value.slice(0, 60) })} placeholder="Model (L-Acoustics Kara, QSC K12…)" className={inputCls} />
          <div className="flex flex-wrap gap-2">
            <Field label={lineArr ? "Boxes a side" : "Speakers a side"} value={pa.per_side} onChange={(v) => put({ per_side: v })} />
            <Field label="Subs" value={pa.subs} onChange={(v) => put({ subs: v })} />
            <Switch label="Front fills" on={pa.fills} onChange={(v) => put({ fills: v })} color={color} />
            <Switch label="Delays" on={pa.delays} onChange={(v) => put({ delays: v })} color={color} />
          </div>
        </>
      ) : (
        <>
          <p className="text-[16px] font-semibold">{pa.model || PA_LABEL[pa.kind]}</p>
          {pa.model && <p className="text-[13px] text-white/55 -mt-2">{PA_LABEL[pa.kind]}</p>}
          <Big items={[[pa.per_side, lineArr ? "boxes a side" : "a side"], [pa.subs, "subs"]]} />
          {(pa.fills || pa.delays) && <p className="text-[14px] text-white/75">{join([pa.fills && "Front fills", pa.delays && "Delays"])}</p>}
        </>
      )}
    </Sheet>
  );
}
function WedgeSheet({ hg, editable, set, color, onClose }) {
  const m = hg.mons;
  const put = (patch) => set({ ...hg, mons: { ...m, ...patch } });
  return (
    <Sheet title="Monitors" onClose={onClose}>
      {editable ? (
        <div className="flex flex-wrap gap-2">
          <Field label="Wedges" value={m.wedges} onChange={(v) => put({ wedges: v })} />
          <Field label="IEM packs" value={m.iem} onChange={(v) => put({ iem: v })} />
          <Switch label="Drum fill" on={m.drum_fill} onChange={(v) => put({ drum_fill: v })} color={color} />
        </div>
      ) : (
        <>
          {n(m.wedges) || n(m.iem) ? <Big items={[[m.wedges, "wedges"], [m.iem, "IEM packs"]]} /> : <p className="text-[14px] text-white/40">None listed</p>}
          {m.drum_fill && <p className="text-[14px] text-white/75">Drum fill</p>}
        </>
      )}
    </Sheet>
  );
}
function BeforeSheet({ hg, gig, editable, set, onPower, onClose }) {
  const b = hg.before;
  const put = (patch) => set({ ...hg, before: { ...b, ...patch } });
  const [line, setLine] = useState("");
  const dead = b.dead.filter((d) => editable || has(d.text));
  const addDead = () => { const t = line.trim(); if (!t) return; put({ dead: [...b.dead, { id: uid(), text: t.slice(0, 120) }] }); setLine(""); };
  const ft = (label, key) => (
    <label className="flex items-center gap-2 text-[14px] text-white/75">
      {label}
      <input value={n(b[key]) || ""} inputMode="numeric" placeholder="0" onChange={(e) => put({ [key]: n(e.target.value.replace(/\D/g, "").slice(0, 4)) })} className={`${inputCls} w-[72px] text-center`} style={mono} />
    </label>
  );
  return (
    <Sheet title="Before load-in" onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-bold tracking-[0.14em] text-[#FF8A3D]" style={mono}>DEAD OR FLAKY</span>
        {dead.map((d) => (
          <div key={d.id} className="flex items-center gap-2 text-[15px] text-[#FFB27A]">
            <span className="w-2 h-2 rounded-full bg-[#FF6A00] shrink-0" />
            <span className="flex-1 min-w-0">{d.text}</span>
            {editable && <button type="button" onClick={() => put({ dead: b.dead.filter((x) => x.id !== d.id) })} aria-label="Remove" className="p-1 text-white/35 hover:text-white"><X className="w-4 h-4" /></button>}
          </div>
        ))}
        {!dead.length && !editable && <p className="text-[14px] text-white/40">Nothing listed</p>}
        {editable && (
          <form onSubmit={(e) => { e.preventDefault(); addDead(); }} className="flex gap-2">
            <input value={line} onChange={(e) => setLine(e.target.value)} placeholder="Snake ch 14 is dead, wedge 3 crackles…" className={`${inputCls} flex-1`} />
            <button type="submit" disabled={!line.trim()} className="h-10 px-3 rounded-lg font-bold text-[14px] text-[#0d0d0d] bg-[#FF8A3D] disabled:opacity-40"><Plus className="w-4 h-4" /></button>
          </form>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-bold tracking-[0.14em] text-[#60A5FA]" style={mono}>THE ROOM</span>
        {editable ? (
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {ft("Stage box ch", "stagebox")}
            <span className="flex items-center gap-2">{ft("Stage", "stage_w")}<span className="text-white/50">×</span>{ft("", "stage_d")}<span className="text-white/50 text-[13px]">ft</span></span>
            {ft("To FOH, ft", "foh_ft")}
          </div>
        ) : (
          n(b.stagebox) || n(b.stage_w) || n(b.foh_ft) ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {n(b.stagebox) > 0 && <div className="flex flex-col"><b className="text-[22px] leading-none" style={mono}>{n(b.stagebox)}</b><span className="text-[12px] text-white/55 mt-1">ch stage box</span></div>}
              {n(b.stage_w) > 0 && <div className="flex flex-col"><b className="text-[22px] leading-none" style={mono}>{n(b.stage_w)}{n(b.stage_d) ? `×${n(b.stage_d)}` : ""}</b><span className="text-[12px] text-white/55 mt-1">stage, ft</span></div>}
              {n(b.foh_ft) > 0 && <div className="flex flex-col"><b className="text-[22px] leading-none" style={mono}>{n(b.foh_ft)}</b><span className="text-[12px] text-white/55 mt-1">ft to FOH</span></div>}
            </div>
          ) : <p className="text-[14px] text-white/40">Nothing listed</p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-bold tracking-[0.14em] text-[#60A5FA]" style={mono}>POWER &amp; HOOKUP</span>
        {editable ? (
          <>
            <input value={gig.power_notes || ""} onChange={(e) => onPower(e.target.value)} placeholder="Power: 2 × 20A stage left" className={inputCls} />
            <textarea rows={3} value={b.hookup} onChange={(e) => put({ hookup: e.target.value.slice(0, 600) })} placeholder="Hookup: stage box sits stage left, snake runs under the floor to FOH…" className={`${inputCls} h-auto py-2 resize-none`} />
          </>
        ) : (
          <>
            {has(gig.power_notes) && <p className="text-[15px]"><span className="text-white/45">Power: </span>{gig.power_notes}</p>}
            {has(b.hookup) && <p className="text-[15px] whitespace-pre-line">{b.hookup}</p>}
            {!has(gig.power_notes) && !has(b.hookup) && <p className="text-[14px] text-white/40">Nothing listed</p>}
          </>
        )}
      </div>
    </Sheet>
  );
}
function BacklineSheet({ hg, set, color, onClose }) {
  const bl = hg.backline;
  const put = (patch) => set({ ...hg, backline: { ...bl, ...patch, none: patch.none ?? false } });
  const [other, setOther] = useState("");
  return (
    <Sheet title="Backline" onClose={onClose}>
      <div className="flex flex-wrap gap-2">
        <Switch label="No backline" on={bl.none} onChange={(v) => set({ ...hg, backline: v ? { none: true, other: [] } : { ...bl, none: false } })} color={color} />
        <Switch label="Drums" on={bl.drums} onChange={(v) => put({ drums: v })} color={color} />
        <Field label="Guitar amps" value={bl.guitar_amps} onChange={(v) => put({ guitar_amps: v })} />
        <Switch label="Bass amp" on={bl.bass} onChange={(v) => put({ bass: v })} color={color} />
        <Switch label="Piano" on={bl.piano} onChange={(v) => put({ piano: v })} color={color} />
      </div>
      {bl.other.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {bl.other.map((o, i) => <span key={i} className="flex items-center gap-1 text-[13px] rounded-full border border-[#333] pl-2.5 pr-1 py-0.5">{o}<button type="button" onClick={() => put({ other: bl.other.filter((_, j) => j !== i) })} aria-label={`Remove ${o}`} className="p-0.5 text-white/40 hover:text-white"><X className="w-3.5 h-3.5" /></button></span>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); const t = other.trim(); if (t) { put({ other: [...bl.other, t.slice(0, 40)] }); setOther(""); } }} className="flex gap-2">
        <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Other: keyboard stand, DJ table…" className={`${inputCls} flex-1`} />
        <button type="submit" disabled={!other.trim()} className="h-10 px-4 rounded-lg font-bold text-[14px] text-[#0d0d0d] disabled:opacity-40" style={{ background: color }}>Add</button>
      </form>
    </Sheet>
  );
}

// An engineer's monitor console goes in their own part of the event.
async function saveEngineerMonitor(token, name) {
  const { data: fresh, error: e1 } = await supabase.rpc("get_shared_gig", { p_token: token });
  if (e1 || !fresh) throw e1 || new Error("couldn't read the event");
  const { data: perms } = await supabase.rpc("get_gig_section_permissions", { p_token: token });
  const section = perms?.my_roles?.includes("lighting") && !perms?.my_roles?.includes("engineer") ? "lighting" : "engineer";
  const { error } = await supabase.rpc("update_gig_section", { p_token: token, p_section: section, p_updates: { ...(fresh.engineer_info || {}), monitor_console: name } });
  if (error) throw error;
}

function ConsoleCard({ label, name, editable, onChange, onRemove, placeholder }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[#2a2a2a] bg-[#181818] pl-2.5 pr-2 py-2 min-w-0">
      <img src="/pdf/console.jpg" alt="" className="w-[56px] h-[27px] object-contain shrink-0" />
      <span className="flex flex-col min-w-0 flex-1">
        <span className="text-[10px] font-bold tracking-[0.12em] text-white/45" style={mono}>{label}</span>
        {editable
          ? <input value={name || ""} onChange={(e) => onChange(e.target.value.slice(0, 60))} placeholder={placeholder} aria-label={`${label} console`} className="bg-transparent text-[16px] sm:text-[15px] font-bold text-white placeholder:text-white/30 outline-none min-w-0 w-full" />
          : <b className="text-[15px] truncate">{name}</b>}
      </span>
      {onRemove && <button type="button" onClick={onRemove} aria-label={`Remove the ${label.toLowerCase()} console`} className="p-1 text-white/35 hover:text-white shrink-0"><X className="w-4 h-4" /></button>}
    </div>
  );
}

// `vi` is the event's own venue_info; `onSave(hg)` stores the gear.
// `token` + `engineerCanEdit` let an engineer add their monitor console.
export default function HouseGear({ gig, vi, editable, color = "#60A5FA", onSave, onConsole, onPower, token = null, engineerCanEdit = false, onChanged }) {
  const hg = houseGearOf(vi || {}, gig);
  const [open, setOpen] = useState(null); // "pa" | "wedges" | "before" | "backline" | "rig"
  const [monDraft, setMonDraft] = useState(null); // an engineer typing a monitor console
  const [monEdit, setMonEdit] = useState(false); // the venue adding one
  const [monErr, setMonErr] = useState("");
  const set = (next) => { const { _saved, ...keep } = next; onSave(keep); };
  const [engMonSaved, setEngMonSaved] = useState(null); // what this engineer just saved
  const engMon = (engMonSaved ?? gig.engineer_info?.monitor_console) || "";
  const l = gearLines(hg, gig);
  const cov = coverage(hg, gig);
  const b = hg.before;
  const count = beforeCount(b);
  const anyBefore = beforeAny(b, gig.power_notes);
  const empty = !editable && !Object.values(l).some(Boolean) && !anyBefore && !hg.old_notes && !hg._saved;
  const close = () => setOpen(null);
  const saveMon = async (v) => {
    setMonErr("");
    try { await saveEngineerMonitor(token, v); setEngMonSaved(v); setMonDraft(null); onChanged?.(); } catch (e) { console.error(e); setMonErr("Couldn't save it. Try again."); }
  };
  if (empty) return <p className="text-[15px] text-white/40">The venue hasn't listed its gear yet.</p>;

  const firstDead = b.dead.filter((d) => has(d.text)).map((d) => d.text);
  const beforeCard = anyBefore ? (
    <button type="button" onClick={() => setOpen("before")} className="flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left min-w-0"
      style={count ? { background: "linear-gradient(90deg, rgba(255,106,0,0.24), rgba(255,106,0,0.08))", border: "1.5px solid #FF6A00", boxShadow: "0 0 22px rgba(255,106,0,0.25)" } : { background: "#111a26", border: "1.5px solid #2c3d55" }}>
      <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: count ? "#FF6A00" : "#60A5FA" }}><TriangleAlert className="w-4 h-4 text-black" /></span>
      <span className="flex flex-col min-w-0 flex-1">
        <b className="text-[15px]" style={{ color: count ? "#FFB27A" : "#cfe0f5" }}>{count ? `Before load-in · ${plural(count, "thing")} to know` : "Before load-in"}</b>
        <span className="text-[13px] truncate" style={{ color: count ? "#f3d3bb" : "rgba(255,255,255,0.6)" }}>{join(firstDead.length ? firstDead.slice(0, 2) : [n(b.stagebox) && `${n(b.stagebox)} ch stage box`, n(b.stage_w) && `${n(b.stage_w)}×${n(b.stage_d)} ft stage`, gig.power_notes, b.hookup])}</span>
      </span>
      <ChevronRight className="w-5 h-5 shrink-0" style={{ color: count ? "#FF8A3D" : "#60A5FA" }} />
    </button>
  ) : editable ? (
    <button type="button" onClick={() => setOpen("before")} className="flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left border-[1.5px] border-dashed border-[#FF6A00]/60 bg-[#1a1208] min-w-0">
      <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 bg-[#3a2410] text-[#FF8A3D]"><Plus className="w-4 h-4" /></span>
      <span className="flex flex-col min-w-0"><b className="text-[15px] text-[#FFB27A]">Before load-in</b><span className="text-[13px] text-white/55">Dead cables, stage size, power, hookup</span></span>
    </button>
  ) : null;
  const covCard = cov.length ? (
    <div className="flex flex-col gap-2 min-w-0">
      {cov.map((r) => {
        const ok = !r.short.length;
        const c = ok ? "#8CFF3D" : "#FF8A3D";
        return (
          <div key={r.act} className="flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[14px] leading-snug min-w-0 h-full" style={{ background: `${c}14`, border: `1px solid ${c}66` }}>
            {ok ? <Check className="w-5 h-5 shrink-0" style={{ color: c }} /> : <TriangleAlert className="w-5 h-5 shrink-0" style={{ color: c }} />}
            <span className="min-w-0">
              <b style={{ color: c }}>{ok ? `Covers ${r.act}'s inputs` : `${r.act}: short ${r.short.join(" and ")}`}</b>
              <span className="block text-[12.5px] text-white/55">{`Needs ${plural(r.need.mics, "mic")}${r.need.di ? ` and ${r.need.di} DI` : ""}. House has ${plural(r.haveMics, "mic")}, ${r.haveDi} DI.`}</span>
            </span>
          </div>
        );
      })}
    </div>
  ) : null;

  const mon = hg.mon_console;
  const canAddMon = (editable && !has(mon) && !monEdit) || (!editable && engineerCanEdit && token && !has(engMon) && !has(mon));
  const bl = hg.backline;
  const blText = l.backline;

  return (
    <div className="flex flex-col gap-3">
      {(beforeCard || covCard) && <div className={`grid gap-3 ${beforeCard && covCard ? "sm:grid-cols-2" : ""}`}>{beforeCard}{covCard}</div>}

      <Section title="CONSOLE" color={color}>
        <div className="flex flex-wrap gap-2.5">
          <div className="basis-[220px] grow sm:grow-0"><ConsoleCard label="FOH" name={gig.console} editable={editable} onChange={onConsole} placeholder="Yamaha CL5" /></div>
          {(has(mon) || (editable && monEdit)) && <div className="basis-[220px] grow sm:grow-0"><ConsoleCard label="MONITORS" name={mon} editable={editable} onChange={(v) => set({ ...hg, mon_console: v })} onRemove={editable ? () => { setMonEdit(false); set({ ...hg, mon_console: "" }); } : null} placeholder="Avid S6L" /></div>}
          {!has(mon) && has(engMon) && <div className="basis-[220px] grow sm:grow-0"><ConsoleCard label="MONITORS" name={engMon} editable={false} onRemove={engineerCanEdit && token ? () => saveMon("") : null} /></div>}
          {monDraft !== null && (
            <form onSubmit={(e) => { e.preventDefault(); if (monDraft.trim()) saveMon(monDraft.trim()); }} className="flex items-center gap-2 basis-[260px] grow">
              <input autoFocus value={monDraft} onChange={(e) => setMonDraft(e.target.value.slice(0, 60))} placeholder="Monitor console" className={`${inputCls} flex-1`} />
              <button type="submit" disabled={!monDraft.trim()} className="h-10 px-4 rounded-lg font-bold text-[14px] text-[#0d0d0d] disabled:opacity-40" style={{ background: color }}>Add</button>
            </form>
          )}
          {canAddMon && monDraft === null && (
            <button type="button" onClick={() => (editable ? setMonEdit(true) : setMonDraft(""))} className="flex items-center gap-1.5 rounded-xl border border-dashed border-[#3a4a60] px-3.5 py-2 text-[14px] font-semibold text-[#9fbde6]"><Plus className="w-4 h-4" />Monitor console</button>
          )}
        </div>
        {monErr && <p className="text-[12.5px] text-red-300">{monErr}</p>}
      </Section>

      <Section title="PA & MONITORS" right={<span className="text-white/40 font-normal tracking-normal text-[12px]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>{editable ? "Tap to change" : "Tap for details"}</span>} color={color}>
        <Scene hg={hg} gig={gig} editable={editable} onPa={() => setOpen("pa")} onWedges={() => setOpen("wedges")} onRig={() => setOpen("rig")} />
      </Section>

      <div className="grid gap-3 sm:grid-cols-2">
        <Section title="MICS" right={micTotal(hg) ? <span style={mono}>{micTotal(hg)}</span> : null} color={color}>
          <CountList rows={hg.mics} editable={editable} onChange={(rows) => set({ ...hg, mics: rows })} addLabel="Add a mic: SM58, 4 e604…" />
        </Section>
        <Section title="CABLES, DI & STANDS" color={color}>
          <CountList rows={hg.gear} editable={editable} withDesc onChange={(rows) => set({ ...hg, gear: rows })} addLabel="XLR, DI, stands, anything…" />
        </Section>
      </div>

      {(editable || blText) && (
        <div className="flex items-center gap-3 rounded-xl border border-[#262626] bg-[#101010] px-3.5 py-2.5 min-w-0">
          <span className="text-[11px] font-bold tracking-[0.14em] shrink-0" style={{ ...mono, color }}>BACKLINE</span>
          <span className={`text-[14px] min-w-0 truncate ${blText ? "text-white/90" : "text-white/35"}`}>{blText || "Not set"}</span>
          {editable && <button type="button" onClick={() => setOpen("backline")} className="ml-auto text-[13px] font-semibold shrink-0" style={{ color }}>{bl.none || blText ? "Change" : "Set"}</button>}
        </div>
      )}

      {hg.old_notes && (
        <div className="flex items-start gap-2 rounded-lg border border-[#262626] px-3 py-2 text-[13px] text-white/55">
          <span className="whitespace-pre-line flex-1">{hg.old_notes}</span>
          {editable && <button type="button" onClick={() => set({ ...hg, old_notes: "" })} aria-label="Clear the older notes" title="Clear (now in the lists)" className="p-1 text-white/35 hover:text-white"><X className="w-4 h-4" /></button>}
        </div>
      )}

      {open === "pa" && <PaSheet hg={hg} editable={editable} set={set} color={color} onClose={close} />}
      {open === "wedges" && <WedgeSheet hg={hg} editable={editable} set={set} color={color} onClose={close} />}
      {open === "before" && <BeforeSheet hg={hg} gig={gig} editable={editable} set={set} onPower={onPower} onClose={close} />}
      {open === "backline" && <BacklineSheet hg={hg} set={set} color={color} onClose={close} />}
      {open === "rig" && <LdStageWindow acts={gig.bands || []} start={0} rig={gig.lighting_rig} onClose={close} />}
    </div>
  );
}
