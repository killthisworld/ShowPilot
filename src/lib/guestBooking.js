import { supabase } from "@/api/supabaseClient";

// Guest booking (job 552): someone with no Show Pilot account books an act
// from its card. They send a request (submit_guest_booking), it lands in the
// act's Bookings, the act answers, and the guest hears by email and on their
// own page (/gb/<key>).

export const SLOTS = [["opener", "Opener"], ["headliner", "Headliner"], ["only", "Only act"]];
export const DEALS = [["guarantee", "Guarantee"], ["door", "Door split"], ["both", "Guarantee + door"], ["talk", "Let's talk"]];
export const ORG_KINDS = [["venue", "A venue"], ["promoter", "A promoter"], ["other", "Something else"]];

const ERRORS = {
  card_not_found: "This card can't take bookings.",
  name_needed: "Add your name.",
  email_needed: "Check your email address.",
  date_needed: "Pick the show's date.",
  too_many: "You've sent a few already today. Try again tomorrow.",
};
const nice = (e) => {
  const m = String(e?.message || "");
  const k = Object.keys(ERRORS).find((x) => m.includes(x));
  return k ? ERRORS[k] : "Couldn't send that. Try again in a moment.";
};

export async function submitGuestBooking(token, form) {
  const { data, error } = await supabase.rpc("submit_guest_booking", { p_token: token, p: form });
  if (error) throw new Error(nice(error));
  return data;
}

export async function getGuestBooking(key) {
  const { data, error } = await supabase.rpc("get_guest_booking", { p_key: key });
  if (error) throw error;
  return data || null;
}

export async function loadGuestRequests() {
  const { data, error } = await supabase.from("guest_booking_requests").select("*")
    .in("status", ["new", "countered"]).order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data || [];
}

export const dealLine = (r) => {
  const g = r.guarantee != null && r.guarantee !== "" ? `$${Number(r.guarantee).toLocaleString("en-US")}` : "";
  if (r.deal_kind === "guarantee") return g ? `${g} guarantee` : "Guarantee";
  if (r.deal_kind === "door") return r.door_note ? `Door split · ${r.door_note}` : "Door split";
  if (r.deal_kind === "both") return [g ? `${g} guarantee` : "Guarantee", r.door_note ? `+ door ${r.door_note}` : "+ door"].join(" ");
  return "Let's talk money";
};

export const slotLabel = (s) => (SLOTS.find(([k]) => k === s) || [, ""])[1];

export const dayLabel = (iso) => {
  const d = iso ? new Date(`${iso}T00:00:00`) : null;
  return d && !isNaN(d) ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "";
};

async function emailGuest(id) {
  const { error } = await supabase.functions.invoke("send-guest-booking-email", { body: { request_id: id } });
  if (error) console.error(error);
  return !error;
}

// Yes: the show goes on the act's calendar, the guest gets the venue's key
// to it (the guest invite from job 528), and an email.
export async function acceptGuestRequest(r, note = "") {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  const act = r.act_name || "";
  const { data: show, error } = await supabase.from("shows").insert({
    owner_id: user.id,
    event_name: r.event_name || (r.venue ? `${act} at ${r.venue}` : act) || "New show",
    band_name: act,
    venue: r.venue || null,
    city: r.city || null,
    date: r.event_date,
    included_sections: ["venue", "manager", "engineer"],
    status: "not_started",
    manager_info: {
      ...(act && r.set_time ? { set_times: { [act]: r.set_time } } : {}),
      guest_booking: {
        request_id: r.id, name: r.guest_name, email: r.guest_email, phone: r.guest_phone, org: r.guest_org, org_kind: r.guest_org_kind,
        slot: r.slot, deal: dealLine(r), note: r.note,
      },
    },
  }).select("id").single();
  if (error) throw error;
  const { data: inv, error: e2 } = await supabase.from("gig_invites").insert({
    show_id: show.id, invited_role: "venue", label: r.guest_org || r.guest_name || null, created_by: user.id, granted_sections: [],
  }).select("invite_token").single();
  if (e2) throw e2;
  const { error: e3 } = await supabase.from("guest_booking_requests").update({
    status: "accepted", answer_note: note.trim(), show_id: show.id, invite_token: inv.invite_token, answered_at: new Date().toISOString(),
  }).eq("id", r.id);
  if (e3) throw e3;
  const emailed = await emailGuest(r.id);
  return { showId: show.id, emailed };
}

export async function answerGuestRequest(r, status, note = "") {
  const { error } = await supabase.from("guest_booking_requests").update({
    status, answer_note: note.trim(), answered_at: new Date().toISOString(),
  }).eq("id", r.id);
  if (error) throw error;
  return { emailed: await emailGuest(r.id) };
}

export async function blockGuest(r) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("guest_booking_blocks").upsert({ owner_id: user.id, email: String(r.guest_email || "").toLowerCase() });
  await supabase.from("guest_booking_requests").update({ status: "declined", answered_at: new Date().toISOString() }).eq("id", r.id);
}
