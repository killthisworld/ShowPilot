import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Tag, Music2, Power, FlipVertical2, UserRound, ChevronUp, ChevronDown, ChevronRight, ChevronLeft, Undo2, Redo2, Copy, Trash2, RotateCw, RotateCcw, Minus, Plus, Move, Check, Lightbulb, Wand2, AlignHorizontalSpaceAround, AlignVerticalJustifyCenter, AlignHorizontalJustifyCenter } from "lucide-react";
import { SCENE_MONO } from "@/lib/sceneStyle";
import RigTyper from "@/components/showpilot/RigTyper";
import FixtureIcon, { hasFixtureIcon } from "@/components/showpilot/FixtureIcon";

// The picture for a group on the Rig tab (job 500): its kind, a truss for "Truss".
const groupIcon = (g) => { const t = g.named ? g.kind : g.type === "truss" ? "truss_straight" : g.type === "pipe" ? "truss_pipe" : g.type; return hasFixtureIcon(t) ? t : null; };
import { TRUSS_TYPES, FIXTURE_TYPES, RIG_COLORS, isTruss, isPerson, isRiser, isLight, isInstrument, isScreen, spinsFully, newRigItem, normalizeRig, rigTypeLabel, lightsOnTruss, rigGroups, rigNamedGroups, newRigId, trussToStage, stageToTruss, snapPlace, alignItems, respaceOnTruss, actFit } from "@/lib/lightingRig";
import { MOTIONS, LOOK_KEYS, lookFromKeys, lookFromCue, keysFromCue, cueSteps, newStageCue, cueSecs } from "@/lib/cueLooks";
import { STAGE_POSITIONS } from "@/lib/stagePositions";
import { stageIconSvg } from "@/lib/stageIcons";
import { CueRow, useCuePlayer } from "@/components/showpilot/CueRow";
import { normalizeCueSheet } from "@/lib/cueSheet";
import { useMyStageColors } from "@/components/showpilot/StagePlotView";
import { actMembers3D } from "@/components/showpilot/LdStageWindow";
import { useLdBands, useLdStages, isBandItem, isLightsItem } from "@/lib/ldStages";
import RigLayer from "@/components/showpilot/RigLayer";
import useRigThumbs from "@/components/showpilot/RigThumbs";

const Stage3D = lazy(() => import("@/components/showpilot/Stage3D"));
// Job 407: the lighting tech's green throughout (was amber); "amber" kept as
// the accent's name.
const MA = { bg: "#141414", panel: "#1b1b1b", key: "#262626", line: "#333", amber: "#8CFF3D", cyan: "#3DD6F5", green: "#8CFF3D" };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const norm360 = (r) => ((r % 360) + 360) % 360;

// Rig the stage (jobs 383, 387): the LD builds the venue's stage in 3D.
//  - Add a truss or light: it lands in hand (grey). Drag it, or tap the stage
//    where it goes; tap it again (or Place) and it's placed (green).
//  - Tap something placed: Move, Duplicate, Delete, Place - and on a truss,
//    Add lights (what kind, how many) hung along it, in hand to move, tilt and
//    turn together, then tap to place.
//  - Dragging anything placed just moves it; let go and it's placed.
//  - CUES: the LD's own cues for the stage - set a look on every cue and run
//    through them on the rig. (An act's cue sheet is apart from the stage,
//    job 443.)
// onSave({ name, rig, acts }) - acts only when act cue sheets were changed.
// saveParts (job 407): Save opens a small window - save the lights (to the
// venue's stage), the band (to an artist template), or both, risers with
// them or not - and onSave also gets { parts: { lights, band, risers },
// artist }. The LD's saved bands can be loaded onto the stage (PEOPLE).
export default function StageBuilder({
  name: startName = "", rig: start, members = [], acts = null, startAct = 0, startTab = "rig",
  onSave, onClose, saving = false, title = "RIG THE STAGE", nameLabel = "Stage name (e.g. the venue)",
  saveParts = false,
  offerTemplates = true, // an empty stage offers the LD's saved stages (job 431); not for a band
  // An act adding its own gear to the venue's stage (job 505): `locked` are
  // the venue's items (gray; can't be picked, moved or deleted); the act gets
  // their own lighting - truss, screens, lights, risers - no people or cues.
  locked = null, actMode = false,
}) {
  const lockedIds = useMemo(() => new Set([].concat(locked || [])), [locked]);
  const isLocked = (i) => lockedIds.has(typeof i === "string" ? i : i.id);
  // A missing name (an event with no venue yet) starts empty, not null: a
  // null name crashed the builder so the stage never opened (job 433).
  const [name, setName] = useState(startName || "");
  const [rig, setRigNow] = useState(() => normalizeRig(start));
  // The edit box's height over the stage (job 405): the stage fits itself
  // above it. Job 450: one ref for good - a new one every render reset the
  // height to 0, so the stage never moved.
  const [boxH, setBoxH] = useState(0);
  const boxObs = useRef(null);
  const boxRef = useCallback((el) => {
    boxObs.current?.disconnect();
    boxObs.current = null;
    if (!el) { setBoxH(0); return; }
    const ro = new ResizeObserver(() => setBoxH(Math.round(el.getBoundingClientRect().height || 0)));
    ro.observe(el);
    boxObs.current = ro;
  }, []);
  // Undo / redo (job 388): every change to the rig goes through here. Quick
  // runs of changes (a slider, typing a name) count as one step.
  const hist = useRef({ past: [], future: [], at: 0 });
  const [, bump] = useState(0);
  const setRig = (fn) => setRigNow((prev) => {
    const next = typeof fn === "function" ? fn(prev) : fn;
    if (next === prev) return prev;
    const h = hist.current;
    const now = Date.now();
    if (!(h.past.length && now - h.at < 350)) h.past = [...h.past.slice(-79), prev];
    h.at = now;
    h.future = [];
    return next;
  });
  const [sel, setSel] = useState([]);
  const [moving, setMoving] = useState(false); // the picked ones are in hand (grey)
  const [adding, setAdding] = useState(null); // { type, count } - lights onto a truss
  const [typing, setTyping] = useState(false); // Type your rig (job 497)
  const [tab, setTab] = useState(startTab); // rig | cues
  // On a phone the rig side is two short panes, RIG and PEOPLE, so nothing
  // needs a long scroll; a computer shows both at once (job 401).
  const [rigPane, setRigPane] = useState("rig");
  const [sheets, setSheets] = useState(() => (acts || []).map((a) => a?.lighting_cues || null));
  const [touchedActs, setTouchedActs] = useState(false);
  // The CUES tab is the LD's own stage cues only (job 443): an act's cue
  // sheet lives on its own, from the cue sheet icon on the event. On an
  // event, the act picked here is the one standing on the stage.
  const src = "stage";
  const [actAt, setActAt] = useState(acts && acts.length ? clamp(startAct, 0, acts.length - 1) : 0);
  const [cueAt, setCueAt] = useState(-1);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null); // a new stage cue, until Save
  const [play, startPlay, stopPlay, plays] = useCuePlayer();
  const [newPerson, setNewPerson] = useState({ name: "", part: "", alone: false }); // alone: an instrument with no one at it (job 395)
  // All the lights off (job 392), kept with the stage (job 422) so its
  // saved picture shows it the same way.
  const rigDark = !!rig.dark;
  const setRigDark = (f) => setRig((r) => { const d = typeof f === "function" ? f(!!r.dark) : f; const { dark, ...rest } = r; return d ? { ...rest, dark: true } : rest; });
  const colors = useMyStageColors();
  const dragFromPlaced = useRef(false);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const items = rig.items;
  // An empty stage starts from one of the LD's saved stages, or from
  // scratch (job 431).
  const [savedStages] = useLdStages();
  const [scratch, setScratch] = useState(false);
  const offering = !rig.items.length && !scratch && offerTemplates && (savedStages || []).some((s) => s.hasRig);
  const offerList = useMemo(() => (offering ? (savedStages || []).filter((s) => s.hasRig) : []), [offering, savedStages]);
  const [tplThumbs, tplDrawer] = useRigThumbs(offerList); // their 3D pictures, as on Rig the stage
  const loadTemplate = (s) => {
    const t = normalizeRig(s.rig);
    setRig((r) => ({ ...t, cues: (r.cues || []).length ? r.cues : t.cues }));
    // The stage takes the template's name (job 458), not the venue's.
    if (s.name) setName(s.name);
    pick([]);
  };
  // The Save window (job 407): what to save, and the band's artist name.
  const [saveWin, setSaveWin] = useState(null);
  const lastArtist = useRef("");
  const [savedBands, reloadBands] = useLdBands(saveParts);
  const openSave = () => setSaveWin({
    lights: items.some(isLightsItem) || !items.some(isBandItem), band: items.some(isBandItem), risers: items.some((i) => isRiser(i.type)), artist: lastArtist.current,
  });
  const doSave = async () => {
    const w = saveWin;
    if (!w || (!w.lights && !w.band) || (w.band && !w.artist.trim())) return;
    setSaveWin(null);
    if (w.band) lastArtist.current = w.artist.trim();
    await onSave({ name: name.trim(), rig, parts: { lights: w.lights, band: w.band, risers: w.risers }, artist: w.artist.trim(), ...(touchedActs ? { acts: (acts || []).map((a, i) => ({ ...a, lighting_cues: sheets[i] })) } : {}) });
    if (w.band) reloadBands();
  };
  // A saved band onto this stage: in place of the people and instruments on
  // it now (their risers come too, in place of these).
  const loadBand = (b) => {
    const bandRisers = b.rig.items.some((i) => isRiser(i.type));
    const copy = b.rig.items.filter((i) => isBandItem(i) || isRiser(i.type)).map((i) => ({ ...i, id: newRigId() }));
    setRig((r) => ({ ...r, items: [...r.items.filter((i) => !isBandItem(i) && !(bandRisers && isRiser(i.type))), ...copy] }));
    pick([]);
  };
  const picked = useMemo(() => items.filter((i) => sel.includes(i.id)), [items, sel]);
  const one = picked.length === 1 ? picked[0] : null;
  const lights = picked.filter((i) => isLight(i.type));
  const aimable = picked.filter((i) => !isPerson(i.type) && !isRiser(i.type) && !isInstrument(i.type)); // tilt and height
  const people = items.filter((i) => isPerson(i.type));
  const gear = items.filter((i) => isInstrument(i.type)); // instruments with no one at them (job 394)
  const partLabel = (part) => STAGE_POSITIONS.find((p) => p.key === part)?.label || "Instrument";
  const addInstrument = (part) => addItems([{ ...newRigItem("instrument", rig), x: 0.7, y: 0.6, part, color: partColor(part) }]);
  const partColor = (part) => STAGE_POSITIONS.find((p) => p.key === part)?.color || "#E5E7EB";
  // Someone on the stage (job 389): Bob on drums, or just Bob.
  const canAdd = newPerson.alone ? !!newPerson.part : !!newPerson.name.trim();
  const addPerson = () => {
    if (!canAdd) return;
    if (newPerson.alone) addInstrument(newPerson.part);
    else addItems([{ ...newRigItem("person", rig), x: 0.5, y: 0.6, label: newPerson.name.trim(), part: newPerson.part, color: partColor(newPerson.part) }]);
    setNewPerson((p) => ({ name: "", part: "", alone: p.alone }));
  };
  const patchMany = (ids, fn) => setRig((r) => ({ ...r, items: r.items.map((i) => (ids.includes(i.id) ? { ...i, ...fn(i) } : i)) }));
  const patch = (id, p) => patchMany([id], () => p);
  const pick = (ids, inHand = false) => { setSel(ids); setMoving(inHand && ids.length > 0); setAdding(null); };
  const addItems = (list) => { setRig((r) => ({ ...r, items: [...r.items, ...list] })); pick(list.map((i) => i.id), true); setTab("rig"); };
  const add = (type) => addItems([newRigItem(type, rig)]);
  // Band gear at its real size (job 505), in the act's color.
  // Will the act's lighting fit (job 505): too wide, off the edge, or into
  // the venue's own truss, screens or risers.
  const fit = useMemo(() => (actMode ? actFit(rig, lockedIds) : []), [actMode, rig, lockedIds]);
  // A truss goes with its lights; a copy of a truss brings copies of them.
  const remove = () => { const gone = [...sel, ...hungOn(sel)]; setRig((r) => ({ ...r, items: r.items.filter((i) => !gone.includes(i.id)) })); pick([]); };
  const duplicate = () => {
    const ids = {};
    picked.forEach((i) => { ids[i.id] = newRigId(); });
    const shift = (i) => ({ x: clamp(i.x + 0.06, 0, 1), y: clamp(i.y + 0.04, 0, 1) });
    const copies = picked.map((i) => ({ ...i, id: ids[i.id], ...shift(i), ...(i.on && ids[i.on] ? { on: ids[i.on] } : {}) }));
    const kids = items.filter((i) => i.on && ids[i.on] && !ids[i.id]).map((i) => ({ ...i, id: newRigId(), on: ids[i.on], ...shift(i) }));
    setRig((r) => ({ ...r, items: [...r.items, ...copies, ...kids] }));
    pick(copies.map((i) => i.id), true);
    setTab("rig");
  };
  const place = () => pick([]);
  const hangLights = () => {
    if (!one || !isTruss(one.type) || !adding) return;
    const name = String(adding.name || "").trim();
    // A pattern (job 499): the kinds in order, repeated, one per spot.
    const seq = adding.mode === "pattern" ? Array.from({ length: adding.count }, () => adding.pattern || []).flat().slice(0, 48) : null;
    if (seq && !seq.length) return;
    addItems(lightsOnTruss(one, seq || adding.type, adding.count, rig).map((l) => (name ? { ...l, group: name } : l)));
  };
  // Lights hung on these trusses (job 388): they move, turn, rise and go with them.
  const hungOn = (ids, list = items) => list.filter((i) => i.on && ids.includes(i.on) && !ids.includes(i.id)).map((i) => i.id);
  const nudge = (k, by, lo, hi) => setRig((r) => {
    const W = r.width_ft, D = r.depth_ft;
    const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
    const out = {};
    sel.forEach((id) => {
      const t = byId[id];
      if (!t) return;
      // Trusses turn, tilt and roll all the way round (job 392); lights tilt to 90.
      const round = k === "rot" || ((k === "tilt" || k === "roll") && spinsFully(t.type));
      const v = (t[k] || 0) + by;
      out[id] = { [k]: !round ? clamp(v, lo, hi) : k === "rot" ? norm360(v) : ((((v + 180) % 360) + 360) % 360) - 180 };
      const kids = r.items.filter((i) => i.on === id && !sel.includes(i.id));
      kids.forEach((c) => {
        if (k === "h") out[c.id] = { h: clamp((c.h || 0) + (out[id].h - (t.h || 0)), 0, 80) };
        else if (k === "rot" || k === "tilt" || k === "roll") {
          // Where it hangs on the truss stays put as the truss turns, tilts
          // or rolls (jobs 388, 398): into the truss's frame and back out.
          const local = stageToTruss(t, [(c.x - t.x) * W, (c.h || 0) - (t.h || 0), (c.y - t.y) * D]);
          const [dx, dy, dz] = trussToStage({ ...t, ...out[id] }, local);
          out[c.id] = { x: clamp(t.x + dx / W, -0.5, 1.5), y: clamp(t.y + dz / D, -0.5, 1.5), h: clamp((t.h || 0) + dy, 0, 80), ...(k === "rot" ? { rot: norm360((c.rot || 0) + by) } : {}) };
        }
      });
    });
    return { ...r, items: r.items.map((i) => (out[i.id] ? { ...i, ...out[i.id] } : i)) };
  });
  // A truss's length (jobs 502, 503): its lights re-spread evenly along it
  // (a circle: around it; a box: along each face), however far it's changed.
  const setLength = (id, len) => setRig((r) => {
    const t = r.items.find((i) => i.id === id);
    if (!t) return r;
    const out = { [id]: { len }, ...(isTruss(t.type) ? respaceOnTruss(t, len, r.items.filter((c) => c.on === id), r) : {}) };
    return { ...r, items: r.items.map((i) => (out[i.id] ? { ...i, ...out[i.id] } : i)) };
  });
  // Type the height (job 491): every picked one goes to that height, lights
  // hung on a picked truss rise or drop with it.
  const setHeight = (v) => {
    const want = clamp(Math.round((Number(v) || 0) * 2) / 2, 0, 80);
    setRig((r) => {
      const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
      const out = {};
      sel.forEach((id) => {
        const t = byId[id];
        if (!t || isPerson(t.type) || isRiser(t.type) || isInstrument(t.type)) return;
        out[id] = { h: want };
        r.items.filter((c) => c.on === id && !sel.includes(c.id)).forEach((c) => { out[c.id] = { h: clamp((c.h || 0) + want - (t.h || 0), 0, 80) }; });
      });
      return { ...r, items: r.items.map((i) => (out[i.id] ? { ...i, ...out[i.id] } : i)) };
    });
  };
  // Align (job 491): the picked ones in a row, a column, or spaced evenly;
  // lights hung on a picked truss move with it.
  const align = (how) => {
    const list = picked.filter((i) => !(i.on && sel.includes(i.on)));
    const at = alignItems(list, how);
    setRig((r) => ({ ...r, items: r.items.map((i) => {
      if (at[i.id]) return { ...i, ...at[i.id] };
      const host = i.on && at[i.on] ? r.items.find((t) => t.id === i.on) : null;
      return host ? { ...i, x: clamp(i.x + at[i.on].x - host.x, -0.5, 1.5), y: clamp(i.y + at[i.on].y - host.y, -0.5, 1.5) } : i;
    }) }));
  };
  const undo = () => {
    const h = hist.current;
    if (!h.past.length) return;
    const prev = h.past[h.past.length - 1];
    h.past = h.past.slice(0, -1);
    h.future = [rig, ...h.future];
    h.at = 0;
    setRigNow(prev);
    setSel((s) => s.filter((id) => prev.items.some((i) => i.id === id)));
    setAdding(null);
    bump((n) => n + 1);
  };
  const redo = () => {
    const h = hist.current;
    if (!h.future.length) return;
    const next = h.future[0];
    h.future = h.future.slice(1);
    h.past = [...h.past, rig];
    h.at = 0;
    setRigNow(next);
    setSel((s) => s.filter((id) => next.items.some((i) => i.id === id)));
    setAdding(null);
    bump((n) => n + 1);
  };
  const canUndo = hist.current.past.length > 0;
  const canRedo = hist.current.future.length > 0;
  // Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z (or Ctrl+Y) - not while typing.
  const keysRef = useRef({});
  keysRef.current = { undo, redo };
  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || /INPUT|TEXTAREA/.test(e.target?.tagName || "")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); keysRef.current.undo(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); keysRef.current.redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // --- Taps and drags from the stage. ---
  const onTapItem = (id, x, y) => {
    // Someone in hand, tapped onto a riser: they go up there (job 393).
    const tapped = items.find((i) => i.id === id);
    if (moving && sel.length && !sel.includes(id) && tapped && isRiser(tapped.type) && typeof x === "number") return onTapDeck(x, y);
    if (sel.includes(id) && moving) return place(); // tap it again: placed
    if (sel.includes(id)) return sel.length > 1 ? pick([id]) : pick([]);
    pick([id]);
  };
  const onTapDeck = (x, y) => {
    if (moving && sel.length && x !== null) {
      // Tap where it goes: the picked ones move there together.
      let cx = picked.reduce((n, i) => n + i.x, 0) / picked.length;
      let cy = picked.reduce((n, i) => n + i.y, 0) / picked.length;
      // One truss / screen: click to place, lined up with the stage and the
      // rest of the rig (job 399).
      // Anything else lines up too (job 491), not a light hung on a truss.
      if (one && !one.on) { const sn = snapPlace(x, y, rig, [...sel, ...hungOn(sel)], one); x = sn.x; y = sn.y; cx = one.x; cy = one.y; }
      patchMany([...sel, ...hungOn(sel)], (i) => ({ x: clamp(i.x + x - cx, i.on ? -0.5 : 0, i.on ? 1.5 : 1), y: clamp(i.y + y - cy, i.on ? -0.5 : 0, i.on ? 1.5 : 1) }));
      return;
    }
    pick([]);
  };
  const onDragStart = (id) => {
    const inGroup = sel.includes(id);
    dragFromPlaced.current = !(inGroup && moving);
    if (!inGroup) setSel([id]);
    setAdding(null);
    setMoving(true);
  };
  const onMoveItems = (list) => {
    const at = Object.fromEntries(list.map((p) => [p.id, p]));
    setRig((r) => ({ ...r, items: r.items.map((i) => (at[i.id] ? { ...i, x: at[i.id].x, y: at[i.id].y } : i)) }));
    // Something already placed, dragged and let go: placed where it landed.
    if (dragFromPlaced.current) setMoving(false);
  };

  // --- Cues (job 389): tap a cue and it plays through once - its row fills
  // left to right for its length - then stops. Swipe a cue left to delete it.
  const stageCues = rig.cues || [];
  const actSheet = useMemo(() => (typeof src === "number" ? normalizeCueSheet(sheets[src]) : null), [sheets, src]);
  const steps = useMemo(() => (actSheet ? cueSteps(actSheet) : []), [actSheet]);
  const isAct = typeof src === "number";
  const list = isAct ? steps : stageCues;
  // The cue being edited: a new one (draft) or the one picked.
  const cur = draft || (cueAt >= 0 ? list[cueAt] : null);
  const curKeys = !cur ? {} : draft ? draft.keys : isAct ? (cur.cue.keys || keysFromCue(cur.cue, cur.song)) : cur.keys || {};
  const curColor = !cur ? "" : draft ? draft.color : isAct ? (cur.cue.keys ? cur.cue.color : "") || "" : cur.color || "";
  const secsOf = (c) => (!c ? 8 : c === draft || !isAct ? c.secs || 8 : cueSecs(c.cue.secs, c.song.bpm));
  // A cue's look, on its lights (none picked = all) with its fade in (job 393).
  const lookOf = (c) => {
    if (!c) return null;
    const own = c === draft || !isAct;
    const base = own ? lookFromKeys(c.keys || {}, c.color, c.bpm) : c.cue.keys ? lookFromCue(c.cue, c.song) : c.look;
    const q = own ? c : c.cue;
    return { ...base, only: q.lights && q.lights.length ? q.lights : null, fadeIn: Number(q.fadeIn) || 0, motion: q.motion || "", speed: Number(q.speed) || 1 };
  };
  const playing = play ? (play.i === "draft" ? draft : list[play.i]) : null;
  // Every cue playing, together (job 421): each its own look and fade in.
  const look = useMemo(() => plays.map((p) => {
    const lk = lookOf(p.i === "draft" ? draft : list[p.i]);
    return lk && { ...lk, key: p.key, startAt: p.at };
  }).filter(Boolean), [plays, draft, rig, sheets, src]); // eslint-disable-line react-hooks/exhaustive-deps
  const playOf = (i) => plays.find((p) => p.i === i) || null;
  // Tapping a cue plays it along with any already playing; tapping a playing
  // cue stops it (job 421). Its arrow opens its settings (job 398).
  const playCue = (i) => {
    if (draft) { setDraft(null); stopPlay("draft"); }
    if (cueAt !== i) setEditing(false);
    setCueAt(i);
    if (playOf(i)) stopPlay(i); else startPlay(i, secsOf(list[i]));
  };
  const toggleEdit = (i) => { setDraft(null); if (editing && cueAt === i) { setEditing(false); return; } setCueAt(i); setEditing(true); };
  useEffect(() => { setCueAt(-1); setDraft(null); setEditing(false); stopPlay(); }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  // An edit plays the cue again, so the change is seen.
  const replay = (next) => (draft ? startPlay("draft", next?.secs || draft.secs) : cueAt >= 0 && startPlay(cueAt, next?.secs || secsOf(cur)));

  const setStageCue = (i, p) => setRig((r) => ({ ...r, cues: r.cues.map((c, k) => (k === i ? { ...c, ...p } : c)) }));
  const newCue = () => { const d = newStageCue(stageCues.length); setDraft(d); setCueAt(-1); setEditing(true); startPlay("draft", d.secs); };
  const saveCue = () => {
    if (draft) {
      setRig((r) => ({ ...r, cues: [...(r.cues || []), draft] })); setCueAt(stageCues.length); setDraft(null);
      // A new cue playing goes on playing as the saved one (job 413).
      if (playOf("draft")) { stopPlay("draft"); startPlay(stageCues.length, draft.secs); }
    }
    setEditing(false);
  };
  const deleteCue = (i) => {
    if (isAct) {
      const st = steps[i];
      if (!st?.cue?.id) return;
      const sheet = normalizeCueSheet(sheets[src]);
      const song = sheet.songs[st.songIndex];
      if (song) song.cues = song.cues.filter((q) => q.id !== st.cue.id);
      setSheets((all) => all.map((x, k) => (k === src ? sheet : x)));
      setTouchedActs(true);
    } else setRig((r) => ({ ...r, cues: r.cues.filter((_, k) => k !== i) }));
    if (cueAt === i) { setCueAt(-1); setEditing(false); }
    else if (cueAt > i) setCueAt(cueAt - 1);
    stopPlay(); // the cues after it move up one: stop them all
  };
  // The LD sets the look of an act's cue: kept on that cue (cue.keys).
  const setActCue = (p) => {
    if (!isAct || !cur) return;
    const sheet = normalizeCueSheet(sheets[src]);
    const song = sheet.songs[cur.songIndex];
    if (!song) return;
    const base = { keys: curKeys, color: curColor, ...p };
    if (cur.cue.id && song.cues.some((q) => q.id === cur.cue.id)) song.cues = song.cues.map((q) => (q.id === cur.cue.id ? { ...q, ...base } : q));
    else song.cues = [...song.cues, { id: newRigId(), at: "", look: cur.cue.look || "", color: "", ...base }];
    setSheets((all) => all.map((x, k) => (k === src ? sheet : x)));
    setTouchedActs(true);
  };
  const setCue = (p) => {
    if (draft) setDraft((d) => ({ ...d, ...p }));
    else if (isAct) setActCue(p);
    else setStageCue(cueAt, p);
    replay(p);
  };
  // The cue's lights (job 393): none picked = all of them.
  const curLights = !cur ? [] : (draft ? draft.lights : isAct ? cur.cue.lights : cur.lights) || [];
  // Named groups first (job 402), then by kind.
  // A named light shows once (job 404): under its name, not again under its kind.
  // A truss or screen with a name is its own button too (job 405).
  const ownName = (i) => spinsFully(i.type) && !String(i.group || "").trim() && String(i.label || "").trim();
  const unnamed = { items: (rig.items || []).filter((i) => !String(i.group || "").trim() && !ownName(i)) };
  const namedOnes = (rig.items || []).filter(ownName).map((i) => ({ type: `one:${i.id}`, label: i.label.trim(), color: i.type === "screen" ? "#38BDF8" : "#8CFF3D", ids: [i.id], named: true }));
  const lightGroups = [...rigNamedGroups(rig), ...rigGroups(unnamed).filter((g) => g.type !== "truss" && isLight(g.type))];
  const setCueLights = (ids) => setCue({ lights: ids });
  const toggleCueLight = (id) => {
    const it = items.find((i) => i.id === id);
    if (!it || !isLight(it.type)) return;
    setCueLights(curLights.includes(id) ? curLights.filter((x) => x !== id) : [...curLights, id]);
  };
  const toggleCueKey = (id) => setCue({ keys: id === "blackout" ? { blackout: !curKeys.blackout } : { ...curKeys, blackout: false, [id]: !curKeys[id] } });
  const setCueColor = (c) => setCue({ color: c });

  const shownMembers = useMemo(() => {
    if (!acts || !acts.length) return members;
    return actMembers3D(acts[clamp(actAt, 0, acts.length - 1)], colors);
  }, [acts, actAt, colors, members]);

  const key = "min-h-[40px] px-3 rounded-[6px] border text-[12.5px] font-semibold flex items-center gap-1.5 tracking-[0.02em]";
  const keyOff = { background: MA.key, borderColor: MA.line, color: "#d6d6d6" };
  const keyOn = { background: "#16240d", borderColor: MA.amber, color: MA.amber };
  // A quick command: icon over its name on a phone, side by side when there's room.
  const qk = "min-h-[46px] px-1 rounded-[6px] border text-[11.5px] sm:text-[12.5px] font-semibold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 leading-tight text-center";
  // A command in the edit box: icon over its name on a phone, in a column on a computer.
  const cmd = "h-11 lg:h-9 px-1 lg:px-2.5 rounded-[6px] border text-[11px] lg:text-[12.5px] font-semibold flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-0.5 lg:gap-2 leading-tight";
  // One move with its value: TURN  [<]  15  [>]  (aria labels on the buttons).
  const stepRow = (label, value, less, more, lessName, moreName, LessIcon, MoreIcon) => (
    <div className="flex items-center gap-1.5">
      <span className={lbl + " w-12"} style={mono}>{label}</span>
      <button type="button" className={aimKey} style={keyOff} aria-label={lessName} onClick={less}><LessIcon className="w-4 h-4" /></button>
      <span className="w-12 text-center text-white text-[14px] font-semibold tabular-nums">{value}</span>
      <button type="button" className={aimKey} style={keyOff} aria-label={moreName} onClick={more}><MoreIcon className="w-4 h-4" /></button>
    </div>
  );
  const aimKey = "w-9 h-9 rounded-[6px] border flex items-center justify-center text-white/80 shrink-0 disabled:opacity-30";
  const step = "w-10 h-10 rounded-[6px] border flex items-center justify-center text-white/80 shrink-0";
  const lbl = "text-[10px] tracking-[0.16em]";
  const mono = { fontFamily: SCENE_MONO, color: MA.amber };
  const mine = actMode ? { ...rig, items: rig.items.filter((i) => !isLocked(i)) } : rig; // job 505: the act's own, not the venue's
  const groups = [...rigNamedGroups(mine), ...namedOnes.filter((g) => !g.ids.some(isLocked)), ...rigGroups({ items: unnamed.items.filter((i) => !isLocked(i)) }).filter((g) => g.type !== "person" && g.type !== "riser" && g.type !== "instrument" && g.type !== "gear")]; // named groups first; people, risers, instruments, gear listed on their own
  const houseCount = actMode ? rig.items.filter(isLocked).length : 0;
  const sharedGroup = picked.length > 1 && picked[0].group && picked.every((i) => i.group === picked[0].group) ? picked[0].group : "";
  const pickedLabel = sharedGroup ? `${sharedGroup} · ${picked.length} lights` : one && isInstrument(one.type) ? `${partLabel(one.part)} · no one at it` : one ? `${rigTypeLabel(one.type)}${isTruss(one.type) ? " truss" : ""}${one.label ? ` · ${one.label}` : ""}`
    : (() => { const g = rigGroups({ items: picked }); return g.map((x) => `${x.ids.length} ${x.label}${x.ids.length > 1 ? (x.type === "truss" ? "es" : "s") : ""}`).join(" + "); })();

  const tiltShown = aimable.length && aimable.every((l) => l.tilt === aimable[0].tilt) ? `${aimable[0].tilt}°` : "±";
  const turnShown = picked.length && picked.every((i) => norm360(i.rot) === norm360(picked[0].rot)) ? `${norm360(picked[0].rot)}°` : "±";
  // Trusses and LED screens turn, tilt and roll all the way round.
  const trussesPicked = picked.length > 0 && picked.every((i) => spinsFully(i.type));
  const lightsOff = lights.length > 0 && lights.every((l) => l.off);
  // Facing up or down (job 419): Flip turns the picked lights over.
  const facesUp = (l) => (typeof l.aimUp === "boolean" ? l.aimUp : (l.h || 0) === 0);
  const lightsUp = lights.length > 0 && lights.every(facesUp);

  // --- The edit box (jobs 387-392): what's picked - Move, Duplicate, Delete,
  // Add lights, Place - and its name, aim, height, length, color and on / off.
  // Over the stage on a computer, at the top of the panel on a phone.
  const editBox = (where) => sel.length > 0 && tab === "rig" && (
    <div ref={where === "stage" ? boxRef : undefined} className={`${where === "stage" ? "absolute left-2 right-2 bottom-2 max-h-[60%] overflow-y-auto overscroll-contain hidden lg:flex" : "flex lg:hidden"} rounded-[10px] border p-2 flex-col gap-2`}
      // Over the stage it's drawn a little smaller (job 409).
      style={{ background: "#101010", borderColor: moving ? "#9a9a9a" : "#2f4d1f", ...(where === "stage" ? { zoom: 0.85 } : {}) }} role="toolbar" aria-label="Picked">
      <div className="flex items-center gap-2 px-1">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: moving ? "#8a8f96" : MA.green }} />
        <span className="text-[13.5px] font-semibold truncate">{pickedLabel}</span>
        <span className="ml-auto text-[11px] text-white/50 shrink-0">{moving ? <><span className="hidden sm:inline">Drag it, or tap where it goes · </span>Tap it to place</> : "Placed"}</span>
      </div>
      {adding ? (
        <div className="flex flex-col gap-2">
          {/* One kind, or a pattern of kinds in order (job 499). */}
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Lights to hang">
            {[["one", "One kind"], ["pattern", "Pattern"]].map(([m, label]) => (
              <button key={m} type="button" role="radio" aria-checked={(adding.mode || "one") === m}
                onClick={() => setAdding((a) => ({ ...a, mode: m, pattern: a.pattern || [], count: m === "pattern" ? (a.mode === "pattern" ? a.count : 2) : a.mode === "pattern" ? 4 : a.count }))}
                className={key + " justify-center"} style={(adding.mode || "one") === m ? keyOn : keyOff}>{label}</button>
            ))}
          </div>
          {adding.mode === "pattern" && (
            <div className="flex items-center gap-1.5 min-h-[34px] rounded-[6px] border border-[#2c2c2c] bg-[#0e0e0e] px-2 py-1.5 flex-wrap" aria-label="The pattern, left to right">
              {(adding.pattern || []).length ? (adding.pattern || []).map((t, k) => (
                <span key={k} className="inline-flex items-center gap-1 text-[12px] text-white/80"><FixtureIcon type={t} size={20} />{FIXTURE_TYPES.find((f) => f.type === t)?.label}{k < adding.pattern.length - 1 && <span className="text-white/30">›</span>}</span>
              )) : <span className="text-[12px] text-white/40">Tap lights below in order, stage left to right</span>}
              {(adding.pattern || []).length > 0 && (
                <span className="ml-auto flex gap-1">
                  <button type="button" onClick={() => setAdding((a) => ({ ...a, pattern: a.pattern.slice(0, -1) }))} className="text-[12px] text-white/55 px-1.5 min-h-[28px]">Undo</button>
                  <button type="button" onClick={() => setAdding((a) => ({ ...a, pattern: [] }))} className="text-[12px] text-white/55 px-1.5 min-h-[28px]">Clear</button>
                </span>
              )}
            </div>
          )}
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: "none" }}>
            {FIXTURE_TYPES.filter((t) => t.type !== "fog").map((t) => (
              adding.mode === "pattern" ? (
                <button key={t.type} type="button" onClick={() => setAdding((a) => ({ ...a, pattern: [...(a.pattern || []), t.type].slice(0, 24) }))}
                  className={key + " shrink-0"} style={keyOff}><Plus className="w-3 h-3 text-white/45" /><FixtureIcon type={t.type} size={22} />{t.label}</button>
              ) : (
              <button key={t.type} type="button" onClick={() => setAdding((a) => ({ ...a, type: t.type }))} aria-pressed={adding.type === t.type}
                className={key + " shrink-0"} style={adding.type === t.type ? keyOn : keyOff}><FixtureIcon type={t.type} size={22} />{t.label}</button>
              )
            ))}
          </div>
          {/* A name for the group (job 402): picked together from On stage, and in cues. */}
          <input value={adding.name || ""} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} placeholder="Name them (e.g. Front spots) - optional" aria-label="Name this group of lights" maxLength={40}
            className="min-h-[38px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2.5 text-[14px] text-white placeholder:text-white/30 focus:outline-none" />
          <div className="flex items-center gap-2">
            <span className={lbl} style={mono}>{adding.mode === "pattern" ? "REPEAT" : "HOW MANY"}</span>
            <button type="button" className={step} style={keyOff} aria-label="Fewer" onClick={() => setAdding((a) => ({ ...a, count: Math.max(1, a.count - 1) }))}><Minus className="w-4 h-4" /></button>
            <span className="w-8 text-center text-[16px] font-bold tabular-nums">{adding.mode === "pattern" ? `×${adding.count}` : adding.count}</span>
            <button type="button" className={step} style={keyOff} aria-label="More" onClick={() => setAdding((a) => ({ ...a, count: Math.min(a.mode === "pattern" ? Math.max(1, Math.floor(48 / Math.max(1, (a.pattern || []).length))) : 24, a.count + 1) }))}><Plus className="w-4 h-4" /></button>
            <button type="button" onClick={() => setAdding(null)} className="ml-auto text-white/55 text-[13px] px-2 min-h-[40px]">Cancel</button>
            {(() => {
              const total = adding.mode === "pattern" ? (adding.pattern || []).length * adding.count : adding.count;
              return <button type="button" onClick={hangLights} disabled={!total} className={key + " disabled:opacity-40"} style={{ background: MA.amber, borderColor: MA.amber, color: "#111" }}>Add {total}</button>;
            })()}
          </div>
        </div>
      ) : (
        <>
          {/* Two columns on a computer: the commands and settings, then the aim. */}
          {/* Organized in three parts (job 392): the commands, what it is
              (name, size, instrument, length, color), and how it sits (aim). */}
          <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[112px_minmax(0,1fr)_auto] lg:gap-4 lg:items-start">
            <div className="grid gap-1.5 lg:flex lg:flex-col" style={{ gridTemplateColumns: `repeat(${one && isTruss(one.type) ? 5 : 4}, minmax(0, 1fr))` }}>
              <button type="button" onClick={place} className={cmd} style={{ background: MA.green, borderColor: MA.green, color: "#111" }}><Check className="w-4 h-4 shrink-0" />Place</button>
              <button type="button" onClick={() => setMoving((m) => !m)} aria-pressed={moving} className={cmd} style={moving ? keyOn : keyOff}><Move className="w-4 h-4 shrink-0" />Move</button>
              <button type="button" onClick={duplicate} className={cmd} style={keyOff}><Copy className="w-4 h-4 shrink-0" />Duplicate</button>
              {one && isTruss(one.type) && (
                <button type="button" onClick={() => setAdding({ type: "spot", count: 4 })} className={cmd} style={keyOff}><Lightbulb className="w-4 h-4 shrink-0" />Add lights</button>
              )}
              <button type="button" onClick={remove} className={cmd} style={{ ...keyOff, color: "#f87171" }}><Trash2 className="w-4 h-4 shrink-0" />Delete</button>
            </div>
            <div className="flex flex-col gap-2 min-w-0">
            {one && (
              <input value={one.label} onChange={(e) => patch(one.id, { label: e.target.value })} placeholder={isPerson(one.type) ? "Their name" : isInstrument(one.type) ? "Label (e.g. spare synth)" : "Name (e.g. SL wash 1)"} aria-label="Name" maxLength={40}
                className={`${isPerson(one.type) ? "w-full max-w-[220px]" : ""} min-h-[38px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2.5 text-[14px] text-white placeholder:text-white/30 focus:outline-none`} />
            )}
            {one && isScreen(one.type) && (
            // An LED screen's size (job 398): width x height.
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={lbl + " w-12"} style={mono}>SIZE</span>
              {[["sw", "Width"], ["sh", "Height"]].map(([k, label]) => (
                <label key={k} className="flex items-center gap-1 text-[12px] text-white/60">
                  {label}
                  <FeetInput value={one[k]} min={1} max={k === "sw" ? 120 : 60} label={`Screen ${label.toLowerCase()} in feet`} onSet={(v) => patch(one.id, { [k]: v })}
                    className="w-16 min-h-[36px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-1.5 text-[14px] text-white text-center" />
                  ft
                </label>
              ))}
            </div>
          )}
          {one && isRiser(one.type) && (
              // A riser's size (job 392): width x depth, and how tall.
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={lbl + " w-12"} style={mono}>SIZE</span>
                {[["rw", "Width", 1], ["rd", "Depth", 1], ["rh", "Height", 0.25]].map(([k, label, by]) => (
                  <label key={k} className="flex items-center gap-1 text-[12px] text-white/60">
                    {label}
                    <FeetInput value={one[k]} min={k === "rh" ? 0.25 : 1} max={k === "rh" ? 10 : 60} label={`Riser ${label.toLowerCase()} in feet`} onSet={(v) => patch(one.id, { [k]: v })}
                      className="w-16 min-h-[36px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-1.5 text-[14px] text-white text-center" />
                    ft
                  </label>
                ))}
              </div>
            )}
            {one && (isPerson(one.type) || isInstrument(one.type)) && <PartChips small noNone={isInstrument(one.type)} value={one.part || ""} onChange={(part) => patch(one.id, { part, color: partColor(part) })} />}
            {one && (isTruss(one.type) || one.type === "led_bar") && (
              <div className="flex items-center gap-2">
                <span className={lbl + " w-14"} style={mono}>{one.type === "truss_circle" ? "SIZE" : "LENGTH"}</span>
                <input type="range" min="0.05" max={one.type === "led_bar" ? 0.4 : 1.1} step="0.01" value={one.len} onChange={(e) => setLength(one.id, Number(e.target.value))} className="flex-1 accent-[#8CFF3D]" aria-label="Length" />
                <span className="w-12 text-right text-white/70 text-[13px] tabular-nums">{Math.round(one.len * rig.width_ft)} ft</span>
              </div>
            )}
            {lights.length > 1 && (
              // The picked lights' group name (job 402): name or rename them together.
              <div className="flex items-center gap-1.5">
                <span className={lbl + " w-14"} style={mono}>GROUP</span>
                <input value={lights.every((l) => (l.group || "") === (lights[0].group || "")) ? lights[0].group || "" : ""}
                  onChange={(e) => patchMany(lights.map((l) => l.id), () => ({ group: e.target.value.slice(0, 40) }))}
                  placeholder="Name these lights (e.g. Back wash)" aria-label="Group name for these lights" maxLength={40}
                  className="flex-1 min-w-0 min-h-[36px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2.5 text-[14px] text-white placeholder:text-white/30 focus:outline-none" />
              </div>
            )}
            {lights.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={lbl + " w-14"} style={mono}>COLOR</span>
                {RIG_COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => patchMany(lights.map((l) => l.id), () => ({ color: c }))} aria-label={`Color ${c}`} aria-pressed={lights.every((l) => l.color === c)}
                    className="w-7 h-7 rounded-full border-2" style={{ background: c, borderColor: lights.every((l) => l.color === c) ? "#fff" : "transparent" }} />
                ))}
                {/* Flip (job 419): face up (on the floor, up-lighting) or down. */}
                <button type="button" onClick={() => patchMany(lights.map((l) => l.id), () => ({ aimUp: !lightsUp }))} aria-label={lightsUp ? "Flip to face down" : "Flip to face up"}
                  className={key + " ml-auto"} style={keyOff}><FlipVertical2 className="w-4 h-4" />{lightsUp ? "Facing up" : "Facing down"}</button>
                {/* On / off: an off light stays dark, cues too. */}
                <button type="button" onClick={() => patchMany(lights.map((l) => l.id), () => ({ off: !lightsOff }))} aria-pressed={!lightsOff}
                  className={key} style={lightsOff ? keyOff : keyOn}><Power className="w-4 h-4" />{lightsOff ? "Off" : "On"}</button>
              </div>
            )}
            </div>
            {/* How it sits: the aim pad, and each move with its value. */}
            <div className="flex items-start gap-3">
              <div className="hidden lg:grid grid-cols-3 gap-1 shrink-0" style={{ width: 116 }} role="group" aria-label="Aim">
                <span />
                <button type="button" disabled={!aimable.length} className={aimKey} style={keyOff} aria-label="Tilt up / upstage" onClick={() => nudge("tilt", trussesPicked ? -15 : -10, -90, 90)}><ChevronUp className="w-5 h-5" /></button>
                <span />
                <button type="button" className={aimKey} style={keyOff} aria-label="Turn left" onClick={() => nudge("rot", -15)}><ChevronLeft className="w-5 h-5" /></button>
                <span className="w-9 h-9 rounded-full border border-[#333] bg-[#0e0e0e] flex items-center justify-center text-[9px] tracking-[0.1em]" style={mono} aria-hidden="true">AIM</span>
                <button type="button" className={aimKey} style={keyOff} aria-label="Turn right" onClick={() => nudge("rot", 15)}><ChevronRight className="w-5 h-5" /></button>
                <span />
                <button type="button" disabled={!aimable.length} className={aimKey} style={keyOff} aria-label="Tilt down / downstage" onClick={() => nudge("tilt", trussesPicked ? 15 : 10, -90, 90)}><ChevronDown className="w-5 h-5" /></button>
                <span />
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                {stepRow("TURN", turnShown, () => nudge("rot", -15), () => nudge("rot", 15), "Turn left", "Turn right", RotateCcw, RotateCw)}
                {aimable.length > 0 && stepRow("TILT", tiltShown, () => nudge("tilt", trussesPicked ? -15 : -10, -90, 90), () => nudge("tilt", trussesPicked ? 15 : 10, -90, 90), "Tilt up / upstage", "Tilt down / downstage", ChevronUp, ChevronDown)}
                {trussesPicked && stepRow("ROLL", picked.every((i) => (i.roll || 0) === (picked[0].roll || 0)) ? `${picked[0].roll || 0}°` : "±", () => nudge("roll", -15), () => nudge("roll", 15), "Roll left", "Roll right", RotateCcw, RotateCw)}
                {aimable.length > 0 && (
                  // HEIGHT: - / + a foot, or type it (job 491).
                  <div className="flex items-center gap-1.5">
                    <span className={lbl + " w-12"} style={mono}>HEIGHT</span>
                    <button type="button" className={aimKey} style={keyOff} aria-label="Lower" onClick={() => nudge("h", -1, 0, 80)}><Minus className="w-4 h-4" /></button>
                    <HeightInput value={aimable.every((i) => (i.h || 0) === (aimable[0].h || 0)) ? aimable[0].h || 0 : null} onSet={setHeight} />
                    <button type="button" className={aimKey} style={keyOff} aria-label="Higher" onClick={() => nudge("h", 1, 0, 80)}><Plus className="w-4 h-4" /></button>
                  </div>
                )}
                {picked.filter((i) => !(i.on && sel.includes(i.on))).length > 1 && (
                  // ALIGN (job 491): line the picked ones up.
                  <div className="flex items-center gap-1.5">
                    <span className={lbl + " w-12"} style={mono}>ALIGN</span>
                    {[["row", "Row", "Line up across (in a row)", AlignHorizontalJustifyCenter], ["column", "Column", "Line up front to back (in a column)", AlignVerticalJustifyCenter], ["even", "Even", "Space evenly", AlignHorizontalSpaceAround]].map(([how, word, name, Ic]) => (
                      <button key={how} type="button" className="h-9 px-2 rounded-[6px] border flex items-center gap-1 text-[12px] font-semibold text-white/80 shrink-0" style={keyOff} aria-label={name} title={name} onClick={() => align(how)}><Ic className="w-4 h-4" />{word}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  // Phone: only the pane that's up, and none while something's picked (its
  // edit box takes the space). Computer: everything.
  const pane = (p) => `${!sel.length && rigPane === p ? "flex" : "hidden"} lg:flex flex-col gap-3`;
  // An act's lighting (job 505): the venue's stage (gray, as the venue has
  // it) and what won't fit, over their own truss, screens and lights.
  const ft = (v) => `${Math.round((Number(v) || 0) * 10) / 10}`;
  const actHead = actMode && (
    <>
      <div className="rounded-[8px] border px-2.5 py-2 text-[12.5px] leading-snug" style={{ borderColor: MA.line, background: "#161616" }}>
        <div className="text-white font-semibold">The venue's stage · {ft(rig.width_ft)} × {ft(rig.depth_ft)} ft</div>
        <div className="text-white/55 mt-0.5"><span className="inline-block w-2.5 h-2.5 rounded-[2px] align-middle mr-1" style={{ background: "#5b6270" }} />Gray is the venue's{houseCount ? ` (${houseCount} item${houseCount === 1 ? "" : "s"})` : ""}; it stays put. Add what you're bringing below.</div>
      </div>
      {fit.length > 0 && (
        <div className="rounded-[8px] border px-2.5 py-2 text-[12.5px] leading-snug flex flex-col gap-1" style={{ borderColor: "#b45309", background: "#1f1405", color: "#fbbf24" }} role="status">
          <span className="font-semibold">Won't fit as it is</span>
          {fit.map((f, k) => <button key={k} type="button" onClick={() => pick([f.id])} className="text-left underline-offset-2 hover:underline">{f.text}</button>)}
        </div>
      )}
    </>
  );
  const rigPanel = (
    <>
      <div className={pane("rig")}>
      {actHead}
      {/* What's on the stage, by name and kind: tap one or more to pick them. */}
      <div className="lg:rounded-[8px] lg:border lg:p-2.5 flex flex-col gap-1.5 lg:gap-2" style={{ background: "transparent", borderColor: MA.line }}>
        <span className={lbl} style={mono}>{actMode ? "YOURS ON STAGE" : "ON STAGE"}</span>
        {groups.length ? (
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g) => {
              // Tap more than one to pick them together (job 405); tap again to drop it.
              const on = g.ids.every((id) => sel.includes(id));
              return (
                <button key={g.type} type="button" onClick={() => (on ? pick(sel.filter((id) => !g.ids.includes(id))) : pick([...new Set([...sel, ...g.ids])]))} aria-pressed={on} className={key} style={on ? keyOn : keyOff}>
                  {groupIcon(g) ? <FixtureIcon type={groupIcon(g)} size={22} /> : g.named ? <Tag className="w-3.5 h-3.5" style={{ color: g.color }} /> : <span className="w-2.5 h-2.5 rounded-full" style={{ background: g.color }} />}{g.label}<span className="tabular-nums text-white/55">×{g.ids.length}</span>
                </button>
              );
            })}
          </div>
        ) : <p className="text-white/40 text-[12.5px]">{actMode ? "Nothing of yours yet. Bringing truss, lights or an LED wall? Add them below, or type them." : "Nothing rigged yet."}</p>}
      </div>
      {/* Type your rig (job 497): "truss with 7 pars", model names, ... */}
      {typing ? (
        <RigTyper rig={mine} onClose={() => setTyping(false)} onBuild={(list, replace) => {
          setTyping(false);
          // Lights hung on a truss already there (job 504): its other lights
          // re-space with them, and the truss is picked, not picked up.
          if (!replace && list.hosts?.length) {
            const moved = list.moved || {};
            setRig((r) => ({ ...r, items: [...r.items.map((i) => (moved[i.id] ? { ...i, ...moved[i.id] } : i)), ...list] }));
            const loose = list.filter((i) => !i.on || !list.hosts.includes(i.on));
            pick(loose.length ? loose.map((i) => i.id) : list.hosts, loose.length > 0); setTab("rig");
            return;
          }
          if (!replace) { addItems(list); return; }
          setRig((r) => ({ ...r, items: [...r.items.filter((i) => isLocked(i) || (!isTruss(i.type) && !isLight(i.type))), ...list] }));
          pick(list.map((i) => i.id), true);
        }} />
      ) : (
        <button type="button" onClick={() => setTyping(true)} className={key + " self-start"} style={{ ...keyOff, borderColor: "#8CFF3D66", color: "#8CFF3D" }}>
          <Wand2 className="w-3.5 h-3.5" />Type your rig
        </button>
      )}
      <div className="flex flex-col gap-1.5">
        <span className={lbl} style={mono}>TRUSS & SCREENS</span>
        <div className="flex flex-wrap gap-1.5">
          {TRUSS_TYPES.map((t) => <button key={t.type} type="button" onClick={() => add(t.type)} className={key} style={keyOff}><Plus className="w-3.5 h-3.5 text-white/45" /><FixtureIcon type={t.type} size={22} />{t.label}</button>)}
          <button type="button" onClick={() => add("screen")} className={key} style={keyOff}><Plus className="w-3.5 h-3.5 text-white/45" /><FixtureIcon type="screen" size={22} /><span className="lg:hidden">Screen</span><span className="hidden lg:inline">LED screen</span></button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={lbl} style={mono}>FIXTURES</span>
        <div className="flex flex-wrap gap-1.5">
          {FIXTURE_TYPES.map((t) => (
            <button key={t.type} type="button" onClick={() => add(t.type)} className={key} style={keyOff}>
              <FixtureIcon type={t.type} size={24} />{t.label}
            </button>
          ))}
        </div>
      </div>
      {actMode ? (
        // Risers they bring (job 505).
        <div className="flex items-center gap-2 flex-wrap">
          <span className={lbl} style={mono}>RISERS</span>
          <button type="button" onClick={() => add("riser")} className={key} style={keyOff}><Plus className="w-3.5 h-3.5 text-white/45" />Riser</button>
          {items.filter((i) => isRiser(i.type) && !isLocked(i)).map((i) => (
            <button key={i.id} type="button" onClick={() => pick([i.id])} aria-pressed={sel.includes(i.id)} className={key} style={sel.includes(i.id) ? keyOn : keyOff}>{ft(i.rw)}×{ft(i.rd)} riser</button>
          ))}
        </div>
      ) : <div className="flex items-center gap-2 flex-wrap">
        <span className={lbl} style={mono}>STAGE</span>
        <FeetInput value={rig.width_ft} min={8} max={200} whole label="Stage width in feet" onSet={(v) => setRig((r) => ({ ...r, width_ft: v }))}
          className="w-14 min-h-[38px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2 text-[14px] text-white text-center" />
        <span className="text-white/45 text-[12.5px]">×</span>
        <FeetInput value={rig.depth_ft} min={6} max={150} whole label="Stage depth in feet" onSet={(v) => setRig((r) => ({ ...r, depth_ft: v }))}
          className="w-14 min-h-[38px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2 text-[14px] text-white text-center" />
        <span className="text-white/45 text-[12.5px]">ft</span>
        {/* Risers go on the stage, so they're added here (job 394). */}
        <button type="button" onClick={() => add("riser")} className={key + " ml-1"} style={keyOff}><Plus className="w-3.5 h-3.5 text-white/45" />Riser</button>
      </div>}
      </div>
      {/* People and instruments (jobs 389, 394, 395): one place to add both -
          a person (name, and what they play if anything) or just an
          instrument with no one at it. */}
      {!actMode && <div className={pane("people").replace("gap-3", "gap-2")}>
        <span className={lbl} style={mono}>PEOPLE & INSTRUMENTS</span>
        {saveParts && (savedBands || []).some((b) => b.hasRig) && (
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-[12px] text-white/45">Load a band:</span>
            {savedBands.filter((b) => b.hasRig).map((b) => <button key={b.id} type="button" onClick={() => loadBand(b)} className={key} style={keyOff}><UserRound className="w-3.5 h-3.5 text-white/45" />{b.name}</button>)}
          </div>
        )}
        <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Add">
          {[[false, "A person"], [true, "Just an instrument"]].map(([alone, label]) => (
            <button key={label} type="button" role="radio" aria-checked={newPerson.alone === alone}
              onClick={() => setNewPerson((p) => ({ ...p, alone, part: alone && !p.part ? "" : p.part }))}
              className={key + " justify-center"} style={newPerson.alone === alone ? keyOn : keyOff}>{alone ? <Music2 className="w-4 h-4" /> : <UserRound className="w-4 h-4" />}{label}</button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {!newPerson.alone ? (
            <input value={newPerson.name} onChange={(e) => setNewPerson((p) => ({ ...p, name: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") addPerson(); }}
              placeholder="Name (e.g. Bob)" aria-label="New person's name" maxLength={40}
              className="flex-1 min-w-0 min-h-[40px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2.5 text-[14px] text-white placeholder:text-white/30 focus:outline-none" />
          ) : (
            <span className="flex-1 min-w-0 self-center text-[12.5px] text-white/50">{newPerson.part ? `${partLabel(newPerson.part)}, no one at it` : "Pick the instrument"}</span>
          )}
          <button type="button" onClick={addPerson} disabled={!canAdd} className={key + " disabled:opacity-40"} style={{ background: MA.amber, borderColor: MA.amber, color: "#111" }}><Plus className="w-4 h-4" />Add</button>
        </div>
        <PartChips noNone={newPerson.alone} value={newPerson.part} onChange={(part) => setNewPerson((p) => ({ ...p, part }))} />
        {(people.length > 0 || gear.length > 0) && (
          // Small squares (job 392): the instrument icon over the name; an
          // instrument with no one at it is dashed.
          <div className="flex flex-wrap gap-1.5">
            {[...people, ...gear].map((p) => {
              const alone = isInstrument(p.type);
              const name = alone ? p.label || partLabel(p.part) : p.label || "Someone";
              return (
                <button key={p.id} type="button" onClick={() => pick([p.id])} aria-pressed={sel.includes(p.id)} aria-label={alone ? `${name}, no one at it` : name}
                  className="w-[68px] h-[68px] rounded-[8px] border flex flex-col items-center justify-center gap-1 px-1"
                  style={sel.includes(p.id) ? keyOn : { background: "#1b1b1b", borderColor: "#2a2a2a", borderStyle: alone ? "dashed" : "solid" }}>
                  <PartIcon part={p.part} color={p.color} size={28} />
                  <span className={`w-full text-center text-[11.5px] font-semibold truncate ${alone ? "text-white/70" : "text-white"}`}>{name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>}
    </>
  );

  // The cue's settings, opened from its row's arrow (job 398) or for a new
  // one; Save closes it (a new one is kept then).
  const cueEditor = cur && (
        <div className="rounded-[8px] border p-3 flex flex-col gap-3" style={{ background: MA.panel, borderColor: MA.amber }}>
          <div className="flex items-center gap-2">
            <span className={lbl} style={mono}>{draft ? "NEW CUE" : `CUE ${cueAt + 1}`}</span>
            {isAct && !draft ? (
              <span className="text-[13px] text-white/70 truncate">{cur.cue.at ? `${cur.cue.at.trim()}: ` : ""}{cur.cue.look || "—"}</span>
            ) : (
              <input value={cur.name} onChange={(e) => (draft ? setDraft((d) => ({ ...d, name: e.target.value })) : setStageCue(cueAt, { name: e.target.value }))} aria-label="Cue name" maxLength={60}
                className="flex-1 min-w-0 min-h-[36px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2.5 text-[14px] text-white focus:outline-none" />
            )}
          </div>
          {/* 1, the lights: all of them, a kind, or tap them on the stage. */}
          <div className="flex flex-col gap-1.5">
            <span className={lbl} style={mono}>1 · LIGHTS</span>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setCueLights([])} aria-pressed={!curLights.length} className={key} style={!curLights.length ? keyOn : keyOff}>All lights</button>
              {lightGroups.map((g) => {
                const n = g.ids.filter((id) => curLights.includes(id)).length;
                const all = n === g.ids.length;
                return (
                  <button key={g.type} type="button" aria-pressed={all}
                    onClick={() => setCueLights(all ? curLights.filter((id) => !g.ids.includes(id)) : [...new Set([...curLights, ...g.ids])])}
                    className={key} style={all ? keyOn : n ? { ...keyOff, borderColor: MA.amber, borderStyle: "dashed" } : keyOff}>
                    {groupIcon(g) ? <FixtureIcon type={groupIcon(g)} size={22} /> : g.named ? <Tag className="w-3.5 h-3.5" style={{ color: g.color }} /> : <span className="w-2.5 h-2.5 rounded-full" style={{ background: g.color }} />}{g.label}<span className="tabular-nums text-white/55">{n && !all ? `${n}/${g.ids.length}` : `×${g.ids.length}`}</span>
                  </button>
                );
              })}
            </div>
            <span className="text-[11.5px] text-white/45">{curLights.length ? `${curLights.length} light${curLights.length > 1 ? "s" : ""} in this cue · ` : ""}Tap lights on the stage to add or take them out.</span>
          </div>
          <span className={lbl} style={mono}>2 · FUNCTION</span>
          <div className="grid grid-cols-3 gap-1.5">
            {LOOK_KEYS.map((k) => {
              const on = !!curKeys[k.id];
              return (
                <button key={k.id} type="button" onClick={() => toggleCueKey(k.id)} aria-pressed={on} className="h-12 rounded-[6px] border text-[12px] font-bold leading-tight px-1"
                  style={on ? (k.id === "blackout" ? { background: "#3a0d0d", borderColor: "#ef4444", color: "#fca5a5" } : keyOn) : keyOff}>{k.label}</button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={lbl + " w-12"} style={mono}>COLOR</span>
            <button type="button" onClick={() => setCueColor("")} aria-pressed={!curColor} className="h-7 px-2 rounded-full border text-[11px]" style={!curColor ? { borderColor: "#fff", color: "#fff" } : { borderColor: "#444", color: "#999" }}>{isAct && !draft ? "Their color" : "Rig"}</button>
            {RIG_COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setCueColor(c)} aria-label={`Cue color ${c}`} aria-pressed={curColor === c}
                className="w-7 h-7 rounded-full border-2" style={{ background: c, borderColor: curColor === c ? "#fff" : "transparent" }} />
            ))}
          </div>
          {(draft || !isAct) && (
            <div className="flex items-center gap-2">
              <span className={lbl + " w-12"} style={mono}>BPM</span>
              <input type="range" min="60" max="180" value={cur.bpm} onChange={(e) => setCue({ bpm: Number(e.target.value) })} className="flex-1 accent-[#8CFF3D]" aria-label="BPM" />
              <span className="w-10 text-right text-white text-[14px] tabular-nums">{cur.bpm}</span>
            </div>
          )}
          {/* Motion and speed (job 399): how the moving lights move, how fast it all goes. */}
          {(() => {
            const q = draft || (isAct ? cur.cue : cur);
            const sp = Number(q.speed) || 1;
            return (
              <>
                <div className="flex flex-col gap-1.5">
                  <span className={lbl} style={mono}>MOTION</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MOTIONS.map((m) => (
                      <button key={m.id || "still"} type="button" onClick={() => setCue({ motion: m.id })} aria-pressed={(q.motion || "") === m.id}
                        className="h-10 rounded-[6px] border text-[12px] font-bold" style={(q.motion || "") === m.id ? keyOn : keyOff}>{m.label}</button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={lbl + " w-12"} style={mono}>SPEED</span>
                  <input type="range" min="0.25" max="4" step="0.25" value={sp} onChange={(e) => setCue({ speed: Number(e.target.value) })} className="flex-1 accent-[#8CFF3D]" aria-label="Speed" />
                  <span className="w-10 text-right text-white text-[14px] tabular-nums">×{sp}</span>
                </div>
              </>
            );
          })()}
          {/* 3, the fade: how long it takes to come up. */}
          <div className="flex items-center gap-2">
            <span className={lbl + " shrink-0 whitespace-nowrap"} style={mono}>3 · FADE</span>
            <input type="range" min="0" max="10" step="0.5" value={Number((draft ? draft.fadeIn : isAct ? cur.cue.fadeIn : cur.fadeIn) || 0)} onChange={(e) => setCue({ fadeIn: Number(e.target.value) })} className="flex-1 accent-[#8CFF3D]" aria-label="Fade in, seconds" />
            <span className="w-10 text-right text-white text-[14px] tabular-nums">{Number((draft ? draft.fadeIn : isAct ? cur.cue.fadeIn : cur.fadeIn) || 0)}s</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={lbl + " w-12"} style={mono}>LENGTH</span>
            <input type="range" min="2" max="60" value={Math.round(secsOf(cur))} onChange={(e) => setCue({ secs: Number(e.target.value) })} className="flex-1 accent-[#8CFF3D]" aria-label="Length in seconds" />
            <span className="w-10 text-right text-white text-[14px] tabular-nums">{Math.round(secsOf(cur))}s</span>
          </div>
          <div className="flex items-center gap-2">
            {draft && <button type="button" onClick={() => { setDraft(null); setEditing(false); stopPlay("draft"); }} className="text-white/55 text-[13px] px-2 min-h-[42px]">Cancel</button>}
            <button type="button" onClick={saveCue} className="ml-auto h-11 px-5 rounded-[6px] font-bold text-[14px] flex items-center gap-1.5" style={{ background: MA.green, color: "#111" }}><Check className="w-4 h-4" />Save cue</button>
          </div>
        </div>
  );

  const cuesPanel = (
    <>
      {acts && acts.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: "none" }}>
          <span className="shrink-0 self-center text-[10px] tracking-[0.16em] text-white/40 pr-0.5" style={{ fontFamily: SCENE_MONO }}>ON STAGE</span>
          {acts.map((a, i) => (
            <button key={i} type="button" onClick={() => setActAt(i)} aria-pressed={actAt === i} className={key + " shrink-0"} style={actAt === i ? keyOn : keyOff}>{a.band_name || `Act ${i + 1}`}</button>
          ))}
        </div>
      )}
      <p className="text-white/45 text-[12.5px] leading-snug">Tap a cue to play it through on the stage; tap more to run them together, tap a playing one to stop it. Its arrow opens its settings; swipe one left to delete it.</p>
      <div className="flex flex-col gap-1">
        <>
            {stageCues.map((c, i) => (
              <React.Fragment key={c.id}>
                <CueRow n={i + 1} title={c.name} color={c.color} /* just the title once saved (job 398) */
                  active={!draft && i === cueAt} play={playOf(i)} onTap={() => playCue(i)} onDelete={() => deleteCue(i)}
                  open={editing && !draft && cueAt === i} onToggleOpen={() => toggleEdit(i)} />
                {editing && !draft && cueAt === i && cueEditor}
              </React.Fragment>
            ))}
            {!draft && <button type="button" onClick={newCue} className="h-11 rounded-[6px] border border-dashed border-[#3a3a3a] text-[13px] font-semibold text-white/75 flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" />New cue</button>}
          </>
      </div>
      {draft && cueEditor}
    </>
  );

  return createPortal(
    <div className="fixed inset-0 z-[85] flex flex-col text-white" style={{ height: "100dvh", background: MA.bg }} role="dialog" aria-label="Rig the stage">
      <style>{"@keyframes sp-cue-fill { from { width: 0% } to { width: 100% } }"}</style>
      <div className="shrink-0 flex items-center gap-2 px-3 pt-[max(10px,env(safe-area-inset-top))] pb-2 border-b" style={{ borderColor: MA.line, background: "#101010" }}>
        <button type="button" onClick={onClose} aria-label="Back" className="w-10 h-10 -ml-1 flex items-center justify-center text-white/70"><ChevronLeft className="w-6 h-6" /></button>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] tracking-[0.2em]" style={mono}>{title}</div>
          <input value={name} onChange={(e) => setName(e.target.value)} readOnly={actMode} placeholder={nameLabel} aria-label="Stage name" maxLength={80}
            className="w-full bg-transparent text-white text-[17px] font-semibold placeholder:text-white/30 focus:outline-none" />
        </div>
        <button type="button" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo" className="w-10 h-10 rounded-[6px] border flex items-center justify-center disabled:opacity-30" style={keyOff}><Undo2 className="w-[18px] h-[18px]" /></button>
        <button type="button" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo" className="w-10 h-10 rounded-[6px] border flex items-center justify-center disabled:opacity-30" style={keyOff}><Redo2 className="w-[18px] h-[18px]" /></button>
        {onSave && (
          <button type="button" onClick={() => (saveParts ? openSave() : onSave({ name: name.trim(), rig, ...(touchedActs ? { acts: (acts || []).map((a, i) => ({ ...a, lighting_cues: sheets[i] })) } : {}) }))} disabled={saving || (!actMode && !name.trim())}
            className="h-10 px-4 rounded-[6px] font-bold text-[14px] disabled:opacity-40" style={{ background: MA.amber, color: "#111" }}>{saving ? "Saving…" : actMode ? "Done" : "Save"}</button>
        )}
      </div>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <div className="relative lg:flex-1 min-h-0 h-[44dvh] [@media(max-height:720px)]:h-[36dvh] lg:h-auto lg:[@media(max-height:720px)]:h-auto shrink-0">
          <Suspense fallback={<div className="w-full h-full flex items-center justify-center text-white/40 text-[13px]">Loading the stage…</div>}>
            <Stage3D rig={rig} members={shownMembers} look={look} locked={actMode ? [...lockedIds] : null} dark={rigDark && !look.length} lift={sel.length && tab === "rig" && boxH ? boxH + 8 : 0}
              mode={tab === "rig" ? "build" : cur && (draft || editing) ? "pick" : "view"}
              selected={tab === "rig" ? sel : cur && (draft || editing) ? curLights : []} moving={moving && tab === "rig" ? sel : []}
              onTapItem={tab === "rig" ? onTapItem : toggleCueLight} onTapDeck={onTapDeck} onDragStart={onDragStart} onMoveItems={onMoveItems} />
          </Suspense>
          {!items.length && (scratch || !offerTemplates || !(savedStages || []).some((s) => s.hasRig)) && <p className="absolute top-3 left-0 right-0 text-center text-white/45 text-[13px] pointer-events-none px-8">An empty stage. Add trusses and fixtures to rig it.</p>}
          {/* Empty: load one of your stages, or start from scratch (job 431). */}
          {!items.length && !scratch && offerTemplates && tab === "rig" && (savedStages || []).some((s) => s.hasRig) && (
            <div className="absolute inset-0 z-10 flex items-center justify-center p-3 bg-black/55">
              <div className="w-full max-w-[560px] max-h-full overflow-y-auto rounded-[12px] border p-3 flex flex-col gap-2.5" style={{ background: "#141414", borderColor: "#2f4d1f" }} role="dialog" aria-label="Start the stage">
                <div>
                  <div className="text-[10.5px] tracking-[0.18em] font-bold" style={{ fontFamily: SCENE_MONO, color: MA.green }}>EMPTY STAGE</div>
                  <div className="text-white text-[16px] font-semibold">Load a template, or start from scratch</div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(savedStages || []).filter((s) => s.hasRig).map((s) => (
                    <button key={s.id} type="button" onClick={() => loadTemplate(s)} className="rounded-[8px] border border-[#2c2c2c] bg-[#1a1a1a] p-1.5 text-left hover:border-[#8CFF3D]/60">
                      <span className="relative block w-full rounded-[6px] border border-[#333] bg-black overflow-hidden" style={{ aspectRatio: "4 / 3" }}>
                        {tplThumbs[s.id] ? <img src={tplThumbs[s.id]} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="absolute inset-0 opacity-50"><RigLayer rig={s.rig} /></span>}
                      </span>
                      <span className="block mt-1.5 px-0.5 text-[13px] font-semibold text-white truncate">{s.name || "Untitled stage"}</span>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setScratch(true)} className="h-11 rounded-[8px] border border-dashed border-[#3a3a3a] text-[13.5px] font-semibold text-white/80 flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" />Start from scratch</button>
                {tplDrawer}
              </div>
            </div>
          )}
          {tab === "cues" && playing && (
            <div className="absolute left-3 right-3 bottom-3 rounded-[8px] bg-black/70 border border-[#333] px-3 py-2 pointer-events-none overflow-hidden">
              <span key={play.key} aria-hidden="true" className="absolute left-0 top-0 bottom-0" style={{ background: (playing === draft || !isAct ? playing.color : playing.cue.color || playing.song.color) || MA.amber, opacity: 0.3, animation: `sp-cue-fill ${play.secs}s linear forwards` }} />
              <div className="relative text-[10px] tracking-[0.16em]" style={mono}>{plays.length > 1 ? `${plays.length} CUES PLAYING · ` : ""}{play.i === "draft" ? "NEW CUE" : `CUE ${play.i + 1} / ${list.length}`}{isAct && play.i !== "draft" ? ` · ${(playing.song.title || `SONG ${playing.songIndex + 1}`).toUpperCase()}` : ""}</div>
              <div className="relative text-[15px] font-semibold truncate">{playing === draft || !isAct ? playing.name : `${playing.cue.at ? `${playing.cue.at.trim()}: ` : ""}${playing.cue.look || "—"}`}</div>
            </div>
          )}
          {editBox("stage")}
          {/* The house lights of the rig: all on / all off (job 392). */}
          {tab === "rig" && items.some((i) => isLight(i.type)) && (
            <button type="button" onClick={() => setRigDark((d) => !d)} aria-pressed={!rigDark} className={key + " absolute top-2 right-2"} style={rigDark ? keyOff : keyOn}>
              <Power className="w-4 h-4" />Lights {rigDark ? "off" : "on"}
            </button>
          )}
        </div>
        <div className="lg:w-[380px] shrink-0 flex-1 lg:flex-none min-h-0 overflow-y-auto overscroll-contain p-3 pb-[max(16px,env(safe-area-inset-bottom))] border-t lg:border-t-0 lg:border-l" style={{ borderColor: MA.line, background: "#121212" }}>
          <div className="flex flex-col gap-3">
            {/* RIG / PEOPLE / CUES on a phone, RIG / CUES on a computer. On a
                computer it stays at the top as the panel scrolls (job 401); on
                a phone it scrolls away with it (job 413). */}
            {!actMode && <div className="flex gap-1.5 lg:sticky lg:top-0 lg:z-10 -mx-3 -mt-3 px-3 pt-3 pb-2 bg-[#121212]" role="tablist">
              {[["rig", "RIG", ""], ["people", "PEOPLE", "lg:hidden"], ["cues", "CUES", ""]].map(([id, label, cls]) => {
                const on = id === "cues" ? tab === "cues" : tab === "rig" && rigPane === id;
                const onWide = id === "rig" ? tab === "rig" : on;
                return (
                  <button key={id} type="button" role="tab" aria-selected={on}
                    onClick={() => { if (id === "cues") { setTab("cues"); pick([]); } else { setTab("rig"); setRigPane(id); pick([]); stopPlay(); } }}
                    className={`flex-1 h-10 rounded-[6px] border text-[13px] font-bold tracking-[0.12em] ${cls} ${on ? "" : onWide ? "lg:!bg-[#8CFF3D] lg:!border-[#8CFF3D] lg:!text-[#111]" : ""}`}
                    style={{ fontFamily: SCENE_MONO, ...(on ? { background: MA.amber, borderColor: MA.amber, color: "#111" } : keyOff) }}>{label}</button>
                );
              })}
            </div>}
            {tab === "rig" && editBox("panel")}
            {tab === "rig" ? rigPanel : cuesPanel}
          </div>
        </div>
      </div>
      {saveWin && (() => {
        const n = (f) => items.filter(f).length;
        const rows = [
          ["lights", "Lights", `${n((i) => isTruss(i.type) || isScreen(i.type))} truss & screens · ${n((i) => isLight(i.type))} fixtures`, "To this venue's stage"],
          ["band", "Band", `${n((i) => isPerson(i.type))} people · ${n((i) => isInstrument(i.type))} instruments`, "To an artist template"],
          ["risers", "Risers", `${n((i) => isRiser(i.type))} on stage`, "With what you save"],
        ];
        const ok = (saveWin.lights || saveWin.band) && (!saveWin.band || saveWin.artist.trim());
        return (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70" onClick={(e) => { if (e.target === e.currentTarget) setSaveWin(null); }}>
            <div className="w-full max-w-[380px] rounded-[10px] border p-3 flex flex-col gap-2.5" style={{ background: "#141414", borderColor: "#2f4d1f" }} role="dialog" aria-label="Save">
              <div className="flex items-center gap-2">
                <span className="text-[11px] tracking-[0.18em] font-bold" style={mono}>SAVE</span>
                <span className="text-white/50 text-[12.5px] truncate">{name.trim()}</span>
              </div>
              {rows.map(([k, label, sub, where]) => (
                <button key={k} type="button" role="checkbox" aria-checked={!!saveWin[k]} onClick={() => setSaveWin((w) => ({ ...w, [k]: !w[k] }))}
                  className="min-h-[52px] rounded-[8px] border px-3 py-2 flex items-center gap-3 text-left" style={saveWin[k] ? { background: "#16240d", borderColor: MA.green } : { background: "#1b1b1b", borderColor: "#2c2c2c" }}>
                  <span className="w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0" style={{ borderColor: saveWin[k] ? MA.green : "#555", background: saveWin[k] ? MA.green : "transparent" }}>{saveWin[k] && <Check className="w-3.5 h-3.5 text-black" strokeWidth={3} />}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14.5px] font-semibold">{label}</span>
                    <span className="block text-[12px] text-white/50 truncate">{sub}</span>
                  </span>
                  <span className="text-[11px] text-white/40 text-right shrink-0 max-w-[110px]">{where}</span>
                </button>
              ))}
              {saveWin.band && (
                <input value={saveWin.artist} onChange={(e) => setSaveWin((w) => ({ ...w, artist: e.target.value }))} placeholder="Artist name (e.g. The Midnight)" aria-label="Artist name for the band" maxLength={80} list="sp-ld-bands"
                  className="min-h-[42px] rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] px-2.5 text-[16px] text-white placeholder:text-white/30 focus:outline-none" />
              )}
              <datalist id="sp-ld-bands">{(savedBands || []).map((b) => <option key={b.id} value={b.name} />)}</datalist>
              {!saveWin.lights && saveWin.band && <p className="text-[12px] text-white/45">Only the band is saved: this venue's stage stays as it was.</p>}
              <div className="flex gap-2 pt-0.5">
                <button type="button" onClick={() => setSaveWin(null)} className="flex-1 h-11 rounded-[6px] border text-[14px] font-semibold" style={keyOff}>Cancel</button>
                <button type="button" onClick={doSave} disabled={!ok || saving} className="flex-1 h-11 rounded-[6px] text-[14px] font-bold disabled:opacity-40" style={{ background: MA.green, color: "#111" }}>Save</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>,
    document.body
  );
}

// What someone plays (jobs 389, 390): the stage plot's instrument icons, or
// none - the icon alone, the name read out for screen readers.
function PartIcon({ part, color, size = 26 }) {
  if (!part) return <UserRound className="shrink-0" style={{ width: size, height: size, color: color || "#E5E7EB" }} aria-hidden="true" />;
  return <span aria-hidden="true" className="block shrink-0 [&>svg]:w-full [&>svg]:h-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: stageIconSvg(part, color, size) }} />;
}
// Two rows of six (job 393); small in the edit box.
function PartChips({ value, onChange, small = false, noNone = false }) {
  const chip = `${small ? "h-10" : "h-12"} w-full rounded-[10px] border flex items-center justify-center`;
  return (
    <div className="grid grid-cols-6 gap-1.5" style={{ maxWidth: small ? 300 : 360 }} role="group" aria-label="Plays">
      {!noNone && <button type="button" onClick={() => onChange("")} aria-pressed={!value} aria-label="No instrument" title="No instrument" className={chip}
        style={!value ? { background: "#2a2a2a", borderColor: "#E5E7EB" } : { background: "#161616", borderColor: "#333" }}><PartIcon part="" color={!value ? "#fff" : "#9a9a9a"} size={24} /></button>}
      {STAGE_POSITIONS.filter((p) => p.key !== "other").map((p) => ( // no "Other" here (job 396)
        <button key={p.key} type="button" onClick={() => onChange(p.key)} aria-pressed={value === p.key} aria-label={p.label} title={p.label} className={chip}
          style={value === p.key ? { background: p.color + "33", borderColor: p.color } : { background: "#161616", borderColor: "#333" }}><PartIcon part={p.key} color={p.color} size={30} /></button>
      ))}
    </div>
  );
}

// The height you can type (job 491): feet, to the half foot, 0-80. Blank
// when the picked ones are at different heights. Saved on Enter or leaving.
function HeightInput({ value, onSet }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? (value === null ? "" : String(value));
  const done = () => { if (draft !== null && draft.trim() !== "") onSet(draft); setDraft(null); };
  return (
    <span className="relative w-16 shrink-0">
      <input type="number" inputMode="decimal" min="0" max="80" step="0.5" value={shown} placeholder="mixed"
        aria-label="Height in feet" onChange={(e) => setDraft(e.target.value)} onBlur={done}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); } }}
        className="w-full h-9 rounded-[6px] bg-[#0e0e0e] border border-[#2c2c2c] pl-2 pr-5 text-center text-white text-[14px] font-semibold tabular-nums placeholder:text-white/30 placeholder:text-[11px] focus:outline-none focus:border-[#8CFF3D] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] text-white/45 pointer-events-none">ft</span>
    </span>
  );
}

// A size in feet you can clear and type freely (job 498): what's typed
// stays as typed; it's checked (kept between min and max) when you're done -
// Enter or leaving the box. Left empty, it goes back to what it was.
function FeetInput({ value, min, max, whole = false, label, onSet, className }) {
  const [draft, setDraft] = useState(null);
  const done = () => {
    if (draft !== null && draft.trim() !== "" && Number.isFinite(Number(draft))) {
      const v = Math.min(max, Math.max(min, Number(draft)));
      onSet(whole ? Math.round(v) : v);
    }
    setDraft(null);
  };
  return (
    <input type="number" inputMode={whole ? "numeric" : "decimal"} min={min} max={max} value={draft ?? String(value ?? "")} aria-label={label}
      onChange={(e) => setDraft(e.target.value)} onBlur={done} onFocus={(e) => e.target.select()}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); } }}
      className={className} />
  );
}
