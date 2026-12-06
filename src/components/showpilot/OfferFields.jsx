import React, { useRef, useState } from "react";
import { CalendarDays, DollarSign, Speaker, Utensils, Truck, ClipboardCheck, MessageSquare, Paperclip, FileText, Upload, X, ImagePlus, Globe, MapPin, AtSign } from "lucide-react";
import TimeSelect from "@/components/showpilot/TimeSelect";
import { DEAL_ASKS, AGES, money, DigitalCardRow } from "@/components/showpilot/BookingFields";
import { cropImage } from "@/lib/cropImage";
import { OFFER_BLUE } from "@/lib/bookingPackage";
import { localISO } from "@/lib/needsMe";

// A venue's offer (job 348): its circles, to fill in (VenueOffer) and to read
// (what the act opens). Each circle has an icon for what it is.
// data = { profile, deal, room, hosp, logi, files }, wants = { dates: [{ date, set_time, load_in, billing }] }.
// Since job 385 the venue is the centre (data.profile) and there is no Note
// or We need circle; older offers that have needs / note still show them.
const BLUE = OFFER_BLUE;
const MONO = { fontFamily: "'JetBrains Mono', monospace" };
const inputCls = "w-full min-h-[44px] px-3 rounded-lg bg-[#0b0b0b] border border-[#2a2a2a] text-white text-base placeholder:text-white/30 outline-none focus:border-white/40";
const label = "block text-[11px] tracking-[0.12em] text-white/55 mb-1.5";
const has = (v) => v !== undefined && v !== null && String(v).trim() !== "";
const chipStyle = (on) => (on
  ? { borderColor: BLUE, background: `${BLUE}22`, color: "#BFDBFE" }
  : { borderColor: "#333", color: "rgba(255,255,255,0.7)" });
const fmtDay = (k) => new Date(`${k}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

export const NEEDS = [
  ["plot", "Stage plot"], ["rider", "Tech rider and input list"], ["bio", "Bio and press photo"],
  ["promo", "Promo assets and links"], ["w9", "W-9 / payment details"], ["guests", "Guest list names"],
];
const BILLINGS = ["Opener", "Support", "Headliner"];

function Field({ k, text, placeholder, value, set, area = false }) {
  return (
    <label>
      <span className={label}>{text}</span>
      {area
        ? <textarea rows={3} value={value || ""} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} className={`${inputCls} py-2.5 resize-none`} />
        : <input value={value || ""} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} className={inputCls} />}
    </label>
  );
}
const section = (data, key) => (data && typeof data[key] === "object" && data[key] ? data[key] : {});
const setIn = (data, setData, key) => (k, v) => setData({ ...data, [key]: { ...section(data, key), [k]: v } });

// ---------- The venue, in the centre (job 385) ----------
// data.profile = { photo_url, name, where, website, instagram, about }.
export const offerProfile = (data) => section(data, "profile");
export const offerProfileDone = (d = {}) => { const p = section(d, "profile"); return has(p.name) && (has(p.where) || has(p.about) || has(p.photo_url)); };
const webHref = (v) => { const s = String(v || "").trim(); return !s ? "" : /^https?:\/\//i.test(s) ? s : `https://${s}`; };
const igHref = (v) => { const s = String(v || "").trim().replace(/^@/, ""); return !s ? "" : /^https?:\/\//i.test(s) ? s : `https://instagram.com/${s}`; };

export function OfferProfileBody({ data, setData, uploadFile, card, withCapacity = false }) {
  const p = offerProfile(data);
  const set = setIn(data, setData, "profile");
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const onPhoto = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    const f = await cropImage(picked, { aspectW: 1, aspectH: 1, shape: "circle", fit: "cover", outWidth: 900 });
    if (!f) return;
    setBusy(true);
    try { set("photo_url", await uploadFile(f)); } catch (err) { console.error(err); }
    setBusy(false);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="w-[84px] h-[84px] rounded-full overflow-hidden shrink-0 border-2 bg-[#101010] flex items-center justify-center" style={{ borderColor: BLUE }}>
          {p.photo_url ? <img src={p.photo_url} alt="" className="w-full h-full object-cover" /> : <ImagePlus className="w-6 h-6 text-white/40" />}
        </span>
        <div className="flex flex-col gap-1.5">
          <span className={label + " mb-0"}>THE VENUE'S PICTURE</span>
          <input ref={ref} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="min-h-[40px] px-3 rounded-[10px] border border-[#3a3a3a] text-[13.5px] font-semibold disabled:opacity-60">{busy ? "Uploading…" : p.photo_url ? "Change" : "Add a picture"}</button>
            {p.photo_url && <button type="button" onClick={() => set("photo_url", "")} className="min-h-[40px] px-3 text-[13.5px] text-white/55">Remove</button>}
          </div>
        </div>
      </div>
      <Field k="name" text="VENUE NAME" placeholder="The Echo" value={p.name} set={set} />
      <Field k="where" text="ADDRESS OR CITY" placeholder="1822 Sunset Blvd, Los Angeles" value={p.where} set={set} />
      {withCapacity && <Field k="capacity" text="CAPACITY" placeholder="300" value={p.capacity} set={set} />}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field k="website" text="WEBSITE" placeholder="theecho.com" value={p.website} set={set} />
        <Field k="instagram" text="INSTAGRAM" placeholder="@theecho" value={p.instagram} set={set} />
      </div>
      <Field k="about" text="ABOUT THE ROOM" placeholder="What kind of shows you book, the crowd, what makes the room good to play." value={p.about} set={set} area />
      <DigitalCardRow {...card} color={BLUE} heading="YOUR DIGITAL CARD (GOES WITH THE OFFER)" />
    </div>
  );
}

// "BAR / CLUB · 300 CAP": the venue's type and capacity (job 545: capacity
// moved here from the Room circle).
export const venueLine = (p = {}) => [p.venue_type, has(p.capacity) ? `${String(p.capacity).replace(/\D/g, "") || p.capacity} CAP` : ""].filter(Boolean).join(" · ").toUpperCase();

// The venue in the centre, filled from the venue's own template (Jay, Dec 4):
// one short card, a row to pick the venue when the account runs several,
// and "Change for this offer only" for the fields. An account that isn't a
// venue fills the fields in (no template to pull from).
export function OfferVenueCard({ data, setData, uploadFile, card, venues = [], venueId = "", onPickVenue, isVenue = true }) {
  const p = offerProfile(data);
  const [editing, setEditing] = useState(false);
  if (!isVenue) {
    return (
      <div className="flex flex-col gap-3">
        <span className="text-[13.5px] text-white/65 leading-snug">Which venue is this offer from? It goes in the middle of the offer the act opens.</span>
        <OfferProfileBody data={data} setData={setData} uploadFile={uploadFile} card={card} withCapacity />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {venues.length > 1 && (
        <div className="flex flex-col gap-2">
          <span className={label + " mb-0"}>WHICH VENUE</span>
          <div className="flex flex-wrap gap-2">
            {venues.map((v) => (
              <button key={v.id} type="button" aria-pressed={v.id === venueId} onClick={() => { setEditing(false); onPickVenue?.(v.id); }}
                className="min-h-[44px] px-4 rounded-full border text-[14px] font-semibold" style={chipStyle(v.id === venueId)}>{v.name}</button>
            ))}
          </div>
        </div>
      )}
      <div className="rounded-[18px] border border-[#1f2b3d] bg-[#0f1520] p-4 flex flex-col gap-3.5">
        <div className="flex items-center gap-3.5">
          <span className="w-[72px] h-[72px] rounded-full overflow-hidden shrink-0 border-[2.5px] bg-[#0b1220] flex items-center justify-center" style={{ borderColor: BLUE }}>
            {p.photo_url ? <img src={p.photo_url} alt="" className="w-full h-full object-cover" /> : <ImagePlus className="w-6 h-6 text-white/40" />}
          </span>
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[20px] font-bold leading-tight break-words">{p.name || "Your venue"}</span>
            {has(p.where) && <span className="text-[13.5px] text-white/70">{p.where}</span>}
            {venueLine(p) && <span className="text-[11px] tracking-[0.12em] text-[#93C5FD]" style={MONO}>{venueLine(p)}</span>}
          </div>
        </div>
        {(has(p.website) || has(p.instagram)) && (
          <div className="flex flex-wrap gap-2">
            {has(p.website) && <a href={webHref(p.website)} target="_blank" rel="noreferrer" className="min-h-[38px] px-3 rounded-[10px] border border-[#2a3a52] inline-flex items-center gap-1.5 text-[13px]" style={{ color: BLUE }}><Globe className="w-3.5 h-3.5" />{String(p.website).replace(/^https?:\/\//i, "").replace(/\/$/, "")}</a>}
            {has(p.instagram) && <a href={igHref(p.instagram)} target="_blank" rel="noreferrer" className="min-h-[38px] px-3 rounded-[10px] border border-[#2a3a52] inline-flex items-center gap-1.5 text-[13px]" style={{ color: BLUE }}><AtSign className="w-3.5 h-3.5" />{String(p.instagram).replace(/^@/, "")}</a>}
          </div>
        )}
        {has(p.about) && <p className="m-0 text-[13.5px] leading-relaxed text-white/75 whitespace-pre-wrap">{p.about}</p>}
      </div>
      {editing ? (
        <OfferProfileBody data={data} setData={setData} uploadFile={uploadFile} card={card} withCapacity />
      ) : (
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => setEditing(true)} className="min-h-[48px] rounded-[12px] border border-[#2a2a2a] text-[14.5px] font-semibold">Change for this offer only</button>
          <span className="text-center text-[12.5px] text-white/55">Edit the venue itself in My Templates. Your digital card goes with the offer.</span>
        </div>
      )}
    </div>
  );
}

// The centre as the act opens it: the venue, and who sent it.
export function OfferProfileRead({ pkg }) {
  const p = offerProfile(pkg?.data);
  const s = pkg?.sender || {};
  const name = p.name || s.name || "The venue";
  const photo = p.photo_url || s.photo || "";
  const link = (href, Icon, text) => (href ? (
    <a href={href} target="_blank" rel="noreferrer" className="min-h-[44px] px-3 rounded-[10px] border border-[#2a2a2a] bg-[#101010] flex items-center gap-2 text-[14.5px] font-semibold" style={{ color: BLUE }}>
      <Icon className="w-4 h-4 shrink-0" /><span className="truncate">{text}</span>
    </a>
  ) : null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 text-center">
        {photo && <img src={photo} alt="" className="w-[120px] h-[120px] rounded-full object-cover border-2" style={{ borderColor: BLUE }} />}
        <div className="text-[22px] font-bold leading-tight">{name}</div>
        {has(p.where) && <div className="text-[14px] text-white/65 flex items-center gap-1.5"><MapPin className="w-4 h-4 shrink-0" />{p.where}</div>}
        {venueLine(p) && <div className="text-[11.5px] tracking-[0.12em] text-[#93C5FD]" style={MONO}>{venueLine(p)}</div>}
      </div>
      {has(p.about) && <p className="m-0 text-[15px] leading-relaxed whitespace-pre-wrap text-white/85">{p.about}</p>}
      {(has(p.website) || has(p.instagram)) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {link(webHref(p.website), Globe, String(p.website || "").replace(/^https?:\/\//i, "").replace(/\/$/, ""))}
          {link(igHref(p.instagram), AtSign, has(p.instagram) && !/^https?:/i.test(p.instagram) ? `@${String(p.instagram).replace(/^@/, "")}` : "Instagram")}
        </div>
      )}
      <DigitalCardRow token={s.card} name={s.name} photo={s.photo} color={BLUE} line="Open their digital card" heading="SENT BY" />
    </div>
  );
}

// ---------- Dates ----------
// defaults (job 429): the offer template's usual times, for the first date.
export function OfferDatesBody({ wants, setWants, defaults = null }) {
  const dates = Array.isArray(wants.dates) ? wants.dates : [];
  const [pick, setPick] = useState("");
  const today = localISO(); // the phone's date, not UTC (job 569)
  const setDates = (list) => setWants({ ...wants, dates: list });
  const add = () => {
    if (!pick || pick < today || dates.some((d) => d.date === pick) || dates.length >= 10) return;
    const last = dates[dates.length - 1] || defaults || {};
    setDates([...dates, { date: pick, set_time: last.set_time || "", load_in: last.load_in || "", billing: last.billing || "Headliner" }].sort((a, b) => a.date.localeCompare(b.date)));
    setPick("");
  };
  const patch = (date, p) => setDates(dates.map((d) => (d.date === date ? { ...d, ...p } : d)));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className={label}>ADD A DATE</span>
        <div className="flex gap-2">
          <input type="date" aria-label="Date" min={today} value={pick} onChange={(e) => setPick(e.target.value)} className={`${inputCls} flex-1`} />
          <button type="button" onClick={add} disabled={!pick || pick < today || dates.length >= 10} className="shrink-0 min-h-[44px] px-4 rounded-lg text-[14px] font-bold disabled:opacity-40" style={{ background: BLUE, color: "#0d0d0d" }}>Add</button>
        </div>
        <span className="text-[12.5px] text-white/50">Up to 10. Each date has its own times. New dates copy the last date's times.</span>
      </div>
      {dates.map((d) => (
        <div key={d.date} className="rounded-[12px] border border-[#2a2a2a] bg-[#101010] px-3 py-2.5 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-[14.5px] font-bold">{fmtDay(d.date)}</span>
            <button type="button" onClick={() => setDates(dates.filter((x) => x.date !== d.date))} aria-label={`Remove ${fmtDay(d.date)}`} className="w-9 h-9 flex items-center justify-center text-white/55"><X className="w-4 h-4" /></button>
          </div>
          <div className="flex flex-wrap gap-4">
            <div><span className={label}>THEY'D GO ON AT</span><TimeSelect value={d.set_time || ""} onChange={(v) => patch(d.date, { set_time: v })} color={BLUE} label={`Set time ${fmtDay(d.date)}`} /></div>
            <div><span className={label}>LOAD-IN</span><TimeSelect value={d.load_in || ""} onChange={(v) => patch(d.date, { load_in: v })} color={BLUE} label={`Load-in ${fmtDay(d.date)}`} /></div>
          </div>
          <div className="flex gap-2 flex-wrap" role="group" aria-label={`Billing ${fmtDay(d.date)}`}>
            {BILLINGS.map((b) => (
              <button key={b} type="button" aria-pressed={d.billing === b} onClick={() => patch(d.date, { billing: b })} className="min-h-[40px] px-3.5 rounded-full text-[13.5px] font-bold border" style={chipStyle(d.billing === b)}>{b}</button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export const offerDatesDone = (wants = {}) => Array.isArray(wants.dates) && wants.dates.length > 0;

// ---------- The deal ----------
export function OfferDealBody({ data, setData }) {
  const deal = section(data, "deal");
  const set = setIn(data, setData, "deal");
  return (
    <div className="flex flex-col gap-4">
      <div><span className={label}>WHAT YOU'RE OFFERING</span>
        <div className="flex flex-wrap gap-2">{DEAL_ASKS.map(([k, t]) => <button key={k} type="button" aria-pressed={deal.ask === k} onClick={() => set("ask", k)} className="min-h-[44px] px-3.5 rounded-full text-[14px] font-bold border" style={chipStyle(deal.ask === k)}>{t}</button>)}</div>
      </div>
      {["flat", "vs"].includes(deal.ask) && <Field k="guarantee" text="GUARANTEE" placeholder="$500" value={deal.guarantee} set={set} />}
      {["door", "vs"].includes(deal.ask) && <Field k="door_percent" text="DOOR PERCENT" placeholder="70" value={deal.door_percent} set={set} />}
      <Field k="ticket_price" text="TICKET PRICE" placeholder="$15 advance / $20 door" value={deal.ticket_price} set={set} />
      <div><span className={label}>AGES</span>
        <div className="flex flex-wrap gap-2">{AGES.map(([k, t]) => <button key={k} type="button" aria-pressed={deal.age === k} onClick={() => set("age", k)} className="min-h-[44px] px-3.5 rounded-full text-[14px] font-bold border" style={chipStyle(deal.age === k)}>{t}</button>)}</div>
      </div>
      <Field k="merch_split" text="MERCH CUT" placeholder="No cut" value={deal.merch_split} set={set} />
      <Field k="promo" text="PROMO WE'LL DO" placeholder="Socials, flyer, listings, email list" value={deal.promo} set={set} />
    </div>
  );
}
export const offerDealDone = (d = {}) => { const x = section(d, "deal"); return has(x.ask) || has(x.guarantee) || has(x.door_percent) || has(x.ticket_price); };

// ---------- Room and production ----------
export function OfferRoomBody({ data, setData }) {
  const r = section(data, "room");
  const set = setIn(data, setData, "room");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3"><div className="flex-1"><Field k="capacity" text="CAPACITY" placeholder="300" value={r.capacity} set={set} /></div><div className="flex-1"><Field k="stage" text="STAGE SIZE" placeholder="24 x 16 ft" value={r.stage} set={set} /></div></div>
      <Field k="engineer" text="HOUSE SOUND" placeholder="House engineer included" value={r.engineer} set={set} />
      <Field k="lights" text="HOUSE LIGHTING" placeholder="House operator included" value={r.lights} set={set} />
      <Field k="pa" text="PA AND MONITORS" placeholder="Describe the house PA, monitors and console" value={r.pa} set={set} area />
      <Field k="backline" text="BACKLINE WE PROVIDE" placeholder="Drums, bass amp, two guitar amps" value={r.backline} set={set} />
    </div>
  );
}
export const offerRoomDone = (d = {}) => Object.values(section(d, "room")).some(has);

// ---------- Hospitality and lodging ----------
// Taps instead of typing (Jay, Dec 4). The values stay words, so the act's
// read view and older offers work as before: meals "Dinner" / "None" /
// "Buyout $40"; drinks "2 drink tickets each"; guests "2 comps per member";
// green room "Yes" / "No"; lodging "None" / "Provided" / "At a rate"; note.
const firstNum = (v) => { const m = String(v || "").match(/\d+/); return m ? Number(m[0]) : null; };
function Choice({ options, value, onPick }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = String(value || "").toLowerCase().startsWith(o.toLowerCase());
        return <button key={o} type="button" aria-pressed={on} onClick={() => onPick(on ? "" : o)} className="min-h-[46px] rounded-[12px] border text-[14px] font-semibold" style={chipStyle(on)}>{o}</button>;
      })}
    </div>
  );
}
function YesNo({ text, value, onPick }) {
  const v = String(value || "").trim().toLowerCase();
  return (
    <div className="flex items-center justify-between gap-3 min-h-[52px] border-b border-[#1f1f1f]">
      <span className="text-[15px] font-semibold">{text}</span>
      <div className="flex gap-1.5">
        {["Yes", "No"].map((o) => {
          const on = v === o.toLowerCase() || (o === "Yes" && v && v !== "no" && v !== "none");
          return <button key={o} type="button" aria-pressed={on} onClick={() => onPick(on ? "" : o)} className="min-h-[44px] px-4 rounded-full border text-[14px] font-semibold" style={chipStyle(on)}>{o}</button>;
        })}
      </div>
    </div>
  );
}
function Stepper({ text, value, unit, onSet }) {
  const n = firstNum(value) ?? 0;
  const put = (x) => onSet(x <= 0 ? "" : `${x} ${unit}`);
  return (
    <div className="flex items-center justify-between gap-3 min-h-[52px] border-b border-[#1f1f1f]">
      <span className="text-[15px] font-semibold">{text}</span>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={`Fewer: ${text}`} onClick={() => put(n - 1)} className="w-11 h-11 rounded-full border border-[#333] text-[20px]">−</button>
        <span className="w-9 text-center text-[18px] font-bold tabular-nums">{n}</span>
        <button type="button" aria-label={`More: ${text}`} onClick={() => put(n + 1)} className="w-11 h-11 rounded-full border border-[#333] text-[20px]">+</button>
      </div>
    </div>
  );
}
export function OfferHospBody({ data, setData }) {
  const h = section(data, "hosp");
  const set = setIn(data, setData, "hosp");
  const buyout = /^buyout/i.test(h.meals || "");
  const known = !h.meals || /^(none|dinner|buyout)/i.test(h.meals);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className={label + " mb-0"}>MEALS</span>
        <Choice options={["None", "Dinner", "Buyout"]} value={h.meals} onPick={(v) => set("meals", v)} />
        {buyout && <input value={(h.meals || "").replace(/^buyout\s*/i, "")} onChange={(e) => set("meals", `Buyout ${e.target.value}`.trim())} placeholder="$ per person" inputMode="decimal" className={inputCls} />}
        {!known && <span className="text-[12.5px] text-white/55">From your template: “{h.meals}”</span>}
      </div>
      <div className="flex flex-col">
        <Stepper text="Drink tickets each" value={h.drinks} unit="drink tickets each" onSet={(v) => set("drinks", v)} />
        <Stepper text="Guest list, per member" value={h.guests} unit="comps per member" onSet={(v) => set("guests", v)} />
        <YesNo text="Green room" value={h.green_room} onPick={(v) => set("green_room", v)} />
      </div>
      <div className="flex flex-col gap-2">
        <span className={label + " mb-0"}>LODGING</span>
        <Choice options={["None", "Provided", "At a rate"]} value={h.lodging} onPick={(v) => set("lodging", v)} />
      </div>
      <Field k="note" text="ANYTHING ELSE (OPTIONAL)" placeholder="Vegan options on request" value={h.note} set={set} />
    </div>
  );
}
export const offerHospDone = (d = {}) => Object.values(section(d, "hosp")).some(has);

// ---------- Load-in and logistics ----------
// Taps where they fit (Jay, Dec 4): soundcheck and curfew are times, the merch
// table yes / no (the cut is in The deal), the day-of contact "me" by default.
export function OfferLogiBody({ data, setData, me = null }) {
  const l = section(data, "logi");
  const set = setIn(data, setData, "logi");
  const mine = me ? [me.name, me.phone].filter(has).join(" · ") : "";
  const isMe = !!mine && l.contact === mine;
  const [other, setOther] = useState(!isMe && has(l.contact));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5">
        <label className="flex flex-col"><span className={label}>SOUNDCHECK</span><TimeSelect value={l.soundcheck || ""} onChange={(v) => set("soundcheck", v)} color={BLUE} label="Soundcheck" /></label>
        <label className="flex flex-col"><span className={label}>CURFEW</span><TimeSelect value={l.curfew || ""} onChange={(v) => set("curfew", v)} color={BLUE} label="Curfew" /></label>
      </div>
      <span className="-mt-2 text-[12px] text-white/50">Load-in and set times are on each date.</span>
      <Field k="load_in" text="LOAD-IN DOOR AND PARKING" placeholder="Back alley, 3 spots" value={l.load_in} set={set} />
      <YesNo text="Merch table" value={l.merch} onPick={(v) => set("merch", v)} />
      <div className="flex flex-col gap-2">
        <span className={label + " mb-0"}>CONTACT ON THE DAY</span>
        {mine && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={isMe} onClick={() => { setOther(false); set("contact", isMe ? "" : mine); }} className="min-h-[46px] rounded-[12px] border text-[14px] font-semibold" style={chipStyle(isMe)}>Me</button>
            <button type="button" aria-pressed={other} onClick={() => { setOther(true); if (isMe) set("contact", ""); }} className="min-h-[46px] rounded-[12px] border text-[14px] font-semibold" style={chipStyle(other)}>Someone else</button>
          </div>
        )}
        {isMe && <span className="text-[13px] text-white/70">{mine}</span>}
        {(!mine || other) && <input value={l.contact || ""} onChange={(e) => set("contact", e.target.value)} placeholder="Name and phone" className={inputCls} />}
      </div>
    </div>
  );
}
export const offerLogiDone = (d = {}) => Object.values(section(d, "logi")).some(has);

// ---------- What we need from the act ----------
export function OfferNeedsBody({ data, setData }) {
  const needs = Array.isArray(data.needs) ? data.needs : [];
  const toggle = (k) => setData({ ...data, needs: needs.includes(k) ? needs.filter((x) => x !== k) : [...needs, k] });
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[12.5px] text-white/55">The act sees this as a checklist when it answers, and what it still has to add.</span>
      {NEEDS.map(([k, t]) => {
        const on = needs.includes(k);
        return (
          <button key={k} type="button" aria-pressed={on} onClick={() => toggle(k)} className="min-h-[48px] px-3.5 rounded-[12px] border text-left text-[14.5px] font-semibold flex items-center gap-3" style={chipStyle(on)}>
            <span className="w-5 h-5 rounded-[5px] border-2 flex items-center justify-center text-[12px] shrink-0" style={{ borderColor: BLUE, background: on ? BLUE : "transparent", color: "#0d0d0d" }}>{on ? "✓" : ""}</span>{t}
          </button>
        );
      })}
    </div>
  );
}
export const offerNeedsDone = (d = {}) => Array.isArray(d.needs) && d.needs.length > 0;

// ---------- Documents (job 355; job 429) ----------
// data.files = [{ url, name, type, kind }]: documents and agreements the venue
// wants the act / management to know before they answer. `uploadFile(file)`
// returns the public url. Older offers may still have a stage plot or tech spec.
export const FILE_KINDS = [["agreement", "Agreement"], ["rules", "House rules"], ["policy", "Policy"], ["other", "Other"]];
const OLD_KINDS = { plot: "Stage plot", spec: "Tech spec" };
const kindText = (k) => (FILE_KINDS.find(([x]) => x === k) || [])[1] || OLD_KINDS[k] || "Other";
export function OfferFilesBody({ data, setData, uploadFile }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const files = Array.isArray(data.files) ? data.files : [];
  const onFiles = async (e) => {
    const list = Array.from(e.target.files || []);
    e.target.value = "";
    if (!list.length) return;
    setErr("");
    setBusy(true);
    let next = files;
    for (const f of list) {
      if (f.size > 15 * 1024 * 1024) { setErr(`${f.name} is over 15 MB. Try a smaller copy.`); continue; }
      try {
        const url = await uploadFile(f);
        const kind = /agree|contract|deal|offer/i.test(f.name) ? "agreement" : /rule/i.test(f.name) ? "rules" : /polic|insur|coi/i.test(f.name) ? "policy" : "other";
        next = [...next, { url, name: f.name, type: f.type || "", kind }];
        setData({ ...data, files: next });
      } catch (x) { console.error(x); setErr("A file didn't upload. Check your signal and try again."); }
    }
    setBusy(false);
  };
  const setKind = (i, kind) => setData({ ...data, files: files.map((d, j) => (j === i ? { ...d, kind } : d)) });
  return (
    <div className="flex flex-col gap-2.5">
      <span className="text-[12.5px] text-white/55">Agreements, house rules, policies: anything you want the act or their management to read before they say yes. They open them from the offer.</span>
      {files.map((d, i) => (
        <div key={`${d.url}-${i}`} className="flex flex-col gap-1.5 rounded-[12px] border border-[#242424] bg-[#101010] p-2.5">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 shrink-0 text-white/55" />
            <a href={d.url} target="_blank" rel="noreferrer" className="flex-1 min-w-0 truncate text-[14px] font-semibold" style={{ color: BLUE }}>{d.name || "File"}</a>
            <button type="button" onClick={() => setData({ ...data, files: files.filter((_, j) => j !== i) })} aria-label={`Remove ${d.name || "the file"}`} className="w-10 h-10 -my-2 flex items-center justify-center text-white/45"><X className="w-4 h-4" /></button>
          </div>
          <select value={FILE_KINDS.some(([v]) => v === d.kind) ? d.kind : "other"} onChange={(e) => setKind(i, e.target.value)} aria-label={`What ${d.name || "this file"} is`} className={inputCls}>
            {FILE_KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
      ))}
      <input ref={ref} type="file" multiple accept="image/*,application/pdf,.pdf,.doc,.docx" className="hidden" onChange={onFiles} />
      <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="min-h-[44px] rounded-[10px] border border-dashed border-[#444] text-[14px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60" style={{ color: BLUE }}>
        <Upload className="w-4 h-4" />{busy ? "Uploading…" : files.length ? "Add another document" : "Upload a document (PDF, Word or picture)"}
      </button>
      {err && <p className="m-0 text-[12.5px] text-[#F87171]">{err}</p>}
    </div>
  );
}
export const offerFilesDone = (d = {}) => Array.isArray(d.files) && d.files.length > 0;

// The act's counter on the deal (job 355): { guarantee, door_percent }.
export const counterHas = (c) => !!c && (has(c.guarantee) || has(c.door_percent));
export const counterLine = (c) => [has(c?.guarantee) && `${money(c.guarantee)} guarantee`, has(c?.door_percent) && `${String(c.door_percent).replace(/%$/, "")}% of the door`].filter(Boolean).join(" · ");

// ---------- A note ----------
export function OfferNoteBody({ wants, setWants }) {
  return (
    <label>
      <span className={label}>NOTE TO THE ACT</span>
      <textarea rows={5} value={wants.note || ""} onChange={(e) => setWants({ ...wants, note: e.target.value })} placeholder="Anything else you want them to know before they answer." className={`${inputCls} py-2.5 resize-none`} />
    </label>
  );
}
export const offerNoteDone = (w = {}) => has(w.note);

// ---------- Reading an offer ----------
const Row = ({ k, v }) => (has(v) ? (
  <div className="flex justify-between gap-4 py-2 border-t border-[#1f1f1f] first:border-t-0 text-[14.5px]">
    <span className="text-white/55 shrink-0">{k}</span><span className="text-right">{v}</span>
  </div>
) : null);
const askText = (k) => (DEAL_ASKS.find(([x]) => x === k) || [])[1] || "";
const ageText = (k) => (AGES.find(([x]) => x === k) || [])[1] || "";

export function offerDatesList(dates = []) {
  return (
    <div className="flex flex-col gap-2">
      {dates.map((d) => (
        <div key={d.date} className="rounded-[12px] border border-[#262626] bg-[#101010] px-3 py-2.5">
          <div className="text-[15px] font-bold">{fmtDay(d.date)}</div>
          <div className="text-[13px] text-white/65">{[d.billing, d.set_time && `on at ${d.set_time}`, d.load_in && `load-in ${d.load_in}`].filter(Boolean).join(" · ")}</div>
        </div>
      ))}
    </div>
  );
}

// The circles an act reads. `pkg` = { data, wants }.
export function offerReadCircles(pkg) {
  const data = pkg.data || {}, wants = pkg.wants || {};
  const deal = section(data, "deal"), room = section(data, "room"), hosp = section(data, "hosp"), logi = section(data, "logi");
  const dates = Array.isArray(wants.dates) ? wants.dates : [];
  const needs = (Array.isArray(data.needs) ? data.needs : []).map((k) => (NEEDS.find(([x]) => x === k) || [])[1]).filter(Boolean);
  return [
    { key: "dates", label: "Dates", short: "Dates", icon: <CalendarDays />, done: dates.length > 0, body: () => offerDatesList(dates) },
    { key: "deal", label: "The deal", short: "The deal", icon: <DollarSign />, done: offerDealDone(data), body: () => (
      <div className="flex flex-col">
        <Row k="Offer" v={askText(deal.ask)} /><Row k="Guarantee" v={money(deal.guarantee)} />
        <Row k="Door" v={has(deal.door_percent) ? `${String(deal.door_percent).replace(/%$/, "")}%` : ""} />
        <Row k="Tickets" v={deal.ticket_price} /><Row k="Ages" v={ageText(deal.age)} />
        <Row k="Merch cut" v={deal.merch_split} /><Row k="Promo from us" v={deal.promo} />
      </div>) },
    { key: "room", label: "Room and production", short: "Room", icon: <Speaker />, done: offerRoomDone(data), body: () => (
      <div className="flex flex-col">
        <Row k="Capacity" v={room.capacity} /><Row k="Stage" v={room.stage} /><Row k="Sound" v={room.engineer} />
        <Row k="Lights" v={room.lights} /><Row k="PA" v={room.pa} /><Row k="Backline" v={room.backline} />
      </div>) },
    { key: "hosp", label: "Hospitality and lodging", short: "Hospitality", icon: <Utensils />, done: offerHospDone(data), body: () => (
      <div className="flex flex-col">
        <Row k="Meals" v={hosp.meals} /><Row k="Drinks" v={hosp.drinks} /><Row k="Green room" v={hosp.green_room} />
        <Row k="Guest list" v={hosp.guests} /><Row k="Lodging" v={hosp.lodging} /><Row k="Also" v={hosp.note} />
      </div>) },
    { key: "logi", label: "Load-in and logistics", short: "Logistics", icon: <Truck />, done: offerLogiDone(data), body: () => (
      <div className="flex flex-col">
        <Row k="Load-in" v={logi.load_in} /><Row k="Soundcheck" v={logi.soundcheck} /><Row k="Curfew" v={logi.curfew} />
        <Row k="Merch" v={logi.merch} /><Row k="Day-of contact" v={logi.contact} />
      </div>) },
    { key: "needs", label: "What we need from you", short: "We need", icon: <ClipboardCheck />, done: needs.length > 0, body: () => (
      <div className="flex flex-col gap-2">
        {needs.map((t) => <div key={t} className="min-h-[44px] px-3.5 rounded-[12px] border border-[#262626] bg-[#101010] flex items-center gap-3 text-[14.5px]"><span style={{ color: BLUE }}>✓</span>{t}</div>)}
        <span className="text-[12.5px] text-white/50" style={MONO}>You attach these when you answer.</span>
      </div>) },
    { key: "files", label: "Documents", short: "Documents", icon: <Paperclip />, done: offerFilesDone(data), body: () => (
      <div className="flex flex-col gap-2">
        {(data.files || []).map((f, i) => (
          <a key={`${f.url}-${i}`} href={f.url} target="_blank" rel="noreferrer" className="min-h-[48px] px-3.5 rounded-[12px] border border-[#262626] bg-[#101010] flex items-center gap-3 text-[14.5px]">
            <FileText className="w-4 h-4 shrink-0 text-white/55" /><span className="flex-1 min-w-0 truncate font-semibold" style={{ color: BLUE }}>{f.name || "File"}</span><span className="text-[12px] text-white/50 shrink-0">{kindText(f.kind)}</span>
          </a>
        ))}
      </div>) },
    { key: "note", label: "Note from the venue", short: "Note", icon: <MessageSquare />, done: has(wants.note), body: () => <p className="m-0 text-[15px] leading-relaxed whitespace-pre-wrap">{wants.note}</p> },
  ].filter((c) => c.done);
}
