import React, { useState, useEffect, useRef } from "react";
import { rebase } from "@/hooks/useGigAutoSave";
import { prefsChanges } from "@/lib/prefsChanges";
import { cropImage } from "@/lib/cropImage";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Menu, User, LogOut, Star, Archive, FileArchive, Disc3, MapPin, LayoutGrid } from "lucide-react";
import { useActs } from "@/lib/acts";
import { isDjMode, setDjMode } from "@/lib/djMode";
import { DJ_COLOR } from "@/lib/djTools";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { getAccountTypeStyle } from "@/lib/accountTypeStyle";
import SettingsPanel from "@/components/showpilot/SettingsPanel";

// `avatar`: the trigger is the person's profile photo (desktop rail) instead
// of the menu bars (phone header). `tab`: the trigger is the "Me" tab on the
// company phone's bottom bar (photo + label), with `accent` as its ring.
// `page`: no drawer at all, the panel renders in place (the company phone's
// full-screen Me page, /me).
export default function BandSettingsDrawer({ preferences, onPreferencesUpdate, avatar = false, tab = false, page = false, accent = "#8CFF3D", extraTabs, initialTab, onTab }) {
  // A manager with two or more acts gets the Roster (job 510).
  const { acts: myActs } = useActs();
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState(preferences || { display_name: "" });
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();
  const { signOut } = useAuth();

  const accountStyle = getAccountTypeStyle(prefs.account_type);
  const lastRatingDate = prefs.last_rating_date ? new Date(prefs.last_rating_date) : null;
  const daysSinceRating = lastRatingDate ? (Date.now() - lastRatingDate.getTime()) / (1000 * 60 * 60 * 24) : 999;
  const canRate = daysSinceRating >= 7;

  const seenPrefs = useRef(null);
  useEffect(() => {
    // A newer copy (saved on the other device): keep what's being edited here on top.
    if (preferences) setPrefs((cur) => (cur && seenPrefs.current && cur !== seenPrefs.current ? rebase(preferences, seenPrefs.current, cur) : preferences));
    seenPrefs.current = preferences;
  }, [preferences]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data?.user || null));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      if (!user) throw new Error("Not logged in");
      const { data: updated, error } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, ...prefsChanges(preferences, { display_name: prefs.display_name, profile_photo_url: prefs.profile_photo_url }) }, { onConflict: "user_id" })
        .select()
        .single();
      if (error) throw error;
      setPrefs(updated);
      onPreferencesUpdate?.(updated);
      toast({ title: "Settings saved" });
    } catch (e) {
      console.error(e);
      toast({ title: "Error saving", variant: "destructive" });
    }
    setSaving(false);
  };

  const handlePhotoUpload = async (e) => {
    const picked = e.target.files?.[0];
    if (e.target) e.target.value = "";
    const file = picked && user ? await cropImage(picked, { shape: "circle", aspectW: 1, aspectH: 1 }) : null;
    if (!file || !user) return;
    try {
      const filePath = `${user.id}/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage.from("profile-photos").upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from("profile-photos").getPublicUrl(filePath);
      setPrefs({ ...prefs, profile_photo_url: urlData.publicUrl });
      const { data: updated, error: saveError } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, profile_photo_url: urlData.publicUrl }, { onConflict: "user_id" })
        .select()
        .single();
      if (saveError) throw saveError;
      onPreferencesUpdate?.(updated);
    } catch (e) {
      console.error(e);
      toast({ title: "Error uploading photo", variant: "destructive" });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/login");
  };

  const submitRating = async () => {
    if (!user) return;
    setRatingSubmitting(true);
    try {
      const { error: ratingError } = await supabase.from("app_ratings").insert({
        rating,
        comment: ratingComment,
        user_email: user.email || "",
        submitted_at: new Date().toISOString(),
      });
      if (ratingError) throw ratingError;

      const now = new Date().toISOString();
      const { data: updated, error: prefsError } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, ...prefsChanges(preferences, { display_name: prefs.display_name, profile_photo_url: prefs.profile_photo_url }), last_rating_date: now }, { onConflict: "user_id" })
        .select()
        .single();
      if (prefsError) throw prefsError;

      setPrefs(updated);
      onPreferencesUpdate?.(updated);
      setRating(0);
      setRatingComment("");
      toast({ title: "Thanks for your feedback! ⭐" });
    } catch (e) {
      console.error(e);
      toast({ title: "Error saving feedback", variant: "destructive" });
    }
    setRatingSubmitting(false);
  };

  // DJ view (job 353): the switch, for Artist accounts. The whole app's
  // layout follows it, so it reloads into the new home.
  const [djBusy, setDjBusy] = useState(false);
  const dj = isDjMode(prefs);
  const toggleDj = async () => {
    if (!user || djBusy) return;
    setDjBusy(true);
    try {
      await setDjMode(user.id, !dj);
      window.location.assign("/");
    } catch (e) {
      toast({ title: e.message || "Couldn't change it", variant: "destructive" });
      setDjBusy(false);
    }
  };

  const panel = (
    <SettingsPanel
      prefs={prefs} setPrefs={setPrefs} user={user} accountStyle={accountStyle} onPhoto={handlePhotoUpload}
      navItems={[
        // No "Linked" here (job 117): the LINKED bank on Home already shows them.
        { icon: Archive, label: "Archived Shows", color: "#8CFF3D", onClick: () => { setOpen(false); navigate("/archived"); } },
        { icon: accountStyle.icon, label: "My Templates", sub: "Save your info once so it's ready whenever you need it", color: prefs?.account_type === "venue" ? "#FB923C" : accountStyle.color, onClick: () => { setOpen(false); navigate("/my-templates"); } },
        // Venue business records (job 104): agreements, riders, advance, insurance.
        // Venue colors (Jay, job 520): My Templates orange, Records pink, Roster blue.
        // The venues it runs: type, capacity, add another (jobs 508-510). The
        // card lives on the Me page (/me), which a computer opens from here.
        ...(prefs?.account_type === "venue" ? [
                    { icon: LayoutGrid, label: "Roster", sub: "Every venue you run: its picture, banner, details and tasks", color: accountStyle.color, onClick: () => { setOpen(false); navigate("/roster"); } },
        ] : []),
        ...(prefs?.account_type === "venue" ? [{ icon: FileArchive, label: "Records", sub: "Agreements, riders, advance and insurance from your events", color: "#F472B6", onClick: () => { setOpen(false); navigate("/records"); } }] : []),
        // Artist / management (job 550): the Roster, pink, for every account,
        // one act or many, so adding an act is easy to find. Achievements now
        // opens from After the show.
        ...((prefs?.account_type === "manager" || prefs?.account_type === "band") ? [{ icon: LayoutGrid, label: "Roster", sub: myActs.length > 1 ? "Your acts: switch between them, add another" : "Your acts: add one, switch between them", color: "#F472B6", onClick: () => { setOpen(false); navigate("/roster"); } }] : []),
        // DJ Tools isn't listed here: it lives on the Artist / MGMT
        // profile web (its DJ Tools feature corner -> Performers).
        ...(prefs?.account_type === "band" ? [{
          icon: Disc3, label: "DJ Mode", color: DJ_COLOR, toggle: dj, busy: djBusy, onClick: toggleDj,
          sub: dj ? "On: a simpler layout built around collecting each performer's set. Turn off for the full Artist view." : "Off. Turn on for a simpler layout built around collecting each performer's set.",
        }] : []),
      ]}
      onSave={save} saving={saving}
      canRate={canRate} daysSinceRating={daysSinceRating} rating={rating} setRating={setRating}
      ratingComment={ratingComment} setRatingComment={setRatingComment} ratingSubmitting={ratingSubmitting} onSubmitRating={submitRating}
      onColorsSaved={() => onPreferencesUpdate?.()}
      onSignOut={handleSignOut}
      extraTabs={extraTabs} initialTab={initialTab} onTab={onTab}
    />
  );

  if (page) return panel;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {tab ? (
          <button aria-label="Me: profile and settings" className="relative w-16 h-[52px] flex flex-col items-center justify-center gap-[3px] text-[11px] font-semibold text-white/55">
            <span className="w-6 h-6 rounded-full overflow-hidden bg-[#262626] flex items-center justify-center" style={{ boxShadow: `0 0 0 2px ${accent}` }}>
              {prefs.profile_photo_url
                ? <img src={prefs.profile_photo_url} alt="" className="w-full h-full object-cover" />
                : <User className="w-3.5 h-3.5 text-white/60" />}
            </span>
            <span>Me</span>
          </button>
        ) : avatar ? (
          <button aria-label="Settings" className="w-11 h-11 rounded-full overflow-hidden bg-[#1a1a1a] flex items-center justify-center ring-1 ring-white/15 hover:ring-[#8CFF3D] transition-shadow">
            {prefs.profile_photo_url
              ? <img src={prefs.profile_photo_url} alt="" className="w-full h-full object-cover" />
              : <User className="w-5 h-5 text-white/40" />}
          </button>
        ) : (
          <button className="p-2 rounded-lg hover:bg-white/5 transition-colors">
            <Menu className="w-6 h-6 text-white/70" />
          </button>
        )}
      </SheetTrigger>
      <SheetContent side="left" className="w-80 bg-[#0d0d0d] border-[#1f1f1f] p-0 overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        {panel}
      </SheetContent>
    </Sheet>
  );
}
