import { supabase } from "@/api/supabaseClient";
import { saveEntityImage } from "@/lib/roster";

// A venue's or act's own digital card (job 530). It lives on the venue / act
// template: data.card holds what the owner typed, the logo and banner are the
// entity's own (the same ones the Roster and its profile use), and anything
// left blank falls back to the entity's contact details, then the owner's
// own card. The share link is saved_templates.card_share_token, read by the
// same /pilot/:token page as a person's card.

const CARD_FIELDS = ["display_name", "job_title", "contact_email", "contact_phone", "custom_link_url",
  "custom_link_label", "card_bg_color", "card_text_color", "soundwave_template"];

const pick = (...vals) => vals.find((v) => typeof v === "string" && v.trim()) || "";

const logoOf = (kind, d) => (kind === "venue" ? pick(d.page?.look?.logo_url, d.venue_photo_url) : pick(d.photo_url));
const bannerOf = (kind, d) => (kind === "venue" ? pick(d.page?.look?.cover_url, d.venue_photo_url) : pick(d.banner_url));

const newToken = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
  : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  }));

// The card as the Cockpit's card editor edits it: the same field names as a
// person's card (user_preferences), plus entity_kind / entity_id.
export async function loadEntityCard(kind, id, own = {}) {
  const { data: row, error } = await supabase.from("saved_templates")
    .select("id, name, data, card_share_token").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!row) return null;
  const d = row.data || {};
  const c = d.card && typeof d.card === "object" ? d.card : {};
  let token = row.card_share_token;
  if (!token) {
    token = newToken();
    const { error: e2 } = await supabase.from("saved_templates").update({ card_share_token: token }).eq("id", id);
    if (e2) { console.error(e2); token = null; }
  }
  return {
    entity_kind: kind,
    entity_id: row.id,
    display_name: pick(c.display_name, row.name),
    job_title: pick(c.job_title, kind === "venue" ? "Venue" : "Artist"),
    contact_email: pick(c.contact_email, d.contact_email, own.contact_email),
    contact_phone: pick(c.contact_phone, d.contact_phone, own.contact_phone),
    custom_link_url: pick(c.custom_link_url),
    custom_link_label: pick(c.custom_link_label),
    card_bg_color: pick(c.card_bg_color, own.card_bg_color),
    card_text_color: pick(c.card_text_color, own.card_text_color),
    soundwave_template: pick(c.soundwave_template, own.soundwave_template),
    profile_photo_url: logoOf(kind, d),
    card_bg_image_url: bannerOf(kind, d),
    card_share_token: token,
  };
}

// Save the card: typed fields to data.card; a changed logo / banner to the
// entity's own picture and banner (so its profile and Roster card match).
export async function saveEntityCard(draft) {
  const { entity_kind: kind, entity_id: id } = draft;
  const { data: row, error } = await supabase.from("saved_templates").select("data").eq("id", id).maybeSingle();
  if (error) throw error;
  const d = row?.data || {};
  if ((draft.profile_photo_url || "") !== logoOf(kind, d)) await saveEntityImage(kind, id, "logo", draft.profile_photo_url || "");
  if ((draft.card_bg_image_url || "") !== bannerOf(kind, d)) await saveEntityImage(kind, id, "banner", draft.card_bg_image_url || "");
  const { data: fresh, error: e1 } = await supabase.from("saved_templates").select("data").eq("id", id).maybeSingle();
  if (e1) throw e1;
  const card = {};
  CARD_FIELDS.forEach((k) => { card[k] = (draft[k] || "").trim(); });
  const { error: e2 } = await supabase.from("saved_templates")
    .update({ data: { ...(fresh?.data || {}), card }, updated_at: new Date().toISOString() }).eq("id", id);
  if (e2) throw e2;
}
