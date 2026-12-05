import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Ticket, ChevronLeft, CalendarPlus } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { localISO } from "@/lib/needsMe";
import { eventTitle } from "@/lib/eventTitle";
import { useGoBack } from "@/lib/navHistory";

// Booking an act from its card (Jay, Dec 4): first, where you want them.
//   At my venue              -> Make an offer (/offer?to=...), the venue web.
//   On a show I'm already on -> pick the show, then the simpler offer
//                               (/offer?to=...&on=<show share token>): their
//                               slot, the deal, a note. When they say yes,
//                               they're added to that show's lineup.
// A venue account sees "At my venue" first; anyone else the show one first.
const RED = "#F87171";
const BLUE = "#60A5FA";
const GREEN = "#8CFF3D";
const MONO = { fontFamily: "'JetBrains Mono', monospace" };

export default function BookAct() {
  const navigate = useNavigate();
  const goBack = useGoBack("/");
  const { user, isLoadingAuth } = useAuth();
  const tok = new URLSearchParams(window.location.search).get("to") || "";
  const [act, setAct] = useState({ name: "", photo: "" });
  const [type, setType] = useState("");
  const [step, setStep] = useState("choose"); // choose | shows
  const [shows, setShows] = useState(null);

  useEffect(() => {
    if (isLoadingAuth || user) return;
    const path = window.location.pathname + window.location.search;
    try { sessionStorage.setItem("post_auth_redirect", path); } catch { /* ignore */ }
    window.location.href = "/login?redirect=" + encodeURIComponent(path);
  }, [isLoadingAuth, user]);

  useEffect(() => {
    if (!user) return undefined;
    let gone = false;
    (async () => {
      const [{ data: card }, { data: prefs }] = await Promise.all([
        tok ? supabase.rpc("get_pilot_card_by_token", { p_token: tok }) : Promise.resolve({ data: null }),
        supabase.from("user_preferences").select("account_type").eq("user_id", user.id).maybeSingle(),
      ]);
      if (gone) return;
      const c = Array.isArray(card) ? card[0] : card;
      setAct({ name: c?.display_name || "this act", photo: c?.profile_photo_url || "" });
      setType(prefs?.account_type || "");
    })().catch((e) => console.error(e));
    return () => { gone = true; };
  }, [user, tok]);

  // The upcoming shows this account is on: its own, and ones it's linked to.
  const loadShows = async () => {
    setStep("shows");
    if (shows) return;
    const today = localISO();
    try {
      const [owned, links] = await Promise.all([
        supabase.from("shows").select("share_token, event_name, band_name, venue, city, date").eq("owner_id", user.id).eq("archived", false),
        supabase.from("linked_gigs").select("share_token").eq("user_id", user.id).eq("archived", false),
      ]);
      const own = (owned.data || []).filter((g) => g.share_token);
      const ownTok = new Set(own.map((g) => g.share_token));
      const linked = await Promise.all((links.data || []).filter((l) => l.share_token && !ownTok.has(l.share_token)).map(async (l) => {
        const { data: g } = await supabase.rpc("get_shared_gig", { p_token: l.share_token });
        return g ? { ...g, share_token: l.share_token } : null;
      }));
      const list = [...own, ...linked.filter(Boolean)]
        .filter((g) => g.date && String(g.date).slice(0, 10) >= today)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
      setShows(list);
    } catch (e) {
      console.error(e);
      setShows([]);
    }
  };

  const toVenue = () => navigate(`/offer?to=${encodeURIComponent(tok)}`);
  const toShow = (g) => navigate(`/offer?to=${encodeURIComponent(tok)}&on=${encodeURIComponent(g.share_token)}`);
  const venueFirst = type === "venue";

  if (isLoadingAuth || !user) {
    return <div className="min-h-screen bg-[#05060d] flex items-center justify-center"><div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" /></div>;
  }

  const option = (key) => (key === "venue" ? (
    <button key="venue" type="button" onClick={toVenue} className="w-full text-left rounded-[18px] border-[1.5px] p-4 flex items-center gap-3.5 min-h-[84px]" style={{ borderColor: BLUE, background: "rgba(96,165,250,0.08)" }}>
      <span className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ background: "rgba(96,165,250,0.18)" }}><MapPin className="w-[22px] h-[22px]" style={{ color: BLUE }} /></span>
      <span className="flex flex-col gap-0.5"><span className="text-[17px] font-bold">At my venue</span><span className="text-[13px] text-white/65">Offer them dates: the deal, hospitality, logistics</span></span>
    </button>
  ) : (
    <button key="show" type="button" onClick={loadShows} className="w-full text-left rounded-[18px] border-[1.5px] p-4 flex items-center gap-3.5 min-h-[84px]" style={{ borderColor: GREEN, background: "rgba(140,255,61,0.06)" }}>
      <span className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ background: "rgba(140,255,61,0.15)" }}><Ticket className="w-[22px] h-[22px]" style={{ color: GREEN }} /></span>
      <span className="flex flex-col gap-0.5"><span className="text-[17px] font-bold">On a show I'm already on</span><span className="text-[13px] text-white/65">Pick the show, their slot and pay. That's it.</span></span>
    </button>
  ));

  return (
    <div className="min-h-[100dvh] text-white flex justify-center px-5 py-6" style={{ background: "radial-gradient(circle at 50% 15%, #2a0f16 0%, #05060d 60%)" }}>
      <div className="w-full max-w-md flex flex-col gap-5">
        <button type="button" onClick={step === "shows" ? () => setStep("choose") : goBack} className="self-start min-h-[44px] -ml-1 flex items-center gap-1 text-white/70 text-[15px]">
          <ChevronLeft className="w-5 h-5" />Back
        </button>
        {step === "choose" ? (
          <>
            <div className="flex flex-col items-center gap-2.5 pt-4">
              <span className="w-24 h-24 rounded-full overflow-hidden border-[3px] bg-[#160a0d]" style={{ borderColor: RED }}>
                {act.photo && <img src={act.photo} alt="" className="w-full h-full object-cover" />}
              </span>
              <span className="text-[11px] tracking-[0.16em]" style={{ ...MONO, color: RED }}>BOOK</span>
              <h1 className="m-0 text-[30px] font-bold text-center leading-tight">{act.name}</h1>
            </div>
            <p className="m-0 text-center text-[15px] text-white/75">Where do you want them?</p>
            <div className="flex flex-col gap-3">{(venueFirst ? ["venue", "show"] : ["show", "venue"]).map(option)}</div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-[11px] tracking-[0.14em]" style={{ ...MONO, color: RED }}>BOOK {String(act.name).toUpperCase()}</span>
              <h1 className="m-0 text-[24px] font-bold">Which show?</h1>
              <span className="text-[13.5px] text-white/60">Your upcoming shows. Their slot and pay come next.</span>
            </div>
            {shows === null ? (
              <div className="py-10 flex justify-center"><div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" /></div>
            ) : shows.length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-[#2a2a2a] p-5 flex flex-col items-center gap-3 text-center">
                <span className="text-[15px] text-white/75">No upcoming shows yet.</span>
                <button type="button" onClick={() => navigate("/event/new")} className="min-h-[48px] px-5 rounded-[12px] font-bold text-[15px] flex items-center gap-2" style={{ background: GREEN, color: "#0d0d0d" }}>
                  <CalendarPlus className="w-5 h-5" />Make a new event
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {shows.map((g) => {
                  const d = new Date(String(g.date).slice(0, 10) + "T00:00:00");
                  return (
                    <button key={g.share_token} type="button" onClick={() => toShow(g)} className="w-full text-left rounded-[16px] border border-[#262626] bg-[#121212] p-3 flex items-center gap-3 min-h-[72px] hover:border-[#8CFF3D]/60">
                      <span className="w-[52px] h-[52px] rounded-[12px] bg-[#181818] shrink-0 flex flex-col items-center justify-center">
                        <span className="text-[10px] text-white/60" style={MONO}>{d.toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</span>
                        <span className="text-[20px] font-bold leading-none">{d.getDate()}</span>
                      </span>
                      <span className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-[16px] font-bold truncate">{eventTitle(g)}</span>
                        <span className="text-[13px] text-white/65 truncate">{[g.venue, g.city].filter(Boolean).join(" · ") || "Venue to be set"}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
