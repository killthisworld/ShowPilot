import React, { useEffect, useState } from "react";
import { ArrowRight, ArrowLeft, Check } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import GuestShell, { GuestTag, GuestPhoto, GuestButton, GuestField, GuestChips, GuestSteps, GuestSignIn, GUEST_DISPLAY, GUEST_MONO } from "@/components/showpilot/GuestShell";
import { submitGuestBooking, SLOTS, DEALS, ORG_KINDS, dayLabel } from "@/lib/guestBooking";

// Booking an act from its card with no account (job 552), in the guest look
// (design-principle-guest-first-visit): a welcome, three short steps (one
// thing at a time, tapping before typing), then Sent with what happens next.
const RED = "#F87171";
const GREEN = "#8CFF3D";

export default function GuestBookAct({ token }) {
  const [card, setCard] = useState(null);
  const [step, setStep] = useState(0); // 0 welcome, 1 when & where, 2 the deal, 3 you, 4 sent
  const [f, setF] = useState({ event_date: "", venue: "", city: "", event_name: "", slot: "", set_time: "", deal_kind: "guarantee", guarantee: "", door_note: "", note: "", guest_name: "", guest_email: "", guest_phone: "", guest_org: "", guest_org_kind: "venue" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: typeof v === "object" && v?.target ? v.target.value : v }));
  const here = window.location.pathname + window.location.search;

  useEffect(() => {
    if (!token) { setCard({ missing: true }); return; }
    supabase.rpc("get_pilot_card_by_token", { p_token: token }).then(({ data }) => {
      const c = Array.isArray(data) ? data[0] : data;
      setCard(c ? { name: c.display_name || "this act", photo: c.profile_photo_url || "", line: c.job_title || "" } : { missing: true });
    });
  }, [token]);

  if (!card) {
    return <GuestShell color={RED}><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: `${RED}4d`, borderTopColor: RED }} /></GuestShell>;
  }
  if (card.missing) {
    return <GuestShell color={RED}><GuestTag color={RED}>Booking request</GuestTag><p className="text-white/60">This card can't take bookings.</p></GuestShell>;
  }

  const name = card.name;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const can = [true, !!f.event_date && !!f.venue.trim(), true, !!f.guest_name.trim() && /\S+@\S+\.\S{2,}/.test(f.guest_email)][step] ?? true;

  const send = async () => {
    setBusy(true); setErr("");
    try {
      await submitGuestBooking(token, { ...f, guarantee: f.deal_kind === "guarantee" || f.deal_kind === "both" ? f.guarantee.replace(/[^\d.]/g, "") : "" });
      setStep(4);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const next = () => { setErr(""); if (step === 3) send(); else setStep((s) => s + 1); };
  const back = step > 0 && step < 4 ? (
    <button type="button" onClick={() => setStep((s) => s - 1)} aria-label="Back" className="absolute -top-2 left-0 w-11 h-11 -ml-2 flex items-center justify-center text-white/60 hover:text-white"><ArrowLeft className="w-5 h-5" /></button>
  ) : null;

  if (step === 0) {
    return (
      <GuestShell color={RED} footer={<GuestSignIn to={here} />}>
        <GuestTag color={RED}>Booking request</GuestTag>
        <GuestPhoto src={card.photo} name={name} color={RED} />
        <div className="flex flex-col items-center gap-1.5">
          <h1 className="m-0 text-[36px] leading-[0.95] font-bold uppercase" style={GUEST_DISPLAY}>{name}</h1>
          {card.line && <span className="text-[11.5px] tracking-[0.14em] text-white/55 uppercase" style={GUEST_MONO}>{card.line}</span>}
        </div>
        <p className="m-0 text-[15px] text-white/70 leading-relaxed">Ask them to play your show.<br />Three quick steps, no account.</p>
        <GuestButton color={RED} onClick={() => setStep(1)}>Start <ArrowRight className="w-5 h-5" strokeWidth={2.5} /></GuestButton>
        <GuestSteps count={3} at={0} color={RED} />
      </GuestShell>
    );
  }

  if (step === 4) {
    return (
      <GuestShell color={GREEN}>
        <GuestTag color={GREEN}>Sent</GuestTag>
        <GuestPhoto src={card.photo} name={name} color={GREEN} />
        <div className="flex flex-col items-center gap-1.5">
          <h1 className="m-0 text-[32px] leading-[1] font-bold" style={GUEST_DISPLAY}>On its way to {name}</h1>
          <span className="text-[11.5px] tracking-[0.14em] text-white/55 uppercase" style={GUEST_MONO}>{[dayLabel(f.event_date), f.venue].filter(Boolean).join(" · ")}</span>
        </div>
        <ol className="m-0 p-0 list-none w-full flex flex-col gap-3 text-left text-[14px] text-white/75 leading-snug">
          <li className="flex gap-3"><span className="w-6 h-6 shrink-0 rounded-full flex items-center justify-center" style={{ background: GREEN, color: "#0d0d0d" }}><Check className="w-3.5 h-3.5" strokeWidth={3} /></span>They have it in Show Pilot now.</li>
          <li className="flex gap-3"><span className="w-6 h-6 shrink-0 rounded-full border border-white/25 flex items-center justify-center text-[11px]" style={GUEST_MONO}>2</span>You'll get an email at {f.guest_email} when they answer.</li>
          <li className="flex gap-3"><span className="w-6 h-6 shrink-0 rounded-full border border-white/25 flex items-center justify-center text-[11px]" style={GUEST_MONO}>3</span>If it's a yes, your event page opens. Add load-in and hospitality there.</li>
        </ol>
      </GuestShell>
    );
  }

  return (
    <GuestShell color={RED} haloTop="14%" footer={<GuestSignIn to={here} />}>
      {back}
      <GuestTag color={RED}>{["", "When & where", "The deal", "Who's asking"][step]}</GuestTag>
      <h1 className="m-0 text-[30px] leading-[1.02] font-bold" style={GUEST_DISPLAY}>
        {["", `When and where is the show?`, "What are you offering?", `How should ${name} reach you?`][step]}
      </h1>

      {step === 1 && (
        <div className="w-full flex flex-col gap-3">
          <GuestField label="Date" color={RED} type="date" min={today} value={f.event_date} onChange={set("event_date")} />
          <GuestField label="Venue" color={RED} value={f.venue} onChange={set("venue")} placeholder="Bar 360" autoComplete="organization" />
          <GuestField label="City" color={RED} value={f.city} onChange={set("city")} placeholder="Columbus, OH" autoComplete="address-level2" />
          <GuestField label="Event name (optional)" color={RED} value={f.event_name} onChange={set("event_name")} placeholder="Winter Dub Night" />
        </div>
      )}

      {step === 2 && (
        <div className="w-full flex flex-col gap-3">
          <GuestChips options={DEALS} value={f.deal_kind} onChange={set("deal_kind")} color={RED} />
          {(f.deal_kind === "guarantee" || f.deal_kind === "both") && (
            <GuestField color={RED} inputMode="decimal" value={f.guarantee} onChange={set("guarantee")} placeholder="$ 400" aria-label="Guarantee in dollars" />
          )}
          {(f.deal_kind === "door" || f.deal_kind === "both") && (
            <GuestField color={RED} value={f.door_note} onChange={set("door_note")} placeholder="Door split, e.g. 70 / 30 after costs" aria-label="Door split" />
          )}
          <span className="mt-1 text-left pl-3 text-[10px] tracking-[0.16em] text-white/55" style={GUEST_MONO}>THEIR SET</span>
          <GuestChips options={SLOTS} value={f.slot} onChange={set("slot")} color={RED} cols={3} />
          <GuestField color={RED} value={f.set_time} onChange={set("set_time")} placeholder="Set time, e.g. 9:30 PM · 60 min" aria-label="Set time" />
          <label className="block w-full text-left">
            <span className="block mb-1.5 pl-3 text-[10px] tracking-[0.16em] text-white/55" style={GUEST_MONO}>A NOTE (OPTIONAL)</span>
            <textarea value={f.note} onChange={set("note")} rows={3} placeholder="Headliner, two openers, backline provided…"
              className="w-full px-5 py-3 rounded-[22px] bg-black/60 border text-white text-[15px] placeholder:text-white/30 outline-none resize-none" style={{ borderColor: `${RED}55` }} />
          </label>
        </div>
      )}

      {step === 3 && (
        <div className="w-full flex flex-col gap-3">
          <GuestField label="Your name" color={RED} value={f.guest_name} onChange={set("guest_name")} autoComplete="name" />
          <GuestField label="Email" color={RED} type="email" value={f.guest_email} onChange={set("guest_email")} autoComplete="email" placeholder="you@yourvenue.com" />
          <GuestField label="Phone (optional)" color={RED} type="tel" value={f.guest_phone} onChange={set("guest_phone")} autoComplete="tel" />
          <span className="mt-1 text-left pl-3 text-[10px] tracking-[0.16em] text-white/55" style={GUEST_MONO}>YOU'RE BOOKING AS</span>
          <GuestChips options={ORG_KINDS} value={f.guest_org_kind} onChange={set("guest_org_kind")} color={RED} cols={3} />
          <GuestField color={RED} value={f.guest_org} onChange={set("guest_org")} placeholder={f.guest_org_kind === "promoter" ? "Your promotion's name" : "Venue name"} aria-label="Venue or promotion name" />
        </div>
      )}

      {err && <p className="m-0 text-[13px]" role="alert" style={{ color: "#FF9A4D" }}>{err}</p>}
      <GuestButton color={RED} onClick={next} disabled={!can || busy}>
        {busy ? <span className="w-5 h-5 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : step === 3 ? <>Send to {name}</> : <>Next <ArrowRight className="w-5 h-5" strokeWidth={2.5} /></>}
      </GuestButton>
      <GuestSteps count={3} at={step} color={RED} />
    </GuestShell>
  );
}
