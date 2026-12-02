import React, { useRef, useState } from "react";
import { UtensilsCrossed, ExternalLink, FileText, Upload, X, Loader2 } from "lucide-react";
import { supabase } from "@/api/supabaseClient";

// The day's catering menu on an event (job 487): a link (a caterer's page,
// a Google Doc) and / or a PDF or picture. The venue side adds it under
// Hospitality; everyone on the event opens it from there and the day sheet.
// Kept in venue_info.catering = { link, file_url, file_name }.
const has = (v) => v !== undefined && v !== null && String(v).trim() !== "";
const hrefOf = (v) => { const s = String(v || "").trim(); return !s ? "" : /^https?:\/\//i.test(s) ? s : `https://${s}`; };

export const cateringOf = (vi) => (vi?.catering && typeof vi.catering === "object" ? vi.catering : {});
export const hasCatering = (vi) => { const c = cateringOf(vi); return has(c.link) || has(c.file_url); };

// The buttons to open it (read-only side, the day sheet).
export function CateringButtons({ catering, color = "#60A5FA", compact = false }) {
  const c = catering || {};
  if (!has(c.link) && !has(c.file_url)) return null;
  const cls = `${compact ? "min-h-[40px] text-[13.5px]" : "min-h-[46px] text-[14.5px]"} px-3.5 rounded-[11px] border font-semibold flex items-center gap-2 no-underline`;
  return (
    <div className="flex flex-wrap gap-2">
      {has(c.link) && (
        <a href={hrefOf(c.link)} target="_blank" rel="noreferrer" className={cls} style={{ borderColor: `${color}66`, color }}>
          <UtensilsCrossed className="w-4 h-4 shrink-0" />Open the menu<ExternalLink className="w-3.5 h-3.5 opacity-70" />
        </a>
      )}
      {has(c.file_url) && (
        <a href={c.file_url} target="_blank" rel="noreferrer" className={cls} style={{ borderColor: `${color}66`, color }}>
          <FileText className="w-4 h-4 shrink-0" /><span className="truncate max-w-[220px]">{c.file_name || "Menu (PDF)"}</span>
        </a>
      )}
    </div>
  );
}

// The field in the Hospitality section. editable: the venue side.
export default function CateringMenu({ value, onChange, editable, gigId, color = "#60A5FA" }) {
  const c = value || {};
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (patch) => onChange({ ...c, ...patch });

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr("");
    if (file.size > 20 * 1024 * 1024) { setErr("That file is over 20 MB. Try a smaller PDF."); return; }
    setBusy(true);
    try {
      const safe = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `gig_docs/${gigId || "new"}/catering/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from("input-files").upload(path, file);
      if (error) throw error;
      const { data } = supabase.storage.from("input-files").getPublicUrl(path);
      set({ file_url: data.publicUrl, file_name: file.name });
    } catch (e2) {
      console.error(e2);
      setErr("Couldn't upload it. Check your signal and try again.");
    }
    setBusy(false);
  };

  if (!editable) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] tracking-[0.12em] text-white/50">CATERING MENU</span>
        {has(c.link) || has(c.file_url) ? <CateringButtons catering={c} color={color} /> : <span className="text-[14px] text-white/40">No menu yet.</span>}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] tracking-[0.12em] text-white/50">CATERING MENU <span className="text-white/35">(THE DAY'S MENU, FOR THE ACTS)</span></span>
      <input value={c.link || ""} onChange={(e) => set({ link: e.target.value })} placeholder="Paste a link to the menu" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        aria-label="Link to the catering menu"
        className="w-full min-h-[44px] px-3 rounded-lg bg-[#0b0b0b] border border-[#2a2a2a] text-white text-base placeholder:text-white/30 outline-none focus:border-white/40" />
      <input ref={ref} type="file" accept=".pdf,image/*" className="hidden" onChange={upload} />
      {has(c.file_url) ? (
        <div className="flex items-center gap-2 min-h-[44px] rounded-lg border border-[#2a2a2a] bg-[#101010] pl-3 pr-1">
          <FileText className="w-4 h-4 shrink-0" style={{ color }} />
          <a href={c.file_url} target="_blank" rel="noreferrer" className="flex-1 min-w-0 truncate text-[14px] text-white no-underline">{c.file_name || "Menu"}</a>
          <button type="button" onClick={() => ref.current?.click()} className="min-h-[38px] px-2.5 text-[13px] font-semibold" style={{ color }}>Replace</button>
          <button type="button" aria-label="Remove the menu file" onClick={() => set({ file_url: "", file_name: "" })} className="w-9 h-9 flex items-center justify-center text-white/50"><X className="w-4 h-4" /></button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="self-start min-h-[44px] px-3.5 rounded-lg border border-dashed border-[#444] text-[14px] font-semibold flex items-center gap-2 disabled:opacity-60" style={{ color }}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}{busy ? "Uploading…" : "Upload the menu (PDF or picture)"}
        </button>
      )}
      {err && <span className="text-[12.5px] text-red-300">{err}</span>}
    </div>
  );
}
