// send-guest-booking-email (job 552): the act's answer to a guest booking
// request, emailed to the guest (who has no Show Pilot account).
//
// POST { request_id } with the act's session, after the act has answered
// (status accepted / countered / declined is already saved on the row).
// - Only the act that owns the request can send, once per answer (the row's
//   emailed_at is set; a later answer, e.g. after a counter, can send again).
// - Never to an address in email_suppressions.
// - From "<Act> via Show Pilot <EVENT_EMAIL_FROM>", Reply-To the act, so the
//   guest can answer them directly. The button opens the guest's own page
//   (/gb/<guest_key>), in the guest look (design-principle-guest-first-visit).
//
// Secrets: RESEND_API_KEY, EVENT_EMAIL_FROM (falls back to FAN_EMAIL_FROM),
// APP_URL (see _shared/fanEventEmail.ts siteUrl).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// The same two helpers as _shared/fanEventEmail.ts, kept here so this function
// deploys on its own.
const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const DEFAULT_SITE = "https://showpilot.space";
function siteUrl(): string {
  const fromEnv = (Deno.env.get("APP_URL") || "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s/]+$/i.test(fromEnv) ? fromEnv : DEFAULT_SITE;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
const bareAddress = (v: string) => { const m = v.match(/<([^>]+)>/); return (m ? m[1] : v).trim(); };
const cleanName = (v: unknown) => String(v ?? "").replace(/[\r\n<>"\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
const RED = "#F87171";
const BLUE = "#60A5FA";

function dayLine(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

function buildHtml(o: { head: string; lines: string[]; note: string; button: string; color: string; link: string; act: string }) {
  const p = (t: string) => `<p style="margin:0 0 12px;line-height:1.55;color:#d4d4d8">${esc(t)}</p>`;
  const note = o.note ? `<div style="margin:6px 0 16px;padding:12px 14px;border-left:3px solid ${o.color};background:#11131f;border-radius:8px;color:#f4f4f5;line-height:1.5">${esc(o.note).replace(/\n/g, "<br>")}</div>` : "";
  return `<!doctype html><html><body style="margin:0;background:#05060d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<div style="font:600 11px ui-monospace,Menlo,monospace;letter-spacing:.2em;color:#8CFF3D;margin:0 0 14px">SHOW PILOT</div>
<div style="background:#0b0c16;border:1px solid #23253a;border-radius:16px;padding:26px 22px;font-size:15px">
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.2;color:#ffffff">${esc(o.head)}</h1>
${o.lines.map(p).join("")}
${note}
<div style="margin:20px 0 4px"><a href="${esc(o.link)}" style="display:inline-block;background:${o.color};color:#0d0d0d;text-decoration:none;font-weight:800;padding:14px 26px;border-radius:999px">${esc(o.button)}</a></div>
</div>
<p style="margin:16px 4px 0;font-size:12px;color:#8b8fa3;line-height:1.5">Sent by ${esc(o.act)} with Show Pilot. Reply to this email to reach them directly. No account needed.</p>
</div></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromAddr = bareAddress(Deno.env.get("EVENT_EMAIL_FROM") || Deno.env.get("FAN_EMAIL_FROM") || "");
    if (!resendKey || !EMAIL_RE.test(fromAddr)) return json({ error: "Email sending isn't set up yet." }, 503);

    const userClient = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Sign in first." }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

    const input = await req.json().catch(() => ({}));
    const id = String(input?.request_id ?? "");
    if (!UUID_RE.test(id)) return json({ error: "Pick a request." }, 400);
    const { data: r } = await admin.from("guest_booking_requests").select("*").eq("id", id).maybeSingle();
    if (!r || r.owner_id !== user.id) return json({ error: "That request isn't yours." }, 403);
    if (!["accepted", "countered", "declined"].includes(r.status)) return json({ error: "Answer it first." }, 400);
    if (r.emailed_at && r.answered_at && new Date(r.emailed_at) >= new Date(r.answered_at)) return json({ ok: true, already: true });

    const to = String(r.guest_email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(to)) return json({ error: "The guest's email doesn't look right." }, 400);
    const { data: supp } = await admin.from("email_suppressions").select("email").eq("email", to).maybeSingle();
    if (supp) return json({ ok: false, skipped: "This address asked not to get emails (or bounced)." });

    const { data: prefs } = await admin.from("user_preferences").select("display_name, contact_email").eq("user_id", user.id).maybeSingle();
    const act = cleanName(r.act_name) || cleanName(prefs?.display_name) || "The act";
    const replyTo = [prefs?.contact_email, user.email].map((e) => String(e ?? "").trim()).find((e) => EMAIL_RE.test(e));
    const when = [dayLine(r.event_date), r.venue].filter(Boolean).join(" at ");
    const link = `${siteUrl()}/gb/${r.guest_key}`;
    const first = cleanName(r.guest_name).split(" ")[0] || "there";

    const parts = r.status === "accepted"
      ? { subject: `${act} said yes to ${dayLine(r.event_date)}`, head: "It's a yes 🎉", color: BLUE, button: "Open your event",
        lines: [`Hi ${first}, ${act} will play ${r.event_name ? `${r.event_name}, ` : ""}${when}.`, "Your event page is ready. Add load-in, your day-of contact and hospitality there, no account needed."] }
      : r.status === "countered"
      ? { subject: `${act} answered your booking request`, head: `${act} sent a counter`, color: RED, button: "See their answer",
        lines: [`Hi ${first}, ${act} answered your request for ${when}.`] }
      : { subject: `${act} can't make ${dayLine(r.event_date)}`, head: "Not this time", color: RED, button: "See their answer",
        lines: [`Hi ${first}, ${act} can't play ${when}.`, "Thanks for asking. You can send another date from their card any time."] };
    const html = buildHtml({ ...parts, note: String(r.answer_note || "").slice(0, 2000), link, act });
    const text = [parts.head, ...parts.lines, r.answer_note ? `\n"${r.answer_note}"` : "", `\n${parts.button}: ${link}`].filter(Boolean).join("\n");

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json", "Idempotency-Key": `guest-booking-${r.id}-${r.status}-${r.answered_at}` },
      body: JSON.stringify({ from: `${act} via Show Pilot <${fromAddr}>`, to: [to], subject: parts.subject, text, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    if (!res.ok) {
      console.error("Resend error:", res.status, await res.text());
      return json({ error: "Couldn't send the email." }, 502);
    }
    await admin.from("guest_booking_requests").update({ emailed_at: new Date().toISOString() }).eq("id", r.id);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong sending the email." }, 500);
  }
});
