import React, { useEffect, useState } from "react";
import { Check, X, MessageSquare, Ban } from "lucide-react";
import { loadGuestRequests, acceptGuestRequest, answerGuestRequest, blockGuest, dealLine, slotLabel, dayLabel } from "@/lib/guestBooking";

// Guest booking requests (job 552) on the act's Bookings: sent from the act's
// card by someone with no Show Pilot account. Accept puts the show on the
// calendar and emails the guest their key; Counter / Decline email the
// guest an answer. Only shows when there is something to answer.
const ORANGE = "#FB923C";
const GREEN = "#8CFF3D";
const MONO = { fontFamily: "'IBM Plex Mono', 'JetBrains Mono', monospace" };

export default function GuestRequests({ onBooked }) {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null); // { id, kind: "counter" | "decline" }
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  const load = () => loadGuestRequests().then(setList).catch((e) => { console.error(e); setList([]); });
  useEffect(() => { load(); }, []);
  if (!list || !list.length) return msg ? <p className="mb-4 text-[13px]" style={{ color: GREEN }}>{msg}</p> : null;

  const run = async (r, fn, done) => {
    setBusy(r.id); setMsg("");
    try {
      const out = await fn();
      setOpen(null); setNote("");
      setMsg(done + (out?.emailed === false ? " (the email didn't go out; reply to them yourself)" : ""));
      await load();
      if (out?.showId) onBooked?.(out.showId);
    } catch (e) { console.error(e); setMsg("Couldn't do that. Try again."); }
    setBusy("");
  };

  return (
    <section aria-label="Guest requests" className="mb-5">
      <div className="flex items-baseline gap-2 mb-2.5">
        <h2 className="m-0 text-[12px] tracking-[0.16em] font-semibold" style={{ ...MONO, color: ORANGE }}>GUEST REQUESTS</h2>
        <span className="text-[11px] text-white/45" style={MONO}>{list.length} · FROM YOUR CARD, NO ACCOUNT</span>
      </div>
      {msg && <p className="mb-2 text-[13px]" style={{ color: GREEN }}>{msg}</p>}
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {list.map((r) => {
          const editing = open?.id === r.id;
          return (
            <article key={r.id} className="rounded-[16px] border bg-[#141414] p-4 flex flex-col gap-2" style={{ borderColor: `${ORANGE}66` }}>
              <div className="flex items-center gap-2">
                <span className="h-5 px-2 rounded-full inline-flex items-center text-[9.5px] tracking-[0.14em] font-semibold" style={{ ...MONO, color: ORANGE, border: `1px solid ${ORANGE}77`, background: `${ORANGE}1a` }}>GUEST</span>
                {r.status === "countered" && <span className="text-[11.5px] text-white/50">You countered · waiting on them</span>}
                <span className="ml-auto text-[11px] text-white/35" style={MONO}>{r.act_name}</span>
              </div>
              <div className="text-[17px] font-bold leading-tight">{[r.venue || r.guest_org, dayLabel(r.event_date)].filter(Boolean).join(" · ")}</div>
              <div className="text-[13px] text-white/60 leading-snug">
                {[r.guest_name + (r.guest_org && r.guest_org !== r.venue ? ` (${r.guest_org})` : ""), r.city, [slotLabel(r.slot), r.set_time].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
              </div>
              <div className="text-[14.5px]">{dealLine(r)}</div>
              {r.event_name && <div className="text-[13px] text-white/60">{r.event_name}</div>}
              {r.note && <p className="m-0 text-[13.5px] text-white/70 leading-snug">“{r.note}”</p>}
              <div className="text-[12px] text-white/45 break-all">{[r.guest_email, r.guest_phone].filter(Boolean).join(" · ")}</div>

              {editing ? (
                <div className="flex flex-col gap-2 mt-1">
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} autoFocus
                    placeholder={open.kind === "counter" ? "What works for you? e.g. $500, or Feb 1 instead" : "A short note (optional)"}
                    className="w-full px-3 py-2 rounded-[10px] bg-[#0b0b0b] border border-[#2a2a2a] text-[14px] text-white outline-none focus:border-white/40 resize-none" />
                  <div className="flex gap-2">
                    <button type="button" disabled={busy === r.id || (open.kind === "counter" && !note.trim())}
                      onClick={() => run(r, () => answerGuestRequest(r, open.kind === "counter" ? "countered" : "declined", note), open.kind === "counter" ? "Counter sent." : "Declined. They'll get a kind note.")}
                      className="flex-1 min-h-[44px] rounded-[10px] font-bold text-[14px] disabled:opacity-40" style={{ background: open.kind === "counter" ? ORANGE : "#3a3a3a", color: open.kind === "counter" ? "#0d0d0d" : "#fff" }}>
                      {open.kind === "counter" ? "Send counter" : "Decline"}
                    </button>
                    <button type="button" onClick={() => { setOpen(null); setNote(""); }} className="min-h-[44px] px-4 rounded-[10px] border border-[#2a2a2a] text-white/70 text-[14px]">Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 mt-1">
                  <button type="button" disabled={busy === r.id} onClick={() => run(r, () => acceptGuestRequest(r), "Booked. It's on your calendar, and they got their key.")}
                    className="min-h-[44px] rounded-[10px] font-bold text-[14px] inline-flex items-center justify-center gap-1 disabled:opacity-40" style={{ background: GREEN, color: "#0d0d0d" }}>
                    {busy === r.id ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : <><Check className="w-4 h-4" strokeWidth={3} />Accept</>}
                  </button>
                  <button type="button" onClick={() => { setOpen({ id: r.id, kind: "counter" }); setNote(""); }} className="min-h-[44px] rounded-[10px] border border-[#333] text-[14px] inline-flex items-center justify-center gap-1"><MessageSquare className="w-4 h-4" />Counter</button>
                  <button type="button" onClick={() => { setOpen({ id: r.id, kind: "decline" }); setNote(""); }} className="min-h-[44px] rounded-[10px] border border-[#333] text-white/60 text-[14px] inline-flex items-center justify-center gap-1"><X className="w-4 h-4" />Decline</button>
                </div>
              )}
              {!editing && (
                <button type="button" onClick={() => { if (window.confirm(`Block ${r.guest_email}? Their requests will stop reaching you.`)) run(r, () => blockGuest(r), "Blocked."); }}
                  className="self-start mt-0.5 text-[12px] text-white/35 hover:text-white/70 inline-flex items-center gap-1"><Ban className="w-3 h-3" />Block this sender</button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
