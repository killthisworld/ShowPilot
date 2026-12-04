import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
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
            setMsg("This invite already has a keyword. Enter it.");
            return;
          }
          setPhase("idle");
          setMsg(/no longer open/i.test(error.message || "") ? "This invite is closed. Ask for a new link." : /6 to 64/.test(error.message || "") ? "At least 6 letters or numbers." : "Couldn't save it. Try again.");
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
      if (data?.reason === "no_keyword") { setMode("make"); setPhase("idle"); setMsg("Make a new keyword."); return; }
      if (data?.reason === "closed") { setPhase("idle"); setMsg("This invite is closed. Ask for a new link."); return; }
      setPhase("failed");
      setMsg(data?.reason === "locked"
        ? `Locked until ${fmtTime(data.locked_until)}. ${firstName} can reset it.`
        : `Not it. ${data?.tries_left} ${data?.tries_left === 1 ? "try" : "tries"} left.`);
    } catch (e) {
      console.error(e);
      setPhase("idle");
      setMsg("No connection. Try again.");
    }
  };

  const onKeyOpen = () => { if (secret) onUnlocked(secret); };
  const opening = phase === "unlocking";
  const failed = phase === "failed";

  // A portal (Jay, Dec 4): the key in the middle, the event under it, one
  // field. Few words. Opening it zooms through the key into the event.
  const size = desktop ? 380 : 260;
  const where = [fmtDay(invite?.date), invite?.venue].filter(Boolean).join(" · ");
  const hint = msg || (mode === "make" ? "Opens this invite on any device." : "");

  return (
    <div className="min-h-screen text-white relative isolate bg-[#05060d] overflow-hidden flex flex-col items-center justify-center px-6 py-10">
      <NightSky seed={inviteToken} dim={opening ? 0.05 : 0.3} />
      {/* The portal's glow, in the role's color; it floods in as the key opens. */}
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all ease-out"
        style={{ width: size * 1.6, height: size * 1.6, marginTop: desktop ? -90 : -110, background: `radial-gradient(circle, ${color}${opening ? "55" : "22"} 0%, transparent 65%)`, transform: `translate(-50%, -50%) scale(${opening ? 3 : 1})`, transitionDuration: "2000ms" }} />

      <div className="relative flex flex-col items-center gap-6 w-full" style={{ maxWidth: desktop ? 440 : 360 }}>
        <span className="text-[11px] tracking-[0.2em] rounded-full px-3 py-1 transition-opacity duration-500" style={{ ...mono, color, border: `1px solid ${color}66`, opacity: opening ? 0 : 1 }}>
          {roleLabel.toUpperCase()}
        </span>

        <div style={{ width: size, height: size }}>
          <div style={{ transform: `scale(${size / 280})`, transformOrigin: "top left" }}>
            <SkyKey seed={inviteToken} color={color} phase={phase} onDone={onKeyOpen} image={sender.photo || null} />
          </div>
        </div>

        <div className="flex flex-col items-center gap-1 text-center transition-opacity duration-500" style={{ opacity: opening ? 0 : 1 }}>
          <h1 className={`${desktop ? "text-[44px]" : "text-[34px]"} leading-none font-bold`} style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>{eventTitle(gig || invite)}</h1>
          {where && <span className="text-[12px] tracking-[0.14em] text-white/55" style={mono}>{where.toUpperCase()}</span>}
        </div>

        <form className="w-full flex flex-col items-center gap-2.5 transition-opacity duration-500" style={{ opacity: opening ? 0 : 1, pointerEvents: opening ? "none" : "auto" }}
          onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="w-full relative">
            <label className="sr-only" htmlFor="invite-keyword">{mode === "make" ? "Make a keyword" : "Keyword"}</label>
            <input
              id="invite-keyword"
              value={word}
              onChange={(e) => { setWord(e.target.value); if (failed) setPhase("idle"); setMsg(""); }}
              placeholder={mode === "make" ? "Make a keyword" : "Keyword"}
              autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" maxLength={64}
              className="w-full min-h-[56px] pl-5 pr-16 rounded-full bg-black/60 border text-white text-[17px] text-center placeholder:text-white/35 outline-none backdrop-blur-sm"
              style={{ borderColor: failed ? "#FF6A00" : `${color}66`, boxShadow: `0 0 28px ${failed ? "#FF6A0033" : color + "22"}` }}
              autoFocus={desktop}
            />
            <button type="submit" disabled={!ready || busy} aria-label={mode === "make" ? "Save keyword and open" : "Open invite"}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center disabled:opacity-35 transition-opacity"
              style={{ background: color, color: "#0d0d0d" }}>
              {busy ? <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" /> : <ArrowRight className="w-5 h-5" strokeWidth={2.5} />}
            </button>
          </div>
          <span className="min-h-[18px] text-[12.5px] text-center leading-snug" role="status" style={{ color: failed ? "#FF9A4D" : "rgba(255,255,255,0.55)" }}>{hint}</span>
        </form>
      </div>

      <button type="button" onClick={onSignIn} className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[12px] text-white/45 hover:text-white/80 transition-opacity duration-500" style={{ opacity: opening ? 0 : 1 }}>
        Have an account? <span className="underline underline-offset-2" style={{ color: GREEN }}>Sign in</span>
      </button>
    </div>
  );
}
