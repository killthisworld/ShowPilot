import React, { useEffect, useState } from "react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT } from "@/lib/sceneStyle";
import { eventTitle } from "@/lib/eventTitle";
import { cleanCount, peopleOf, doorCountSkipped, skipDoorCount } from "@/lib/keyFields";

// The morning-after card on a venue's Needs me (job 495): one number the coach
// needs, asked once. It looks at the venue's most recent night from the last
// week and shows only while that night has no head count. Answering saves it
// into the night's settlement figures; Skip hides it for good.
export default function DoorCountCard({ gigs, userId, accent }) {
  const [gig, setGig] = useState(null);
  const [settlement, setSettlement] = useState(null);
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pick = React.useMemo(() => {
    const today = new Date(); const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const t = iso(today); const wk = new Date(today); wk.setDate(wk.getDate() - 7);
    return (gigs || [])
      .filter((g) => g.id && g.date && g.date < t && g.date >= iso(wk) && g.owner_id === userId && !doorCountSkipped(g.id))
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
  }, [gigs, userId]);

  useEffect(() => {
    let off = false;
    setGig(null); setSettlement(null);
    if (!pick) return undefined;
    (async () => {
      const { data, error } = await supabase.rpc("get_event_settlement", { p_show: pick.id });
      if (error) { console.error(error); return; }
      if (off || !data?.can_view) return;
      setSettlement(data.settlement || null);
      if (!peopleOf(data.settlement?.figures)) setGig(pick);
    })();
    return () => { off = true; };
  }, [pick]);

  if (!gig) return null;

  const save = async () => {
    const n = cleanCount(value);
    if (!n) { setErr("Type a number."); return; }
    setBusy(true); setErr("");
    const figures = { ...(settlement?.figures || {}), people: n };
    const { error } = await supabase.rpc("save_event_settlement", { p_show: gig.id, p_figures: figures, p_owed: settlement?.owed ?? null });
    setBusy(false);
    if (error) { console.error(error); setErr("Couldn't save. Check your signal."); return; }
    setGig(null);
  };
  const skip = () => { skipDoorCount(gig.id); setGig(null); };
  const when = new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long" });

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
