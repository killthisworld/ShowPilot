import React, { useState, useEffect, useRef } from "react";
import { rebase } from "@/hooks/useGigAutoSave";
import { prefsChanges } from "@/lib/prefsChanges";
import AlertsCard from "@/components/showpilot/AlertsCard";
import { cropImage } from "@/lib/cropImage";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Menu, User, LogOut, Star, Archive, Mail, Link2, FolderOpen } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/api/supabaseClient";
import { useToast } from "@/components/ui/use-toast";
import { getAccountTypeStyle } from "@/lib/accountTypeStyle";
import { signOutCurrent } from "@/lib/accounts";
import SettingsPanel from "@/components/showpilot/SettingsPanel";

// `avatar`: the trigger is the person's profile photo (tech desktop rail)
// instead of the menu icon.
export default function SettingsDrawer({ preferences, onPreferencesUpdate, avatar = false, accent = "#8CFF3D" }) {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState(preferences || { genre_tags: [], mix_bus_presets: [], display_name: "", username: "" });
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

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

      // Only what changed here (cross-device audit).
      const rest = prefsChanges(preferences, prefs);
      const { data: updated, error } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, ...rest }, { onConflict: "user_id" })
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
      const { error: uploadError } = await supabase.storage
        .from("profile-photos")
        .upload(filePath, file);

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

  const handleLogout = async () => {
    await signOutCurrent();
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
      const rest = prefsChanges(preferences, prefs);
      const { data: updated, error: prefsError } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, ...rest, last_rating_date: now }, { onConflict: "user_id" })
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

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {avatar ? (
          <button aria-label="Settings" className="w-11 h-11 rounded-full overflow-hidden bg-[#1a1a1a] flex items-center justify-center transition-shadow" style={{ boxShadow: `0 0 0 2px ${accent}` }}>
            {prefs.profile_photo_url
              ? <img src={prefs.profile_photo_url} alt="" className="w-full h-full object-cover" />
              : <User className="w-5 h-5 text-white/50" />}
          </button>
        ) : (
          <button className="p-2 rounded-lg hover:bg-white/5 transition-colors">
            <Menu className="w-6 h-6 text-white/70" />
          </button>
        )}
      </SheetTrigger>
      <SheetContent side="left" className="w-80 bg-[#0d0d0d] border-[#1f1f1f] p-0 overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <AlertsCard accent={accountStyle?.color || "#8CFF3D"} className="mx-4 mt-4" />
        <SettingsPanel
          prefs={prefs} setPrefs={setPrefs} user={user} accountStyle={accountStyle} onPhoto={handlePhotoUpload}
          navItems={[
            { icon: Archive, label: "Archived Shows", color: "#8CFF3D", onClick: () => { setOpen(false); navigate("/archived"); } },
            // Manage Links sits between Archived Shows and My Templates for
            // every account, phone and computer - both tech profiles too (job 407).
            { icon: Mail, label: "Manage Links", color: "#60A5FA", onClick: () => { setOpen(false); navigate("/manager-links"); } },
            { icon: FolderOpen, label: "My Templates", sub: "Save venue and artist info to reuse on repeat shows", color: "#FB923C", onClick: () => { setOpen(false); navigate("/my-templates"); } },
          ]}
          onSave={save} saving={saving}
          canRate={canRate} daysSinceRating={daysSinceRating} rating={rating} setRating={setRating}
          ratingComment={ratingComment} setRatingComment={setRatingComment} ratingSubmitting={ratingSubmitting} onSubmitRating={submitRating}
          onColorsSaved={() => onPreferencesUpdate?.()}
          onSignOut={handleLogout}
        />
      </SheetContent>
    </Sheet>
  );
}
