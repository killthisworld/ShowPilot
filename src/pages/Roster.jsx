import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin, Music, CalendarDays, Pencil, ChevronRight, ChevronDown } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { usePreferences } from "@/hooks/usePreferences";
import { accountTypeOf, getAccountTypeStyle } from "@/lib/accountTypeStyle";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { eventTitle } from "@/lib/eventTitle";
import { useVenues, pickVenue, venueTypeLabel, extraVenuePrice, EXTRA_ACT_PRICE } from "@/lib/venues";
import { useActs, pickAct, forgetActs } from "@/lib/acts";
import BandBottomTabs from "@/components/showpilot/BandBottomTabs";

// Roster (job 510): everything a venue owner or a manager runs, one card
// each - venues for a venue account, acts for a manager / artist. Each card:
// its picture, type, the next show, how many are coming up, open tasks, and
// what it adds a month. Open one for its upcoming events, its calendar (the
// switcher moves to it) and its template.
const SANS = { fontFamily: "Inter, system-ui, sans-serif" };
const norm = (s) => String(s || "").trim().toLowerCase();
const today = () => new Date().toISOString().slice(0, 10);
const day = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");

// Your events (owned and linked) with their lineup names, and open tasks per event.
async function loadEvents() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { gigs: [], tasks: {} };
  const [owned, links, needs] = await Promise.all([
    supabase.from("shows").select("id, share_token, date, venue, event_name, band_name, archived").eq("owner_id", user.id).eq("archived", false),
    supabase.from("linked_gigs").select("share_token").eq("user_id", user.id).eq("archived", false),
    supabase.rpc("get_needs_me"),
  ]);
  const own = (owned.data || []).map((s) => ({ ...s, is_owned: true }));
  const ownIds = own.map((s) => s.id);
  const bands = ownIds.length ? await supabase.from("show_bands").select("show_id, band_name").in("show_id", ownIds) : { data: [] };
  const names = {};
  (bands.data || []).forEach((b) => { (names[b.show_id] = names[b.show_id] || []).push(b.band_name); });
  own.forEach((s) => { s.acts = names[s.id] || []; });
  const linked = (await Promise.all((links.data || []).map(async (l) => {
    const { data } = await supabase.rpc("get_shared_gig", { p_token: l.share_token });
    return data ? { ...data, share_token: l.share_token, is_owned: false, acts: (data.bands || []).map((b) => b.band_name) } : null;
  }))).filter(Boolean);
  const tasks = {};
  (needs.data?.tasks || []).forEach((t) => { tasks[t.show_id] = (tasks[t.show_id] || 0) + 1; });
  return { gigs: [...own, ...linked], tasks };
}

function Stat({ n, label }) {
  return (
    <span className="flex flex-col">
      <span className="text-[20px] leading-none font-bold text-white" style={{ fontFamily: SCENE_MONO }}>{n}</span>
      <span className="text-[11px] text-white/45 mt-1">{label}</span>
    </span>
  );
}

export default function Roster() {
  const navigate = useNavigate();
  const { preferences } = usePreferences();
  const type = accountTypeOf(preferences);
  const isVenue = type === "venue";
  const style = getAccountTypeStyle(isVenue ? "venue" : "band");
  const color = style.color;
  const v = useVenues();
  const a = useActs();
  const [ev, setEv] = useState(null);
  const [open, setOpen] = useState("");
  const [actRows, setActRows] = useState([]);

  useEffect(() => { loadEvents().then(setEv).catch((e) => { console.error(e); setEv({ gigs: [], tasks: {} }); }); }, []);
  // Acts with their template details (genre, members) for the cards.
  useEffect(() => {
    if (isVenue) return;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("saved_templates").select("id, name, data, created_at").eq("owner_id", user.id).eq("category", "artist").order("created_at", { ascending: true });
      setActRows((data || []).filter((t) => (t.name || "").trim()));
    })();
  }, [isVenue]);

  // One card per thing you run.
  const items = useMemo(() => {
    if (isVenue) {
      return v.venues.map((x, i) => ({
        key: x.id, name: x.name, photo: x.photo_url, kind: "venue",
        line: [venueTypeLabel(x.data) || "Venue type not set", x.data?.capacity ? `cap ${x.data.capacity}` : ""].filter(Boolean).join(" · "),
        price: i === 0 ? "In your plan" : extraVenuePrice(x.data?.capacity) ? `+$${extraVenuePrice(x.data.capacity)}/mo` : "+$10–20/mo",
        match: (g) => norm(g.venue) === norm(x.name),
      }));
    }
    return actRows.map((t, i) => ({
      key: t.id, name: t.name.trim(), photo: t.data?.photo_url || "", kind: "act",
      line: [(t.data?.genre_tags || []).slice(0, 2).join(" / "), t.data?.band_members?.length ? `${t.data.band_members.length} member${t.data.band_members.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") || "Act",
      price: i === 0 ? "In your plan" : `+$${EXTRA_ACT_PRICE}/mo`,
      match: (g) => (g.acts || []).some((n) => norm(n) === norm(t.name)),
    }));
  }, [isVenue, v.venues, actRows]);

  const withEvents = useMemo(() => items.map((it) => {
    const gigs = (ev?.gigs || []).filter(it.match).sort((x, y) => String(x.date || "9").localeCompare(String(y.date || "9")));
    const upcoming = gigs.filter((g) => g.date && g.date >= today());
    const tasks = gigs.reduce((s, g) => s + (ev?.tasks?.[g.id] || 0), 0);
    return { ...it, upcoming, next: upcoming[0] || null, tasks };
  }), [items, ev]);

  const extras = Math.max(0, items.length - 1);
  const extraTotal = isVenue
    ? v.venues.slice(1).reduce((s, x) => s + (extraVenuePrice(x.data?.capacity) || 0), 0)
    : extras * EXTRA_ACT_PRICE;

  const openCalendar = (it) => {
    if (it.kind === "venue") pickVenue(it.key); else { forgetActs(); pickAct(it.name); }
    navigate("/band/calendar");
  };
  const editTemplate = (it) => {
    if (it.kind === "venue") pickVenue(it.key);
    navigate(it.kind === "venue" ? "/my-templates" : `/my-templates?act=${encodeURIComponent(it.key)}`);
  };

  const loading = !ev || (isVenue ? !v.loaded : false);

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white pb-32 lg:pb-10" style={SANS}>
      <div className="max-w-lg mx-auto lg:max-w-6xl px-5 lg:px-8">
        <div className="flex items-center gap-2 pt-[max(14px,env(safe-area-inset-top))]">
          <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="w-11 h-11 -ml-2 flex items-center justify-center"><ArrowLeft className="w-[22px] h-[22px]" /></button>
        </div>
        <h1 className="m-0 text-[40px] leading-none tracking-[0.04em] font-bold" style={{ fontFamily: SCENE_FONT }}>ROSTER</h1>
        <p className="m-0 mt-1 text-[14px] text-white/55">
          {isVenue ? `The venues you run (${items.length}).` : `The acts you manage or book (${items.length}).`} Open one for its shows, its calendar and its template.
        </p>

        {loading ? (
          <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: color + "40", borderTopColor: color }} /></div>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-[16px] border border-[#262626] bg-[#151515] p-5 text-[15px] text-white/60">
            {isVenue ? "No venues yet. Add your venue on Me > Profile." : "No acts yet. Add the acts you manage in My Templates."}
            <button type="button" onClick={() => navigate(isVenue ? "/me" : "/my-templates")} className="mt-3 h-11 px-4 rounded-[10px] font-bold text-[14px] block" style={{ background: color, color: "#0d0d0d" }}>{isVenue ? "Add a venue" : "Add an act"}</button>
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {withEvents.map((it) => {
                const on = open === it.key;
                const Icon = it.kind === "venue" ? MapPin : Music;
                return (
                  <div key={it.key} className={`rounded-[16px] border bg-[#141414] overflow-hidden ${on ? "sm:col-span-2 xl:col-span-3" : ""}`} style={{ borderColor: on ? color + "88" : "#262626" }}>
                    <button type="button" onClick={() => setOpen(on ? "" : it.key)} aria-expanded={on} className="w-full p-4 flex flex-col gap-3 text-left">
                      <span className="flex items-center gap-3 w-full">
                        <span className="w-14 h-14 shrink-0 rounded-full overflow-hidden flex items-center justify-center" style={{ background: color + "1f", color, border: `1.5px solid ${color}55` }}>
                          {it.photo ? <img src={it.photo} alt="" className="w-full h-full object-cover" /> : <Icon className="w-6 h-6" />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[18px] font-bold truncate">{it.name}</span>
                          <span className="block text-[13px] text-white/50 truncate">{it.line}</span>
                        </span>
                        <span className="shrink-0 text-[12px] text-white/50">{it.price}</span>
                        <ChevronDown className={`w-4 h-4 text-white/40 shrink-0 transition-transform ${on ? "rotate-180" : ""}`} />
                      </span>
                      <span className="flex items-center gap-6 w-full">
                        <Stat n={it.upcoming.length} label="coming up" />
                        <Stat n={it.tasks} label="open tasks" />
                        <span className="flex-1 min-w-0 text-right text-[13px] text-white/60 truncate">{it.next ? <>Next: <span className="text-white">{day(it.next.date)}</span></> : "No shows booked"}</span>
                      </span>
                    </button>
                    {on && (
                      <div className="px-4 pb-4 border-t border-[#222] pt-3 flex flex-col gap-3">
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => openCalendar(it)} className="h-11 px-4 rounded-[10px] font-bold text-[14px] flex items-center gap-2" style={{ background: color, color: "#0d0d0d" }}><CalendarDays className="w-4 h-4" />{it.kind === "venue" ? "This venue's calendar" : "This act's calendar"}</button>
                          <button type="button" onClick={() => editTemplate(it)} className="h-11 px-4 rounded-[10px] border text-[14px] font-semibold flex items-center gap-2" style={{ borderColor: color + "66", color }}><Pencil className="w-4 h-4" />{it.kind === "venue" ? "Venue template" : "Act template"}</button>
                          {it.kind === "venue" && <button type="button" onClick={() => navigate("/me")} className="h-11 px-4 rounded-[10px] border border-[#333] text-white/75 text-[14px] font-semibold">Type and capacity</button>}
                        </div>
                        <span className="text-[11px] tracking-[0.12em] text-white/45" style={{ fontFamily: SCENE_MONO }}>COMING UP</span>
                        {it.upcoming.length === 0 ? <p className="m-0 text-[14px] text-white/45">Nothing booked yet.</p> : (
                          <div className="flex flex-col divide-y divide-[#1f1f1f] rounded-[12px] border border-[#222] bg-[#111]">
                            {it.upcoming.slice(0, 12).map((g) => (
                              <button key={g.id || g.share_token} type="button" onClick={() => g.share_token && navigate(`/gig/web?token=${g.share_token}`)} className="flex items-center gap-3 px-3.5 min-h-[52px] text-left hover:bg-white/[0.03]">
                                <span className="w-[92px] shrink-0 text-[13px] text-white/60" style={{ fontFamily: SCENE_MONO }}>{day(g.date)}</span>
                                <span className="flex-1 min-w-0 text-[15px] truncate">{eventTitle(g)}</span>
                                {ev?.tasks?.[g.id] ? <span className="shrink-0 text-[12px] text-[#F97316]">{ev.tasks[g.id]} task{ev.tasks[g.id] === 1 ? "" : "s"}</span> : null}
                                <ChevronRight className="w-4 h-4 text-white/30 shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-6 rounded-[14px] border border-[#262626] bg-[#151515] p-4 text-[14px] text-white/65 flex flex-col gap-1">
              <span><span className="text-white font-semibold">Your plan</span> includes 1 {isVenue ? "venue" : "act"}.{extras ? ` ${extras} extra ${isVenue ? (extras === 1 ? "venue" : "venues") : (extras === 1 ? "act" : "acts")}: +$${extraTotal}/mo.` : ""}</span>
              <span className="text-[12.5px] text-white/45">{isVenue ? "Extra venues: $10 (under 200 cap), $15 (200–499), $20 (500+) a month." : `Extra acts: $${EXTRA_ACT_PRICE} a month each.`} Billing starts when payments go live; until then, extras are free.</span>
            </div>
          </>
        )}
      </div>
      <BandBottomTabs />
    </div>
  );
}
