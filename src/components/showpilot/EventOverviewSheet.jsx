import React, { useEffect, useRef, useState } from "react";
import { eventTitle } from "@/lib/eventTitle";
import { createPortal } from "react-dom";
import { ArrowLeft, MapPin, Phone, Mail, Check, Ticket, Globe, ExternalLink, Pencil, LogOut, Trash2, Users, ClipboardList, ChevronRight, DollarSign, Shirt, ListChecks, Disc3, BarChart3 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { normalizeLink, isTruncatedLink } from "@/lib/links";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { buildRunOfShow } from "@/components/showpilot/RoleWorkspace";
import FanPageButton from "@/components/showpilot/FanPageButton";
import GuestList from "@/components/showpilot/GuestList";
import DaySheet from "@/components/showpilot/DaySheet";
import SettlementSheet from "@/components/showpilot/SettlementSheet";
import KeepsakeSheet from "@/components/showpilot/KeepsakeSheet";
import MerchSheet from "@/components/showpilot/MerchSheet";
import LineupEditor from "@/components/showpilot/LineupEditor";
import PinnedBoard from "@/components/showpilot/PinnedBoard";
import { usePreferences } from "@/hooks/usePreferences";
import { feedRows, canWorkSection } from "@/lib/eventFeed";
import { roleStatus } from "@/lib/inviteGroups";
import { eventTypeColor, eventTypeLabel } from "@/lib/eventTypes";
import { HOLDERS, WEB_ROLES, WEB_LABELS } from "@/lib/eventRoles";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { accountTypeOf } from "@/lib/accountTypeStyle";
import { localISO } from "@/lib/needsMe";

const G = "#8CFF3D";
const AMBER = "#FF6A00";
const ROLE_COLOR = { venue: "#60A5FA", manager: "#F87171", band: "#F87171", engineer: "#8CFF3D", lighting: "#8CFF3D" };
const SECTION_LABEL = { venue: "Venue", manager: "Manager", engineer: "Audio / Lighting" };
// The event web glyph (same as the console strips' Open web button).
const WebIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4L19.6 9.5L16.7 18.5H7.3L4.4 9.5Z" />
    <path d="M12 12L12 4M12 12L19.6 9.5M12 12L16.7 18.5M12 12L7.3 18.5M12 12L4.4 9.5" />
    <circle cx="12" cy="12" r="2.6" fill="currentColor" />
    {[[12, 4], [19.6, 9.5], [16.7, 18.5], [7.3, 18.5], [4.4, 9.5]].map(([x, y]) => <circle key={x + "-" + y} cx={x} cy={y} r="1.7" fill="currentColor" />)}
  </svg>
);
const has = (v) => v != null && String(v).trim() !== "";

// The company phone's event Overview (job 73): what the Calendar opens when
// you tap an event. One read-only page with what you'd want on the go - the
// photo, when and where, the run of show, the lineup, who's on each profile,
// contacts, and what's still open - plus the fan page ticket. No event web
// on a phone (that's the desktop's job); open items get done on Needs me.
// The owner and the Manager / Artist side can edit the lineup from here.
// Leaving the overview for a page (tasks, DJ Tools, the event web) remembers
// which event and how far down it was, so Back lands on the same spot (job 336).
export const OVERVIEW_RETURN_KEY = "sp.overviewReturn";

export default function EventOverviewSheet({ gig: base, gigs, onClose, onRemoved, restoreTop = 0 }) {
  const rootRef = useRef(null);
  const { user } = useAuth();
  const [gig, setGig] = useState(base);
  const [perms, setPerms] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let off = false;
    (async () => {
      const [g, p] = await Promise.all([
        supabase.rpc("get_shared_gig", { p_token: base.share_token }),
        supabase.rpc("get_gig_section_permissions", { p_token: base.share_token }),
      ]);
      if (off) return;
      if (g.error) console.error(g.error);
      if (p.error) console.error(p.error);
      if (g.data) setGig({ ...base, ...g.data, icon_url: base.icon_url || g.data.icon_url });
      setPerms(p.data || null);
      setLoading(false);
    })();
    return () => { off = true; };
  }, [base]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const color = eventTypeColor(gig.event_type) || G;
  const title = eventTitle(gig);
  const [guests, setGuests] = useState(false);
  const [daySheet, setDaySheet] = useState(false);
  // Settlement (job 73, On the road stage 7): only for the venue and the
  // manager / artist side, who can see the money.
  const [settle, setSettle] = useState(false);
  // Merch counts (stage 8): artist / manager accounts.
  const { preferences } = usePreferences();
  const [merch, setMerch] = useState(false);
  const sellsMerch = ["band", "manager"].includes(accountTypeOf(preferences));
  const [moneyOk, setMoneyOk] = useState(false);
  // How it went (job 496): the keepsake page for a finished night, venue side.
  const [keepsake, setKeepsake] = useState(false);
  useEffect(() => {
    if (!user || !base?.id) return undefined;
    let off = false;
    supabase.rpc("get_event_settlement", { p_show: base.id }).then(({ data }) => { if (!off) setMoneyOk(!!data?.can_view); });
    return () => { off = true; };
  }, [user, base?.id]);
  const when = gig.date ? new Date(gig.date + "T00:00:00") : null;
  const vi = gig.venue_info || {};
  const mi = gig.manager_info || {};
  const place = [gig.venue, [gig.city, gig.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const ros = buildRunOfShow(gig);
  const acts = (gig.bands || []).filter((b) => b.band_name);
  // Edit the lineup here (Jay 2026-11-11): the owner and the Manager / Artist
  // side, same as desktop's Performers.
  const [lineup, setLineup] = useState(false);
  const canLineup = !!user && !loading && !!perms && canWorkSection("manager", perms);
  const nav = useNavigate();
  const navigate = (path) => {
    try { sessionStorage.setItem(OVERVIEW_RETURN_KEY, JSON.stringify({ token: gig.share_token, top: rootRef.current?.scrollTop || 0 })); } catch { /* private mode */ }
    nav(path);
  };
  // Back from a page: scroll to where the tapped row was, once the rows are in.
  useEffect(() => {
    if (!loading && restoreTop && rootRef.current) rootRef.current.scrollTop = restoreTop;
  }, [loading, restoreTop]);
  const openTasks = (gig.tasks || []).filter((t) => t.status !== "done").length;
  const rows = loading ? [] : feedRows(gig, perms, user?.id || null);
  const facts = [
    ["Doors", (vi.schedule || []).find((r) => /door/i.test(r.label || ""))?.time],
    ["Capacity", vi.capacity],
    ["Ages", vi.age_policy],
    ["Curfew", vi.hard_curfew],
    ["Load-in", vi.load_in_location],
    ["Parking", vi.parking],
  ].filter(([, v]) => has(v));
  const contacts = [
    has(mi.contact_name) || has(mi.contact_phone) || has(mi.contact_email)
      ? { who: mi.contact_name || "Manager / Artist", role: mi.contact_title || "Manager / Artist", phone: mi.contact_phone, email: mi.contact_email, color: ROLE_COLOR.manager }
      : null,
  ].filter(Boolean);

  const label = (t, right) => (
    <div className="flex items-center text-[11px] tracking-[0.14em] text-white/50 mb-2" style={{ fontFamily: SCENE_MONO }}>
      {t}{right && <span className="ml-auto text-white/35">{right}</span>}
    </div>
  );
  const box = "rounded-xl border border-[#242424] bg-[#121212]";

  return createPortal(
    <div ref={rootRef} className="fixed top-0 left-0 right-0 bottom-[calc(68px+max(12px,env(safe-area-inset-bottom)))] lg:bottom-0 lg:left-[84px] z-[40] bg-[#0d0d0d] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label={`${title} overview`} style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* Photo header */}
      <div className="relative isolate overflow-hidden min-h-[220px] flex flex-col justify-end px-5 pb-4" style={{ paddingTop: "max(16px, env(safe-area-inset-top))" }}>
        {gig.icon_url ? (
          <img src={gig.icon_url} alt="" className="absolute inset-0 -z-10 w-full h-full object-cover" />
        ) : (
          <span className="absolute inset-0 -z-10" style={{ background: `radial-gradient(120% 120% at 70% 0%, ${color}55, #0d0d0d 70%)` }} />
        )}
        <span className="absolute inset-0 -z-10" style={{ background: "linear-gradient(180deg, rgba(13,13,13,0.25) 0%, rgba(13,13,13,0.55) 45%, #0d0d0d 100%)" }} />
        <button type="button" onClick={onClose} aria-label="Back to the calendar" className="absolute left-4 w-11 h-11 rounded-full bg-black/55 text-white flex items-center justify-center" style={{ top: "max(14px, env(safe-area-inset-top))" }}>
          <ArrowLeft className="w-5 h-5" />
        </button>
        {/* The full event web (job 73, Jay 2026-11-12): the Overview stays the
            quick view; every desktop page is one tap away in the web. */}
        {gig.share_token && (
          <button type="button" onClick={() => navigate(`/gig/web?token=${gig.share_token}`)} aria-label="Open the full event web"
            className="absolute right-4 h-11 pl-3 pr-3.5 rounded-full bg-black/55 text-white flex items-center gap-2 text-[14px] font-semibold" style={{ top: "max(14px, env(safe-area-inset-top))" }}>
            <WebIcon size={18} />Web
          </button>
        )}
        {gig.event_type && (
          <span className="self-start text-[10px] tracking-[0.1em] px-2 py-[3px] rounded mb-2" style={{ fontFamily: SCENE_MONO, color, background: "rgba(0,0,0,0.55)", border: `1px solid ${color}66` }}>{eventTypeLabel(gig).toUpperCase()}</span>
        )}
        <h1 className="m-0 text-[32px] leading-[1.05] font-bold text-white tracking-[0.02em]" style={{ fontFamily: SCENE_FONT }}>{title}</h1>
        <p className="m-0 mt-1.5 text-[12px] tracking-[0.08em] text-white/75 uppercase" style={{ fontFamily: SCENE_MONO }}>
          {[when ? when.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "No date yet", gig.event_time].filter(Boolean).join(" · ")}
        </p>
        {place && (
          <p className="m-0 mt-1 flex items-center gap-1.5 text-[14px] text-white/80"><MapPin className="w-4 h-4 shrink-0" style={{ color }} /><span className="truncate">{place}</span></p>
        )}
        {has(vi.address) && <p className="m-0 mt-0.5 pl-[22px] text-[13px] text-white/55 truncate">{vi.address}</p>}
      </div>

      <div className="max-w-lg mx-auto px-5 pb-10 flex flex-col gap-5">
        {/* Fan page ticket, as on the calendar card */}
        <div className="flex items-center gap-3 empty:hidden">
          <FanPageButton show={gig} />
        </div>

        {/* Ticket link and venue website, under the photo (job 73). Tap to
            open; the owner (and the venue side, for the website) can add or
            change them right here. */}
        <EventLinks gig={gig} perms={perms} box={box} color={color} onSaved={(patch) => setGig((g) => ({ ...g, ...patch }))} />

        {/* Pinned sheets (jobs 314 / 317 / 319): the same board as the
            event home on a computer. Tap a page to preview and save it. */}
        <PinnedBoard gig={gig} />

        {/* The day sheet and the guest list, for everyone on the event
            (job 73, On the road). */}
        {user && perms && (
          <div className={`${box} -mt-2 divide-y divide-[#1f1f1f] overflow-hidden`}>
            {[
              // Tasks: the event's task page, where your side also gets
              // Create PDF and Documents (job 73, Jay 2026-11-12).
              ["Tasks & documents", ListChecks, () => navigate(`/gig/tasks?token=${gig.share_token}`), openTasks ? `${openTasks} open` : ""],
              ["Day sheet", ClipboardList, () => setDaySheet(true)], ["Guest list", Users, () => setGuests(true)],
              ...((moneyOk || sellsMerch) && gig.id && ["venue", "band", "manager"].includes(accountTypeOf(preferences)) && gig.date && gig.date < localISO() ? [["How it went", BarChart3, () => setKeepsake(true)]] : []),
              ...(moneyOk ? [["Settlement", DollarSign, () => setSettle(true)]] : []),
              ...(sellsMerch && gig.id ? [["Merch", Shirt, () => setMerch(true)]] : []),
              // DJ Tools on a phone (job 73): set links for this event, as on
              // the desktop Artist web's DJ Tools corner.
              ...(sellsMerch && canLineup && gig.id ? [["DJ Tools", Disc3, () => navigate(`/dj?show=${gig.id}`)]] : []),
            ].map(([name, Icon, open, note]) => (
              <button key={name} type="button" onClick={open} className="w-full min-h-[56px] px-3 flex items-center gap-2.5 text-left active:bg-[#1a1a1a]">
                <Icon className="w-[18px] h-[18px] shrink-0" style={{ color: name === "DJ Tools" ? "#FDE047" : color }} />
                <span className="flex-1 text-[15px] font-semibold text-white">{name}</span>
                {note && <span className="text-[12.5px] text-white/50">{note}</span>}
                <ChevronRight className="w-4 h-4 text-white/40" />
              </button>
            ))}
          </div>
        )}
        {guests && <GuestList gig={gig} accent={color} onClose={() => setGuests(false)} />}
        {daySheet && <DaySheet gig={gig} accent={color} onClose={() => setDaySheet(false)} />}
        {settle && <SettlementSheet gig={gig} accent={color} onClose={() => setSettle(false)} />}
        {keepsake && <KeepsakeSheet gig={gig} gigs={gigs} onClose={() => setKeepsake(false)} onOpenSettlement={() => { setKeepsake(false); setSettle(true); }} />}
        {merch && <MerchSheet gig={gig} accent={color} onClose={() => setMerch(false)} />}
        {lineup && <LineupEditor gig={gig} accent={color} onClose={() => setLineup(false)} onSaved={(patch) => setGig((g) => ({ ...g, ...patch }))} />}

        {loading ? (
          <div className="flex justify-center py-10"><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: color + "40", borderTopColor: color }} /></div>
        ) : (
          <>
            {facts.length > 0 && (
              <section>
                {label("AT A GLANCE")}
                <div className={`${box} grid grid-cols-2`}>
                  {facts.map(([k, v], i) => (
                    <div key={k} className={`px-3 py-2.5 min-w-0 ${i % 2 === 0 ? "border-r border-[#1f1f1f]" : ""} ${i >= 2 ? "border-t border-[#1f1f1f]" : ""}`}>
                      <div className="text-[10px] tracking-[0.12em] text-white/45" style={{ fontFamily: SCENE_MONO }}>{k.toUpperCase()}</div>
                      <div className="text-[15px] text-white mt-0.5 break-words">{v}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              {label("RUN OF SHOW")}
              {ros.length ? (
                <div className={`${box} divide-y divide-[#1f1f1f] overflow-hidden`}>
                  {ros.map((r, i) => (
                    <div key={i} className="grid grid-cols-[84px_10px_minmax(0,1fr)] items-center gap-2.5 px-3 py-2.5">
                      <span className="text-[13px] text-white/75" style={{ fontFamily: SCENE_MONO }}>{r.time || "—"}</span>
                      <span className="w-2 h-2 rounded-full" style={{ background: r.kind === "curfew" ? "#F87171" : r.kind === "set" || r.kind === "travel" ? ROLE_COLOR.manager : ROLE_COLOR.venue }} />
                      <span className="text-[15px] text-white truncate">{r.label || "—"}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={`${box} m-0 px-3 py-3 text-[14px] text-white/45`}>No times yet.</p>
              )}
            </section>

            {(acts.length > 0 || canLineup) && (
              <section>
                <div className="flex items-center mb-2">
                  <span className="text-[11px] tracking-[0.14em] text-white/50" style={{ fontFamily: SCENE_MONO }}>LINEUP</span>
                  {acts.length > 0 && <span className="ml-2 text-[11px] tracking-[0.14em] text-white/35" style={{ fontFamily: SCENE_MONO }}>{acts.length} ACT{acts.length === 1 ? "" : "S"}</span>}
                  {canLineup && (
                    <button type="button" onClick={() => setLineup(true)} className="ml-auto -my-2 h-9 px-3 rounded-lg flex items-center gap-1.5 text-[13px] font-semibold" style={{ color }}>
                      <Pencil className="w-3.5 h-3.5" />{acts.length ? "Edit" : "Add acts"}
                    </button>
                  )}
                </div>
                {acts.length === 0 && <p className={`${box} m-0 px-3 py-3 text-[14px] text-white/45`}>No acts yet.</p>}
                <div className={`${box} divide-y divide-[#1f1f1f] overflow-hidden empty:hidden`}>
                  {acts.map((b, i) => (
                    <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="w-5 text-right text-[16px] font-bold tabular-nums" style={{ color: ROLE_COLOR.band }}>{i + 1}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] text-white truncate">{b.band_name}</span>
                        {b.role && b.role !== "N/A" && <span className="block text-[10.5px] tracking-[0.08em] text-white/45" style={{ fontFamily: SCENE_MONO }}>{b.role.toUpperCase()}</span>}
                      </span>
                      <span className="text-[13px] text-white/70 shrink-0" style={{ fontFamily: SCENE_MONO }}>{(mi.set_times || {})[b.band_name] || ""}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              {label("WHO'S ON IT")}
              <div className={`${box} divide-y divide-[#1f1f1f] overflow-hidden`}>
                {WEB_ROLES.map((role) => {
                  // Owner's own profile counts as on it; Not needed shows as such (job 174).
                  const st = roleStatus(role, perms);
                  const on = st.claimed;
                  const invited = st.invited;
                  return (
                    <div key={role} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: on || invited ? ROLE_COLOR[role] : "#3a3a3a" }} />
                      <span className="flex-1 text-[15px] text-white">{WEB_LABELS[role]}</span>
                      <span className="text-[10.5px] tracking-[0.08em]" style={{ fontFamily: SCENE_MONO, color: on ? G : invited ? "#EAB308" : "rgba(255,255,255,0.4)" }}>{on ? "ON IT" : st.notNeeded ? "NOT NEEDED" : invited ? "INVITED" : "NOBODY YET"}</span>
                    </div>
                  );
                })}
              </div>
            </section>

            {contacts.length > 0 && (
              <section>
                {label("CONTACTS")}
                <div className={`${box} divide-y divide-[#1f1f1f] overflow-hidden`}>
                  {contacts.map((c, i) => (
                    <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="flex-1 min-w-0">
                        <span className="block text-[15px] text-white truncate">{c.who}</span>
                        <span className="block text-[10.5px] tracking-[0.08em]" style={{ fontFamily: SCENE_MONO, color: c.color }}>{String(c.role).toUpperCase()}</span>
                      </span>
                      {has(c.phone) && <a href={`tel:${c.phone}`} aria-label={`Call ${c.who}`} className="w-11 h-11 rounded-[10px] bg-[#1f1f1f] text-white flex items-center justify-center"><Phone className="w-5 h-5" /></a>}
                      {has(c.email) && <a href={`mailto:${c.email}`} aria-label={`Email ${c.who}`} className="w-11 h-11 rounded-[10px] bg-[#1f1f1f] text-white flex items-center justify-center"><Mail className="w-5 h-5" /></a>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              {label("STILL OPEN", rows.length ? `${rows.length} OPEN` : "")}
              {rows.length === 0 ? (
                <p className={`${box} m-0 px-3 py-3 text-[14px] text-white/45 flex items-center gap-2`}><Check className="w-4 h-4" style={{ color: G }} /> Nothing waiting on anyone.</p>
              ) : (
                <>
                  <div className={`${box} divide-y divide-[#1f1f1f] overflow-hidden`}>
                    {rows.map((r) => {
                      const pill = r.kind === "conflict" ? ["CONFLICT", { background: AMBER, color: "#0d0d0d" }]
                        : r.kind === "request" ? ["REQUEST", { background: "#fff", color: "#0d0d0d" }]
                        : r.kind === "task" ? ["TASK", { background: "#3b2a12", color: "#FF9A3D", border: `1px solid ${AMBER}66` }]
                        : r.kind === "pending" ? ["PENDING", { background: AMBER, color: "#0d0d0d" }]
                        : ["INVITE", { background: "#2a2a2a", color: "#ddd" }];
                      const isInvite = r.kind === "invite" || r.kind === "pending";
                      const text = r.kind === "task" ? r.task.title : r.kind === "invite" ? `${r.label || WEB_LABELS[r.role]} has nobody yet` : r.kind === "pending" ? `${r.label || WEB_LABELS[r.role]} invite sent` : `${r.req.name}${r.req.value ? ` · ${r.req.value}` : ""}`;
                      const sec = r.kind === "pending" ? `${r.label || WEB_LABELS[r.role]} · waiting to accept` : isInvite ? (r.group ? r.group.open.map((m) => WEB_LABELS[m.role]).join(" · ") : WEB_LABELS[r.role]) : SECTION_LABEL[r.section] || r.section;
                      const c = r.kind === "pending" ? AMBER : ROLE_COLOR[isInvite ? r.role : r.section] || "#9A9A9A";
                      return (
                        <div key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                          <span className="shrink-0 w-[76px] text-center text-[10px] font-bold tracking-[0.1em] py-[4px] rounded" style={{ fontFamily: SCENE_MONO, ...pill[1] }}>{pill[0]}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] text-white leading-snug">{text}</span>
                            <span className="block text-[10.5px] tracking-[0.08em] mt-0.5" style={{ fontFamily: SCENE_MONO, color: c }}>{String(sec).toUpperCase()}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="m-0 mt-2 text-[12px] text-white/40">Check these off on Needs me.</p>
                </>
              )}
            </section>

            {user && perms && (
              <RemoveEvent gig={gig} isOwner={!!perms.is_owner} title={title} onDone={() => { onRemoved?.(gig); onClose(); }} />
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

// One link row: tap the row to open it, the pencil to change it (when you can).
function LinkRow({ icon: Icon, name, value, canEdit, color, example, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const href = normalizeLink(value);
  const host = href ? new URL(href).hostname.replace(/^www\./, "") : "";

  const save = async () => {
    const t = draft.trim();
    const next = t ? normalizeLink(t) : "";
    if (next === null) {
      setErr(isTruncatedLink(t) ? "That link is cut off (it has \"…\" in it). Copy the full address and paste it again." : `That doesn't look like a web address, e.g. ${example}.`);
      return;
    }
    setBusy(true); setErr("");
    const ok = await onSave(next);
    setBusy(false);
    if (ok) setEditing(false); else setErr("Couldn't save. Try again.");
  };

  if (editing) {
    return (
      <div className="px-3 py-3 flex flex-col gap-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-white/80"><Icon className="w-4 h-4" style={{ color }} />{name}</div>
        <input
          autoFocus
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setErr(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") save(); }}
          placeholder={example}
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label={name}
          className="h-11 px-3 rounded-lg bg-[#0d0d0d] border border-[#2a2a2a] text-white text-[16px] outline-none focus:border-white/30"
        />
        {err && <p className="m-0 text-[12px] text-red-400">{err}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => { setEditing(false); setDraft(value || ""); setErr(""); }} className="flex-1 h-11 rounded-lg bg-[#1f1f1f] text-white/80 text-[14px] font-semibold">Cancel</button>
          <button type="button" onClick={save} disabled={busy} className="flex-1 h-11 rounded-lg text-[14px] font-bold" style={{ background: color, color: "#0d0d0d" }}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </div>
    );
  }

  const body = (
    <>
      <Icon className="w-[18px] h-[18px] shrink-0" style={{ color }} />
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold text-white">{name}</span>
        <span className={`block text-[12.5px] truncate ${href ? "text-white/55" : "text-white/35"}`}>{href ? host : canEdit ? "Not added yet" : "Not added"}</span>
      </span>
      {href && <ExternalLink className="w-4 h-4 shrink-0 text-white/40" />}
    </>
  );
  return (
    <div className="flex items-stretch">
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-0 min-h-[56px] px-3 flex items-center gap-2.5 active:bg-[#1a1a1a]">{body}</a>
      ) : (
        <div className="flex-1 min-w-0 min-h-[56px] px-3 flex items-center gap-2.5">{body}</div>
      )}
      {canEdit && (
        <button type="button" onClick={() => { setDraft(value || ""); setEditing(true); }} aria-label={`${href ? "Change" : "Add"} ${name.toLowerCase()}`}
          className="shrink-0 min-w-[56px] px-3 border-l border-[#1f1f1f] flex items-center justify-center gap-1.5 text-[13px] font-semibold" style={{ color: href ? "rgba(255,255,255,0.6)" : color }}>
          {href ? <Pencil className="w-4 h-4" /> : "Add"}
        </button>
      )}
    </div>
  );
}

function EventLinks({ gig, perms, box, color, onSaved }) {
  const ticket = gig.promoter_info?.ticket_link || "";
  const site = gig.venue_info?.website || "";
  const isOwner = !!perms?.is_owner;
  const canSite = isOwner || canWorkSection("venue", perms);
  // Nothing to show and nothing you can add: leave the space out.
  if (!normalizeLink(ticket) && !normalizeLink(site) && !isOwner && !canSite) return null;

  const saveTicket = async (url) => {
    const promoter_info = { ...(gig.promoter_info || {}), ticket_link: url };
    const { error } = await supabase.rpc("update_gig_section", { p_token: gig.share_token, p_section: "promoter", p_updates: promoter_info });
    if (error) { console.error(error); return false; }
    onSaved({ promoter_info });
    return true;
  };
  const saveSite = async (url) => {
    const venue_info = { ...(gig.venue_info || {}), website: url };
    const { error } = await supabase.rpc("update_gig_section", { p_token: gig.share_token, p_section: "venue", p_updates: { venue_info } });
    if (error) { console.error(error); return false; }
    onSaved({ venue_info });
    return true;
  };

  return (
    <div className={`${box} -mt-2 divide-y divide-[#1f1f1f] overflow-hidden`}>
      <LinkRow icon={Ticket} name="Tickets" value={ticket} canEdit={isOwner} color={color} example="eventbrite.com/e/your-show" onSave={saveTicket} />
      <LinkRow icon={Globe} name="Venue website" value={site} canEdit={canSite} color={color} example="thebasement.com" onSave={saveSite} />
    </div>
  );
}

// Get off an event (job 73): someone invited leaves it (leave_gig - it goes
// from their lists, their profile opens back up for the owner, and they
// leave its chat rooms); the owner deletes it. Both ask once to be sure.
function RemoveEvent({ gig, isOwner, title, onDone }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true); setErr("");
    const { error } = isOwner
      ? await supabase.from("shows").delete().eq("id", gig.id)
      : await supabase.rpc("leave_gig", { p_token: gig.share_token });
    setBusy(false);
    if (error) { console.error(error); setErr(isOwner ? "Couldn't delete it. Try again." : "Couldn't take you off it. Try again."); return; }
    onDone();
  };
  const Icon = isOwner ? Trash2 : LogOut;
  const word = isOwner ? "Delete event" : "Leave event";
  return (
    <section className="pt-2">
      {!asking ? (
        <button type="button" onClick={() => setAsking(true)} className="w-full h-12 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-[15px] font-semibold flex items-center justify-center gap-2 active:bg-red-500/10">
          <Icon className="w-[18px] h-[18px]" /> {word}
        </button>
      ) : (
        <div className="rounded-xl border border-red-500/30 bg-[#161010] p-4 flex flex-col gap-3">
          <p className="m-0 text-[16px] font-bold text-white">{isOwner ? `Delete ${title}?` : `Leave ${title}?`}</p>
          <p className="m-0 text-[14px] text-white/60 leading-snug">
            {isOwner
              ? "This deletes the event for everyone on it: profiles, tasks, invites and chats. It can't be undone."
              : "It comes off your calendar and Needs me, you leave its chats, and your spot on it opens up so the owner can invite someone else. To get back on, you'd need a new invite."}
          </p>
          {err && <p className="m-0 text-[13px] text-red-400">{err}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setAsking(false); setErr(""); }} disabled={busy} className="flex-1 h-11 rounded-lg bg-[#1f1f1f] text-white/80 text-[14px] font-semibold">Cancel</button>
            <button type="button" onClick={go} disabled={busy} className="flex-1 h-11 rounded-lg bg-red-500 text-white text-[14px] font-bold disabled:opacity-60">
              {busy ? (isOwner ? "Deleting…" : "Leaving…") : isOwner ? "Delete forever" : "Leave"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
