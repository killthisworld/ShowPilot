import React from "react";
import { supabase } from "@/api/supabaseClient";
import { isVocalInput, memberSings } from "@/components/showpilot/VocalsQuestion";

// Input lists for a stage plot (job 516).
// - The act's list: built from its members (each instrument, plus Vocals when
//   they sing and have no vocal line), in lineup order.
// - The audio engineer's routing: his own copy of it - the channel order he
//   patched, his own names and mics, inputs he added (talkback, spares), the
//   console, and who's on monitors or IEM. Kept on his account beside his own
//   stage layouts (user_preferences.stage_plot_layouts, under "routing:<act>"),
//   by act name, so the next time that act plays it's already there.
//   { v: 1, console, rows: [{ id, input, mic, p48, member, key }], buses: { [member]: "IEM" | "Monitor" }, seen: [key], updated }

const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
export const rowKey = (member, input) => `${norm(member)}|${norm(input)}`;
const routingKeyOf = (actName) => `routing:${norm(actName) || "act"}`;
const CONSOLE_KEY = "routing:_console";
const newId = () => Math.random().toString(36).slice(2, 10);

// Drums (job 561): a kit can say how many toms and whether there's a drum
// pad. The toms ride on the drum line ("Drums (3 toms)"); a pad is its own
// DI line, since it needs its own channels.
export const isDrumKit = (x) => /\bdrums?\b|drum ?kit|\bkit\b/i.test(String(x?.name || "")) && !/\bpad\b|machine/i.test(String(x?.name || ""));
export const drumNote = (x) => (isDrumKit(x) ? [Number(x.toms) > 0 && `${Number(x.toms)} tom${Number(x.toms) === 1 ? "" : "s"}`, x.pad && "pad"].filter(Boolean).join(" · ") : "");
// The input lines one instrument makes.
export function instrumentRows(x) {
  const toms = isDrumKit(x) && Number(x.toms) > 0 ? Number(x.toms) : 0;
  const out = [{ name: x.name, input: toms ? `${x.name} (${toms} tom${toms === 1 ? "" : "s"})` : x.name, mic: x.mic_di || "", p48: !!x.phantom_power }];
  if (isDrumKit(x) && x.pad) out.push({ name: "Drum pad", input: "Drum pad", mic: "DI", p48: false });
  return out;
}

// The act's own list, one row per input.
export function actInputRows(members = [], getInstruments) {
  const rows = [];
  members.forEach((m, i) => {
    const who = (m?.name || "").trim() || `Member ${i + 1}`;
    const insts = (getInstruments(m) || []).filter((x) => String(x?.name || "").trim());
    insts.forEach((x) => instrumentRows(x).forEach((r) => rows.push({ key: rowKey(who, r.name), input: r.input, mic: r.mic, p48: r.p48, member: who })));
    if (memberSings(m, insts) && !insts.some(isVocalInput)) rows.push({ key: rowKey(who, "Vocals"), input: "Vocals", mic: "Mic", p48: false, member: who });
  });
  return rows;
}

// A first routing: the act's list as it stands, in its order.
export function routingFrom(actRows, consoleName = "") {
  return {
    v: 1,
    console: consoleName,
    rows: actRows.map((r) => ({ id: newId(), input: r.input, mic: r.mic, p48: r.p48, member: r.member, key: r.key })),
    buses: {},
    seen: actRows.map((r) => r.key),
    updated: new Date().toISOString(),
  };
}
export const blankRow = () => ({ id: newId(), input: "", mic: "", p48: false, member: "", key: "" });
// Channel numbers (job 564): a row can be given its own number (ch), so an
// input can sit on ch 24 without blanks before it; the rows after it count on
// from there.
export function channelNumbers(rows = []) {
  let n = 0;
  return rows.map((x) => { n = Number(x?.ch) > 0 ? Number(x.ch) : n + 1; return n; });
}

// Inputs the act has added since the routing was made.
export function addedSince(routing, actRows) {
  if (!routing) return [];
  const seen = new Set([...(routing.seen || []), ...(routing.rows || []).map((r) => r.key).filter(Boolean)]);
  return actRows.filter((r) => !seen.has(r.key));
}

// Who hears what: the act's answers, with the engineer's changes over them.
export function busOf(member, name, buses) {
  const own = buses?.[name];
  if (own === "IEM" || own === "Monitor") return own;
  return member?.bus_type === "IEM" || member?.bus_type === "Monitor" ? member.bus_type : null;
}

let cache; // { routings: {...}, console } once loaded
const EVT = "sp-input-routing";
async function loadAll() {
  if (cache) return cache;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return (cache = { routings: {}, console: "", name: "" });
  const { data } = await supabase.from("user_preferences").select("stage_plot_layouts, display_name").eq("user_id", user.id).maybeSingle();
  const all = data?.stage_plot_layouts || {};
  const routings = {};
  Object.keys(all).forEach((k) => { if (k.startsWith("routing:") && k !== CONSOLE_KEY) routings[k] = all[k]; });
  cache = { routings, console: typeof all[CONSOLE_KEY] === "string" ? all[CONSOLE_KEY] : "", name: String(data?.display_name || "").trim().split(/\s+/)[0] || "" };
  return cache;
}

// The engineer's routing for one act, and his last console.
export function useInputRouting(actName) {
  const [, bump] = React.useState(0);
  React.useEffect(() => {
    let off = false;
    const sync = () => { if (!off) bump((n) => n + 1); };
    window.addEventListener(EVT, sync);
    loadAll().then(sync).catch(() => {});
    return () => { off = true; window.removeEventListener(EVT, sync); };
  }, []);
  return { routing: cache?.routings?.[routingKeyOf(actName)] || null, lastConsole: cache?.console || "", firstName: cache?.name || "", ready: !!cache };
}

// Save (or, with null, clear) the routing for an act. Read-modify-write so
// the stage layouts beside it stay as they are.
export async function saveInputRouting(actName, routing) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Sign in to keep your routing.";
  const { data: row, error: readErr } = await supabase.from("user_preferences").select("stage_plot_layouts").eq("user_id", user.id).maybeSingle();
  if (readErr) return "Couldn't save your routing. Try again.";
  const next = { ...(row?.stage_plot_layouts || {}) };
  const k = routingKeyOf(actName);
  if (routing) next[k] = { ...routing, updated: new Date().toISOString() };
  else delete next[k];
  if (routing?.console) next[CONSOLE_KEY] = routing.console;
  const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, stage_plot_layouts: next }, { onConflict: "user_id" });
  if (error) return "Couldn't save your routing. Try again.";
  const base = await loadAll();
  cache = { ...base, routings: { ...base.routings, ...(routing ? { [k]: next[k] } : {}) }, console: next[CONSOLE_KEY] || base.console };
  if (!routing) delete cache.routings[k];
  try { window.dispatchEvent(new CustomEvent(EVT)); } catch {}
  return null;
}
