import React, { useState } from "react";
import { BookmarkPlus, Check, Loader2 } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { normalizeArtistTemplate } from "@/lib/showTemplates";

const G = "#8CFF3D";

// The whole act as an artist template (job 484): what Load Artist fills back
// in - name, members and their stage, genres, set length, stage plot files,
// notes, photo and contact. My Templates' saved_templates, category "artist".
function templateOf(act) {
  return normalizeArtistTemplate({
    set_length_minutes: act.set_length_minutes ?? null,
    genre_tags: act.genre_tags || (act.genre_tag ? [act.genre_tag] : []),
    genre_color: act.genre_color || "",
    band_members: (act.band_members || []).map(({ notes, ...m }) => m),
    stage_plot_url: act.stage_plot_url || "",
    stage_plot_files: act.stage_plot_files || [],
    general_notes: act.general_notes || "",
    artist_fx_notes: act.artist_fx_notes || [],
    photo_url: act.photo_url || "",
    contact_name: act.submitter_name || "",
    contact_phone: act.submitter_phone || "",
    contact_email: act.submitter_email || "",
  });
}

// "exists" when one with this name is there and replace isn't set.
export async function saveArtistTemplate(act, { replace = false } = {}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to save templates");
  const name = (act.band_name || "").trim();
  const { data: existing } = await supabase.from("saved_templates").select("id").eq("owner_id", user.id).eq("category", "artist").eq("name", name).maybeSingle();
  const data = templateOf(act);
  if (existing) {
    if (!replace) return "exists";
    const { error } = await supabase.from("saved_templates").update({ data, updated_at: new Date().toISOString() }).eq("id", existing.id);
    if (error) throw error;
    return "updated";
  }
  const { error } = await supabase.from("saved_templates").insert({ owner_id: user.id, category: "artist", name, data });
  if (error && /TEMPLATE_LIMIT/.test(error.message || "")) return "limit";
  if (error) throw error;
  return "saved";
}

// At the bottom of an act's performer info on an event (job 484): save what
// was just typed in as a template, on the spot.
export default function SaveArtistTemplateButton({ act }) {
  const [state, setState] = useState("idle"); // idle | saving | exists | saved | updated | limit | error | noname
  const name = (act?.band_name || "").trim();
  const run = async (replace) => {
    if (!name) { setState("noname"); return; }
    setState("saving");
    try { setState(await saveArtistTemplate(act, { replace })); } catch (e) { console.error(e); setState("error"); }
  };
  const done = state === "saved" || state === "updated";
  const msg = state === "saved" ? `Saved "${name}" to My Templates`
    : state === "updated" ? `Updated "${name}" in My Templates`
    : state === "limit" ? "Your artist templates are full. Make room in My Templates."
    : state === "error" ? "Couldn't save. Try again."
    : state === "noname" ? "Add the act's name first." : "";
  return (
    <div className="border-t border-[#222] pt-3 flex flex-col gap-2">
      {state === "exists" ? (
        <div className="rounded-xl border p-3 flex flex-col gap-2" style={{ borderColor: G + "55", background: G + "0D" }}>
          <p className="text-[13.5px] text-white/85 leading-snug">You already have a template called "{name}". Replace it with this act's info?</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setState("idle")} className="h-10 px-4 rounded-lg border border-[#333] text-white/70 text-[13.5px] font-semibold">Cancel</button>
            <button type="button" onClick={() => run(true)} className="flex-1 h-10 rounded-lg font-bold text-[13.5px]" style={{ background: G, color: "#111" }}>Replace template</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => run(false)} disabled={state === "saving"}
          className="w-full min-h-[46px] rounded-xl border font-semibold text-[14.5px] flex items-center justify-center gap-2 disabled:opacity-60"
          style={{ borderColor: done ? G : G + "66", color: G }}>
          {state === "saving" ? <Loader2 className="w-4 h-4 animate-spin" /> : done ? <Check className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
          {state === "saving" ? "Saving…" : done ? "Saved as template" : "Save as template"}
        </button>
      )}
      {msg && <p className="text-[12.5px] text-center" style={{ color: done ? G : "#fca5a5" }}>{msg}</p>}
    </div>
  );
}
