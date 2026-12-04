import React, { useRef, useState } from "react";
import { shareBanner } from "@/lib/profileBanner";
import { createPortal } from "react-dom";
import { User, ImagePlus, Loader2 } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_MONO } from "@/lib/sceneStyle";
import ImageCropModal from "@/components/showpilot/ImageCropModal";

// The Account bar (job 517): your profile picture stays in its circle, and
// behind it a banner you change whenever you like (this tour's flyer, the
// next show). The banner is the same picture as your digital card's
// background (user_preferences.card_bg_image_url), so updating it here also
// updates the card everyone opens from events, chats, intakes and invites.
// No banner: the bar keeps its profile-color wash.
export default function ProfileBannerBar({ prefs, setPrefs, user, color, AccIcon, label, onPhoto }) {
  const banner = prefs?.card_bg_image_url || "";
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async (url) => {
    if (!user) return;
    const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, card_bg_image_url: url }, { onConflict: "user_id" });
    if (error) throw error;
    setPrefs({ ...prefs, card_bg_image_url: url });
    // The same banner on the company page and DJ kit, when the account is one
    // entity (lib/profileBanner.js).
    shareBanner(url, { from: "card" }).catch((e) => console.error(e));
  };
  const onCropped = async (blob) => {
    setFile(null);
    if (!user || !blob) return;
    setBusy(true); setErr("");
    try {
      const path = `${user.id}/${Date.now()}_banner.jpg`;
      const { error } = await supabase.storage.from("card-backgrounds").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      const { data } = supabase.storage.from("card-backgrounds").getPublicUrl(path);
      await save(data.publicUrl);
    } catch (e) {
      console.error(e);
      setErr("Couldn't save the banner. Try again.");
    }
    setBusy(false);
  };
  const remove = async () => {
    setMenu(false); setBusy(true); setErr("");
    try { await save(null); } catch (e) { console.error(e); setErr("Couldn't remove the banner. Try again."); }
    setBusy(false);
  };
  const pick = () => { setMenu(false); fileRef.current?.click(); };

  return (
    <div className="mb-4 relative">
      <div
        className="relative isolate overflow-hidden rounded-xl border p-3 pr-24 flex items-center gap-3"
        style={{ minHeight: banner ? 112 : undefined, borderColor: color + "55", background: banner ? "#111" : `linear-gradient(90deg, ${color}26, #111 75%)` }}
      >
        {banner && (
          <>
            <img src={banner} alt="" className="absolute inset-0 -z-10 w-full h-full object-cover" />
            {/* Keeps the name readable over any picture. */}
            <span aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: "linear-gradient(90deg, rgba(13,13,13,0.88) 0%, rgba(13,13,13,0.55) 55%, rgba(13,13,13,0.15) 100%)" }} />
          </>
        )}
        <label className="relative shrink-0 cursor-pointer group" title="Change photo">
          <span className="block w-14 h-14 rounded-full bg-[#1a1a1a] overflow-hidden flex items-center justify-center" style={{ boxShadow: `0 0 0 2px ${color}, 0 0 14px ${color}55` }}>
            {prefs?.profile_photo_url ? <img src={prefs.profile_photo_url} alt="" className="w-full h-full object-cover" /> : <User className="w-7 h-7 text-white/30" />}
          </span>
          <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[8px] tracking-[0.1em] px-1.5 py-px rounded bg-[#0d0d0d] border border-[#2a2a2a] text-white/70 group-hover:text-white" style={{ fontFamily: SCENE_MONO }}>EDIT</span>
          <input type="file" accept="image/*" className="hidden" onChange={onPhoto} />
        </label>
        <div className="min-w-0 flex-1">
          <p className="text-white text-xl font-semibold leading-tight truncate tracking-wide" style={{ textShadow: banner ? "0 1px 3px rgba(0,0,0,0.8)" : undefined }}>{prefs?.display_name || "Your name"}</p>
          <span className="inline-flex items-center gap-1 mt-1 text-[9px] tracking-[0.1em] px-[6px] py-[2px] rounded-[3px]" style={{ fontFamily: SCENE_MONO, color, background: banner ? "rgba(13,13,13,0.75)" : color + "1f" }}>
            <AccIcon className="w-3 h-3" /> {label}
          </span>
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); e.target.value = ""; }} />
      </div>
      {/* Outside the bar, so the bar's rounded clip never cuts off the menu. */}
      <div className="absolute top-2 right-2 z-20">
        <button
          type="button"
          onClick={() => (banner ? setMenu((m) => !m) : pick())}
          aria-expanded={banner ? menu : undefined}
          aria-label={banner ? "Banner: change or remove" : "Add a banner"}
          disabled={busy}
          className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[9px] tracking-[0.12em] bg-[#0d0d0d]/80 border border-[#2a2a2a] text-white/75 hover:text-white disabled:opacity-60"
          style={{ fontFamily: SCENE_MONO }}
        >
          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImagePlus className="w-3 h-3" />}
          {banner ? "BANNER" : "+ BANNER"}
        </button>
        {menu && (
          <div className="absolute right-0 mt-1 z-30 w-36 rounded-lg border border-[#2a2a2a] bg-[#141414] shadow-xl overflow-hidden text-[13px]">
            <button type="button" onClick={pick} className="w-full h-10 px-3 text-left text-white hover:bg-white/5">Change banner</button>
            <button type="button" onClick={remove} className="w-full h-10 px-3 text-left text-red-300 hover:bg-white/5 border-t border-[#222]">Remove</button>
          </div>
        )}
      </div>
      <p className="m-0 mt-1.5 text-[11px] text-white/45 leading-snug" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
        {err || (banner ? "Your banner also shows behind your digital card. Swap in a flyer any time." : "Add a banner behind your picture, like a flyer or tour poster. It shows on your digital card too.")}
      </p>
      {file && createPortal(
        <ImageCropModal file={file} aspectW={16} aspectH={10} fit="width" outWidth={1200} title="Drag to place your banner" onCancel={() => setFile(null)} onCropped={onCropped} />,
        document.body,
      )}
    </div>
  );
}
