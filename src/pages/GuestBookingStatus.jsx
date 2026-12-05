import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import GuestShell, { GuestTag, GuestPhoto, GuestButton, GUEST_DISPLAY, GUEST_MONO } from "@/components/showpilot/GuestShell";
import { getGuestBooking, dealLine, slotLabel, dayLabel } from "@/lib/guestBooking";

// The guest's own page for a booking request (job 552, /gb/<key>), in the
// guest look: where it stands, the act's answer, and on a yes the way into
// their side of the event (the venue key from job 528), no account needed.
const RED = "#F87171";
const BLUE = "#60A5FA";
const GREEN = "#8CFF3D";
const ORANGE = "#FF6A00";

export default function GuestBookingStatus() {
  const { key } = useParams();
  const [r, setR] = useState(undefined);
  const [photo, setPhoto] = useState("");

  useEffect(() => {
    getGuestBooking(key).then(async (d) => {
      setR(d);
      if (d?.card_token) {
        const { data } = await supabase.rpc("get_pilot_card_by_token", { p_token: d.card_token });
        const c = Array.isArray(data) ? data[0] : data;
        setPhoto(c?.profile_photo_url || "");
      }
    }).catch(() => setR(null));
  }, [key]);

  if (r === undefined) return <GuestShell color={RED}><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: `${RED}4d`, borderTopColor: RED }} /></GuestShell>;
  if (!r) return <GuestShell color={RED}><GuestTag color={RED}>Booking request</GuestTag><p className="text-white/60">This link doesn't open a request.</p></GuestShell>;

  const act = r.act_name || "The act";
  const where = [dayLabel(r.event_date), r.venue].filter(Boolean).join(" · ");
  const yes = r.status === "accepted";
  const color = yes ? BLUE : r.status === "new" ? GREEN : r.status === "countered" ? ORANGE : RED;
  const tag = { new: "Sent", accepted: "Your event", countered: "Their answer", declined: "Their answer" }[r.status] || "Booking request";
  const head = {
    new: `Waiting on ${act}`,
    accepted: r.event_name || `${act} said yes`,
    countered: `${act} sent a counter`,
    declined: "Not this time",
  }[r.status];
  const openEvent = () => { window.location.href = `/gig/shared?invite=${r.invite_token}`; };

  return (
    <GuestShell color={color}>
      <GuestTag color={color}>{tag}</GuestTag>
      <GuestPhoto src={photo} name={act} color={color} />
      <div className="flex flex-col items-center gap-1.5">
        <h1 className="m-0 text-[32px] leading-[1] font-bold" style={GUEST_DISPLAY}>{head}</h1>
        <span className="text-[11.5px] tracking-[0.14em] text-white/55 uppercase" style={GUEST_MONO}>{yes ? [act, where].join(" · ") : where}</span>
      </div>

      {r.answer_note && (
        <div className="w-full text-left rounded-2xl px-4 py-3 text-[15px] leading-relaxed text-white/90" style={{ background: "#0b0c16", borderLeft: `3px solid ${color}` }}>
          “{r.answer_note}”
        </div>
      )}

      {yes ? (
        <>
          <p className="m-0 text-[15px] text-white/70">Two things left for you: load-in &amp; your day-of contact, and hospitality.</p>
          <GuestButton color={BLUE} onClick={openEvent}>Open your event <ArrowRight className="w-5 h-5" strokeWidth={2.5} /></GuestButton>
        </>
      ) : (
        <div className="w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left text-[13.5px] text-white/70 leading-relaxed">
          <div>{dealLine(r)}{r.slot ? ` · ${slotLabel(r.slot)}` : ""}{r.set_time ? ` · ${r.set_time}` : ""}</div>
          {r.status === "new" && <div className="mt-1 text-white/50">You'll get an email at {r.guest_email} when they answer.</div>}
          {r.status !== "new" && <div className="mt-1 text-white/50">Reply to their email to talk it through, or send another date from their card.</div>}
        </div>
      )}
      {r.status !== "new" && r.card_token && !yes && (
        <a href={`/pilot/${r.card_token}`} className="text-[14px] underline underline-offset-2" style={{ color: RED }}>Open {act}'s card</a>
      )}
    </GuestShell>
  );
}
