import React, { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import SkyKey from "@/components/showpilot/SkyKey";
import NightSky from "@/components/showpilot/NightSky";
import useIsDesktop from "@/hooks/useIsDesktop";
import { ACCOUNT_TYPE_STYLES } from "@/lib/accountTypeStyle";
import { SCENE_MONO } from "@/lib/sceneStyle";
import { eventTitle } from "@/lib/eventTitle";

// The invite keyword (job 536). An invite link opened without an account
// shows a key, the same look as the venue's intake key (EventLink). The
// first time, the invited person makes a keyword for the invite; after that,
// any phone or computer that opens the link types it to get in. Each device
// is remembered once it's unlocked (the guest key keeps its secret).
// onUnlocked(secret) runs when the key has finished opening.

const GREEN = "#8CFF3D";
const mono = { fontFamily: SCENE_MONO };
const inputCls = "w-full min-h-[52px] px-3.5 rounded-[12px] bg-[#0b0b0b]/90 border text-white text-[17px] placeholder:text-white/30 outline-none focus:border-white/60";
const fmtDay = (d) => (d ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");
const fmtTime = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export default function InviteKeyGate({ invite, gig = null, inviteToken, shareToken, onUnlocked, onSignIn }) {
  const desktop = useIsDesktop();
  const role = invite?.invited_role;
  const style = ACCOUNT_TYPE_STYLES[role] || {};
  const color = style.color || GREEN;
  const roleLabel = style.label || role || "Guest";

  const [mode, setMode] = useState(invite?.has_keyword ? "enter" : "make");
  const [word, setWord] = useState("");
  const [phase, setPhase] = useState("idle"); // idle | verifying | unlocking | failed
  const [msg, setMsg] = useState("");
  const [secret, setSecret] = useState(null);
  const [sender, setSender] = useState({ name: "", photo: "" });

  // Who sent it: the event's owner.
  useEffect(() => {
    let gone = false;
    (async () => {
      const { data: col } = await supabase.rpc("get_gig_collaborators", { p_token: shareToken });
      if (gone) return;
      setSender({ name: col?.owner?.display_name || "", photo: "" });
      const tok = col?.owner?.card_share_token;
      if (!tok) return;
      const { data } = await supabase.rpc("get_pilot_card_by_token", { p_token: tok });
      if (!gone && data?.[0]) setSender({ name: data[0].display_name || col?.owner?.display_name || "", photo: data[0].profile_photo_url || "" });
    })().catch((e) => console.error(e));
    return () => { gone = true; };
  }, [shareToken]);

  const busy = phase === "verifying" || phase === "unlocking";
  const ready = word.trim().length >= (mode === "make" ? 6 : 1);
  const firstName = (sender.name || "").split(/\s+/)[0] || "the sender";

  const submit = async () => {
    if (!ready || busy) return;
    setMsg("");
    setPhase("verifying");
    try {
      if (mode === "make") {
        const { data, error } = await supabase.rpc("set_invite_keyword", { p_invite: inviteToken, p_keyword: word });
        if (error) {
          if (/already has a keyword/i.test(error.message || "")) {
            setMode("enter"); setWord(""); setPhase("idle");
            setMsg("A keyword was already made for this invite. Enter it to open it.");
            return;
          }
          setPhase("idle");
          setMsg(/no longer open/i.test(error.message || "") ? "This invite is no longer open. Ask for a new link." : (error.message || "Couldn't save the keyword. Try again."));
          return;
        }
        setSecret(data?.secret || null);
        setPhase("unlocking");
        return;
      }
      const { data, error } = await supabase.rpc("unlock_invite", { p_invite: inviteToken, p_keyword: word });
      if (error) throw error;
      if (data?.ok) {
        setSecret(data.secret);
        setPhase("unlocking");
        return;
      }
      if (data?.reason === "no_keyword") { setMode("make"); setPhase("idle"); setMsg("This invite needs a new keyword. Make one to open it."); return; }
      if (data?.reason === "closed") { setPhase("idle"); setMsg("This invite is no longer open. Ask for a new link."); return; }
      setPhase("failed");
      setMsg(data?.reason === "locked"
        ? `Too many tries. Try again at ${fmtTime(data.locked_until)}, or ask ${firstName} to reset it.`
        : `That's not it. ${data?.tries_left} ${data?.tries_left === 1 ? "try" : "tries"} left. Forgot it? Ask ${firstName} to reset it.`);
    } catch (e) {
      console.error(e);
      setPhase("idle");
      setMsg("Couldn't check the keyword just now. Check your signal and try again.");
    }
  };

  const onKeyOpen = () => { if (secret) onUnlocked(secret); };
  const opening = phase === "unlocking";
  const failed = phase === "failed";

  const heading = (
    <div className="flex flex-col gap-1.5">
      <span className="text-[14px] text-white/70">{mode === "make" ? (sender.name ? `${sender.name} sent you a key to` : "You've got a key to") : "Your key to"}</span>
      <h1 className={`${desktop ? "text-[56px]" : "text-[40px]"} leading-none font-bold`} style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>{eventTitle(gig || invite)}</h1>
      <span className="text-[14.5px] text-white/70">{[fmtDay(invite?.date), invite?.venue].filter(Boolean).join(" · ")}{desktop && sender.name && mode === "enter" ? ` · from ${sender.name}` : ""}</span>
      <span className="self-start mt-1.5 text-[11px] tracking-[0.12em] rounded-full px-2.5 py-1" style={{ ...mono, color, border: `1px solid ${color}80` }}>AS {roleLabel.toUpperCase()} · CAN EDIT</span>
    </div>
  );

  const keyArt = (size) => (
    <div style={{ width: size, height: size }}>
      <div style={{ transform: `scale(${size / 280})`, transformOrigin: "top left" }}>
        <SkyKey seed={inviteToken} color={color} phase={phase === "verifying" ? "verifying" : phase} onDone={onKeyOpen} image={sender.photo || null} />
      </div>
    </div>
  );

  const action = (
    <div className="flex flex-col gap-3 transition-opacity duration-500" style={{ opacity: opening ? 0 : 1, pointerEvents: opening ? "none" : "auto" }}>
      <label className="flex flex-col gap-1.5">
        <span className="text-[11px] tracking-[0.12em] text-white/70" style={mono}>{mode === "make" ? "MAKE A KEYWORD FOR THIS INVITE" : "ENTER YOUR KEYWORD"}</span>
        <input
          value={word}
          onChange={(e) => { setWord(e.target.value); if (failed) setPhase("idle"); }}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          placeholder={mode === "make" ? "Something you'll remember" : "Your keyword"}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" maxLength={64}
          className={inputCls}
          style={{ borderColor: failed ? "#FF6A00" : "rgba(255,255,255,0.3)" }}
          autoFocus={desktop}
        />
        {msg ? (
          <span className="text-[13px] leading-snug" style={{ color: failed ? "#FF9A4D" : "rgba(255,255,255,0.75)" }} role="status">{msg}</span>
        ) : (
          <span className="text-[12.5px] text-white/60 leading-snug">
            {mode === "make"
              ? "Type it on any phone or computer that opens this invite link. At least 6 letters or numbers."
              : `This ${desktop ? "computer" : "phone"} remembers it after you unlock. Forgot it? Ask ${firstName} to reset it.`}
          </span>
        )}
      </label>
      <button type="button" disabled={!ready || busy} onClick={submit}
        className="min-h-[56px] rounded-[14px] font-bold text-[17px] flex items-center justify-center gap-2.5 disabled:opacity-50"
        style={{ background: color, color: "#0d0d0d", boxShadow: `0 0 24px ${color}55` }}>
        <Lock className="w-5 h-5" />{phase === "verifying" ? "Checking..." : mode === "make" ? "Save keyword & unlock" : "Unlock my invite"}
      </button>
      <p className="text-center text-[12.5px] text-white/60 leading-relaxed">
        No account needed. Have one?{" "}
        <button type="button" onClick={onSignIn} className="underline underline-offset-2" style={{ color: GREEN }}>Sign in</button>
        {" "}and the event joins your shows.
      </p>
    </div>
  );

  return (
    <div className="min-h-screen text-white relative isolate bg-[#05060d] overflow-hidden">
      <NightSky seed={inviteToken} dim={opening ? 0.1 : 0.35} />
      {desktop ? (
        <div className="relative min-h-screen max-w-5xl mx-auto px-8 py-10 flex flex-col">
          <div className="text-[18px] font-bold tracking-[0.04em] transition-opacity duration-500" style={{ color: GREEN, fontFamily: "'Barlow Condensed', sans-serif", opacity: opening ? 0 : 1 }}>SHOWPILOT</div>
          {opening ? (
            <div className="flex-1 flex items-center justify-center">{keyArt(420)}</div>
          ) : (
            <div className="flex-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-12 items-center">
              <div className="flex justify-center">{keyArt(360)}</div>
              <div className="flex flex-col gap-7 max-w-[480px]">{heading}{action}</div>
            </div>
          )}
        </div>
      ) : (
        <div className="relative min-h-screen max-w-md mx-auto px-5 pt-7 pb-8 flex flex-col gap-5">
          <div className="text-[18px] font-bold tracking-[0.04em] transition-opacity duration-500" style={{ color: GREEN, fontFamily: "'Barlow Condensed', sans-serif", opacity: opening ? 0 : 1 }}>SHOWPILOT</div>
          <div className={`flex justify-center ${opening ? "flex-1 items-center" : ""}`}>{keyArt(opening ? 300 : 200)}</div>
          {!opening && heading}
          {!opening && action}
        </div>
      )}
    </div>
  );
}
