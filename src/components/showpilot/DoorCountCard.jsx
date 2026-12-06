import React, { useEffect, useState } from "react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT } from "@/lib/sceneStyle";
import { eventTitle } from "@/lib/eventTitle";
import { useVenues, forgetVenues, saveVenueDetails } from "@/lib/venues";
import AfterTheShowSheet from "@/components/showpilot/AfterTheShowSheet";
import KeepsakeSheet from "@/components/showpilot/KeepsakeSheet";
import { cleanCount, peopleOf, doorCountSkipped, skipDoorCount, lateOf, stepLate, lateSkipped, skipLate } from "@/lib/keyFields";

// The morning-after card on a venue's Needs me (job 495): one number the coach
// needs, asked once. It looks at the venue's most recent night from the last
// week and shows only while that night has no head count. Answering saves it
// into the night's settlement figures; Skip hides it for good. After the count
// (and the capacity, once) it asks whether the night ran on time, kept in the
// same figures as `late_min` (0 = on time).
export default function DoorCountCard({ gigs, userId, accent }) {
  const { venues } = useVenues();
  const [gig, setGig] = useState(null);
  const [settlement, setSettlement] = useState(null);
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [capAsk, setCapAsk] = useState(false); // second step: the room's capacity, once
  const [cap, setCap] = useState("");
  const [lateStep, setLateStep] = useState(false); // last step: did the night run on time
  const [behind, setBehind] = useState(false); // chose "ran behind", picking the minutes
  const [late, setLate] = useState(0);
  const [done, setDone] = useState(false); // all answered: link on to the night's results
  const [sheet, setSheet] = useState(null); // "after" | "keepsake"

  const pick = React.useMemo(() => {
    const today = new Date(); const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const t = iso(today); const wk = new Date(today); wk.setDate(wk.getDate() - 7);
    return (gigs || [])
      .filter((g) => g.id && g.date && g.date < t && g.date >= iso(wk) && g.owner_id === userId && !doorCountSkipped(g.id))
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
  }, [gigs, userId]);

  useEffect(() => {
    let off = false;
    setGig(null); setSettlement(null); setLateStep(false); setBehind(false); setLate(0); setDone(false); setSheet(null);
    if (!pick) return undefined;
    (async () => {
      const { data, error } = await supabase.rpc("get_event_settlement", { p_show: pick.id });
      if (error) { console.error(error); return; }
      if (off || !data?.can_view) return;
      setSettlement(data.settlement || null);
      if (!peopleOf(data.settlement?.figures)) setGig(pick);
      else if (lateOf(data.settlement?.figures) == null && !lateSkipped(pick.id)) { setGig(pick); setLateStep(true); }
    })();
    return () => { off = true; };
  }, [pick]);

  // The venue profile this night belongs to (job 508): the one named like the
  // event, else the only venue. Its capacity is the one source of truth.
  const norm = (v) => String(v || "").trim().toLowerCase();
  const venueRow = gig ? (venues.find((v) => norm(v.name) === norm(gig.venue)) || (venues.length === 1 ? venues[0] : null)) : null;
  const haveCap = !!(String(venueRow?.data?.capacity ?? "").trim() || String(gig?.venue_info?.capacity ?? "").trim());

  if (!gig) return null;

  const save = async () => {
    const n = cleanCount(value);
    if (!n) { setErr("Type a number."); return; }
    setBusy(true); setErr("");
    const figures = { ...(settlement?.figures || {}), people: n };
    const savedFigures = figures;
    const { error } = await supabase.rpc("save_event_settlement", { p_show: gig.id, p_figures: figures, p_owed: settlement?.owed ?? null });
    setBusy(false);
    if (error) { console.error(error); setErr("Couldn't save. Check your signal."); return; }
    setSettlement({ ...(settlement || {}), figures: savedFigures });
    // The count alone can't say how full the room was: ask for the capacity once.
    if (!haveCap) { setCapAsk(true); setEditing(false); return; }
    setLateStep(true);
  };
  // Saves the capacity on the venue's profile (every night reads it) and on this night.
  const saveCap = async () => {
    const n = cleanCount(cap);
    if (!n) { setErr("Type a number."); return; }
    setBusy(true); setErr("");
    // The latest venue_info, changing only the capacity (job 569): never this
    // page's older copy over what others saved since.
    const { data: cur } = await supabase.from("shows").select("venue_info").eq("id", gig.id).maybeSingle();
    const { _base, ...vi } = (cur?.venue_info && typeof cur.venue_info === "object") ? cur.venue_info : (gig.venue_info || {}); // eslint-disable-line no-unused-vars
    const jobs = [supabase.from("shows").update({ venue_info: { ...vi, capacity: n } }).eq("id", gig.id)];
    // The venue's profile: onto its latest copy (cross-device audit).
    if (venueRow) jobs.push(saveVenueDetails(venueRow.id, { capacity: n }).then(() => ({ error: null }), (error) => ({ error })));
    const results = await Promise.all(jobs);
    setBusy(false);
    if (results.some((r) => r.error)) { console.error(results.find((r) => r.error).error); setErr("Couldn't save. Check your signal."); return; }
    forgetVenues();
    setCapAsk(false);
    setLateStep(true);
  };
  // Did the night run on time: 0 = yes, otherwise the minutes it finished behind.
  const saveLate = async (n) => {
    setBusy(true); setErr("");
    const figures = { ...(settlement?.figures || {}), late_min: n };
    const { error } = await supabase.rpc("save_event_settlement", { p_show: gig.id, p_figures: figures, p_owed: settlement?.owed ?? null });
    setBusy(false);
    if (error) { console.error(error); setErr("Couldn't save. Check your signal."); return; }
    setLateStep(false); setDone(true);
  };
  const skipLateStep = () => { skipLate(gig.id); setLateStep(false); setDone(true); };
  const skip = () => { skipDoorCount(gig.id); setGig(null); };
  const when = new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long" });

  if (done) {
    return (
      <>
        <div className="mx-5 mb-4 rounded-[14px] p-4 flex flex-col gap-3" style={{ border: `1px solid ${accent}`, background: "#101010" }}>
          <div className="flex flex-col gap-0.5">
            <span className="text-[16px] font-bold text-white">Thanks. {when}'s night is ready.</span>
            <span className="text-[13px] text-white/50">{eventTitle(gig)} · see how it went, or add the ticket sales and costs.</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSheet("keepsake")} className="flex-1 h-11 rounded-full text-[14px] font-bold" style={{ background: accent, color: "#0d0d0d" }}>See how it went</button>
            <button type="button" onClick={() => setSheet("after")} className="flex-1 h-11 rounded-full border border-[#3f3f46] text-[14px] font-semibold text-white">After the show</button>
            <button type="button" onClick={() => setGig(null)} className="h-11 px-3 rounded-full border border-[#3f3f46] text-[14px] font-semibold text-white/70">Not now</button>
          </div>
        </div>
        {sheet === "keepsake" && <KeepsakeSheet gig={gig} onClose={() => { setSheet(null); setGig(null); }} />}
        {sheet === "after" && <AfterTheShowSheet gig={gig} onClose={() => { setSheet(null); setGig(null); }} />}
      </>
    );
  }

  if (lateStep) {
    return (
      <div className="mx-5 mb-4 rounded-[14px] p-4 flex flex-col gap-3" style={{ border: `1px solid ${accent}`, background: "#101010" }}>
        <div className="flex flex-col gap-0.5">
          <span className="text-[16px] font-bold text-white">Did {when}'s show run on time?</span>
          <span className="text-[13px] text-white/50">{eventTitle(gig)} · asked once, so your coach can show where time was lost.</span>
        </div>
        {behind ? (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setLate(stepLate(late, -1))} aria-label="Fewer minutes" className="w-11 h-11 rounded-full border border-[#3f3f46] text-white text-[20px]">−</button>
            <span className="flex-1 text-center text-[20px] font-extrabold text-white" style={{ fontFamily: SCENE_FONT }}>{late} min behind</span>
            <button type="button" onClick={() => setLate(stepLate(late, 1))} aria-label="More minutes" className="w-11 h-11 rounded-full border border-[#3f3f46] text-white text-[20px]">+</button>
            <button type="button" onClick={() => saveLate(late || 5)} disabled={busy} className="h-11 px-5 rounded-full text-[14px] font-bold disabled:opacity-50" style={{ background: accent, color: "#0d0d0d" }}>{busy ? "Saving…" : "Save"}</button>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="button" onClick={() => saveLate(0)} disabled={busy} className="flex-1 h-11 rounded-full text-[14px] font-bold disabled:opacity-50" style={{ background: accent, color: "#0d0d0d" }}>Yes, on time</button>
            <button type="button" onClick={() => { setBehind(true); setLate(15); }} className="flex-1 h-11 rounded-full border border-[#3f3f46] text-[14px] font-semibold text-white">Ran behind</button>
            <button type="button" onClick={skipLateStep} className="h-11 px-3 rounded-full border border-[#3f3f46] text-[14px] font-semibold text-white/70">Skip</button>
          </div>
        )}
        {err && <span className="text-[13px] text-red-400">{err}</span>}
      </div>
    );
  }

  if (capAsk) {
    return (
      <div className="mx-5 mb-4 rounded-[14px] p-4 flex flex-col gap-3" style={{ border: `1px solid ${accent}`, background: "#101010" }}>
        <div className="flex flex-col gap-0.5">
          <span className="text-[16px] font-bold text-white">Thanks. What's your capacity?</span>
          <span className="text-[13px] text-white/50">Asked once, so your coach can show how full the room got. It's saved on your venue profile.</span>
        </div>
        <div className="flex items-center gap-2">
          <input autoFocus value={cap} onChange={(e) => setCap(cleanCount(e.target.value))} inputMode="numeric" placeholder="250" aria-label="Room capacity"
            className="flex-1 min-w-0 h-11 px-3 rounded-[10px] bg-[#151515] border border-[#2a2a2a] text-white text-[18px] outline-none focus:border-white/30" style={{ fontFamily: SCENE_FONT }} />
          <button type="button" onClick={saveCap} disabled={busy} className="h-11 px-5 rounded-full text-[14px] font-bold disabled:opacity-50" style={{ background: accent, color: "#0d0d0d" }}>{busy ? "Saving…" : "Save"}</button>
          <button type="button" onClick={() => { setCapAsk(false); setLateStep(true); }} className="h-11 px-3 rounded-full border border-[#3f3f46] text-[14px] font-semibold text-white/70">Skip</button>
        </div>
        {err && <span className="text-[13px] text-red-400">{err}</span>}
      </div>
    );
  }

  return (
    <div className="mx-5 mb-4 rounded-[14px] p-4 flex flex-col gap-3" style={{ border: `1px solid ${accent}`, background: "#101010" }}>
      <div className="flex flex-col gap-0.5">
        <span className="text-[16px] font-bold text-white">How many came through the door?</span>
        <span className="text-[13px] text-white/50">{when}'s show · {eventTitle(gig)}</span>
      </div>
      {editing ? (
        <div className="flex items-center gap-2">
          <input autoFocus value={value} onChange={(e) => setValue(cleanCount(e.target.value))} inputMode="numeric" placeholder="212" aria-label="People through the door"
            className="flex-1 min-w-0 h-11 px-3 rounded-[10px] bg-[#151515] border border-[#2a2a2a] text-white text-[18px] outline-none focus:border-white/30" style={{ fontFamily: SCENE_FONT }} />
          <button type="button" onClick={save} disabled={busy} className="h-11 px-5 rounded-full text-[14px] font-bold disabled:opacity-50" style={{ background: accent, color: "#0d0d0d" }}>{busy ? "Saving…" : "Save"}</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setEditing(true)} className="flex-1 h-11 rounded-full text-[14px] font-bold" style={{ background: accent, color: "#0d0d0d" }}>Enter number</button>
          <button type="button" onClick={skip} className="flex-1 h-11 rounded-full border border-[#3f3f46] text-[14px] font-semibold text-white/70">Skip</button>
        </div>
      )}
      {err && <span className="text-[13px] text-red-400">{err}</span>}
    </div>
  );
}
