// One banner per entity (job 517). An account that is one entity (a
// manager / artist page, a DJ, or a venue account with one venue) has one
// banner, and it shows in every place a banner is drawn:
//   user_preferences.card_bg_image_url   Settings Account bar + digital card
//   house template data.page.look.cover_url   the company page (venue / manager)
//   DJ kit template data.kit_banner_url  the DJ press kit
// Changing it in any of those places calls shareBanner, which writes the
// others. A venue account with two or more venues is several entities: each
// venue keeps its own logo and banner on its own page, so its banner is
// never copied from or to the account (Jay, 2026-12-03).
import { supabase } from "@/api/supabaseClient";

async function rows(userId, category) {
  const { data, error } = await supabase.from("saved_templates")
    .select("id, data, created_at").eq("owner_id", userId).eq("category", category)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

// url: the new banner ("" or null removes it). from: where it was changed
// ("card" | "company" | "dj"), which is already saved there and skipped.
// templateId: for "company", the page that changed.
export async function shareBanner(url, { from = "card", templateId = null } = {}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const value = url || null;
  const { data: prefs } = await supabase.from("user_preferences").select("account_type").eq("user_id", user.id).maybeSingle();
  const companyCat = prefs?.account_type === "venue" ? "venue" : ["manager", "band"].includes(prefs?.account_type) ? "manager" : null;

  // The company page, only when the account is one entity.
  let company = null;
  if (companyCat) {
    const list = await rows(user.id, companyCat);
    const single = companyCat === "manager" ? list[0] || null : (list.length === 1 ? list[0] : null);
    if (from === "company" && (!single || single.id !== templateId)) return; // one of several venues: its own banner
    company = single;
  }

  const jobs = [];
  if (from !== "card") {
    jobs.push(supabase.from("user_preferences").upsert({ user_id: user.id, card_bg_image_url: value }, { onConflict: "user_id" }));
  }
  if (from !== "company" && company) {
    const d = company.data || {};
    const page = d.page && typeof d.page === "object" ? d.page : {};
    const look = page.look && typeof page.look === "object" ? page.look : {};
    jobs.push(supabase.from("saved_templates")
      .update({ data: { ...d, page: { ...page, look: { ...look, cover_url: value || "" } } }, updated_at: new Date().toISOString() })
      .eq("id", company.id));
  }
  if (from !== "dj") {
    const kits = (await rows(user.id, "artist")).filter((r) => r.data?.dj_kit);
    if (kits.length === 1) {
      jobs.push(supabase.from("saved_templates")
        .update({ data: { ...kits[0].data, kit_banner_url: value || "" }, updated_at: new Date().toISOString() })
        .eq("id", kits[0].id));
    }
  }
  const out = await Promise.all(jobs);
  const err = out.find((r) => r?.error)?.error;
  if (err) throw err;
}
