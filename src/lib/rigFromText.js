// Type your rig (job 497): plain words -> the 3D stage. No AI, nothing sent
// anywhere: a list of common fixtures (make / model -> what kind of light
// it is) and a small reader for lines like
//   "truss with 7 par lights"
//   "2 trusses with 6 Chauvet Rogue R2 Wash each"
//   "front truss 30 ft at 20 ft with 8 pars and 4 blinders"
//   "8 x Martin MAC Aura"            (hung on a truss of their own)
//   "4 strobes on the floor"
//   "box truss with 12 SlimPAR Pro Q"
// parseRigText(text) -> { groups, notes }; buildRigItems(groups, rig) -> items.
import { newRigItem, lightsOnTruss, fixtureInfo, isTruss, respaceOnTruss } from "@/lib/lightingRig";

// ---- the fixture list: [pattern, kind, name]. First match wins, so the
// more particular names come before the plain words.
const F = (re, type, name) => ({ re, type, name });
export const FIXTURE_CATALOG = [
  // Chauvet Professional / DJ
  F(/rogue\s*r[123]x?\s*(spot)/i, "spot", "Chauvet Rogue Spot"), F(/rogue\s*r[123]x?\s*wash/i, "wash", "Chauvet Rogue Wash"), F(/rogue\s*r[123]x?\s*beam/i, "beam", "Chauvet Rogue Beam"),
  F(/rogue\s*outcast\s*\d?\s*(beam)/i, "beam", "Chauvet Rogue Outcast Beam"), F(/rogue\s*outcast.*wash/i, "wash", "Chauvet Rogue Outcast Wash"), F(/rogue\s*outcast/i, "spot", "Chauvet Rogue Outcast"),
  F(/maverick.*wash/i, "wash", "Chauvet Maverick Wash"), F(/maverick.*beam/i, "beam", "Chauvet Maverick Beam"), F(/maverick/i, "spot", "Chauvet Maverick"),
  F(/colou?rado.*(batten|bar)/i, "led_bar", "Chauvet COLORado Batten"), F(/colou?rado/i, "par", "Chauvet COLORado"),
  F(/colou?rdash.*(batten|bar)/i, "led_bar", "Chauvet COLORdash Batten"), F(/colou?rdash/i, "par", "Chauvet COLORdash Par"),
  F(/colou?r\s*band|colou?r\s*strip/i, "led_bar", "Chauvet COLORband"), F(/slim\s*par|ez\s*par|freedom\s*par/i, "par", "Chauvet SlimPAR"),
  F(/ovation.*(e-?\d|ellips|profile)/i, "spot", "Chauvet Ovation Ellipsoidal"), F(/ovation.*(f-?\d|fresnel)/i, "wash", "Chauvet Ovation Fresnel"), F(/ovation.*(b-?\d|batten|cyc)/i, "led_bar", "Chauvet Ovation Batten"), F(/ovation/i, "spot", "Chauvet Ovation"),
  F(/strike\s*(1|2|4|array|m)/i, "blinder", "Chauvet STRIKE"), F(/intimidator.*beam|intimidator.*hybrid/i, "beam", "Chauvet Intimidator Beam"), F(/intimidator.*wash/i, "wash", "Chauvet Intimidator Wash"), F(/intimidator/i, "spot", "Chauvet Intimidator Spot"),
  F(/shocker/i, "strobe", "Chauvet Shocker"),
  // Martin
  F(/mac\s*aura/i, "wash", "Martin MAC Aura"), F(/mac\s*quantum.*wash|mac\s*101|mac\s*\d+\s*wash/i, "wash", "Martin MAC Wash"),
  F(/mac\s*(viper|encore|ultra|quantum\s*profile|\d+\s*(profile|performance|spot))/i, "spot", "Martin MAC Profile"), F(/mac\s*axiom|mac\s*\d+\s*beam/i, "beam", "Martin MAC Beam"),
  F(/atomic\s*(3000|dot)?/i, "strobe", "Martin Atomic"), F(/rush\s*mh.*wash/i, "wash", "Martin Rush Wash"), F(/rush\s*mh.*beam/i, "beam", "Martin Rush Beam"), F(/rush\s*mh/i, "spot", "Martin Rush"),
  F(/era\s*\d+|martin\s*elp/i, "spot", "Martin ERA Profile"), F(/vdo|sceptron/i, "led_bar", "Martin VDO Sceptron"),
  // Robe
  F(/mega\s*pointe|\bpointe\b|spikie/i, "beam", "Robe Pointe"), F(/spiider|led\s*beam\s*\d+|ledbeam|ledwash|led\s*wash\s*\d+|robin\s*\d+\s*led\s*wash/i, "wash", "Robe Wash"),
  F(/bmfl|esprite|forte|t1\s*profile|robin\s*\w*\s*spot/i, "spot", "Robe Spot"), F(/tetra\s*\d?/i, "led_bar", "Robe Tetra"), F(/parfect/i, "par", "Robe ParFect"),
  // Elation
  F(/proteus\s*hybrid|smarty|platinum\s*beam|sniper/i, "beam", "Elation Beam"), F(/proteus\s*(rayzor|lucius|maximus|excalibur)?\s*wash|rayzor/i, "wash", "Elation Wash"),
  F(/proteus|artiste|fuze\s*(profile|spot)|platinum\s*spot|kl\s*profile/i, "spot", "Elation Spot"), F(/fuze\s*(wash|par)|kl\s*fresnel/i, "wash", "Elation Wash"),
  F(/six\s*bar|chorus\s*line|seven\s*batten/i, "led_bar", "Elation Bar"), F(/six\s*par|seven\s*par|opti\s*par/i, "par", "Elation Par"), F(/protron|paladin/i, "strobe", "Elation Strobe"),
  // ADJ
  F(/focus\s*(beam|flex)|vizi\s*beam/i, "beam", "ADJ Beam"), F(/hydro\s*wash|vizi\s*wash|focus\s*wash/i, "wash", "ADJ Wash"), F(/focus\s*spot|inno\s*pocket|vizi\s*spot|saber\s*spot|pin\s*spot/i, "spot", "ADJ Spot"),
  F(/mega\s*(hex\s*)?par|\d+p\s*hex|mega\s*tri\s*par/i, "par", "ADJ Par"), F(/ultra\s*bar|mega\s*bar|ultra\s*hex\s*bar/i, "led_bar", "ADJ Bar"),
  // ETC
  F(/source\s*(4|four).*par/i, "par", "ETC Source Four PAR"), F(/source\s*(4|four).*fresnel|fos\/?4.*fresnel/i, "wash", "ETC Fresnel"), F(/source\s*(4|four)|s4\b|lustr|colou?rsource\s*spot|fos\/?4/i, "spot", "ETC Source Four"),
  F(/colou?rsource\s*par|desire\s*d\d+/i, "par", "ETC ColorSource PAR"), F(/colou?rsource\s*cyc/i, "led_bar", "ETC ColorSource CYC"), F(/sola\s*wash/i, "wash", "High End SolaWash"), F(/sola\s*(spot|frame)|lonestar/i, "spot", "High End SolaSpot"),
  // Ayrton, GLP, Claypaky, Vari-Lite
  F(/karif|cobra|magic\s*dot/i, "beam", "Ayrton Beam"), F(/zonda/i, "wash", "Ayrton Zonda"), F(/magic\s*blade/i, "led_bar", "Ayrton MagicBlade"), F(/diablo|khamsin|perseo|domino|ghibli|mistral|ayrton/i, "spot", "Ayrton Profile"),
  F(/jdc\s*\d|jdc\s*line/i, "strobe", "GLP JDC"), F(/x4\s*bar/i, "led_bar", "GLP X4 Bar"), F(/impression\s*fr|fr\s*1/i, "beam", "GLP impression FR1"), F(/impression|glp\s*x[45]/i, "wash", "GLP impression"),
  F(/sharpy|mythos|xtylos/i, "beam", "Claypaky Beam"), F(/b-?eye/i, "wash", "Claypaky B-EYE"), F(/stormy/i, "strobe", "Claypaky Stormy"), F(/axcor|scenius|claypaky/i, "spot", "Claypaky Spot"),
  F(/vl\s*\d+\s*wash|vl\s*(3500|800|2500)/i, "wash", "Vari-Lite Wash"), F(/vl\s*\d+/i, "spot", "Vari-Lite Spot"),
  // Plain words, last
  F(/mini\s*brute|molefay|\d\s*-?\s*lite|dwe|audience\s*blinder|blinders?/i, "blinder", ""),
  F(/strobes?/i, "strobe", ""),
  F(/battens?|pixel\s*bars?|led\s*bars?|strip\s*lights?|light\s*bars?|cyc\s*lights?|\bbars?\b|\bstrips?\b/i, "led_bar", ""),
  F(/beams?\b/i, "beam", ""),
  F(/wash(es)?\b|fresnels?|flood(s)?/i, "wash", ""),
  F(/spots?\b|profiles?\b|ellipsoidals?|lekos?|\bers\b|follow\s*spots?|moving\s*heads?|movers?|movers?\b|intelligent/i, "spot", ""),
  F(/pars?\b|par\s*cans?|par\s*\d+|cans?\b|uplights?/i, "par", ""),
];

const NUM_WORDS = { a: 1, an: 1, one: 1, single: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, fifteen: 15, sixteen: 16, twenty: 20 };
const QTY = String.raw`(\d+|a|an|one|single|two|pair of|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|fifteen|sixteen|twenty)`;
const qtyOf = (s) => { const t = String(s || "").toLowerCase().replace(/\s*of$/, ""); return /^\d+$/.test(t) ? Number(t) : NUM_WORDS[t] || 1; };

// What kind of light a few words mean, and its name if it's a known model.
// Models it didn't know, once someone said what they are (kept on this device).
const KNOWN_KEY = "sp-fixture-kinds";
export function rememberedKinds() {
  try { return JSON.parse(localStorage.getItem(KNOWN_KEY) || "{}") || {}; } catch { return {}; }
}
export function rememberKind(name, type) {
  try { const m = rememberedKinds(); m[String(name).toLowerCase().trim()] = type; localStorage.setItem(KNOWN_KEY, JSON.stringify(m)); } catch { /* no storage */ }
}
export function fixtureOf(text) {
  const t = ` ${String(text || "")} `;
  const own = rememberedKinds()[cleanName(text).toLowerCase()];
  if (own) return { type: own, name: cleanName(text) };
  for (const f of FIXTURE_CATALOG) if (f.re.test(t)) return { type: f.type, name: f.name };
  return null;
}

const POS_WORDS = [
  ["front", /\b(front|downstage|ds|fohs?|foh)\b/i], ["back", /\b(back|rear|upstage|us)\b/i], ["mid", /\b(mid|middle|center|centre)\b/i],
  ["left", /\b(stage\s*left|sl|left)\b/i], ["right", /\b(stage\s*right|sr|right)\b/i], ["sides", /\b(side|sides)\b/i],
];
const posOf = (t) => (POS_WORDS.find(([, re]) => re.test(t)) || [null])[0];
const ftOf = (t, re) => { const m = String(t).match(re); return m ? Number(m[1]) : null; };
// Clean model words for a name: "6 Chauvet Rogue R2 Wash each" -> "Chauvet Rogue R2 Wash".
const cleanName = (t) => String(t || "")
  .replace(new RegExp(`^\\s*${QTY}\\s*(x|×)?\\s*`, "i"), "")
  .replace(/\b(each|(?:on|onto|to) (the|a|it|that|this)?\s*(floor|ground|deck|truss|pipe)|(?:on|onto|to) (?:it|there|that)|lights?|fixtures?|hung|hanging|across|along)\b/gi, " ")
  .replace(/\s+/g, " ").trim().replace(/^(x|×)\s*/i, "");

// One piece of a line: "7 par lights", "4 blinders on the floor", "Martin MAC Aura".
function fixturePiece(raw) {
  const t = String(raw || "").trim();
  if (!t) return null;
  const m = t.match(new RegExp(`^${QTY}\\s*(?:x|×)?\\s*(.*)$`, "i")) || t.match(/^(?:\(\s*(\d+)\s*\)|(\d+)\s*(?:x|×))\s*(.*)$/i);
  let qty = 1, rest = t;
  if (m) { qty = qtyOf(m[1] || m[2]); rest = m[m.length - 1]; }
  else { const end = t.match(/^(.*?)\s*(?:x|×)\s*(\d+)$/i); if (end) { qty = Number(end[2]); rest = end[1]; } }
  const kind = fixtureOf(rest);
  const name = cleanName(rest);
  return { qty: Math.max(1, Math.min(48, qty)), kind, name, floor: /\b(floor|ground|deck)\b/i.test(t), each: /\beach\b/i.test(t), text: t };
}

// The text -> groups: [{ truss: {count, kind, pos, lenFt, hFt} | null, floor, lights: [{qty, type, name, each, known}] }]
// and notes: lines it couldn't read.
export function parseRigText(text) {
  const groups = [], notes = [];
  const lines = String(text || "").split(/\n|;/).map((l) => l.trim()).filter(Boolean);
  // "add 4 pars to the truss", "put 4 spots on it": the verb isn't part of
  // the count (job 504).
  const LEAD = /^\s*(?:(?:and|also|then|plus)\s+)?(?:add|put|hang|place|stick|throw|mount)\s+(?:on\s+)?/i;
  // The truss group typed last, for lights that name no truss of their own.
  const lastTruss = () => { for (let i = groups.length - 1; i >= 0; i--) if (groups[i].truss) return i; return null; };
  for (const raw of lines) {
    const line = raw.replace(LEAD, "");
    // "truss with ..." / "2 box trusses 30 ft at 20 ft with ..."
    // Trusses, and pipes (job 501): "pipe" / "lighting pipe".
    const tm = line.match(new RegExp(`^(?:${QTY}\\s+)?(.*?)\\b(box|square|circle|circular|round|straight)?\\s*(truss(?:es|'s)?|pipes?)\\b(.*)$`, "i"));
    // "4 pars on the truss": lights for the truss before it, not 4 trusses.
    if (tm && fixtureOf(tm[2] || "")) {
      const p = fixturePiece(`${tm[1] || ""} ${tm[2]}`);
      const li = lastTruss();
      const light = { qty: p.qty, type: p.kind.type, name: p.kind.name || "", label: p.kind.name ? p.name : "", each: /\beach\b/i.test(line) };
      if (li !== null) groups[li].lights.push(light);
      // No truss typed: onto the one already on the stage (job 504), else a new one.
      else groups.push({ onto: true, auto: true, truss: { count: 1, kind: /pipe/i.test(tm[4] || "") ? "truss_pipe" : "truss_straight", pos: posOf(line), lenFt: null, hFt: null }, lights: [light] });
      continue;
    }
    if (tm) {
      const before = `${tm[2] || ""}`;
      const after = tm[5] || "";
      const withAt = after.search(/\bwith\b|:/i);
      const spec = `${before} ${withAt >= 0 ? after.slice(0, withAt) : after}`;
      const lightsText = withAt >= 0 ? after.slice(withAt).replace(/^\s*(with|:)\s*/i, "") : "";
      const count = tm[1] ? qtyOf(tm[1]) : 1;
      const word = tm[4] || "";
      const kind = /pipe/i.test(word) ? "truss_pipe" : /box|square/i.test(tm[3] || spec) ? "truss_box" : /circle|circular|round/i.test(tm[3] || spec) ? "truss_circle" : "truss_straight";
      const lenFt = ftOf(spec, /(\d+(?:\.\d+)?)\s*(?:ft|feet|foot|')\s*(?:long|wide|truss)?(?!\s*(?:high|tall|up|trim))/i);
      const hFt = ftOf(`${spec} ${line}`, /(?:at|trim(?:med)?(?:\s*at)?|height|@)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')?|(\d+(?:\.\d+)?)\s*(?:ft|feet|')\s*(?:high|up|tall|trim)/i) ?? ftOf(`${spec} ${line}`, /(\d+(?:\.\d+)?)\s*(?:ft|feet|')\s*(?:high|up|tall|trim)/i);
      // "(par, wash) x 4": the pattern written out (job 499).
      const expanded = lightsText.replace(/\(([^)]+)\)\s*(?:x|×|times)\s*(\d+)/gi, (m, inner, n) => Array.from({ length: Math.min(24, Number(n)) }, () => inner).join(", "))
        .replace(/\b(alternating|alternate|alternated|in between|between them|mixed|in order|then|left to right|stage left to right)\b/gi, (w) => (/then/i.test(w) ? "," : " "));
      const lights = expanded.split(/\s*(?:,|\band\b|&|\bplus\b|\+)\s*/i).map(fixturePiece).filter(Boolean);
      // In the order typed when it reads like a list of lights one by one
      // ("par, wash, par, wash", a pattern, "then", "in order", ":"), else
      // mixed evenly along the truss ("4 pars and 4 washes").
      const kinds = lights.filter((l) => l.kind).map((l) => l.kind.type + (l.kind.name || ""));
      const inOrder = /\(|\bthen\b|in order|left to right|:/i.test(lightsText) || new Set(kinds).size < kinds.length || (lights.length > 2 && lights.every((l) => l.qty === 1));
      const each = /\beach\b/i.test(lightsText);
      lights.forEach((l) => { if (each) l.each = true; });
      lights.filter((l) => !l.kind).forEach((l) => notes.push({ text: l.text, qty: l.qty, name: l.name, group: groups.length, each }));
      groups.push({ order: inOrder ? "seq" : "mix", truss: { count: Math.min(12, count), kind, pos: posOf(`${before} ${spec}`), lenFt, hFt }, lights: lights.filter((l) => l.kind).map((l) => ({ qty: l.qty, type: l.kind.type, name: l.kind.name || "", label: l.kind.name ? l.name : "", each: l.each })) });
      continue;
    }
    // A line of lights: "8 x Martin MAC Aura", "4 blinders on the floor, 6 pars"
    const pieces = line.split(/\s*(?:,|\band\b|&|\bplus\b|\+)\s*(?=(?:\d|a\b|an\b|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|twelve\b|[a-z]))/i).map(fixturePiece).filter(Boolean);
    const known = pieces.filter((p) => p.kind);
    const li = lastTruss();
    pieces.filter((p) => !p.kind).forEach((p) => notes.push({ text: p.text, qty: p.qty, name: p.name, floor: p.floor, pos: posOf(line), group: p.floor ? null : li }));
    if (!known.length) continue;
    const floor = known.filter((p) => p.floor), hung = known.filter((p) => !p.floor);
    const toLight = (p) => ({ qty: p.qty, type: p.kind.type, name: p.kind.name || "", label: p.kind.name ? p.name : "", each: false });
    if (floor.length) groups.push({ truss: null, floor: true, pos: posOf(line), lights: floor.map(toLight) });
    // Hung lights with no truss of their own (job 504): onto the truss typed
    // above them, else the one already on the stage, else a new truss.
    if (hung.length && li !== null) groups[li].lights.push(...hung.map(toLight));
    else if (hung.length) groups.push({ onto: true, truss: { count: 1, kind: "truss_straight", pos: posOf(line), lenFt: null, hFt: ftOf(line, /(?:at|trim(?:med)?(?:\s*at)?|@)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')/i) }, auto: true, lights: hung.map(toLight) });
  }
  return { groups, notes };
}

// The unknown models with the kind someone picked (answers: { index: type })
// -> groups to build: onto the truss their line named, else their own truss
// (or the floor).
export function withAnswers({ groups, notes }, answers) {
  const out = groups.map((g) => ({ ...g, lights: [...g.lights] }));
  notes.forEach((n, i) => {
    const type = answers?.[i];
    if (!type) return;
    const light = { qty: n.qty, type, name: n.name, label: n.name, each: !!n.each };
    if (n.group !== null && out[n.group]) out[n.group].lights.push(light);
    else if (n.floor) out.push({ truss: null, floor: true, pos: n.pos, lights: [light] });
    else out.push({ onto: true, truss: { count: 1, kind: "truss_straight", pos: n.pos, lenFt: null, hFt: null }, auto: true, lights: [light] });
  });
  return out;
}

// The lights for truss k of a group, in the order they hang (job 499):
// "each" -> all of them on every truss, otherwise shared out; then either in
// the order typed or mixed evenly (4 pars + 3 washes -> P W P W P W P).
export function trussSequence(g, k = 0) {
  const n = g.truss ? g.truss.count : 1;
  // A pattern typed in order goes on every truss of the group.
  const mine = g.lights.map((l) => ({ ...l, qty: l.each || g.order === "seq" ? l.qty : Math.floor(l.qty / n) + (k < l.qty % n ? 1 : 0) })).filter((l) => l.qty > 0);
  const slot = (l) => ({ type: l.type, ...(l.label ? { group: l.label } : {}) });
  if (g.order === "seq") return mine.flatMap((l) => Array.from({ length: l.qty }, () => slot(l)));
  const marks = mine.flatMap((l, j) => Array.from({ length: l.qty }, (_, i) => ({ at: (i + 0.5) / l.qty, j, l })));
  return marks.sort((a, b2) => a.at - b2.at || a.j - b2.j).map((m) => slot(m.l));
}

// How many trusses, all told, for a one-line summary.
export function rigTextSummary(groups, stageHasTruss = false) {
  const trusses = groups.reduce((n, g) => n + (g.truss && !(g.onto && stageHasTruss) ? g.truss.count : 0), 0);
  const lights = groups.reduce((n, g) => n + (g.truss ? Array.from({ length: g.truss.count }, (_, k) => trussSequence(g, k).length).reduce((a, b) => a + b, 0) : g.lights.reduce((m, l) => m + l.qty, 0)), 0);
  return { trusses, lights };
}

// Groups -> 3D stage items (trusses, the lights hung on them, floor lights).
// Trusses with no place named spread from the back to the front.
export function buildRigItems(groups, rig) {
  const W = rig?.width_ft || 32, D = rig?.depth_ft || 24;
  const items = [];
  const work = { ...rig, items: [...(rig?.items || [])] };
  const flat = [];
  // Lights for a truss already on the stage (job 504): hung on it, and all its
  // lights re-spaced evenly. Which one: the one their line names (front, back,
  // left, right, middle), else the truss added last.
  const onStage = (rig?.items || []).filter((i) => isTruss(i.type));
  const hostFor = (pos) => {
    if (!onStage.length) return null;
    const by = (f) => onStage.reduce((a, b) => (f(b) > f(a) ? b : a));
    const cur = (t) => work.items.find((i) => i.id === t.id) || t;
    const t = pos === "front" ? by((i) => i.y) : pos === "back" ? by((i) => -i.y) : pos === "left" ? by((i) => -i.x) : pos === "right" ? by((i) => i.x) : pos === "mid" ? by((i) => -Math.abs(i.y - 0.5)) : onStage[onStage.length - 1];
    return cur(t);
  };
  const moved = {}, hosts = [], hung = new Set();
  groups.forEach((g) => {
    if (!g.truss || !g.onto) return;
    const host = hostFor(g.truss.pos);
    if (!host) return;
    hung.add(g);
    const seq = trussSequence({ ...g, truss: { ...g.truss, count: 1 } }, 0);
    if (!seq.length) return;
    const fresh = lightsOnTruss(host, seq, seq.length, work);
    fresh.forEach((lit) => { items.push(lit); work.items.push(lit); });
    const fix = respaceOnTruss(host, host.len, work.items.filter((i) => i.on === host.id), work);
    work.items = work.items.map((i) => (fix[i.id] ? { ...i, ...fix[i.id] } : i));
    items.forEach((it, n) => { if (fix[it.id]) items[n] = { ...it, ...fix[it.id] }; });
    Object.entries(fix).forEach(([id, v]) => { if (!fresh.some((f) => f.id === id)) moved[id] = v; });
    if (!hosts.includes(host.id)) hosts.push(host.id);
  });
  groups.forEach((g) => {
    if (!g.truss || hung.has(g)) return;
    for (let k = 0; k < g.truss.count; k++) flat.push({ g, k });
  });
  const unplaced = flat.filter(({ g }) => !g.truss.pos);
  const autoY = (i, n) => (n === 1 ? 0.4 : 0.2 + (0.6 * i) / (n - 1));
  let autoN = 0;
  const sides = { left: 0, right: 0 };
  flat.forEach(({ g, k }) => {
    const t = g.truss;
    const truss = newRigItem(t.kind, work);
    truss.h = Math.max(0, Math.min(80, t.hFt ?? 18));
    const defLen = t.kind === "truss_straight" || t.kind === "truss_pipe" ? 0.7 : t.kind === "truss_box" ? 0.5 : 0.35;
    truss.len = t.lenFt ? Math.max(0.05, Math.min(1.5, t.lenFt / W)) : defLen;
    let pos = t.pos;
    if (pos === "sides") pos = k % 2 === 0 ? "left" : "right";
    if (pos === "front") { truss.x = 0.5; truss.y = 0.82 - 0.12 * k; }
    else if (pos === "back") { truss.x = 0.5; truss.y = 0.18 + 0.12 * k; }
    else if (pos === "mid") { truss.x = 0.5; truss.y = 0.5 + 0.12 * (k - (t.count - 1) / 2); }
    else if (pos === "left" || pos === "right") {
      const s = sides[pos]++;
      truss.x = pos === "left" ? 0.04 + 0.06 * s : 0.96 - 0.06 * s; truss.y = 0.5; truss.rot = 90;
      if (!t.lenFt) truss.len = Math.min(1.2, (0.75 * D) / W);
    } else { truss.x = 0.5; truss.y = autoY(autoN++, unplaced.length); }
    truss.y = Math.max(0.05, Math.min(0.95, truss.y));
    items.push(truss); work.items.push(truss);
    // Lights on it, one per spot along it, in order or mixed (job 499).
    const seq = trussSequence(g, k);
    if (seq.length) lightsOnTruss(truss, seq, seq.length, work).forEach((lit) => { items.push(lit); work.items.push(lit); });
  });
  // Lights on the floor: a row along the front edge (or back), across the stage.
  groups.filter((g) => g.floor).forEach((g) => {
    const all = g.lights.flatMap((l) => Array.from({ length: l.qty }, () => l));
    const y = g.pos === "back" ? 0.08 : 0.94;
    all.forEach((l, i) => {
      const it = { ...newRigItem(l.type, work), x: all.length === 1 ? 0.5 : 0.08 + (0.84 * i) / (all.length - 1), y, h: 0, color: fixtureInfo(l.type)?.color || "#FFFFFF", ...(l.label ? { group: l.label } : {}) };
      items.push(it); work.items.push(it);
    });
  });
  // Lights already on the stage that moved over, and the trusses that got new
  // lights, ride along on the list.
  items.moved = moved; items.hosts = hosts;
  return items;
}
