import React, { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import { useGoBack } from "@/lib/navHistory";
import { supabase } from "@/api/supabaseClient";
import { User, Mail, Phone, Briefcase, Check, RotateCw, Wallet, Plus, ArrowLeft, ExternalLink, X, ChevronRight } from "lucide-react";
import { venueTypeLabel } from "@/lib/venues";
import Soundwave from "@/components/showpilot/Soundwave";
import ColorPicker from "@/components/showpilot/ColorPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const SOUNDWAVE_TEMPLATES = {
  black: { bg: "#000000", wave: "#FFFFFF" },
  white: { bg: "#FFFFFF", wave: "#000000" },
  green: { bg: "#8CFF3D", wave: "#000000" },
};

// Also shown as a pop-up over a form (job 197): pass token + onClose. Then the
// card sits in the middle of the screen; tapping outside or X closes it.
export default function PilotCardView({ token: tokenProp, onClose } = {}) {
  const params = useParams();
  const token = tokenProp || params.token;
  const modal = !!onClose;
  const navigate = useNavigate(); const goBack = useGoBack();
  const location = useLocation();
  // Both this and the Rooms page's own back button navigate to a fixed,
  // known destination rather than browser history (-1) - relying on
  // history depth here got fragile once two screens could push each
  // other (Room -> card -> back landed a step short, or too far, of the
  // actual gig page depending on however many entries had piled up). A
  // Room message avatar passes exactly which room to return to; anywhere
  // else defaults to Fellow Pilots as before.
  const backTo = location.state?.backTo || "/experience?tab=fellow";
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [viewerType, setViewerType] = useState(""); // "" = signed out or not known yet
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showBack, setShowBack] = useState(false);
  const [showWalletPicker, setShowWalletPicker] = useState(false);
  const [wallets, setWallets] = useState([]);
  const [creatingWallet, setCreatingWallet] = useState(false);
  const [newWalletName, setNewWalletName] = useState("");
  const [newWalletColor, setNewWalletColor] = useState("#8CFF3D");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const u = data?.user || null;
      setCurrentUser(u);
      // Who's looking decides the back's button (job 532).
      if (u) supabase.from("user_preferences").select("account_type").eq("user_id", u.id).maybeSingle().then(({ data: p }) => setViewerType(p?.account_type || ""));
    });

    supabase.rpc("get_pilot_card_by_token", { p_token: token }).then(({ data, error }) => {
      if (error || !data || data.length === 0) {
        setError("This pilot card link isn't valid.");
      } else {
        setCard(data[0]);
      }
      setLoading(false);
    });
  }, [token]);

  const openWalletPicker = async () => {
    if (!currentUser) {
      const path = window.location.pathname + window.location.search;
      try { sessionStorage.setItem("post_auth_redirect", path); } catch {}
      navigate("/login?redirect=" + encodeURIComponent(path));
      return;
    }
    const { data, error } = await supabase
      .from("wallets")
      .select("*")
      .eq("owner_id", currentUser.id)
      .order("created_at", { ascending: true });
    if (error) console.error(error);
    else setWallets(data || []);
    setShowWalletPicker(true);
  };

  const saveToWallet = async (walletId) => {
    if (!currentUser || !card) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("fellow_pilots").insert({
        owner_id: currentUser.id,
        pilot_user_id: card.user_id,
        wallet_id: walletId,
        display_name: card.display_name,
        job_title: card.job_title,
        contact_email: card.contact_email,
        contact_phone: card.contact_phone,
        profile_photo_url: card.profile_photo_url,
        card_bg_color: card.card_bg_color,
        card_bg_image_url: card.card_bg_image_url,
        card_text_color: card.card_text_color,
        soundwave_template: card.soundwave_template,
        card_share_token: token,
        custom_link_url: card.custom_link_url,
      });
      if (error) throw error;
      setSaved(true);
      setShowWalletPicker(false);
    } catch (e) {
      console.error(e);
    }
    setSaving(false);
  };

  const createWalletAndSave = async () => {
    if (!currentUser || !newWalletName.trim()) return;
    setSaving(true);
    try {
      const { data: wallet, error: walletError } = await supabase
        .from("wallets")
        .insert({ owner_id: currentUser.id, name: newWalletName.trim(), color: newWalletColor })
        .select()
        .single();
      if (walletError) throw walletError;
      await saveToWallet(wallet.id);
      setCreatingWallet(false);
      setNewWalletName("");
    } catch (e) {
      console.error(e);
      setSaving(false);
    }
  };

  if (loading) {
    if (modal) return <CardPop onClose={onClose}><div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" /></CardPop>;
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !card) {
    if (modal) return <CardPop onClose={onClose}><p className="text-white/60 text-base">{error || "Card not found"}</p></CardPop>;
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-white/50 text-lg mb-2">{error || "Card not found"}</p>
        </div>
      </div>
    );
  }

  const textColor = card.card_text_color || "#FFFFFF";

  // Whose card this is (job 532): a venue, an act (artist / management), or
  // a tech. Venues' and acts' backs are a booking link, aimed at who'd use
  // it: an act's card -> venues (and anyone signed out); a venue's card ->
  // artists / managers (and anyone signed out). The owner sees it too, as
  // others will. Everyone else, and techs' cards, keep the logbook.
  const ownerKind = card.entity_kind === "venue" || card.account_type === "venue" ? "venue"
    : card.entity_kind === "artist" || card.account_type === "manager" || card.account_type === "band" ? "act" : "tech";
  const isOwn = !!currentUser && currentUser.id === card.user_id;
  const viewerFits = !viewerType || (ownerKind === "act" ? viewerType === "venue" : viewerType === "manager" || viewerType === "band");
  const bookBack = ownerKind !== "tech" && (isOwn || viewerFits);
  const bookColor = ownerKind === "venue" ? "#60A5FA" : "#F87171";
  const v = card.venue || {};
  const venueLine = [venueTypeLabel(v), v.capacity ? `cap ${v.capacity}` : "", [v.city, v.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const template = SOUNDWAVE_TEMPLATES[card.soundwave_template] || SOUNDWAVE_TEMPLATES.black;

  const body = (
    <>

      {/* Wallet picker modal */}
      {showWalletPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4" onClick={() => setShowWalletPicker(false)}>
          <div className="bg-[#161616] border border-[#2a2a2a] rounded-2xl p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-white font-bold text-base mb-3">Add to Wallet</h3>

            {!creatingWallet ? (
              <>
                <div className="space-y-2 mb-3 max-h-64 overflow-y-auto">
                  {wallets.length === 0 && (
                    <p className="text-xs text-white/30 text-center py-3">No wallets yet — create one below</p>
                  )}
                  {wallets.map((w) => (
                    <button
                      key={w.id}
                      onClick={() => saveToWallet(w.id)}
                      disabled={saving}
                      className="w-full flex items-center gap-3 bg-[#1a1a1a] hover:bg-[#222] rounded-xl p-3 transition-colors text-left"
                    >
                      <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: w.color }} />
                      <span className="text-white text-sm font-medium">{w.name}</span>
                    </button>
                  ))}
                </div>
                <Button
                  variant="outline"
                  onClick={() => setCreatingWallet(true)}
                  className="w-full border-[#8CFF3D]/30 text-[#8CFF3D]/80 hover:bg-[#8CFF3D]/10 hover:text-[#8CFF3D]"
                >
                  <Plus className="w-4 h-4 mr-2" /> Create New Wallet
                </Button>
              </>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="text-white/50 text-xs block mb-1">Wallet Name</label>
                  <Input
                    value={newWalletName}
                    onChange={(e) => setNewWalletName(e.target.value)}
                    placeholder="e.g. Coachella"
                    className="bg-[#1a1a1a] border-[#2a2a2a] text-white"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <ColorPicker value={newWalletColor} onChange={setNewWalletColor} label="Color" />
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setCreatingWallet(false)} className="flex-1 border-[#2a2a2a] text-white/60 hover:bg-white/5">
                    Back
                  </Button>
                  <Button
                    onClick={createWalletAndSave}
                    disabled={saving || !newWalletName.trim()}
                    className="flex-1 bg-[#8CFF3D] text-black hover:bg-[#7ae62e] font-semibold"
                  >
                    {saving ? "Saving..." : "Create & Save"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showBack && bookBack ? (
        // The back of a venue's or an act's card is a way to book (job 532):
        // an act's -> Make an offer to them; a venue's -> Book a date there.
        <button
          type="button"
          onClick={() => {
            if (modal) { try { sessionStorage.setItem("sp_reopen_card", token); } catch {} }
            navigate(ownerKind === "act" ? `/offer?to=${token}` : `/book?to=${token}`);
          }}
          className="w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-[#222] aspect-[16/10] relative flex flex-col justify-end p-6 text-left"
          style={{ background: `linear-gradient(140deg, ${bookColor}33, transparent 80%), #0b0b0b` }}
          aria-label={ownerKind === "act" ? `Make an offer to ${card.display_name}` : `Book a date at ${card.display_name}`}
        >
          <span aria-hidden="true" className="absolute top-5 left-6 right-6 h-9 opacity-50"><Soundwave seed={card.user_id || "pilot"} color={bookColor} /></span>
          <span className="relative text-[10.5px] tracking-[0.16em] font-semibold font-['IBM_Plex_Mono',monospace]" style={{ color: bookColor }}>{ownerKind === "act" ? "BOOK THIS ACT" : "PLAY HERE"}</span>
          <span className="relative mt-1 text-[28px] leading-none font-extrabold tracking-[0.02em] text-white truncate font-['Barlow_Condensed',sans-serif] uppercase">{card.display_name || "ShowPilot"}</span>
          <span className="relative mt-1.5 text-[13px] text-white/75 truncate">{ownerKind === "act" ? "Send an offer: dates, deal, your stage." : venueLine || "Send your booking package for a date."}</span>
          <span className="relative mt-3 self-start h-10 px-4 rounded-full font-extrabold text-[14px] flex items-center gap-1" style={{ background: bookColor, color: "#0b0b0b" }}>
            {ownerKind === "act" ? "Make an offer" : "Book a date"}<ChevronRight className="w-4 h-4" />
          </span>
        </button>
      ) : showBack ? (
        <div
          onClick={() => {
            // Over a form (the intake): open the logbook in this tab and come
            // back to this card with Back (job 264), not a new tab whose
            // Back goes to ShowPilot home.
            if (modal) { try { sessionStorage.setItem("sp_reopen_card", token); } catch {} }
            navigate(`/logbook/public?token=${token}`);
          }}
          className="w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-[#222] aspect-[16/10] flex items-center justify-center cursor-pointer p-8"
          style={{ backgroundColor: template.bg }}
          title="View Logbook"
        >
          <div className="w-2/3 max-w-[220px] h-14">
            <Soundwave seed={card.user_id || "pilot"} color={template.wave} />
          </div>
        </div>
      ) : (
        <div
          className="w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-[#222] aspect-[16/10] relative flex flex-col justify-end p-6"
          style={{
            backgroundColor: card.card_bg_color || "#111111",
            backgroundImage: card.card_bg_image_url ? `url(${card.card_bg_image_url})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
          <div className="relative z-10 flex items-center gap-3 mb-3">
            <div className="w-14 h-14 rounded-full bg-white/10 border-2 flex items-center justify-center overflow-hidden shrink-0" style={{ borderColor: textColor }}>
              {card.profile_photo_url ? (
                <img src={card.profile_photo_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6" style={{ color: textColor }} />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-bold text-xl tracking-wide truncate" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>{card.display_name || "ShowPilot User"}</p>
              {(card.entity_kind === "venue" || card.entity_kind === "artist") && (
                <span
                  className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] tracking-[0.12em] uppercase font-['IBM_Plex_Mono',monospace] font-semibold"
                  style={card.entity_kind === "venue"
                    ? { color: "#60A5FA", background: "rgba(96,165,250,0.15)", border: "1px solid rgba(96,165,250,0.45)" }
                    : { color: "#F87171", background: "rgba(248,113,113,0.15)", border: "1px solid rgba(248,113,113,0.45)" }}
                >
                  {card.entity_kind === "venue" ? "Venue" : "Artist"}
                </span>
              )}
              {card.job_title && (
                <p className="text-base font-medium tracking-wide truncate flex items-center gap-2" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                  <Briefcase className="w-4 h-4 shrink-0" /> {card.job_title}
                </p>
              )}
            </div>
          </div>
          <div className="relative z-10 space-y-1.5">
            {card.contact_email && (
              <p className="text-sm font-medium tracking-wide flex items-center gap-2" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                <Mail className="w-4 h-4 shrink-0" /> {card.contact_email}
              </p>
            )}
            {card.contact_phone && (
              <p className="text-sm font-medium tracking-wide flex items-center gap-2" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                <Phone className="w-4 h-4 shrink-0" /> {card.contact_phone}
              </p>
            )}
            {card.custom_link_url && (
              <a
                href={card.custom_link_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-sm font-medium tracking-wide flex items-center gap-2 hover:opacity-100 hover:underline w-fit"
                style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}
              >
                <ExternalLink className="w-4 h-4 shrink-0" /> Visit Link
              </a>
            )}
          </div>
        </div>
      )}

      <button
        onClick={() => setShowBack(!showBack)}
        className="w-full max-w-sm mt-3 py-2.5 rounded-xl border border-[#2a2a2a] text-white/60 hover:bg-[#161616] text-sm flex items-center justify-center gap-2"
      >
        <RotateCw className="w-3.5 h-3.5" /> Flip Card
      </button>

      <div className="w-full max-w-sm mt-3">
        {currentUser ? (
          saved ? (
            <div className="flex items-center justify-center gap-2 py-3 text-[#8CFF3D] text-sm font-medium">
              <Check className="w-4 h-4" /> Saved to your Fellow Pilots
            </div>
          ) : (
            <button
              onClick={openWalletPicker}
              className="w-full bg-[#8CFF3D] text-black font-semibold py-3 rounded-xl hover:bg-[#7ae62e] transition-colors flex items-center justify-center gap-2"
            >
              <Wallet className="w-4 h-4" /> Add to Wallet
            </button>
          )
        ) : (
          <p className="text-center text-white/40 text-sm">
            <Link to={`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`} className="text-[#8CFF3D] hover:underline">Log in</Link> to save this pilot to your Fellow Pilots
          </p>
        )}
      </div>
    </>
  );

  if (modal) return <CardPop onClose={onClose}>{body}</CardPop>;

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 py-10"
      style={{
        backgroundColor: card.page_bg_color || "#0d0d0d",
        backgroundImage: card.page_bg_image_url ? `url(${card.page_bg_image_url})` : "url(/pilot-card-bg.png)",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <button
        onClick={() => goBack(backTo)}
        className="fixed top-5 left-5 z-30 p-2 rounded-full bg-black/30 backdrop-blur-sm text-white/70 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>
      {body}
    </div>
  );
}

// The card in the middle of the screen over a dimmed page; outside closes it.
function CardPop({ onClose, children }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px]" aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label="Digital card" className="relative w-full max-w-sm flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Close" className="self-end mb-2 w-10 h-10 rounded-full bg-black/60 flex items-center justify-center text-white/80"><X className="w-5 h-5" /></button>
        {children}
      </div>
    </div>
  );
}
