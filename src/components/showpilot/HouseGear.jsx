import React, { useState } from "react";
import { Check, Drum, Headphones, Lightbulb, Mic, Plus, SlidersHorizontal, Speaker, X, Zap } from "lucide-react";
import { SCENE_MONO } from "@/lib/sceneStyle";
import { FIXTURE_TYPES } from "@/lib/lightingRig";
import { fixtureOf } from "@/lib/rigFromText";
import { actInputRows } from "@/lib/inputRouting";

// The venue's House gear (job 544): counts and switches instead of text
// boxes, so the engineer and the band read it at a glance. Kept in
// venue_info.house_gear; the console model stays in the event's `console`
// and power in `power_notes`. Every save also writes short pa / backline /
// mics_monitors lines, so the day sheet, PDFs and event link still read it.
//
// house_gear: {
//   console: { channels, mons: "foh" | "own" },
//   pa: { model, per_side, subs, fills, delays },
//   mons: { wedges, mixes, iem, drum_fill },
//   mics: [{ id, name, qty }], di, xlr, stands,
//   backline: { drums, drums_model, bass, bass_model, guitar_amps, piano },
//   lighting: { ld, console, haze, fixtures: [{ id, name, type, qty }] },
//   heads_up, old_notes,
// }

const uid = () => Math.random().toString(36).slice(2, 9);
const n = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0);
const COMMON_MICS = ["SM58", "SM57", "Beta 58", "Beta 52", "Beta 91", "e604", "e906", "MD421", "KSM137", "C414", "Wireless"];
const FIX = Object.fromEntries(FIXTURE_TYPES.map((t) => [t.type, t]));

// A number at the start of a note: "12", "12 SM58", "22 working".
const firstNum = (s) => { const m = String(s || "").match(/\d+/); return m ? +m[0] : 0; };
// "12 SM58, 6 SM57" -> [{ name: "SM58", qty: 12 }, ...]
function micsFromText(s) {
  const out = [];
  String(s || "").split(/[,;\n]+/).forEach((part) => {
    const m = part.trim().match(/^(\d+)\s*[x×]?\s*(.+)$/i) || part.trim().match(/^(.+?)\s*[x×]\s*(\d+)$/i);
    if (!m) return;
    const [qty, name] = /^\d+$/.test(m[1]) ? [+m[1], m[2]] : [+m[2], m[1]];
    if (name.trim()) out.push({ id: uid(), name: name.trim().slice(0, 30), qty });
  });
  return out;
}

// The gear as saved, or a first copy from the older Venue Provides faders
// (their notes) so nothing already entered is lost.
export function houseGearOf(vi = {}, gig = {}) {
  if (vi.house_gear && typeof vi.house_gear === "object") return vi.house_gear;
  const vc = gig.venue_checklist || {};
  const note = (k) => (vc[k]?.checked ? vc[k].notes || "" : "");
  const monsNote = note("onstage_monitors");
  const wedges = (monsNote.match(/(\d+)\s*wedge/i) || [])[1];
  const mixes = (monsNote.match(/(\d+)\s*mix/i) || [])[1];
  const old = [vi.pa, vi.backline, vi.mics_monitors].filter((x) => x && String(x).trim()).join("\n");
  return {
    pa: { model: note("pa_house_monitors"), subs: vc.sub?.checked ? firstNum(vc.sub.notes) || 0 : 0, fills: !!vc.fills_delays?.checked },
    mons: { wedges: wedges ? +wedges : 0, mixes: mixes ? +mixes : 0 },
    mics: micsFromText(note("mics")),
    di: firstNum(note("di_boxes")),
    xlr: firstNum(note("xlrs")),
    old_notes: old,
  };
}

const plural = (k, w) => `${k} ${w}${k === 1 ? "" : "s"}`;
const join = (xs) => xs.filter(Boolean).join(" · ");
const micTotal = (hg) => (hg.mics || []).reduce((a, m) => a + n(m.qty), 0);

// Lights on the event's 3D stage, counted by kind (the rig is never typed twice).
export function rigFixtures(rig) {
  const by = {};
  (rig?.items || []).forEach((it) => { if (FIX[it.type]) by[it.type] = (by[it.type] || 0) + 1; });
  return Object.entries(by).map(([type, qty]) => ({ id: type, type, name: FIX[type].label, qty }));
}

// The one-line totals each card shows, also used for the text copies.
export function gearLines(hg = {}, gig = {}) {
  const pa = hg.pa || {}, mons = hg.mons || {}, bl = hg.backline || {}, li = hg.lighting || {};
  const fixtures = rigFixtures(gig.lighting_rig).length ? rigFixtures(gig.lighting_rig) : li.fixtures || [];
  return {
    console: join([gig.console, n(hg.console?.channels) && `${n(hg.console.channels)} ch`, hg.console?.mons === "own" ? "own monitor desk" : hg.console?.mons === "foh" && "mons from FOH"]),
    pa: join([pa.model, n(pa.per_side) && `${n(pa.per_side)} a side`, n(pa.subs) && plural(n(pa.subs), "sub"), pa.fills && "front fills", pa.delays && "delays"]),
    mons: join([n(mons.wedges) && plural(n(mons.wedges), "wedge"), n(mons.mixes) && plural(n(mons.mixes), "mix").replace("mixs", "mixes"), n(mons.iem) && `${n(mons.iem)} IEM`, mons.drum_fill && "drum fill"]),
    mics: join([...(hg.mics || []).filter((m) => n(m.qty)).map((m) => `${n(m.qty)} ${m.name}`), n(hg.di) && `${n(hg.di)} DI`, n(hg.xlr) && `${n(hg.xlr)} XLR`, n(hg.stands) && plural(n(hg.stands), "stand")]),
    backline: join([bl.drums && (bl.drums_model ? `Drum kit (${bl.drums_model})` : "Drum kit"), bl.bass && (bl.bass_model ? `Bass amp (${bl.bass_model})` : "Bass amp"), n(bl.guitar_amps) && plural(n(bl.guitar_amps), "guitar amp"), bl.piano && "Piano"]),
    lighting: join([...fixtures.filter((f) => n(f.qty)).map((f) => `${n(f.qty)} ${f.name}`), li.haze && "haze", li.ld && "house LD", li.console]),
  };
}

// Short text copies for the pages that still read plain lines.
export function gearText(hg, gig) {
  const l = gearLines(hg, gig);
  return {
    pa: l.pa,
    backline: l.backline,
    mics_monitors: [l.mics && `Mics: ${l.mics}`, l.mons && `Monitors: ${l.mons}`, l.lighting && `Lighting: ${l.lighting}`].filter(Boolean).join("\n"),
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
  const haveMics = micTotal(hg), haveDi = n(hg.di);
  if (!haveMics && !haveDi) return [];
  return (gig.bands || []).map((a) => {
    const need = actNeeds(a);
    if (!need.mics && !need.di) return null;
    const short = [need.mics > haveMics && `${need.mics - haveMics} mic${need.mics - haveMics === 1 ? "" : "s"}`, need.di > haveDi && `${need.di - haveDi} DI`].filter(Boolean);
    return { act: a.band_name || "The act", need, short, haveMics, haveDi };
  }).filter(Boolean);
}

// ---------- small pieces ----------
const mono = { fontFamily: SCENE_MONO };
function Card({ icon: Icon, title, total, color, children }) {
  return (
    <div className="rounded-xl border border-[#262626] bg-[#101010] min-w-0">
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-[#1f1f1f] min-w-0">
        <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${color}1f`, color }}><Icon className="w-4 h-4" /></span>
        <span className="font-bold text-[15px] shrink-0">{title}</span>
        {total && <span className="ml-auto text-[11px] tracking-[0.06em] text-white/50 truncate text-right" style={mono}>{total.toUpperCase()}</span>}
      </div>
      <div className="px-3.5 py-3 flex flex-wrap gap-2 items-center">{children}</div>
    </div>
  );
}
const box = "flex items-center gap-2 bg-[#181818] border border-[#2a2a2a] rounded-lg pl-3 pr-1.5 py-1.5 text-[14px]";
function Stepper({ label, value, onChange, strong = false }) {
  const v = n(value);
  return (
    <span className={box}>
      <span className={strong ? "font-bold" : "text-white/80"}>{label}</span>
      <span className="flex items-center rounded-md overflow-hidden border border-[#333]">
        <button type="button" onClick={() => onChange(Math.max(0, v - 1))} aria-label={`One less ${label}`} className="w-7 h-7 flex items-center justify-center bg-[#1f1f1f] text-white/60 hover:text-white">−</button>
        <input value={v || ""} placeholder="0" inputMode="numeric" onChange={(e) => onChange(n(e.target.value.replace(/\D/g, "").slice(0, 3)))} aria-label={label} className="w-9 h-7 bg-transparent text-center text-[14px] font-bold outline-none" style={mono} />
        <button type="button" onClick={() => onChange(v + 1)} aria-label={`One more ${label}`} className="w-7 h-7 flex items-center justify-center bg-[#1f1f1f] text-white/60 hover:text-white">+</button>
      </span>
    </span>
  );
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
function Model({ value, onChange, placeholder, wide = false }) {
  return <input value={value || ""} onChange={(e) => onChange(e.target.value.slice(0, 60))} placeholder={placeholder} className={`h-[42px] px-3 rounded-lg bg-[#181818] border border-[#2a2a2a] text-white text-[16px] sm:text-[14px] placeholder:text-white/30 outline-none focus:border-white/40 min-w-0 ${wide ? "flex-1 basis-[240px]" : "w-full sm:w-[220px]"}`} />;
}
function Seg({ label, value, options, onChange, color }) {
  return (
    <span className={box}>
      <span className="text-white/80">{label}</span>
      <span className="flex rounded-md overflow-hidden border border-[#333] text-[13px]">
        {options.map(([k, t]) => (
          <button key={k} type="button" onClick={() => onChange(value === k ? null : k)} className="px-2.5 h-7 font-semibold" style={value === k ? { background: color, color: "#0d0d0d" } : { color: "rgba(255,255,255,0.6)" }}>{t}</button>
        ))}
      </span>
    </span>
  );
}

// The act-vs-house line, green when covered, orange when short.
function Coverage({ hg, gig }) {
  const rows = coverage(hg, gig);
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => {
        const ok = !r.short.length;
        const c = ok ? "#8CFF3D" : "#FF8A3D";
        return (
          <div key={r.act} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] leading-snug" style={{ background: `${c}14`, border: `1px solid ${c}66` }}>
            {ok ? <Check className="w-5 h-5 shrink-0" style={{ color: c }} /> : <Zap className="w-5 h-5 shrink-0" style={{ color: c }} />}
            <span className="min-w-0">
              <b style={{ color: c }}>{ok ? `Covers ${r.act}'s inputs` : `${r.act}: short ${r.short.join(" and ")}`}</b>
              <span className="block text-[12.5px] text-white/55">{`Needs ${plural(r.need.mics, "mic")}${r.need.di ? ` and ${r.need.di} DI` : ""}. House has ${plural(r.haveMics, "mic")}, ${r.haveDi} DI.`}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ---------- read view: big numbers, for the engineer and the band ----------
function Tile({ icon: Icon, title, color, children, className = "" }) {
  return (
    <div className={`rounded-xl border border-[#232323] bg-[#121212] px-3.5 py-3 min-w-0 ${className}`}>
      <div className="flex items-center gap-2 text-[11px] font-bold tracking-[0.14em]" style={{ ...mono, color }}><Icon className="w-3.5 h-3.5" />{title}</div>
      {children}
    </div>
  );
}
function Nums({ items }) {
  const shown = items.filter(([k]) => n(k));
  if (!shown.length) return null;
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 mt-2">
      {shown.map(([k, w], i) => (
        <div key={i} className="flex flex-col min-w-0"><b className="text-[22px] leading-none" style={mono}>{n(k)}</b><span className="text-[12px] text-white/55 mt-1 truncate max-w-[110px]">{w}</span></div>
      ))}
    </div>
  );
}
const Line = ({ main, sub }) => (main || sub ? (
  <div className="mt-1.5">{main && <p className="text-[15px] text-white/90">{main}</p>}{sub && <p className="text-[13px] text-white/55">{sub}</p>}</div>
) : <p className="mt-1.5 text-[13px] text-white/30">Not listed</p>);

function ReadView({ hg, gig, color }) {
  const pa = hg.pa || {}, mons = hg.mons || {}, bl = hg.backline || {}, li = hg.lighting || {};
  const rigLights = rigFixtures(gig.lighting_rig);
  const fixtures = rigLights.length ? rigLights : (li.fixtures || []);
  const l = gearLines(hg, gig);
  const anything = Object.values(l).some(Boolean) || hg.heads_up || gig.power_notes || hg.old_notes;
  if (!anything) return <p className="text-[15px] text-white/40">The venue hasn't listed its gear yet.</p>;
  const backline = [[bl.drums, bl.drums_model ? `Drum kit · ${bl.drums_model}` : "Drum kit"], [bl.bass, bl.bass_model ? `Bass amp · ${bl.bass_model}` : "Bass amp"], [n(bl.guitar_amps), n(bl.guitar_amps) > 1 ? `${n(bl.guitar_amps)} guitar amps` : "Guitar amp"], [bl.piano, "Piano"]];
  return (
    <div className="flex flex-col gap-2.5">
      <Coverage hg={hg} gig={gig} />
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Tile icon={SlidersHorizontal} title="CONSOLE" color={color}><Line main={gig.console} sub={join([n(hg.console?.channels) && `${n(hg.console.channels)} ch`, hg.console?.mons === "own" ? "own monitor desk" : hg.console?.mons === "foh" && "monitors from FOH"])} /></Tile>
        <Tile icon={Speaker} title="PA" color={color}><Line main={join([pa.model, n(pa.per_side) && `${n(pa.per_side)} a side`])} sub={join([n(pa.subs) && plural(n(pa.subs), "sub"), pa.fills && "front fills", pa.delays && "delays"])} /></Tile>
      </div>
      <Tile icon={Headphones} title="MONITORS" color={color}>
        {l.mons ? <><Nums items={[[mons.wedges, "wedges"], [mons.mixes, "mixes"], [mons.iem, "IEM packs"]]} />{mons.drum_fill && <p className="mt-1.5 text-[13px] text-white/55">Drum fill</p>}</> : <Line />}
      </Tile>
      <Tile icon={Mic} title="MICS · DI · CABLES" color={color}>
        {l.mics ? <><Nums items={(hg.mics || []).map((m) => [m.qty, m.name])} /><Nums items={[[hg.di, "DI"], [hg.xlr, "XLR"], [hg.stands, "stands"]]} /></> : <Line />}
      </Tile>
      <Tile icon={Drum} title="BACKLINE" color={color}>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {backline.map(([on, t]) => <span key={t} className={`text-[13px] rounded-md px-2 py-1 border ${on ? "border-[#333] bg-[#1b1b1b] text-white/90" : "border-[#222] text-white/30 line-through"}`}>{t}</span>)}
        </div>
      </Tile>
      <Tile icon={Lightbulb} title="LIGHTING" color={color}>
        {fixtures.some((f) => n(f.qty)) ? (
          <div className="flex flex-wrap gap-x-5 gap-y-2 mt-2">
            {fixtures.filter((f) => n(f.qty)).map((f) => (
              <div key={f.id} className="flex flex-col"><b className="text-[22px] leading-none flex items-center gap-1.5" style={mono}><span className="w-2 h-2 rounded-full" style={{ background: FIX[f.type]?.color || "#fff" }} />{n(f.qty)}</b><span className="text-[12px] text-white/55 mt-1">{f.name}</span></div>
            ))}
          </div>
        ) : null}
        <Line main={fixtures.some((f) => n(f.qty)) ? "" : join([li.haze && "Haze"]) } sub={join([li.ld && "House LD on site", li.console, fixtures.some((f) => n(f.qty)) && li.haze && "haze"])} />
      </Tile>
      {(hg.heads_up || gig.power_notes) && (
        <div className="flex flex-col gap-1 text-[14px] border-l-[3px] border-[#FF6A00] pl-3 py-1">
          {hg.heads_up && <p className="text-[#FFB27A]">{hg.heads_up}</p>}
          {gig.power_notes && <p className="text-white/75"><span className="text-white/45">Power: </span>{gig.power_notes}</p>}
        </div>
      )}
      {hg.old_notes && <p className="text-[13px] text-white/55 whitespace-pre-line">{hg.old_notes}</p>}
    </div>
  );
}

// ---------- edit view: the venue ----------
function EditView({ hg, gig, color, set, onConsole, onPower }) {
  const [adding, setAdding] = useState("");
  const [addingLight, setAddingLight] = useState("");
  const pa = hg.pa || {}, mons = hg.mons || {}, bl = hg.backline || {}, li = hg.lighting || {};
  const mics = hg.mics || [];
  const l = gearLines(hg, gig);
  const put = (k, patch) => set({ ...hg, [k]: { ...(hg[k] || {}), ...patch } });
  const setMic = (id, qty) => set({ ...hg, mics: qty ? mics.map((m) => (m.id === id ? { ...m, qty } : m)) : mics.filter((m) => m.id !== id) });
  const addMic = (name) => {
    const raw = String(name || "").trim();
    const m = raw.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
    const nm = (m ? m[2] : raw).trim().slice(0, 30);
    const many = m ? Math.min(+m[1], 999) : 1;
    if (!nm) return;
    const hit = mics.find((m) => m.name.toLowerCase() === nm.toLowerCase());
    set({ ...hg, mics: hit ? mics.map((x) => (x === hit ? { ...x, qty: n(x.qty) + many } : x)) : [...mics, { id: uid(), name: nm, qty: many }] });
    setAdding("");
  };
  const rigLights = rigFixtures(gig.lighting_rig);
  const fixtures = li.fixtures || [];
  const setLight = (id, qty) => put("lighting", { fixtures: qty ? fixtures.map((f) => (f.id === id ? { ...f, qty } : f)) : fixtures.filter((f) => f.id !== id) });
  const addLight = () => {
    const raw = addingLight.trim();
    if (!raw) return;
    // "8 SlimPAR Pro Q" or "SlimPAR x 8": the number is the count.
    const m = raw.match(/^(\d+)\s*[x×]?\s+(.+)$/i) || raw.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
    const [qty, t] = m ? (/^\d+$/.test(m[1]) ? [+m[1], m[2]] : [+m[2], m[1]]) : [1, raw];
    const f = fixtureOf(t);
    put("lighting", { fixtures: [...fixtures, { id: uid(), name: t.trim().slice(0, 40), type: f?.type || "par", qty: Math.min(qty, 999) || 1 }] });
    setAddingLight("");
  };
  const lightsTotal = rigLights.length ? rigLights : fixtures;
  return (
    <div className="flex flex-col gap-3">
      <Coverage hg={hg} gig={gig} />
      <Card icon={SlidersHorizontal} title="Console" total={l.console} color={color}>
        <Model value={gig.console} onChange={onConsole} placeholder="Yamaha CL5" />
        <Stepper label="Channels" value={hg.console?.channels} onChange={(v) => put("console", { channels: v })} />
        <Seg label="Monitors from" value={hg.console?.mons} options={[["foh", "FOH"], ["own", "Own desk"]]} onChange={(v) => put("console", { mons: v })} color={color} />
      </Card>
      <Card icon={Speaker} title="PA" total={l.pa} color={color}>
        <Model value={pa.model} onChange={(v) => put("pa", { model: v })} placeholder="L-Acoustics Kara" />
        <Stepper label="Per side" value={pa.per_side} onChange={(v) => put("pa", { per_side: v })} />
        <Stepper label="Subs" value={pa.subs} onChange={(v) => put("pa", { subs: v })} />
        <Switch label="Front fills" on={pa.fills} onChange={(v) => put("pa", { fills: v })} color={color} />
        <Switch label="Delays" on={pa.delays} onChange={(v) => put("pa", { delays: v })} color={color} />
      </Card>
      <Card icon={Headphones} title="Monitors" total={l.mons} color={color}>
        <Stepper label="Wedges" value={mons.wedges} onChange={(v) => put("mons", { wedges: v })} />
        <Stepper label="Mixes" value={mons.mixes} onChange={(v) => put("mons", { mixes: v })} />
        <Stepper label="IEM packs" value={mons.iem} onChange={(v) => put("mons", { iem: v })} />
        <Switch label="Drum fill" on={mons.drum_fill} onChange={(v) => put("mons", { drum_fill: v })} color={color} />
      </Card>
      <Card icon={Mic} title="Mics, DI & cables" total={l.mics} color={color}>
        {mics.map((m) => <Stepper key={m.id} label={m.name} strong value={m.qty} onChange={(v) => setMic(m.id, v)} />)}
        <Stepper label="DI boxes" strong value={hg.di} onChange={(v) => set({ ...hg, di: v })} />
        <Stepper label="XLR (working)" strong value={hg.xlr} onChange={(v) => set({ ...hg, xlr: v })} />
        <Stepper label="Stands" strong value={hg.stands} onChange={(v) => set({ ...hg, stands: v })} />
        <div className="w-full flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[12px] font-semibold mr-1" style={{ color }}>+ Add</span>
          {COMMON_MICS.filter((c) => !mics.some((m) => m.name.toLowerCase() === c.toLowerCase())).map((c) => (
            <button key={c} type="button" onClick={() => addMic(c)} className="text-[13px] text-white/65 hover:text-white border border-dashed border-[#3a3a3a] rounded-full px-2.5 py-1">{c}</button>
          ))}
          <form onSubmit={(e) => { e.preventDefault(); addMic(adding); }} className="flex items-center gap-1">
            <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Another mic" className="h-8 w-[120px] px-2.5 rounded-full bg-[#181818] border border-[#2a2a2a] text-[16px] sm:text-[13px] outline-none focus:border-white/40" />
            {adding.trim() && <button type="submit" aria-label="Add this mic" className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: color, color: "#0d0d0d" }}><Plus className="w-4 h-4" /></button>}
          </form>
        </div>
      </Card>
      <Card icon={Drum} title="Backline" total={l.backline} color={color}>
        <Switch label="Drum kit" on={bl.drums} onChange={(v) => put("backline", { drums: v })} color={color} />
        {bl.drums && <Model value={bl.drums_model} onChange={(v) => put("backline", { drums_model: v })} placeholder="Kit (optional)" />}
        <Switch label="Bass amp" on={bl.bass} onChange={(v) => put("backline", { bass: v })} color={color} />
        {bl.bass && <Model value={bl.bass_model} onChange={(v) => put("backline", { bass_model: v })} placeholder="Ampeg SVT + 8x10" />}
        <Stepper label="Guitar amps" value={bl.guitar_amps} onChange={(v) => put("backline", { guitar_amps: v })} />
        <Switch label="Piano" on={bl.piano} onChange={(v) => put("backline", { piano: v })} color={color} />
      </Card>
      <Card icon={Lightbulb} title="Lighting" total={l.lighting} color={color}>
        <Switch label="House LD on site" on={li.ld} onChange={(v) => put("lighting", { ld: v })} color={color} />
        <Model value={li.console} onChange={(v) => put("lighting", { console: v })} placeholder="Lighting console" />
        <Switch label="Haze" on={li.haze} onChange={(v) => put("lighting", { haze: v })} color={color} />
        {rigLights.length ? (
          <div className="w-full flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] tracking-[0.12em] text-white/45" style={mono}>FIXTURES</span>
            <span className="text-[11px] rounded-full px-2 py-0.5 border border-[#8CFF3D]/40 text-[#8CFF3D]">from the 3D stage</span>
            {rigLights.map((f) => <span key={f.id} className={box + " pr-3"}><span className="w-2 h-2 rounded-full" style={{ background: FIX[f.type]?.color }} /><b>{f.qty}</b> {f.name}</span>)}
          </div>
        ) : (
          <div className="w-full flex flex-wrap items-center gap-2 pt-1">
            {lightsTotal.length > 0 && <span className="w-full text-[11px] tracking-[0.12em] text-white/45" style={mono}>FIXTURES</span>}
            {fixtures.map((f) => (
              <span key={f.id} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: FIX[f.type]?.color || "#fff" }} />
                <Stepper label={f.name} strong value={f.qty} onChange={(v) => setLight(f.id, v)} />
              </span>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); addLight(); }} className="flex items-center gap-1">
              <input value={addingLight} onChange={(e) => setAddingLight(e.target.value)} placeholder="Add a light: SlimPAR Pro Q, wash…" className="h-9 w-[230px] max-w-full px-3 rounded-lg bg-[#181818] border border-[#2a2a2a] text-[16px] sm:text-[13px] outline-none focus:border-white/40" />
              {addingLight.trim() && <button type="submit" aria-label="Add this light" className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: color, color: "#0d0d0d" }}><Plus className="w-4 h-4" /></button>}
            </form>
          </div>
        )}
      </Card>
      <Card icon={Zap} title="Power & heads-ups" color={color}>
        <Model wide value={gig.power_notes} onChange={onPower} placeholder="2 × 20A stage left, shore power for the bus" />
        <Model wide value={hg.heads_up} onChange={(v) => set({ ...hg, heads_up: v })} placeholder="Anything that could slow setup: snake ch 14 dead" />
      </Card>
      {hg.old_notes && (
        <div className="flex items-start gap-2 rounded-lg border border-[#262626] px-3 py-2 text-[13px] text-white/55">
          <span className="whitespace-pre-line flex-1">{hg.old_notes}</span>
          <button type="button" onClick={() => set({ ...hg, old_notes: "" })} aria-label="Clear the older notes" title="Clear (now in the cards)" className="p-1 text-white/35 hover:text-white"><X className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
}

// `vi` is the event's own venue_info; `onSave(hg)` stores the gear.
export default function HouseGear({ gig, vi, editable, color = "#60A5FA", onSave, onConsole, onPower }) {
  const hg = houseGearOf(vi || {}, gig);
  return editable
    ? <EditView hg={hg} gig={gig} color={color} set={onSave} onConsole={onConsole} onPower={onPower} />
    : <ReadView hg={hg} gig={gig} color={color} />;
}
