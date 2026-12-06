import React, { useEffect, useRef, useState } from "react";
import useFlushOnLeave from "@/hooks/useFlushOnLeave";
import { useNavigate, useParams } from "react-router-dom";
import { Send, MessageSquare, Mail, Copy, Check, CalendarDays, DollarSign, Utensils, Truck, Paperclip, Clock } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { saveOffer, sendPackage, counterPackage, loadPackage, packageUrl, OFFER_BLUE } from "@/lib/bookingPackage";
import { ConfirmDates, BookedBurst } from "@/components/showpilot/BookingConfirm";
import IntakeKeyWeb, { IntakeSent } from "@/components/showpilot/IntakeKeyWeb";
import { snapshotOf, offerTemplateLine } from "@/lib/offerTemplate";
import { loadNamed, saveNamed } from "@/lib/namedTemplates";
import { TemplateChooser, SaveAsTemplate } from "@/components/showpilot/TemplateChooser";
import OfferDates from "@/components/showpilot/OfferDates";
import TimeSelect from "@/components/showpilot/TimeSelect";
import { eventTitle } from "@/lib/eventTitle";
import {
  OfferDatesBody, offerDatesDone, OfferDealBody, offerDealDone, OfferHospBody, offerHospDone,
  OfferLogiBody, offerLogiDone, OfferFilesBody, offerFilesDone, counterHas, counterLine, OfferVenueCard, offerProfileDone, offerProfile,
} from "@/components/showpilot/OfferFields";
import { loadVenueRows, venueTypeLabel } from "@/lib/venues";
import { useGoBack } from "@/lib/navHistory";

// A venue sends first (job 348): it builds an offer as a web. Anyone can
// (job 542): a promoter, a manager booking support, an act's card tapped
// from a feed; they name the venue in its centre. It (dates with
// times, the deal, room, hospitality, logistics, files) and sends it to an
// act. The venue itself is the centre (job 385): its picture, name, where it
// is, about the room and its digital card; the act's name goes in Send to. The act answers with the dates that work and its own
// package; the venue confirms one, or sends other dates, until it is booked.
// /offer starts a new one, /offer/:id opens a saved or sent one.
const BLUE = OFFER_BLUE;
const btn = "w-full min-h-[52px] rounded-[12px] font-bold text-[16px] flex items-center justify-center gap-2";
const fmtDate = (key) => new Date(`${key}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const has = (v) => v !== undefined && v !== null && String(v).trim() !== "";
const pick = (o = {}) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => has(v)));

// What the venue's own template already knows (My Templates > Venue).
function fromVenueTemplate(tpl) {
  const g = tpl?.gig || {}, s = tpl?.section || {};
  const vi = g.venue_info && typeof g.venue_info === "object" ? g.venue_info : {};
  const out = { room: {}, hosp: {}, logi: {}, profile: {} };
  const put = (sec, k, v) => { if (has(v) && typeof v !== "object") out[sec][k] = String(v); };
  // No Room circle since Jay, Dec 4: capacity is on the venue in the centre.
  put("profile", "capacity", g.capacity || s.capacity);
  put("hosp", "meals", s.meals); put("hosp", "drinks", s.drink_tickets); put("hosp", "green_room", s.green_room);
  put("profile", "name", g.venue); put("profile", "where", g.city); put("profile", "website", vi.website); put("profile", "photo_url", vi.photo_url);
  put("logi", "load_in", [s.load_in_location, s.parking].filter(has).join(", ")); put("logi", "curfew", s.hard_curfew);
  return out;
}

// A venue's own template, as the centre of the offer (Jay, Dec 4): name,
// address, type and capacity, picture, website. Only what's there.
function profileFromVenue(row) {
  const d = row?.data || {}, g = d.gig || {}, s = d.section || {}, vi = g.venue_info && typeof g.venue_info === "object" ? g.venue_info : {};
  const look = d.page?.look || {};
  const where = has(s.address) ? s.address : [g.city || d.city, g.state || d.state].filter(has).join(", ");
  return pick({
    venue_id: row?.id || "",
    name: g.venue || row?.name || "",
    where,
    venue_type: venueTypeLabel(d) || "",
    capacity: d.capacity || s.capacity || g.capacity || "",
    photo_url: look.logo_url || d.venue_photo_url || s.photo_url || vi.photo_url || "",
    website: vi.website || d.card?.custom_link_url || "",
  });
}

const SendToAct = ({ to, setTo, formatPhone, actName, setActName }) => {
  const input = "w-full min-h-[44px] px-3 rounded-lg bg-[#0b0b0b] border border-[#2a2a2a] text-white text-base placeholder:text-white/30 outline-none focus:border-white/40";
  const lab = "block text-[11px] tracking-[0.12em] text-white/55 mb-1.5";
  return (
    <div className="flex flex-col gap-3">
      <label><span className={lab}>THE ACT</span><input value={actName} onChange={(e) => setActName(e.target.value)} placeholder="The band you want to book" className={input} /></label>
      <label><span className={lab}>WHO BOOKS THEM</span><input value={to.name || ""} onChange={(e) => setTo({ ...to, name: e.target.value })} placeholder="Their manager or the band" className={input} /></label>
      <label><span className={lab}>THEIR EMAIL</span><input value={to.email || ""} onChange={(e) => setTo({ ...to, email: e.target.value })} type="email" inputMode="email" autoCapitalize="none" placeholder="booking@theband.com" className={input} /></label>
      <label><span className={lab}>OR THEIR PHONE</span><input value={to.phone || ""} onChange={(e) => setTo({ ...to, phone: formatPhone(e.target.value) })} type="tel" inputMode="tel" placeholder="(555) 010-0100" className={input} /></label>
      <span className="text-center text-[12.5px] text-white/55">After you send it, you can text or email them the link. They answer with the dates that work and their package.</span>
    </div>
  );
};
const sendToActDone = (to, act = "") => (has(act) || has(to.name)) && (has(to.email) || has(to.phone));
const formatPhone = (v) => {
  const d = String(v || "").replace(/\D/g, "").slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
};

export default function VenueOffer() {
  const { id: routeId } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack("/bookings");
  const { user, isLoadingAuth } = useAuth();
  const [pkgId, setPkgId] = useState(routeId || null);
  const [actName, setActName] = useState("");
  const [data, setData] = useState({ profile: {}, deal: {}, room: {}, hosp: {}, logi: {} });
  const [wants, setWants] = useState({ dates: [] });
  const [to, setTo] = useState({ name: "", email: "", phone: "" });
  const [me, setMe] = useState(null);
  // The account's venues (venue accounts only), for the centre (Jay, Dec 4).
  const [venues, setVenues] = useState([]);
  const isVenue = me?.account_type === "venue";
  const [loading, setLoading] = useState(true);
  // The offer template (job 429): new dates start from its times.
  const [tplTimes, setTplTimes] = useState(null);
  const [fromTpl, setFromTpl] = useState(""); // the name of the template in use (job 434)
  // With offer templates saved, Offer dates first asks which one, or start
  // fresh (job 432; named, job 434). tplStart = { items, t, base }.
  const [tplStart, setTplStart] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sentOff, setSentOff] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [row, setRow] = useState(null); // the saved package, once it has been answered
  const [booked, setBooked] = useState(null);
  const [countering, setCountering] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);

  useEffect(() => {
    if (isLoadingAuth || user) return;
    const path = window.location.pathname + window.location.search;
    try { sessionStorage.setItem("post_auth_redirect", path); } catch {}
    window.location.href = "/login?redirect=" + encodeURIComponent(path);
  }, [isLoadingAuth, user]);

  // From an act's card ("Book this act", job 532): ?to=<card token> fills
  // Send to with their name, email and phone (and the act, from an act's
  // own card). A new offer only.
  useEffect(() => {
    const tok = new URLSearchParams(window.location.search).get("to");
    if (!user || routeId || !tok) return undefined;
    let gone = false;
    supabase.rpc("get_pilot_card_by_token", { p_token: tok }).then(({ data }) => {
      const c = Array.isArray(data) ? data[0] : data;
      if (gone || !c) return;
      setTo((t) => (t.name || t.email || t.phone ? t : { name: c.display_name || "", email: c.contact_email || "", phone: c.contact_phone || "" }));
      if (c.entity_kind === "artist") setActName((a) => a || c.display_name || "");
    });
    return () => { gone = true; };
  }, [user, routeId]);

  useEffect(() => {
    if (!user) return undefined;
    let gone = false;
    (async () => {
      const { data: prefs } = await supabase.from("user_preferences").select("display_name, profile_photo_url, account_type, card_share_token, contact_phone").eq("user_id", user.id).maybeSingle();
      if (gone) return;
      setMe(prefs || {});
      const vRows = prefs?.account_type === "venue" ? await loadVenueRows(user.id).catch(() => []) : [];
      if (gone) return;
      setVenues(vRows);
      // The venue in the centre: the one picked in the app, else the first.
      let picked = "";
      try { picked = localStorage.getItem("sp-current-venue") || ""; } catch { /* ignore */ }
      const venueRow = vRows.find((r) => r.id === picked) || vRows[0] || null;
      if (routeId) {
        try {
          const r = await loadPackage(routeId);
          if (gone) return;
          if (r && r.kind === "venue") {
            setActName(r.act_name || "");
            setData({ profile: {}, deal: {}, room: {}, hosp: {}, logi: {}, ...(r.data || {}) });
            setWants({ dates: [], ...(r.wants || {}) });
            setTo({ name: r.to_name || "", email: r.to_email || "", phone: r.to_phone || "" });
            if (r.status !== "draft") { setRow(r); if (r.code) setCode(r.code); }
          } else if (r) {
            navigate(`/book/${routeId}`, { replace: true });
          }
        } catch (e) { console.error(e); }
      } else if (new URLSearchParams(window.location.search).get("on")) {
        // Onto a show you're already on (Jay, Dec 4; from BookAct): the show
        // is the centre, its date the one date; their slot, the deal, a note.
        try {
          const onTok = new URLSearchParams(window.location.search).get("on");
          const { data: g } = await supabase.rpc("get_shared_gig", { p_token: onTok });
          if (!gone && g?.id) {
            const day = String(g.date || "").slice(0, 10);
            setData({ target_show_id: g.id,
              show: { title: eventTitle(g), date: day, venue: [g.venue, g.city].filter(has).join(" · "), share_token: onTok },
              profile: pick({ name: eventTitle(g), where: [g.venue, g.city].filter(has).join(" · "), photo_url: g.icon_url || "" }),
              deal: {}, room: {}, hosp: {}, logi: {} });
            setWants({ dates: day ? [{ date: day, set_time: "", billing: "Support" }] : [] });
          }
        } catch (e) { console.error(e); }
      } else {
        // A new offer starts from the venue's offer template when it has one
        // (job 429), else from what its venue template already has.
        try {
          const { row: house, items } = await loadNamed(user.id, "venue", "offer");
          const t = fromVenueTemplate(house?.data);
          // A venue account starts from its venue; anyone else names the
          // venue (their own name and picture aren't the venue's).
          const base = venueRow ? profileFromVenue(venueRow) : {};
          if (!gone) setTplStart({ items, t, base });
          // From My Templates (job 437): ?tpl=<id> starts from that one, ?tpl=fresh from none.
          const want = new URLSearchParams(window.location.search).get("tpl") || "";
          const picked = items.find((x) => x.id === want);
          if (gone) { /* left */ } else if (picked) fillFromTemplate(picked, { t, base });
          else if (items.length && want !== "fresh") setChoosing(true);
          else fillFresh(t, base);
        } catch (e) { console.error(e); }
      }
      setLoading(false);
    })();
    return () => { gone = true; };
  }, [user, routeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // A fresh offer: what the venue template has (room, hospitality, the venue).
  const fillFresh = (t, base) => {
    setData({ profile: { ...pick(t.profile), ...base }, deal: {}, room: {}, hosp: { ...t.hosp }, logi: { ...t.logi } });
    setTplTimes(null);
    setFromTpl("");
  };
  // From the offer template: everything but the dates and who it goes to.
  const fillFromTemplate = (offer, { t, base }) => {
    const o = offer.data || {};
    // Room isn't asked any more (Jay, Dec 4); an older template's capacity moves to the venue.
    const cap = o.room?.capacity || t.room?.capacity;
    setData({ deal: {}, ...o, profile: { ...pick(t.profile), ...pick(o.profile), ...base, ...(cap && !base.capacity ? { capacity: cap } : {}) }, room: {}, hosp: { ...t.hosp, ...(o.hosp || {}) }, logi: { ...t.logi, ...(o.logi || {}) } });
    setTplTimes(offer.times || null);
    setFromTpl(offer.name || "");
  };
  // id: a template's id, or "" to start fresh.
  const choose = (id) => {
    if (!tplStart) return;
    const item = tplStart.items.find((x) => x.id === id);
    if (item) fillFromTemplate(item, tplStart); else fillFresh(tplStart.t, tplStart.base);
    setChoosing(false);
  };

  const saveNow = async () => {
    // No Note / We need since job 385: an older draft drops them when saved.
    const { needs: _n, ...rest } = data;
    const { note: _note, ...wantsOut } = wants;
    const dataOut = { ...rest, photo_url: offerProfile(rest).photo_url || "" };
    const saved = await saveOffer({ id: pkgId, act: actName || to.name, data: dataOut, wants: wantsOut, to: { ...to, name: to.name || actName } });
    if (saved?.id && !pkgId) { setPkgId(saved.id); navigate(`/offer/${saved.id}`, { replace: true }); }
    dirty.current = false;
    return saved;
  };
  useEffect(() => {
    if (loading || !user || !dirty.current || row) return undefined;
    const t = setTimeout(() => { saveNow().catch((e) => console.error(e)); }, 1000);
    return () => clearTimeout(t);
  }, [data, wants, to, actName, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  // Leaving within the second still saves (cross-device audit).
  useFlushOnLeave(() => (!loading && user && dirty.current && !row ? saveNow() : undefined));
  const setDataD = (v) => { dirty.current = true; setData(v); };
  const setWantsD = (v) => { dirty.current = true; setWants(v); };
  const setToD = (v) => { dirty.current = true; setTo(v); };

  // Files go to the same bucket the act's stage plots do, under this venue.
  const uploadFile = async (file) => {
    const path = `offer-${user.id}/${Date.now()}_${file.name}`;
    const { error: e } = await supabase.storage.from("stage-plots").upload(path, file);
    if (e) throw e;
    return supabase.storage.from("stage-plots").getPublicUrl(path).data.publicUrl;
  };
  const toDone = sendToActDone(to, actName);
  const canSend = offerDatesDone(wants) && toDone;
  const profile = offerProfile(data);
  const venueName = profile.name || (isVenue ? me?.display_name : "") || "The venue";
  const actLabel = actName || to.name || "the act";

  const circles = [
    { key: "dates", label: "Dates", short: "Dates", hint: "The nights you're offering, with times", required: true, icon: <CalendarDays />, done: offerDatesDone(wants), body: () => <OfferDatesBody wants={wants} setWants={setWantsD} defaults={tplTimes} /> },
    { key: "deal", label: "The deal", short: "The deal", hint: "Guarantee, door, tickets, ages, merch", required: false, icon: <DollarSign />, done: offerDealDone(data), body: () => <OfferDealBody data={data} setData={setDataD} /> },
    { key: "hosp", label: "Hospitality and lodging", short: "Hospitality", hint: "Meals, drinks, green room, guest list, lodging", required: false, icon: <Utensils />, done: offerHospDone(data), body: () => <OfferHospBody data={data} setData={setDataD} /> },
    { key: "logi", label: "Load-in and logistics", short: "Logistics", hint: "Load-in, soundcheck, curfew, merch table", required: false, icon: <Truck />, done: offerLogiDone(data), body: () => <OfferLogiBody data={data} setData={setDataD} me={me ? { name: me.display_name || "", phone: me.contact_phone || "" } : null} /> },
    { key: "files", label: "Documents", short: "Documents", hint: "Agreements and anything they should know first", required: false, icon: <Paperclip />, done: offerFilesDone(data), body: () => <OfferFilesBody data={data} setData={setDataD} uploadFile={uploadFile} /> },
  ];

  // Onto a show (Jay, Dec 4): their slot, the deal, a note. No hospitality,
  // logistics or documents: they see the event once they say yes.
  const onShow = !!data.target_show_id;
  const slot = (wants.dates || [])[0] || {};
  const setSlot = (patch) => setWantsD({ ...wants, dates: [{ ...slot, ...patch }] });
  const showCircles = [
    { key: "slot", label: "Their slot", short: "Their slot", hint: "Set time and billing", required: false, icon: <Clock />, done: has(slot.set_time), body: () => (
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5"><span className="text-[11px] tracking-[0.12em] text-white/55">SET TIME</span><TimeSelect value={slot.set_time || ""} onChange={(v) => setSlot({ set_time: v })} color={BLUE} label="Set time" /></label>
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] tracking-[0.12em] text-white/55">BILLING</span>
          <div className="grid grid-cols-3 gap-2">
            {["Opener", "Support", "Headliner"].map((b) => {
              const on = (slot.billing || "Support") === b;
              return <button key={b} type="button" aria-pressed={on} onClick={() => setSlot({ billing: b })} className="min-h-[46px] rounded-[12px] border text-[14px] font-semibold" style={on ? { borderColor: BLUE, background: `${BLUE}22`, color: "#BFDBFE" } : { borderColor: "#333", color: "rgba(255,255,255,0.7)" }}>{b}</button>;
            })}
          </div>
        </div>
      </div>) },
    circles.find((c) => c.key === "deal"),
    { key: "note", label: "Note", short: "Note", hint: "Anything they should know (optional)", required: false, icon: <MessageSquare />, done: has(wants.note), body: () => (
      <textarea rows={3} value={wants.note || ""} onChange={(e) => setWantsD({ ...wants, note: e.target.value })} placeholder="Bring your own DI, 30-minute set"
        className="w-full px-3 py-2.5 rounded-lg bg-[#0b0b0b] border border-[#2a2a2a] text-white text-base placeholder:text-white/30 outline-none focus:border-white/40 resize-none" />) },
  ];

  const onSend = async () => {
    setError("");
    setSending(true);
    try {
      const saved = await saveNow();
      const out = await sendPackage(saved?.id || pkgId);
      setCode(out.code);
      setSent(true);
    } catch (e) {
      console.error(e);
      setError(/needs/.test(e?.message || "") ? `This still ${e.message.replace(/^needs/, "needs")}.` : "Couldn't send it. Try again.");
    }
    setSending(false);
  };

  if (isLoadingAuth || !user || loading) {
    return <div className="min-h-screen bg-[#05060d] flex items-center justify-center"><div className="w-6 h-6 border-2 border-[#60A5FA]/30 border-t-[#60A5FA] rounded-full animate-spin" /></div>;
  }

  // Offer dates with offer templates saved: pick one, or start fresh (job 432; named, job 434).
  if (choosing && tplStart) {
    return (
      <TemplateChooser seed="offer" icon={CalendarDays} color={BLUE} title="Make an offer"
        line="Start from one of your offer templates and just add the dates and who it goes to, or start fresh."
        items={tplStart.items.map((x) => ({ ...x, line: offerTemplateLine(x) }))}
        onPick={choose} onFresh={() => choose("")} onBack={goBack} />
    );
  }

  // ---- After it's sent: the act's answer, and what the venue does next ----
  const answerDates = Array.isArray(row?.offers) ? row.offers : [];
  const confirm = async (date) => {
    setBusy(true);
    setError("");
    try {
      const { data: out, error: e } = await supabase.rpc("confirm_booking_package", { p_id: pkgId, p_date: date });
      if (e) throw e;
      setBooked({ show_id: out?.show_id, date });
    } catch (e) { console.error(e); setError("Couldn't book it. Try again."); }
    setBusy(false);
  };
  const sendCounter = async (dates, message) => {
    setBusy(true);
    setError("");
    try {
      await counterPackage(pkgId, dates, message);
      setRow((r) => ({ ...r, status: "countered", offers: dates, offers_from: "venue" }));
      setCountering(false);
    } catch (e) { console.error(e); setError("Couldn't send those. Try again."); }
    setBusy(false);
  };

  if (booked || row?.status === "booked") {
    const sid = booked?.show_id || row?.show_id;
    return <BookedBurst seed={pkgId || "offer"} actName={actName || row?.act_name} venueName={venueName} date={booked?.date || row?.picked_date} openHref={sid ? `/show/${sid}` : ""} />;
  }
  if (row?.status === "offered" && countering) {
    return (
      <div className="min-h-[100dvh] bg-[#0d0d0d] text-white flex justify-center px-4 py-6 lg:px-10 lg:py-10">
        <div className="w-full max-w-[460px] lg:max-w-[1080px]">
          <OfferDates wants={{ dates: wants.dates }} actName={actLabel} submitting={busy} error={error}
            onSubmit={sendCounter} onBack={() => setCountering(false)} backLabel={`Back to ${actLabel}'s dates`} />
        </div>
      </div>
    );
  }
  if (row?.status === "offered") {
    const ans = row.reply_act || actLabel;
    return (
      <ConfirmDates pkg={row} venueName={venueName} busy={busy} error={error} onConfirm={confirm} offers={answerDates}
        tag={`${ans.toUpperCase()} REPLIED`} title={`${answerDates.length} date${answerDates.length === 1 ? "" : "s"} work for them`}
        message={row.venue_message || ""} onCounter={() => setCountering(true)} counterLabel="Send other dates instead"
        extra={counterHas(row.reply_data?.counter) ? (
          <div className="rounded-[12px] border px-3.5 py-3 text-[14px]" style={{ borderColor: `${BLUE}66`, background: `${BLUE}12` }}>
            <span className="block text-[11px] tracking-[0.12em] mb-1" style={{ fontFamily: "'JetBrains Mono', monospace", color: "#93C5FD" }}>THEIR ASK ON THE DEAL</span>
            {counterLine(row.reply_data.counter)}
            <span className="block text-[12.5px] text-white/55 mt-1">Confirming a date doesn't accept it. Change the deal on the event if you agree.</span>
          </div>
        ) : null}
        note="Confirming books it: the event is made on your calendar, and they're linked to it with the package they sent." />
    );
  }
  if (row?.status === "countered") {
    return (
      <IntakeSent seed={pkgId || "offer"} title={`Waiting on ${actLabel}`} line={`You sent ${answerDates.map((o) => fmtDate(o.date)).join(", ")}. When they confirm one, the event is made on your calendar.`}>
        <div className="mt-6 flex flex-col gap-2.5">
          <button type="button" onClick={() => setCountering(true)} className={`${btn} border border-[#333] text-white`}>Change the dates</button>
          <a href="/bookings" className="block mt-1 text-center text-[14px] text-white/60 underline">Back to Bookings</a>
        </div>
      </IntakeSent>
    );
  }
  if (row?.status === "declined") {
    return (
      <IntakeSent seed={pkgId || "offer"} title={`${actLabel} passed this time`} line={row.venue_message ? `"${row.venue_message}"` : "They can't take this one."}>
        <a href="/offer" className={`mt-6 ${btn}`} style={{ background: BLUE, color: "#0d0d0d" }}>Make another offer</a>
      </IntakeSent>
    );
  }

  const link = code ? packageUrl(code) : "";
  const wl = (wants.dates || []).map((d) => fmtDate(d.date)).join(", ");
  const shareText = `${venueName} would love to have ${actLabel}${wl ? ` (${wl})` : ""}. Here's our offer: ${link}`;
  if ((sent && sentOff) || (row && row.status === "sent")) {
    const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} };
    const smsHref = `sms:${to.phone ? to.phone.replace(/[^\d+]/g, "") : ""}?&body=${encodeURIComponent(shareText)}`;
    const mailHref = `mailto:${to.email || ""}?subject=${encodeURIComponent(`${venueName} · booking offer`)}&body=${encodeURIComponent(shareText)}`;
    return (
      <IntakeSent seed={pkgId || "offer"} title={`Sent to ${to.name || actLabel}`} line={`They'll see your venue, your dates and the deal. Send them the link so it lands right away.`}>
        <div className="mt-6 flex flex-col gap-2.5">
          {to.phone && <a href={smsHref} className={btn} style={{ background: BLUE, color: "#0d0d0d" }}><MessageSquare className="w-4 h-4" />Text it to {to.name || actLabel}</a>}
          {to.email && <a href={mailHref} className={btn} style={to.phone ? { border: "1px solid #333", color: "#fff" } : { background: BLUE, color: "#0d0d0d" }}><Mail className="w-4 h-4" />Email it to {to.name || actLabel}</a>}
          <button type="button" onClick={copy} className="min-h-[48px] rounded-[12px] border border-[#333] text-[15px] font-semibold flex items-center justify-center gap-2 text-white/85">
            {copied ? <><Check className="w-4 h-4" />Copied</> : <><Copy className="w-4 h-4" />Copy the link</>}
          </button>
          <a href="/bookings" className="mt-2 text-center text-[14px] text-white/60 underline">Back to Bookings</a>
        </div>
      </IntakeSent>
    );
  }

  // Save as a named offer template (job 429; named, job 434): everything but
  // the dates and who it goes to, so the next offer is just dates and Send to.
  const saveAsTemplate = async (name) => {
    const snap = snapshotOf(data, wants);
    const { item, how } = await saveNamed(user.id, "venue", "offer", { name, data: snap.data, times: snap.times }, venueName);
    setTplTimes(snap.times);
    setFromTpl(item.name);
    setTplStart((st) => st ? { ...st, items: how === "created" ? [...st.items, item] : st.items.map((x) => (x.id === item.id ? item : x)) } : st);
    return how === "created" ? `Saved "${item.name}". It's in the list next time you tap Offer dates.` : `Updated "${item.name}".`;
  };
  const belowSend = (
    <>
      {/* Use a template (job 447): back to the list of offer templates. */}
      {(tplStart?.items || []).length > 0 && !row && (
        <button type="button" onClick={() => setChoosing(true)} className="min-h-[44px] text-[14px] font-semibold" style={{ color: BLUE }}>Use a template</button>
      )}
      <SaveAsTemplate color={BLUE} current={fromTpl} names={(tplStart?.items || []).map((x) => x.name)}
        suggest={(tplStart?.items || []).length ? (actName ? `${actName} offer` : "") : "House offer"}
        note={fromTpl ? `Filled in from "${fromTpl}".` : ""} onSave={saveAsTemplate} />
    </>
  );

  return (
    <IntakeKeyWeb
      fill // the whole desktop width (job 361)
      startOpen
      color={BLUE}
      seed={pkgId || "offer"}
      title={onShow ? "Add to show" : "Make an offer"}
      dateLine={actName || to.name ? `To ${actName || to.name}${wl ? ` · ${wl}` : ""}` : "Pick who it goes to"}
      actName={actName || to.name}
      center={onShow ? {
        name: data.show?.title || profile.name || "Your show", photo: profile.photo_url || "", label: "Show",
        pane: {
          label: "Your show", hint: "When they say yes, they're added to its lineup", required: false, done: true,
          body: () => (
            <div className="flex flex-col gap-2 text-center items-center">
              <div className="text-[22px] font-bold leading-tight">{data.show?.title || profile.name}</div>
              <div className="text-[14px] text-white/70">{[data.show?.date ? fmtDate(data.show.date) : "", data.show?.venue].filter(Boolean).join(" · ")}</div>
              <p className="m-0 mt-2 text-[13.5px] text-white/60">When {actLabel} says yes, they're added to this show's lineup and invited to the event.</p>
            </div>),
        },
        openLabel: "your show",
      } : {
        // The venue in the middle (job 385): its profile and digital card.
        // The venue, from its template (Jay, Dec 4): never the signed-in
        // account's own picture unless it is the venue.
        name: venueName, photo: profile.photo_url || (isVenue ? me?.profile_photo_url : "") || "", label: "Venue",
        pane: {
          label: isVenue ? "Your venue" : "The venue", hint: isVenue ? "From your venue template" : "Which venue this offer is from", required: false, done: offerProfileDone(data),
          body: () => <OfferVenueCard data={data} setData={setDataD} uploadFile={uploadFile} isVenue={isVenue}
            venues={venues.map((r) => ({ id: r.id, name: String(r.name || "").trim() || "Venue" }))} venueId={profile.venue_id || ""}
            onPickVenue={(id) => { const r = venues.find((x) => x.id === id); if (r) setDataD({ ...data, profile: { ...offerProfile(data), ...profileFromVenue(r) } }); }}
            card={{ token: me?.card_share_token || "", name: me?.display_name || "", photo: me?.profile_photo_url || "", line: "Open your digital card" }} />,
        },
        openLabel: "your venue",
      }}
      onBack={goBack}
      circles={onShow ? showCircles : circles}
      corner={{ label: "Send to", icon: Send, required: true, done: toDone, body: () => <SendToAct to={to} setTo={setToD} formatPhone={formatPhone} actName={actName} setActName={(v) => { dirty.current = true; setActName(v); }} /> }}
      onSend={onSend}
      canSend={canSend}
      sending={sending}
      sendLabel="Send offer"
      belowSend={onShow ? null : belowSend}
      error={error}
      sent={sent}
      onSentOff={() => setSentOff(true)}
    />
  );
}
