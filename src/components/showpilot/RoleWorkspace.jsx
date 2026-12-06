import React, { useEffect, useMemo, useRef, useState } from "react";
import FxNotesWindow, { ActNotesButton } from "@/components/showpilot/FxNotesWindow";
import SameAsAudioCheck from "@/components/showpilot/SameAsAudioCheck";
import TimeSelect from "@/components/showpilot/TimeSelect";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, FolderOpen, Plus, Save, Trash2, UserPlus, MapPin, Truck, Clock, Wifi, Speaker, Coffee, FileText, MessageSquare, FileSignature, UserRound, ListOrdered, ListChecks, Plane, Ticket, Shirt, SlidersHorizontal, Lightbulb, Link2, Mail, Handshake, MessagesSquare, CalendarClock, ListMusic, Phone } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { guestListPdf, saveOrShare } from "@/lib/guestListPdf";
import PdfStyleSheet from "@/components/showpilot/PdfStyleSheet";
import SetListEditor from "@/components/showpilot/SetListEditor";
import PdfMaker from "@/components/showpilot/PdfMaker";
import LoadTemplateButton from "@/components/showpilot/LoadTemplateButton";
import { TEMPLATE_TABS, VENUE_PARTS, templateFromGig, applyTemplate, suggestTemplateName } from "@/lib/roleTemplates";
import CustomFieldsView from "@/components/showpilot/CustomFieldsView";
import { DealTemplateFields, LinkSetupTemplateFields, LinkEmailTemplateFields, ExcludedPart, VenueLoadSheet, dealTermsFromTemplate, linkSetupSummary, linkEmailSummary, SavedRepliesFields, repliesSummary, TaskPresetsFields, presetsSummary, presetDue, AdvanceStepsFields, advanceSummary, EventAdvancePage, eventAdvanceSummary } from "@/components/showpilot/VenueTemplateParts";
import { scheduleAdvance, fetchEventAdvance } from "@/lib/eventAdvance";
import { artistFromTemplate } from "@/lib/showTemplates";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import HouseGear, { houseGearOf, gearLines, gearText } from "@/components/showpilot/HouseGear";
import DocumentsUploader from "@/components/showpilot/DocumentsUploader";
import { SECTION_OF } from "@/lib/eventRoles";
import ProfileWeb from "@/components/showpilot/ProfileWeb";
import TaskSheet, { claimText } from "@/components/showpilot/TaskSheet";
import { RequirementsList, ROLE_OPTIONS } from "@/pages/SharedGig";
import { StagePlotView, StageIcon, hasStagePlot } from "@/components/showpilot/StagePlotView";
import LdStageWindow, { LdActStage } from "@/components/showpilot/LdStageWindow";
import { accountTypeOf } from "@/lib/accountTypeStyle";
import EventPaperwork, { paperworkState, paperworkSummary } from "@/components/showpilot/EventPaperwork";
import { useEventBusiness, saveDeal, dealSummary, fileRecord } from "@/lib/eventBusiness";
import { saveEventLink } from "@/lib/eventLink";
import SectionPhotoButton from "@/components/showpilot/SectionPhotoButton";
import OnCallStrip from "@/components/showpilot/OnCallStrip";
import { actsOf, isMultiAct, actLevelTabs, actPageTabs, ActsList } from "@/components/showpilot/ActPages";
import { sectionPhoto, ownSectionPhoto } from "@/lib/sectionPhotos";
import { isPageMarkedDone } from "@/lib/donePages";
import EventLinksSheet from "@/components/showpilot/EventLinksSheet";
import { isDesktopNow } from "@/lib/showRoute";
import EventLinkBuilder from "@/components/showpilot/EventLinkBuilder";
import TechAssign from "@/components/showpilot/TechAssign";
import PilotCardView from "@/pages/PilotCardView";
import { VENUE_CHECKLIST_ITEMS } from "@/components/showpilot/VenueInfoFields";
import { keepNamed } from "@/lib/namedTemplates";
import CateringMenu, { cateringOf, hasCatering } from "@/components/showpilot/CateringMenu";

// Desktop workspace for one company role's section of an event (venue,
// manager/artist), laid out like Fan page
// settings: the section's parts as tabs on the left (ticked when filled
// in), the open part's editor in the middle, and a live summary that
// matters to that role on the right with Save. Works on the same data and
// save as RoleFullProfile's useRoleProfile hook (`p`): new fields live in
// each section's own JSON (venue_info, manager_info)
// and, for the venue, in shows.venue_info.

const G = "#8CFF3D";
const AMBER = "#FF6A00";
const ROLE_COLOR = { venue: "#60A5FA", manager: "#F87171", band: "#F87171", engineer: "#8CFF3D", lighting: "#8CFF3D" };
// An icon for each page of a profile (job 168), by page key.
const PAGE_ICONS = {
  address: MapPin, load_in: Truck, schedule: Clock, wifi_power: Wifi, house_gear: Speaker,
  hospitality: Coffee, documents: FileText, deal: Handshake, link_email: Mail, replies: MessagesSquare, task_presets: ListChecks, advance: CalendarClock, advance_sched: CalendarClock, requests: MessageSquare, contact: UserRound, paperwork: FileSignature,
  contact: UserRound, lineup: ListOrdered, advance: ListChecks, travel: Plane, guests: Ticket,
  merch: Shirt, audio: SlidersHorizontal, lighting: Lightbulb, event_link: Link2, setlist: ListMusic,
};

const ROLE_TITLE = { venue: "Venue", manager: "Manager", band: "Artist", engineer: "Audio", lighting: "Lighting" };

// ---------- small helpers ----------
const has = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== "");
const countFilled = (vals) => vals.filter(has).length;
const stateOf = (filled, total) => (filled === 0 ? "empty" : filled >= total ? "done" : "partial");
const uid = () => Math.random().toString(36).slice(2, 9);
const money = (n) => (Number.isFinite(n) ? `$${Math.round(n).toLocaleString()}` : "—");
const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

// "3:00 PM", "3pm", "15:00", "9" -> minutes after midnight (null if unreadable).
export function parseTime(s) {
  const m = String(s || "").trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(a|p)?\.?m?\.?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2] || "0", 10);
  if (m[3] === "p" && h < 12) h += 12;
  if (m[3] === "a" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  // Show-day times without am/pm: 1-6 are afternoon/evening, not early morning.
  if (!m[3] && h >= 1 && h <= 6) h += 12;
  return h * 60 + min;
}
const sortKey = (t) => {
  const v = parseTime(t);
  if (v === null) return 9999;
  return v < 6 * 60 ? v + 24 * 60 : v; // after midnight sorts last (load-out, curfew)
};

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((d - today) / 86400000);
}
const shortDate = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  return isNaN(d) ? dateStr : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
const countdown = (dateStr) => {
  const n = daysUntil(dateStr);
  if (n === null) return "";
  if (n < 0) return "DONE";
  if (n === 0) return "TODAY";
  return `${n} DAY${n === 1 ? "" : "S"}`;
};

// Merged times for the day: the venue's schedule plus each act's set time
// from the lineup (manager_info.set_times, keyed by act name).
export function buildRunOfShow(gig) {
  const vi = gig.venue_info || {};
  const mi = gig.manager_info || {};
  const rows = (vi.schedule || [])
    .filter((r) => has(r.time) || has(r.label))
    .map((r) => ({ time: r.time, label: r.label, kind: /curfew/i.test(r.label || "") ? "curfew" : /door/i.test(r.label || "") ? "doors" : "venue" }));
  (gig.bands || []).forEach((b) => {
    const t = (mi.set_times || {})[b.band_name];
    if (b.band_name && has(t)) rows.push({ time: t, label: `${b.band_name}${b.set_length_minutes ? ` · ${b.set_length_minutes} min` : ""}`, kind: "set" });
  });
  if (has(mi.arrival_time)) rows.push({ time: mi.arrival_time, label: "Artist arrives", kind: "travel" });
  return rows.sort((a, b) => sortKey(a.time) - sortKey(b.time));
}

// ---------- form bits ----------
const labelCls = "text-[11px] tracking-[0.12em] text-white/50";
const inputCls =
  "w-full h-10 px-3 rounded-lg bg-[#0b0b0b] border border-[#2a2a2a] text-white text-base placeholder:text-white/25 outline-none focus:border-white/40 disabled:opacity-60";

function In({ label, value, onChange, placeholder, disabled, type = "text", className = "" }) {
  return (
    <label className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <span className={labelCls} style={{ fontFamily: SCENE_MONO }}>{label.toUpperCase()}</span>
      <input type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} className={inputCls} />
    </label>
  );
}
function Area({ label, value, onChange, placeholder, disabled, rows = 3 }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={labelCls} style={{ fontFamily: SCENE_MONO }}>{label.toUpperCase()}</span>
      <textarea rows={rows} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} className={`${inputCls} h-auto py-2 resize-none`} />
    </label>
  );
}
function Grid({ cols = 2, children }) {
  return <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>{children}</div>;
}
function AddButton({ color, onClick, children, disabled }) {
  if (disabled) return null;
  return (
    <button type="button" onClick={onClick} className="self-start flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[15px] font-bold" style={{ border: `1px dashed ${color}88`, color }}>
      <Plus className="w-4 h-4" /> {children}
    </button>
  );
}
function TableBox({ children }) {
  return <div className="bg-[#111] border border-[#1f1f1f] rounded-xl overflow-hidden shrink-0 divide-y divide-[#1a1a1a]">{children}</div>;
}
// The event's schedule for a profile that doesn't set it (job 212): the
// venue's times plus each act's set time, read-only. Opened from the
// Schedule feature box in the web's corner.
function ScheduleView({ gig, color }) {
  const run = buildRunOfShow(gig);
  const vi = gig.venue_info || {};
  const day = gig.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : "";
  return (
    <div className="flex flex-col gap-3">
      {(day || gig.venue) && <div className="text-[15px] text-white/65">{[day, gig.venue].filter(Boolean).join(" · ")}</div>}
      {run.length ? (
        <div className="grid grid-cols-[80px_minmax(0,1fr)] gap-y-2.5 text-[16px] bg-[#151515] border border-[#262626] rounded-[10px] p-4">
          {run.map((r, i) => {
            const c = r.kind === "curfew" ? "#f87171" : r.kind === "doors" ? ROLE_COLOR.venue : r.kind === "set" ? color : null;
            return (
              <React.Fragment key={i}>
                <span className="text-[13.5px] pt-[2px]" style={{ fontFamily: SCENE_MONO, color: c || "rgba(255,255,255,0.6)" }}>{r.time || "--"}</span>
                <span style={{ color: c || undefined, fontWeight: r.kind === "set" ? 700 : 400 }}>{r.label}{r.kind === "curfew" && vi.hard_curfew ? " (hard)" : ""}</span>
              </React.Fragment>
            );
          })}
        </div>
      ) : (
        <p className="text-[15px] text-white/45 bg-[#151515] border border-[#262626] rounded-[10px] p-4">No times yet. They show up here once the venue adds its schedule and the acts get set times.</p>
      )}
      <p className="text-[12.5px] text-white/40">The venue sets load-in, doors and curfew; set times come from the lineup.</p>
    </div>
  );
}

function SideLabel({ children, className = "" }) {
  return <div className={`text-[11px] tracking-[0.12em] text-white/45 ${className}`} style={{ fontFamily: SCENE_MONO }}>{children}</div>;
}
function SideRow({ left, right, rightColor, highlight }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-[15px]" style={{ background: highlight ? `${highlight}14` : "#111", border: `1px solid ${highlight ? `${highlight}66` : "#1f1f1f"}` }}>
      <span className="min-w-0 truncate">{left}</span>
      <span className="text-[11.5px] shrink-0" style={{ fontFamily: SCENE_MONO, color: rightColor || "rgba(255,255,255,0.55)" }}>{right}</span>
    </div>
  );
}

// ---------- the workspace ----------
// layout="web": instead of its own window, the workspace drives the Gig Web's
// profile web. Its tabs become the ring (portalled into `webSlot`, the hub's
// place on the page) and the open tab's editor renders here, below the web
// on a phone or beside it on desktop. Same tabs, same data, same Save.
// `template` switches it into template editing (My Templates): only the
// reusable tabs, no tasks / requests / other sections, and a name field.
// Shape: { name, setName }. `p` then edits the template instead of an event.
export default function RoleWorkspace({ role, p, onClose, onOpenRole, modal = false, layout, webSlot, leaving = false, onBack, onOpenFanPage, onOpenDj = null, focus = null, defaultOpen = false, selected = false, onInvite = null, showContent = true, initialTab = null, template = null, homeIcon = null, solo = false, headSlot = null, wide = false, onActMembers = null, onlyTab = null, combined = false }) {
  const navigate = useNavigate();
  // The section of the event this circle belongs to (Manager and Artist share one, Audio and Lighting share one).
  const section = SECTION_OF[role] || role;
  const color = ROLE_COLOR[role] || G;
  // One dropdown for a pair (Jay, Dec 4): whoever uses it is one or the
  // other, so Artist / MGMT and Audio / Lighting each show all their pages.
  const roleTitle = combined && role === "manager" ? "Artist / MGMT" : combined && role === "engineer" ? "Audio / Lighting" : ROLE_TITLE[role];
  const gig = p.gig;
  const ed = p.editable;
  // Task summary (TaskSheet) open over the workspace, by task id.
  const [openTaskId, setOpenTaskId] = useState(null);
  const [guestPdfOpen, setGuestPdfOpen] = useState(false); // Guest list's PDF style screen (job 307)
  const [pdfMaker, setPdfMaker] = useState(null); // Create PDFs (job 313): null, true, or a type to open on
  // FX / Artist Notes window (job 205), opened from an act's row by its set time.
  const [fxTarget, setFxTarget] = useState(null);
  const [fxAct, setFxAct] = useState(null); // from a stage: just that act's notes (job 278)
  const [fxShowDraft, setFxShowDraft] = useState(null); // General notes being edited here
  const [fxActsDirty, setFxActsDirty] = useState(false);
  const [fxSaving, setFxSaving] = useState(false);
  const [fxSaved, setFxSaved] = useState(false);
  // The full stage plot page (job 278), from an act's Stage Plot button or
  // the Audio web's stage icon.
  const [stageAt, setStageAt] = useState(null);
  const stageEditable = !template && !!p.token && !!(p.permissions?.is_owner || p.canEditSection?.("manager"));
  // Who can change the lineup (acts, order, billing, length, act notes): the
  // owner or the Artist / MGMT side, the same rule as the phone and the
  // server's update_shared_gig. Just being signed in isn't enough (job 167).
  const lineupEd = !!p.canEdit && !!(p.permissions?.is_owner || p.canEditSection?.("manager"));
  // The one looking is an LD (job 433): every stage they open is the event's
  // 3D stage, whichever circle of the web it's opened from.
  const ldViewer = accountTypeOf(null) === "lighting";
  const syncMembers = (i, list) => (onActMembers ? onActMembers(i, list) : p.setActMembers ? p.setActMembers(i, list) : p.updateBand(i, "band_members", list));
  const saveActMembers = async (i, list) => {
    const mine = (gig.bands || [])[i];
    const { data: fresh, error: e1 } = await supabase.rpc("get_shared_gig", { p_token: p.token });
    if (e1 || !fresh) { console.error(e1); return "Couldn't save. Try again."; }
    const bands = (fresh.bands || []).map((b, k) => ({ ...b, sort_order: k }));
    let k = bands.findIndex((b) => mine?.id && b.id === mine.id);
    if (k < 0 && bands[i] && (bands[i].band_name || "") === (mine?.band_name || "")) k = i;
    if (k < 0) k = bands.findIndex((b) => (b.band_name || "") && b.band_name === mine?.band_name);
    if (k < 0) return "Save the lineup first, then edit this stage.";
    bands[k] = { ...bands[k], band_members: list };
    const { error } = await supabase.rpc("update_shared_gig", { p_token: p.token, p_updates: { bands, _bands_loaded: fresh._bands_loaded } });
    if (error) { console.error(error); return "Couldn't save. Try again."; }
    syncMembers(i, list);
    return null;
  };
  // Load template from the profile web's corner (job 124).
  const [tplOpen, setTplOpen] = useState(false);
  const [tplLoaded, setTplLoaded] = useState("");
  useEffect(() => { if (!tplLoaded) return undefined; const t = setTimeout(() => setTplLoaded(""), 4000); return () => clearTimeout(t); }, [tplLoaded]);
  const off = !ed;
  const [copied, setCopied] = useState("");
  const copy = async (text, key) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1600); } catch {}
  };

  // Section data and setters for each role.
  // Events made from an older venue template (an audio engineer's, job 534)
  // keep the venue in the event's own columns: city / state as "location",
  // contacts, and the Venue Provides checklist. Show those wherever the
  // newer fields are still empty, so the venue reads complete for everyone.
  const loc = String(gig.location || "").split(",").map((x) => x.trim());
  const gigCity = gig.city || (gig.city == null && loc[0]) || "";
  const gigState = gig.state || (gig.state == null && loc.length > 1 && loc[loc.length - 1]) || "";
  const vc = gig.venue_checklist || {};
  const provides = VENUE_CHECKLIST_ITEMS.filter((it) => vc[it.key]?.checked && it.key !== "console" && it.key !== "wifi" && it.key !== "pa_house_monitors")
    .map((it) => (vc[it.key]?.notes ? `${it.label}: ${vc[it.key].notes}` : it.label)).join("\n");
  const paFromList = vc.pa_house_monitors?.checked ? vc.pa_house_monitors.notes || "House PA" : "";
  const vi = { ...(gig.venue_info || {}), pa: gig.venue_info?.pa || paFromList, mics_monitors: gig.venue_info?.mics_monitors || provides };
  const venueContacts = (Array.isArray(gig.contacts) ? gig.contacts : []).filter((c) => c && (c.name || c.phone || c.email));
  const setVi = (k, v) => p.update("venue_info", { ...(gig.venue_info || {}), [k]: v });
  const mi = gig.manager_info || {};
  const setMi = (k, v) => p.updateSection("manager_info", k, v);
  // The audio / lighting tech on the event (job 535): the owner when their
  // account is a tech, else whoever accepted that invite (get_shared_gig
  // tech_people). Shown until someone types a different name.
  const tp = gig.tech_people || {};
  const withTech = (info, t) => {
    if (!t?.name || info?.contact_name || info?.contact_phone || info?.contact_email) return info;
    return { ...(info || {}), contact_name: t.name, contact_phone: t.phone || "", contact_email: t.email || "", photo: t.photo || "" };
  };
  const eiRaw = gig.engineer_info || {};
  // A venue / artist / manager looking at the Audio / Lighting web (job 549):
  // they get Contact and Requests, not the tech's own pages.
  const TECH_ROLES = ["engineer", "lighting"];
  const viewerIsTech = (p.permissions?.my_roles || []).some((r) => TECH_ROLES.includes(r))
    || (!!p.permissions?.is_owner && TECH_ROLES.includes(p.permissions?.owner_account_type));
  const outsideTech = role === "engineer" && !template && !!p.permissions && !viewerIsTech;
  const ei = { ...eiRaw, audio: withTech(eiRaw.audio, tp.audio), lighting: eiRaw.lighting?.same_as_audio ? eiRaw.lighting : withTech(eiRaw.lighting, tp.lighting) };

  // Business page (job 104, 116): Paperwork, with the deal inside it. Only
  // the event owner, the venue side and the manager / artist side get it;
  // the server decides (get_event_business), crew never see this tab.
  const bizOn = !template && !!gig.id && !!p.user && (role === "venue" || role === "manager");
  const { biz, reload: reloadBiz } = useEventBusiness(bizOn ? gig.id : null, bizOn);
  const bizTabs = () => {
    if (!bizOn || !biz?.can_view) return [];
    return [{
      key: "paperwork", label: "Paperwork",
      summary: paperworkSummary(biz.records, biz.deal),
      state: paperworkState(biz.records, biz.deal),
      render: () => <EventPaperwork gig={gig} biz={biz} onChanged={reloadBiz} color={color} userId={p.user?.id} />,
    }];
  };

  const reqs = (section) => (gig.requirements || []).filter((r) => r.section === section);
  const requestsTab = (section) => {
    const list = reqs(section);
    const open = list.filter((r) => r.status !== "confirmed").length;
    return {
      key: "requests",
      label: "Requests",
      summary: list.length ? `${list.length} logged · ${open} open` : "Things you need from others",
      state: list.length === 0 ? "empty" : open ? "partial" : "done",
      render: () => (
        <>
          <p className="text-[15px] text-white/55 -mt-2">Each request has its own status. Click a status to move it between requested, confirmed and conflict.</p>
          <RequirementsList requirements={list} editable={ed} onAdd={(name, value) => p.addRequirement(section, name, value)} onUpdateStatus={p.updateRequirementStatus} onDelete={p.deleteRequirement} />
        </>
      ),
    };
  };
  const docsTab = (docs, onChange, folder, summaryNoun = "files") => ({
    key: "documents",
    label: "Documents",
    summary: has(docs) ? `${docs.length} ${docs.length === 1 ? "file" : summaryNoun}` : "Upload contracts, riders, plots",
    state: has(docs) ? "done" : "empty",
    render: () => <DocumentsUploader documents={docs} onChange={onChange} uploadPathPrefix={`gig_docs/${gig.id}/${folder}`} editable={ed} />,
  });

  // ======== VENUE ========
  const [advRows, setAdvRows] = useState(null);
  const [advKey, setAdvKey] = useState(0);
  const advOn = !template && !!gig.id && !!biz?.venue;
  useEffect(() => {
    let live = true;
    if (advOn) fetchEventAdvance(gig.id).then((r) => { if (live) setAdvRows(r); });
    return () => { live = false; };
  }, [advOn, gig.id, advKey]);
  const venueTabs = () => {
    const schedule = vi.schedule || [];
    const setRow = (i, k, v) => setVi("schedule", schedule.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));
    return [
      {
        key: "address", label: "Venue & address",
        summary: [gig.venue, vi.address].filter(Boolean).join(" · ") || "Name and street address",
        state: stateOf(countFilled([gig.venue, gigCity, vi.address]), 3),
        render: () => (
          <>
            {/* No photo here (job 303): on an event the venue's picture is
                its circle on the web; a template has its banner and circle
                on My Template. */}
            <In label="Venue" value={gig.venue} onChange={(v) => p.update("venue", v)} disabled={off} placeholder="Venue name" />
            <In label="Street address" value={vi.address} onChange={(v) => setVi("address", v)} disabled={off} placeholder="1604 8th Ave S" />
            <Grid><In label="City" value={gigCity} onChange={(v) => p.update("city", v)} disabled={off} /><In label="State" value={gigState} onChange={(v) => p.update("state", v)} disabled={off} /></Grid>
            <Grid><In label="Capacity" value={vi.capacity} onChange={(v) => setVi("capacity", v)} disabled={off} placeholder="250" /><In label="Age policy" value={vi.age_policy} onChange={(v) => setVi("age_policy", v)} disabled={off} placeholder="18+ · 21+ to drink" /></Grid>
            {venueContacts.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className={labelCls} style={{ fontFamily: SCENE_MONO }}>VENUE CONTACT{venueContacts.length > 1 ? "S" : ""}</span>
                {venueContacts.map((c, ci) => (
                  <div key={ci} className="rounded-[10px] bg-[#0b0b0b] border border-[#232323] px-3 py-2.5">
                    <div className="text-[15px] font-semibold text-white">{c.name || "Contact"}{c.role ? <span className="font-normal text-white/50"> · {c.role}</span> : null}</div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[14px]">
                      {c.phone && <a href={`tel:${String(c.phone).replace(/[^0-9+]/g, "")}`} style={{ color }}>{c.phone}</a>}
                      {c.email && <a href={`mailto:${c.email}`} className="truncate" style={{ color }}>{c.email}</a>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ),
      },
      {
        key: "load_in", label: "Load-in & parking",
        summary: vi.load_in_location || "Where and how crew load in",
        state: stateOf(countFilled([vi.load_in_location, vi.parking]), 2),
        render: () => (
          <>
            <In label="Load-in point" value={vi.load_in_location} onChange={(v) => setVi("load_in_location", v)} disabled={off} placeholder="Back dock on 8th Ave" />
            <Area label="Parking" value={vi.parking} onChange={(v) => setVi("parking", v)} disabled={off} placeholder="One van spot at the dock, trailers on the street after 6" />
            <Area label="Load-in notes" value={vi.load_in_notes} onChange={(v) => setVi("load_in_notes", v)} disabled={off} placeholder="Stairs, elevator, push distance, who meets the artist" />
          </>
        ),
      },
      {
        key: "schedule", label: "Schedule & curfew",
        summary: schedule.length ? schedule.filter((r) => /door|curfew/i.test(r.label || "")).map((r) => `${r.label} ${r.time}`).join(" · ") || `${schedule.length} times` : "Load-in, doors, curfew",
        state: schedule.length === 0 ? "empty" : schedule.some((r) => /curfew/i.test(r.label || "")) ? "done" : "partial",
        render: () => (
          <>
            <p className="text-[15px] text-white/55 -mt-2">These times go on everyone's day sheet. Artist set times come from the Artist / MGMT lineup.</p>
            <TableBox>
              {/* Time is picked: hour, 15-minute steps, AM / PM (job 230). */}
              <div className="hidden sm:grid grid-cols-[200px_minmax(0,1fr)_40px] gap-3 px-4 py-2 text-[11px] tracking-[0.1em] text-white/45" style={{ fontFamily: SCENE_MONO }}><span>TIME</span><span>WHAT</span><span /></div>
              {schedule.map((r, i) => (
                <div key={r.id || i} className="flex flex-wrap sm:grid sm:grid-cols-[200px_minmax(0,1fr)_40px] gap-x-3 gap-y-2 px-4 py-2 items-center">
                  <TimeSelect value={r.time} onChange={(v) => setRow(i, "time", v)} disabled={off} color={color} label={r.label ? `${r.label} time` : "Time"} />
                  <input value={r.label || ""} onChange={(e) => setRow(i, "label", e.target.value)} disabled={off} placeholder="Doors" className={`${inputCls} flex-1 min-w-[120px]`} aria-label="What happens" />
                  {ed && <button type="button" onClick={() => setVi("schedule", schedule.filter((_, idx) => idx !== i))} aria-label="Remove time" className="p-2 text-white/30 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>}
                </div>
              ))}
              {schedule.length === 0 && <p className="px-4 py-4 text-white/35 text-[15px]">No times yet.</p>}
            </TableBox>
            <div className="flex items-center gap-4 flex-wrap">
              <AddButton color={color} disabled={off} onClick={() => setVi("schedule", [...schedule, { id: uid(), time: "", label: "" }])}>Add a time</AddButton>
              {ed && schedule.length === 0 && (
                <button type="button" onClick={() => setVi("schedule", ["Load-in", "Soundcheck", "Doors", "Curfew"].map((label) => ({ id: uid(), time: "", label })))} className="text-[15px] font-semibold text-white/70 hover:text-white px-3 py-2 rounded-lg border border-[#2a2a2a]">Start with load-in, soundcheck, doors, curfew</button>
              )}
              <label className="flex items-center gap-2.5 text-[15px] text-white/75">
                <input type="checkbox" checked={!!vi.hard_curfew} onChange={(e) => setVi("hard_curfew", e.target.checked)} disabled={off} className="w-[18px] h-[18px]" style={{ accentColor: color }} />
                Hard curfew (the venue is fined if it runs over)
              </label>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className={labelCls} style={{ fontFamily: SCENE_MONO }}>LOAD-OUT BY</span>
              <TimeSelect value={vi.load_out_by} onChange={(v) => setVi("load_out_by", v)} disabled={off} color={color} label="Load-out by" />
            </div>
          </>
        ),
      },
      {
        key: "house_gear", label: "House gear",
        // Console, the PA and wedges drawn, plain lists of mics and gear, and
        // Before load-in (jobs 544, 545). Power is here; Wi-Fi in Hospitality.
        summary: (() => { const l = gearLines(houseGearOf(gig.venue_info || {}, gig), gig); return [gig.console, l.pa, l.mics].filter(Boolean).join(" · ") || "Console, PA, mics, cables, backline"; })(),
        state: (() => { const l = gearLines(houseGearOf(gig.venue_info || {}, gig), gig); return stateOf(countFilled([gig.console || l.console, l.pa, l.mons, l.mics]), 4); })(),
        render: () => (
          <HouseGear
            gig={gig}
            vi={gig.venue_info || {}}
            editable={!off}
            color={color}
            onSave={(hg) => p.update("venue_info", { ...(gig.venue_info || {}), house_gear: hg, ...gearText(hg, gig) })}
            onConsole={(v) => p.update("console", v)}
            onPower={(v) => p.update("power_notes", v)}
            token={template ? null : p.token}
            engineerCanEdit={!template && !!(p.canEditSection?.("engineer") || p.canEditSection?.("lighting"))}
          />
        ),
      },
      {
        key: "hospitality", label: "Hospitality",
        summary: [gig.wifi_network && "Wi-Fi", vi.green_room, vi.meals, hasCatering(vi) && "catering menu"].filter(Boolean).join(" · ") || "Green room, meals, drink tickets",
        state: stateOf(countFilled([gig.wifi_network, vi.green_room, vi.meals, vi.drink_tickets]), 4),
        render: () => (
          <>
            <Grid><In label="Wi-Fi network" value={gig.wifi_network} onChange={(v) => p.update("wifi_network", v)} disabled={off} /><In label="Wi-Fi password" value={gig.wifi_password} onChange={(v) => p.update("wifi_password", v)} disabled={off} /></Grid>
            <In label="Green room" value={vi.green_room} onChange={(v) => setVi("green_room", v)} disabled={off} placeholder="Upstairs, one room, shower" />
            <Grid><In label="Meals" value={vi.meals} onChange={(v) => setVi("meals", v)} disabled={off} placeholder="Dinner buyout $15 per person" /><In label="Drink tickets" value={vi.drink_tickets} onChange={(v) => setVi("drink_tickets", v)} disabled={off} placeholder="2 per member" /></Grid>
            {/* The day's catering menu, a link and / or a PDF (job 487). Not in templates: it's this day's. */}
            {!template && <CateringMenu value={cateringOf(vi)} onChange={(v) => setVi("catering", v)} editable={!off} gigId={gig.id} />}
            <Area label="Notes" value={vi.hospitality_notes} onChange={(v) => setVi("hospitality_notes", v)} disabled={off} placeholder="Towels, water on stage, guest wristbands at the box office" />
          </>
        ),
      },
      // A venue template also keeps the usual deal, the event link's
      // questions and its email (job 185).
      ...(template ? [
        {
          key: "deal", label: "Deal terms",
          summary: dealSummary(vi.tpl_deal || {}) || "Your usual deal",
          state: vi.tpl_deal?.deal_type ? "done" : "empty",
          render: () => <DealTemplateFields value={vi.tpl_deal || {}} onChange={(v) => setVi("tpl_deal", v)} color={color} />,
        },
        {
          key: "event_link", label: "Event link setup",
          summary: linkSetupSummary(vi.event_link_setup),
          state: vi.event_link_setup?.asks?.length ? "done" : "empty",
          render: () => <LinkSetupTemplateFields value={vi.event_link_setup || {}} onChange={(v) => setVi("event_link_setup", v)} color={color} />,
        },
        {
          key: "link_email", label: "Event link email",
          summary: linkEmailSummary(vi.event_link_email),
          state: vi.event_link_email?.subject || vi.event_link_email?.body ? "done" : "empty",
          render: () => <LinkEmailTemplateFields value={vi.event_link_email} onChange={(v) => setVi("event_link_email", v)} color={color} />,
        },
        {
          key: "replies", label: "Saved replies",
          summary: repliesSummary(vi.saved_replies),
          state: vi.saved_replies?.length ? "done" : "empty",
          render: () => <SavedRepliesFields value={vi.saved_replies} onChange={(v) => setVi("saved_replies", v)} color={color} />,
        },
        {
          key: "task_presets", label: "Task presets",
          summary: presetsSummary(vi.task_presets),
          state: (vi.task_presets || []).some((t) => String(t.title || "").trim()) ? "done" : "empty",
          render: () => <TaskPresetsFields value={vi.task_presets} onChange={(v) => setVi("task_presets", v)} color={color} />,
        },
        {
          key: "advance", label: "Advance schedule",
          summary: advanceSummary(vi.advance_steps),
          state: (vi.advance_steps || []).some((st) => st.on !== false) ? "done" : "empty",
          render: () => <AdvanceStepsFields value={vi.advance_steps} onChange={(v) => setVi("advance_steps", v)} color={color} />,
        },
      ] : []),
      ...(!template && gig.id ? [{
        // A feature button on the web, not a page circle (Oct 29): "Event Form"
        // in the web's top-right corner opens it.
        key: "event_link", label: "Event Form", feature: true,
        summary: "One link per event, acts fill it in",
        state: "empty",
        render: () => <EventLinkBuilder gig={gig} biz={biz} run={buildRunOfShow(gig)} color={color} shareToken={p.token || gig.share_token || null} editable={ed} onEventEmail={(v) => setVi("event_link_email", v)} />,
      }] : []),
      // The event's advance schedule (job 185): venue side only.
      ...(!template && gig.id && biz?.venue ? [{
        key: "advance_sched", label: "Advance schedule",
        summary: eventAdvanceSummary(advRows),
        state: advRows?.length ? "partial" : "empty",
        render: () => <EventAdvancePage key={advKey} gig={gig} color={color} editable={ed} onCount={setAdvRows} />,
      }] : []),
      docsTab(gig.venue_documents, (docs) => p.update("venue_documents", docs), "venue"),
      requestsTab("venue"),
    ];
  };

  const venueSide = () => {
    const run = buildRunOfShow(gig);
    const sheet = [
      `${gig.event_name || gig.band_name || "Show"} · ${gig.date ? shortDate(gig.date) : ""} · ${gig.venue || ""}`.trim(),
      vi.address ? `Address: ${vi.address}${gig.city ? `, ${gig.city}` : ""}` : null,
      vi.load_in_location ? `Load-in: ${vi.load_in_location}` : null,
      vi.parking ? `Parking: ${vi.parking}` : null,
      ...run.map((r) => `${r.time || "--"}  ${r.label}${r.kind === "curfew" && vi.hard_curfew ? " (hard)" : ""}`),
      gig.wifi_network ? `Wi-Fi: ${gig.wifi_network}${gig.wifi_password ? ` / ${gig.wifi_password}` : ""}` : null,
      gig.console ? `House console: ${gig.console}` : null,
    ].filter(Boolean).join("\n");
    return {
      body: (
        <>
          <SideLabel>DAY SHEET · WHAT CREW SEE</SideLabel>
          <div className="bg-[#151515] border border-[#262626] rounded-[10px] p-4 flex flex-col gap-2">
            <div className="text-[22px] font-bold leading-tight">{[gig.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : null, gig.venue].filter(Boolean).join(" · ") || "Your venue"}</div>
            {(vi.load_in_location || vi.parking) && <div className="text-[14px] text-white/55 leading-snug">{[vi.load_in_location && `Load in at ${vi.load_in_location}.`, vi.parking].filter(Boolean).join(" ")}</div>}
            {run.length > 0 ? (
              <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-y-1.5 mt-1 text-[16px]">
                {run.map((r, i) => {
                  const c = r.kind === "curfew" ? "#f87171" : r.kind === "doors" ? color : r.kind === "set" ? ROLE_COLOR.manager : null;
                  return (
                    <React.Fragment key={i}>
                      <span className="text-[13px]" style={{ fontFamily: SCENE_MONO, color: c || "rgba(255,255,255,0.6)" }}>{r.time || "--"}</span>
                      <span style={{ color: c || undefined }}>{r.label}{r.kind === "curfew" && vi.hard_curfew ? " (hard)" : ""}</span>
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              <p className="text-[14px] text-white/35">Add times under Schedule & curfew and they show up here.</p>
            )}
            {(gig.wifi_network || gig.console) && <div className="text-[14px] text-white/55 border-t border-dashed border-[#2a2a2a] pt-2">{[gig.wifi_network && `Wi-Fi ${gig.wifi_network}`, gig.console && `House console ${gig.console}`].filter(Boolean).join(" · ")}</div>}
          </div>
          <a href={`/gig/venue?token=${new URLSearchParams(window.location.search).get("token") || ""}`} className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#111] border border-[#1f1f1f] text-[15px] text-white/80 hover:text-white">
            Other events at this venue <ChevronRight className="w-4 h-4 text-white/35" />
          </a>
        </>
      ),
      action: { label: copied === "sheet" ? "COPIED" : "COPY DAY SHEET", onClick: () => copy(sheet, "sheet") },
    };
  };

  // ======== AUDIO / LIGHTING ========
  const engineerTabs = () => {
    const lightsToo = !!ei.lighting?.same_as_audio;
    // The venue side and the manager / artist side can put a tech on the
    // event too (job 326): a Fellow Pilot's card, or a name, phone and email.
    const canAssign = !template && !!p.token && !!p.user && (!!p.permissions?.is_owner || !!p.canEditSection?.("venue") || !!p.canEditSection?.("manager"));
    const crewTab = (key, label, hint) => {
      const info = ei[key] || {};
      const setE = (k, v) => p.updateEngineerRole(key, k, v);
      // Lighting can be covered by the audio engineer (job 205).
      const same = key === "lighting" && !!info.same_as_audio;
      const cardOn = !!info.card_user_id && (!!info.card_share_token || info.card_user_id === p.user?.id);
      // Connecting your card fills this spot with you (and your card's
      // address, so everyone on the event can open it).
      const toggleCard = async () => {
        if (info.card_user_id === p.user.id) { setE("card_user_id", null); setE("card_share_token", null); return; }
        const { data: me } = await supabase.from("user_preferences").select("display_name, contact_phone, contact_email, card_share_token").eq("user_id", p.user.id).maybeSingle();
        setE("card_user_id", p.user.id);
        setE("card_share_token", me?.card_share_token || null);
        if (!eiRaw[key]?.contact_name && me?.display_name) setE("contact_name", me.display_name);
        if (!eiRaw[key]?.contact_phone && me?.contact_phone) setE("contact_phone", me.contact_phone);
        if (!eiRaw[key]?.contact_email && me?.contact_email) setE("contact_email", me.contact_email);
      };
      return {
        key, label,
        summary: same ? "Same as the audio engineer" : ([info.contact_name, info.contact_phone].filter(Boolean).join(" · ") || hint),
        state: same ? "done" : stateOf(countFilled([info.contact_name, info.contact_phone, info.contact_email]), 3),
        render: () => (
          <>
            {key === "lighting" && (!off || same) && (
              <SameAsAudioCheck checked={same} disabled={off} color={color} onChange={(v) => setE("same_as_audio", v)} />
            )}
            {same ? (
              <p className="text-white/55 text-[14px]">The audio engineer is running lights too.</p>
            ) : cardOn ? (
              // Their digital card instead of the boxes (job 535, Jay): the
              // tech connected it to this spot.
              <TechDigitalCard token={info.card_share_token} userId={info.card_user_id} me={p.user?.id} />
            ) : (<>
            {off && canAssign ? (
              <TechAssign role={key} info={info} token={p.token} editable={false} color={color}
                onSaved={(next) => Object.entries((next || {})[key] || {}).forEach(([k, v]) => setE(k, v))} />
            ) : (<>
              {!off && canAssign && (
                <TechAssign role={key} info={info} token={p.token} editable color={color}
                  onLocal={(t) => Object.entries(t).forEach(([k, v]) => setE(k, v))} />
              )}
              <In label="Name" value={info.contact_name} onChange={(v) => setE("contact_name", v)} disabled={off} placeholder="Name" />
              <Grid>
                <In label="Phone" value={info.contact_phone} onChange={(v) => setE("contact_phone", v)} disabled={off} placeholder="Phone" />
                <In label="Email" value={info.contact_email} onChange={(v) => setE("contact_email", v)} disabled={off} placeholder="Email" />
              </Grid>
            </>)}
            {/* Digital card, same as the phone's event page: connect your
                ShowPilot card to this crew spot, and anyone can open it. */}
            {!off && p.user && (
              <button
                type="button"
                onClick={toggleCard}
                className="self-start h-10 px-3.5 rounded-[9px] border text-[14px] font-semibold flex items-center gap-2"
                style={info.card_user_id === p.user.id ? { borderColor: color + "88", background: color + "1a", color } : { borderColor: "#2a2a2a", color: "rgba(255,255,255,0.65)" }}
              >
                {info.card_user_id === p.user.id ? <><Check className="w-4 h-4" /> Digital card connected</> : "Connect my digital card"}
              </button>
            )}
            {info.card_user_id && !cardOn && <PilotCardLink userId={info.card_user_id} token={info.card_share_token} name={info.contact_name} color={color} />}
            {/* Audio engineer running lights too (job 207): the same setting as
                "Same as audio engineer" on the Lighting tech tab. */}
            {key === "audio" && (!off || lightsToo) && (
              <SameAsAudioCheck label="Also running lights" checked={lightsToo} disabled={off} color={color} onChange={(v) => p.updateEngineerRole("lighting", "same_as_audio", v)} />
            )}
            </>)}
          </>
        ),
      };
    };
    if (outsideTech) return [contactTab(canAssign), answerRequestsTab()];
    return [
      crewTab("audio", "Audio engineer", "Who is on sound"),
      crewTab("lighting", "Lighting tech", "Who is on lights"),
      requestsTab("engineer"),
    ];
  };
  // Contact (job 549): who's on sound / lights, as their digital card when
  // they connected it, else their name with call, text and email.
  const contactTab = (canAssign) => {
    const same = !!ei.lighting?.same_as_audio;
    const slots = [["audio", same ? "Sound + lights" : "Sound"], ...(same ? [] : [["lighting", "Lights"]])];
    const filled = slots.filter(([k]) => ei[k]?.contact_name || ei[k]?.contact_phone || ei[k]?.contact_email);
    return {
      key: "contact", label: "Contact",
      summary: filled.length ? filled.map(([k]) => ei[k].contact_name).filter(Boolean).join(" · ") || "On the event" : "No one yet",
      state: filled.length ? "done" : "empty",
      render: () => (
        <div className="flex flex-col gap-4">
          {slots.map(([k, label]) => {
            const info = ei[k] || {};
            const who = info.contact_name || info.contact_phone || info.contact_email;
            const cardOn = !!info.card_user_id && (!!info.card_share_token || info.card_user_id === p.user?.id);
            const tel = String(info.contact_phone || "").replace(/[^0-9+]/g, "");
            return (
              <div key={k} className="flex flex-col gap-2">
                <span className="text-[11px] tracking-[0.12em] text-white/45" style={{ fontFamily: SCENE_MONO }}>{label.toUpperCase()}</span>
                {!who ? (
                  <p className="m-0 text-[14px] text-white/40">No one on {k === "audio" ? "sound" : "lights"} yet.</p>
                ) : cardOn ? (
                  <TechDigitalCard token={info.card_share_token} userId={info.card_user_id} me={p.user?.id} />
                ) : (
                  <div className="flex items-center gap-3 rounded-[12px] bg-[#0b0b0b] border border-[#232323] p-2.5">
                    <span className="w-11 h-11 shrink-0 rounded-full overflow-hidden bg-[#1a1a1a] flex items-center justify-center" style={{ border: `2px solid ${color}` }}>
                      {info.photo ? <img src={info.photo} alt="" className="w-full h-full object-cover" /> : <UserRound className="w-5 h-5" style={{ color }} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15.5px] font-semibold text-white truncate">{info.contact_name || "On the event"}</span>
                      <span className="block text-[12.5px] text-white/50 truncate">{[info.contact_phone, info.contact_email].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="shrink-0 flex gap-1.5">
                      {tel && <a href={`tel:${tel}`} aria-label={`Call ${info.contact_name || ""}`} className="w-10 h-10 rounded-full border flex items-center justify-center" style={{ borderColor: color + "66", color }}><Phone className="w-4 h-4" /></a>}
                      {tel && <a href={`sms:${tel}`} aria-label={`Text ${info.contact_name || ""}`} className="w-10 h-10 rounded-full border flex items-center justify-center" style={{ borderColor: color + "66", color }}><MessageSquare className="w-4 h-4" /></a>}
                      {info.contact_email && <a href={`mailto:${info.contact_email}`} aria-label={`Email ${info.contact_name || ""}`} className="w-10 h-10 rounded-full border flex items-center justify-center" style={{ borderColor: color + "66", color }}><Mail className="w-4 h-4" /></a>}
                    </span>
                  </div>
                )}
                {canAssign && !who && (
                  <TechAssign role={k} info={info} token={p.token} editable={false} color={color}
                    onSaved={(next) => Object.entries((next || {})[k] || {}).forEach(([kk, v]) => p.updateEngineerRole(k, kk, v))} />
                )}
              </div>
            );
          })}
        </div>
      ),
    };
  };
  // Requests (job 549): what the techs asked for, answered in one tap.
  const [answered, setAnswered] = useState({});
  const answer = async (id, status) => {
    setAnswered((a) => ({ ...a, [id]: status }));
    const { error } = await supabase.rpc("answer_show_requirement", { p_token: p.token, p_requirement_id: id, p_status: status });
    if (error) { console.error(error); setAnswered((a) => { const n = { ...a }; delete n[id]; return n; }); }
  };
  const answerRequestsTab = () => {
    const list = reqs("engineer").map((r) => (answered[r.id] ? { ...r, status: answered[r.id] } : r));
    const open = list.filter((r) => r.status !== "confirmed").length;
    return {
      key: "requests", label: "Requests",
      summary: list.length ? `${open} open · ${list.length - open} settled` : "Nothing asked yet",
      state: list.length === 0 ? "empty" : open ? "partial" : "done",
      render: () => (
        <div className="flex flex-col gap-2">
          {list.length === 0 && <p className="m-0 text-[14px] text-white/40">Sound and lights haven't asked for anything yet.</p>}
          {list.map((r) => (
            <div key={r.id} className="flex items-center gap-2 rounded-[12px] bg-[#0b0b0b] border border-[#232323] px-3 py-2.5">
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] text-white">{r.name}</span>
                {r.value && <span className="block text-[12.5px] text-white/50">{r.value}</span>}
              </span>
              {r.status === "confirmed" ? (
                <span className="shrink-0 h-8 px-3 rounded-full border text-[12.5px] font-bold inline-flex items-center gap-1" style={{ borderColor: G + "66", color: G }}><Check className="w-3.5 h-3.5" />Settled</span>
              ) : (
                <>
                  {r.status === "conflict" && <span className="shrink-0 text-[12px] font-semibold text-[#F87171]">Can't</span>}
                  <button type="button" onClick={() => answer(r.id, "confirmed")} className="shrink-0 h-8 px-3 rounded-full text-[12.5px] font-bold" style={{ background: G, color: "#0d0d0d" }}>Got it</button>
                  {r.status !== "conflict" && <button type="button" onClick={() => answer(r.id, "conflict")} className="shrink-0 h-8 px-3 rounded-full border border-[#333] text-[12.5px] font-bold text-white/75">Can't</button>}
                </>
              )}
            </div>
          ))}
          {list.length > 0 && <p className="m-0 mt-1 text-[12.5px] text-white/45">Anything to talk through goes to the event chat.</p>}
        </div>
      ),
    };
  };
  const engineerTabsFor = (which) => {
    const all = engineerTabs();
    if (outsideTech) return all; // Contact + Requests (job 549)
    return all.filter((t) => t.key === which || t.key === "requests");
  };
  const engineerSide = () => {
    const run = buildRunOfShow(gig);
    // Lighting covered by the audio engineer (job 205): one entry, "Audio + Lighting".
    const lightsToo = !!ei.lighting?.same_as_audio;
    const lightingFilled = !lightsToo && !!(ei.lighting?.contact_name || ei.lighting?.contact_phone || ei.lighting?.contact_email);
    const crew = [[lightsToo ? "Audio + Lighting" : "Audio", ei.audio], ...(lightsToo ? [] : [["Lighting", ei.lighting]])].filter(([, i]) => i && (i.contact_name || i.contact_phone || i.contact_email));
    return {
      body: (
        <>
          <SideLabel>WHAT THE CREW SEES{gig.date ? ` · ${shortDate(gig.date).toUpperCase()}` : ""}</SideLabel>
          <div className="bg-[#151515] border border-[#262626] rounded-[10px] p-4 flex flex-col gap-2">
            <div className="text-[22px] font-bold leading-tight">{[gig.venue, gigCity].filter(Boolean).join(", ") || "Venue not set yet"}</div>
            {vi.load_in_location && <div className="text-[14px] text-white/55 leading-snug">Load in at {vi.load_in_location}.</div>}
            {run.length > 0 ? (
              <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-y-1.5 mt-1 text-[16px]">
                {run.map((r, i) => (
                  <React.Fragment key={i}>
                    <span className="text-[13px]" style={{ fontFamily: SCENE_MONO, color: "rgba(255,255,255,0.6)" }}>{r.time || "--"}</span>
                    <span>{r.label}</span>
                  </React.Fragment>
                ))}
              </div>
            ) : (
              <p className="text-[14px] text-white/35">Times from the venue and artist show up here once they are filled in.</p>
            )}
          </div>
          <SideLabel className="mt-1">CREW ON THIS EVENT</SideLabel>
          <div className="bg-[#151515] border border-[#262626] rounded-[10px] p-4 flex flex-col gap-2">
            {crew.length === 0 && <p className="text-[14px] text-white/40">No audio or lighting contacts yet.</p>}
            {crew.map(([label, i]) => (
              <div key={label} className="text-[15px]">
                <span className="text-[12px] tracking-[0.12em] text-white/45" style={{ fontFamily: SCENE_MONO }}>{label.toUpperCase()}</span>
                <div className="font-semibold">{i.contact_name || "-"}</div>
                <div className="text-white/55 text-[14px]">{[i.contact_phone, i.contact_email].filter(Boolean).join(" · ")}</div>
                {/* Only audio on this event: "Also running lights" right here (job 207). */}
                {i === ei.audio && !lightingFilled && (lightsToo || !off) && (
                  <div className="mt-2">
                    <SameAsAudioCheck label="Also running lights" checked={lightsToo} disabled={off} color={color} onChange={(v) => p.updateEngineerRole("lighting", "same_as_audio", v)} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      ),
    };
  };

  // ======== MANAGER / ARTIST ========
  const DEFAULT_CHECKLIST = [
    ["Load-in time and dock", "Venue"], ["Soundcheck slot", "Venue"], ["Input list and stage plot sent", "Audio"],
    ["Set time and length", "Venue"], ["Hospitality rider accepted", "Venue"], ["Parking for van and trailer", "Venue"], ["Settlement contact on the night", "Venue"],
  ];
  const managerTabs = () => {
    const checklist = mi.checklist || [];
    const setItem = (i, k, v) => setMi("checklist", checklist.map((c, idx) => (idx === i ? { ...c, [k]: v } : c)));
    const guests = mi.guests || [];
    const setGuests = (list) => p.update("manager_info", { ...mi, guests: list, guest_list: list.filter((g) => g.name).map((g) => (num(g.plus) > 0 ? `${g.name} +${num(g.plus)}` : g.name)).join(", ") });
    const used = guests.reduce((a, g) => a + (g.name ? 1 + (num(g.plus) || 0) : 0), 0);
    // Who each guest is on the list for (job 304): the event's acts and fan page lineup.
    const guestArtists = template ? [] : [...new Set([...(gig.bands || []).map((b) => b.band_name), ...((gig.fan_page?.lineup) || []).map((a) => a.name)]
      .map((n) => String(n || "").trim()).filter(Boolean))];
    const guestsPdf = (style) => saveOrShare(guestListPdf({ kind: "guests", rows: guests, eventName: gig.event_name || gig.band_name || "Event", eventDate: gig.date || null, venue: gig.venue || null, style }));
    const setTimes = mi.set_times || {};
    const doneCount = checklist.filter((c) => c.done).length;
    return [
      {
        key: "contact", label: "Contact",
        summary: [mi.contact_name, mi.contact_title].filter(Boolean).join(" · ") || "Who's running the artist side",
        state: stateOf(countFilled([mi.contact_name, mi.contact_phone, mi.contact_email]), 3),
        render: () => (
          <>
            {/* No photo here (job 303): the circle on the web, and My Template's banner and circle. */}
            <Grid><In label="Name" value={mi.contact_name} onChange={(v) => setMi("contact_name", v)} disabled={off} /><In label="Title" value={mi.contact_title} onChange={(v) => setMi("contact_title", v)} disabled={off} placeholder="Manager, tour manager, member" /></Grid>
            <Grid><In label="Phone" value={mi.contact_phone} onChange={(v) => setMi("contact_phone", v)} disabled={off} /><In label="Email" value={mi.contact_email} onChange={(v) => setMi("contact_email", v)} disabled={off} /></Grid>
          </>
        ),
      },
      {
        key: "lineup", label: "Performers",
        summary: (gig.bands || []).length ? `${gig.bands.length} act${gig.bands.length === 1 ? "" : "s"}${Object.values(setTimes).some(has) ? " · set times in" : ""}` : "Acts, order, set times",
        state: (gig.bands || []).filter((b) => b.band_name).length === 0 ? "empty" : (gig.bands || []).every((b) => !b.band_name || has(setTimes[b.band_name])) ? "done" : "partial",
        render: () => (
          <>
            {/* One card per act (job 533, was a cramped table row): its spot
                and name on top, billing and length side by side, start time
                on its own line, then its stage plot, notes and members. */}
            <div className="flex flex-col gap-3">
              {(gig.bands || []).map((b, i) => {
                const move = (d) => { const list = [...gig.bands]; [list[i + d], list[i]] = [list[i], list[i + d]]; p.update("bands", list); };
                const tile = "rounded-[12px] bg-[#0b0b0b] border border-[#232323] px-3 pt-2 pb-2.5 flex flex-col gap-1.5 min-w-0";
                const cap = "text-[10px] tracking-[0.12em] text-white/45";
                const bare = "w-full bg-transparent text-white text-[16px] font-semibold outline-none disabled:opacity-100 placeholder:text-white/25 appearance-none";
                return (
                  <div key={i} className="rounded-[16px] border bg-[#121212] overflow-hidden" style={{ borderColor: color + "33" }}>
                    <div className="flex items-center gap-3 px-3.5 pt-3.5 pb-3">
                      <span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-[17px] font-bold tabular-nums" style={{ border: `2px solid ${color}`, color, background: color + "14" }} aria-label={`Spot ${i + 1}`}>{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <input value={b.band_name || ""} onChange={(e) => {
                          const old = b.band_name;
                          p.updateBand(i, "band_name", e.target.value);
                          if (old && has(setTimes[old])) { const t = { ...setTimes, [e.target.value]: setTimes[old] }; delete t[old]; setMi("set_times", t); }
                        }} disabled={!lineupEd} placeholder="Act name" aria-label="Act name"
                          className="w-full bg-transparent text-white text-[19px] font-bold leading-tight outline-none rounded-md disabled:opacity-100 placeholder:text-white/25 focus:bg-[#0b0b0b] focus:px-2 -mx-0 transition-[padding]" />
                        {((b.genre_tags || []).length > 0 || b.requested_order) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px] text-white/50">
                            {(b.genre_tags || []).length > 0 && <span className="truncate max-w-full">{b.genre_tags.join(", ")}</span>}
                            {b.requested_order && <span className="text-[10.5px] tracking-[0.08em]" style={{ fontFamily: SCENE_MONO }} title="Lineup position the act asked for">ASKED FOR #{b.requested_order}</span>}
                          </div>
                        )}
                      </div>
                      {lineupEd && (
                        <div className="shrink-0 flex items-center">
                          <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(-1)} className="w-9 h-9 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/5 disabled:opacity-20"><ArrowUp className="w-4 h-4" /></button>
                          <button type="button" aria-label="Move later" disabled={i === gig.bands.length - 1} onClick={() => move(1)} className="w-9 h-9 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/5 disabled:opacity-20"><ArrowDown className="w-4 h-4" /></button>
                          <button type="button" onClick={() => p.removeBand(i)} aria-label="Remove act" className="w-9 h-9 rounded-full flex items-center justify-center text-white/30 hover:text-red-400 hover:bg-white/5"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      )}
                    </div>
                    <div className="px-3.5 grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2">
                      <label className={tile}>
                        <span className={cap} style={{ fontFamily: SCENE_MONO }}>BILLING</span>
                        <select value={b.role || "N/A"} onChange={(e) => p.updateBand(i, "role", e.target.value)} disabled={!lineupEd} className={bare} aria-label="Billing">
                          {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                      </label>
                      <label className={tile}>
                        <span className={cap} style={{ fontFamily: SCENE_MONO }}>LENGTH</span>
                        <span className="flex items-baseline gap-1">
                          <input value={b.set_length_minutes || ""} onChange={(e) => p.updateBand(i, "set_length_minutes", e.target.value.replace(/[^0-9]/g, ""))} disabled={!lineupEd} placeholder="45" inputMode="numeric" className={`${bare} w-[3.2em]`} aria-label="Set length in minutes" />
                          <span className="text-[13px] text-white/45">min</span>
                        </span>
                      </label>
                    </div>
                    <div className="mx-3.5 mt-2 rounded-[12px] bg-[#0b0b0b] border border-[#232323] pl-3 pr-1.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
                      <span className={cap} style={{ fontFamily: SCENE_MONO }}>ON AT</span>
                      <TimeSelect value={setTimes[b.band_name]} onChange={(v) => setMi("set_times", { ...setTimes, [b.band_name]: v })} disabled={off || !b.band_name} color={color} label={b.band_name ? `${b.band_name} set time` : "Set time"} />
                    </div>
                    {/* Notes and the act's stage plot (job 280): the whole stage
                        lives on its own page, opened from Stage Plot. */}
                    <div className="mt-3 px-3.5 py-3 border-t border-[#1f1f1f] flex items-center gap-2 flex-wrap">
                      {/* The LD (job 433): the event's 3D stage with the act on it - tap to open. */}
                      {ldViewer && !template && <div className="w-full"><LdActStage act={b} rig={gig.lighting_rig || null} onOpen={() => setStageAt(i)} /></div>}
                      {!ldViewer && (stageEditable || hasStagePlot(b)) && (
                        <button type="button" onClick={() => setStageAt(i)} aria-label={`${b.band_name || "This act"}'s stage plot`}
                          className="h-10 px-3.5 rounded-[10px] border bg-black flex items-center gap-2 text-[13.5px] font-semibold" style={{ borderColor: G + "55", color: G }}>
                          <StageIcon className="w-5 h-5" />Stage Plot
                        </button>
                      )}
                      <ActNotesButton act={b} onClick={() => { setFxAct(i); setFxTarget(i); }} />
                      {(b.band_members || []).length > 0 && (
                        <span className="ml-auto text-[11px] tracking-[0.1em] text-white/45" style={{ fontFamily: SCENE_MONO }}>
                          {b.band_members.length} MEMBER{b.band_members.length === 1 ? "" : "S"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {(gig.bands || []).length === 0 && <p className="px-1 py-2 text-white/35 text-[15px]">No acts yet.</p>}
            </div>
            <AddButton color={color} disabled={!lineupEd} onClick={p.addBand}>Add an act</AddButton>
          </>
        ),
      },
      {
        key: "advance", label: "Advance checklist",
        summary: checklist.length ? `${doneCount} of ${checklist.length} confirmed` : "What's been confirmed with whom",
        state: checklist.length === 0 ? "empty" : doneCount === checklist.length ? "done" : "partial",
        render: () => (
          <>
            <p className="text-[15px] text-white/55 -mt-2">Tick each item once the other side confirms it.</p>
            <TableBox>
              {checklist.map((c, i) => (
                <div key={c.id || i} className="grid grid-cols-[28px_minmax(0,1fr)_130px_40px] gap-3 px-4 py-2 items-center" style={{ background: c.done ? "transparent" : "rgba(255,106,0,0.04)" }}>
                  <input type="checkbox" checked={!!c.done} onChange={(e) => setItem(i, "done", e.target.checked)} disabled={off} className="w-[18px] h-[18px]" style={{ accentColor: G }} aria-label={`Confirmed: ${c.label || "item"}`} />
                  <input value={c.label || ""} onChange={(e) => setItem(i, "label", e.target.value)} disabled={off} placeholder="What needs confirming" className={inputCls} aria-label="Checklist item" />
                  <select value={c.who || ""} onChange={(e) => setItem(i, "who", e.target.value)} disabled={off} className={inputCls} aria-label="Who confirms">
                    {["", "Venue", "Audio", "Lighting", "Artist"].map((w) => <option key={w} value={w}>{w || "Who"}</option>)}
                  </select>
                  {ed && <button type="button" onClick={() => setMi("checklist", checklist.filter((_, idx) => idx !== i))} aria-label="Remove item" className="p-2 text-white/30 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>}
                </div>
              ))}
              {checklist.length === 0 && <p className="px-4 py-4 text-white/35 text-[15px]">No checklist yet.</p>}
            </TableBox>
            <div className="flex gap-3 flex-wrap">
              <AddButton color={color} disabled={off} onClick={() => setMi("checklist", [...checklist, { id: uid(), label: "", who: "", done: false }])}>Add an item</AddButton>
              {ed && checklist.length === 0 && (
                <button type="button" onClick={() => setMi("checklist", DEFAULT_CHECKLIST.map(([label, who]) => ({ id: uid(), label, who, done: false })))} className="text-[15px] font-semibold text-white/75 hover:text-white px-3.5 py-2 rounded-lg border border-[#2a2a2a]">Start with the usual advance</button>
              )}
            </div>
            <Area label="Advancing notes" value={mi.advancing_notes} onChange={(v) => setMi("advancing_notes", v)} disabled={off} placeholder="Anything else agreed with the venue" />
          </>
        ),
      },
      {
        key: "travel", label: "Travel & lodging",
        summary: [mi.arrival_time && `Arrive ${mi.arrival_time}`, mi.hotel].filter(Boolean).join(" · ") || "Arrival, hotel, parking",
        state: stateOf(countFilled([mi.arrival_time, mi.hotel, mi.vehicle]), 3),
        render: () => (
          <>
            <Grid>{!template && <In label="Arrival time" value={mi.arrival_time} onChange={(v) => setMi("arrival_time", v)} disabled={off} placeholder="2:30 PM" />}<In label="Vehicle" value={mi.vehicle} onChange={(v) => setMi("vehicle", v)} disabled={off} placeholder="Sprinter van + 6x12 trailer" /></Grid>
            {!template && <In label="Hotel" value={mi.hotel} onChange={(v) => setMi("hotel", v)} disabled={off} placeholder="Hotel name, address, confirmation #" />}
            <Area label="Travel notes" value={mi.travel_notes} onChange={(v) => setMi("travel_notes", v)} disabled={off} placeholder="Flights, drive time from the last city, day after" />
          </>
        ),
      },
      {
        key: "guests", label: "Guest list",
        summary: guests.length ? `${used} on the list` : mi.guest_list || "Names for the door",
        state: guests.length || has(mi.guest_list) ? "done" : "empty",
        // Create PDF sits at the top beside Mark as done (job 305).
        headAction: () => (!template && guests.some((g) => g.name) ? (
          <>
            <button type="button" onClick={() => setGuestPdfOpen(true)} className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12px] font-bold tracking-[0.06em]" style={{ background: "#111", border: `1px solid ${color}88`, color }}>
              <FileText className="w-3.5 h-3.5" /> CREATE PDF
            </button>
            {guestPdfOpen && <PdfStyleSheet title="Guest list" eventName={gig.event_name || gig.band_name || ""} onCreate={guestsPdf} onClose={() => setGuestPdfOpen(false)} />}
          </>
        ) : null),
        render: () => (
          <>
            <TableBox>
              {guests.map((g, i) => (
                <div key={g.id || i} className={`grid ${guestArtists.length ? "grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_70px_40px]" : "grid-cols-[minmax(0,1fr)_90px_40px]"} gap-3 px-4 py-2 items-center`}>
                  <input value={g.name || ""} onChange={(e) => setGuests(guests.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))} disabled={off} placeholder="Name" className={inputCls} aria-label="Guest name" />
                  {guestArtists.length > 0 && (
                    <select value={g.artist || ""} onChange={(e) => setGuests(guests.map((x, idx) => (idx === i ? { ...x, artist: e.target.value } : x)))} disabled={off} className={`${inputCls} [color-scheme:dark]`} aria-label="Guest of">
                      <option value="">Guest of…</option>
                      {[...new Set([...guestArtists, ...(g.artist ? [g.artist] : [])])].map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                  )}
                  <input value={g.plus || ""} onChange={(e) => setGuests(guests.map((x, idx) => (idx === i ? { ...x, plus: e.target.value.replace(/[^0-9]/g, "") } : x)))} disabled={off} placeholder="+0" className={inputCls} aria-label="Plus ones" />
                  {ed && <button type="button" onClick={() => setGuests(guests.filter((_, idx) => idx !== i))} aria-label="Remove guest" className="p-2 text-white/30 hover:text-red-400"><Trash2 className="w-4 h-4" /></button>}
                </div>
              ))}
              {guests.length === 0 && <p className="px-4 py-4 text-white/35 text-[15px]">{mi.guest_list ? `Current list: ${mi.guest_list}` : "No guests yet."}</p>}
            </TableBox>
            <AddButton color={color} disabled={off} onClick={() => setGuests([...guests, { id: uid(), name: "", plus: "" }])}>Add a guest</AddButton>
          </>
        ),
      },
      {
        key: "merch", label: "Merch",
        summary: [mi.merch_table, mi.merch_seller].filter(Boolean).join(" · ") || "Table, seller, split",
        state: stateOf(countFilled([mi.merch_table, mi.merch_seller, mi.merch_split]), 3),
        render: () => (
          <>
            <Grid><In label="Table" value={mi.merch_table} onChange={(v) => setMi("merch_table", v)} disabled={off} placeholder="By the bar, 6ft table + power" /><In label="Seller" value={mi.merch_seller} onChange={(v) => setMi("merch_seller", v)} disabled={off} placeholder="Artist sells / venue seller" /></Grid>
            <Grid><In label="Split" value={mi.merch_split} onChange={(v) => setMi("merch_split", v)} disabled={off} placeholder="85 / 15 soft goods" /></Grid>
            <Area label="Merch notes" value={mi.merch_notes} onChange={(v) => setMi("merch_notes", v)} disabled={off} placeholder="Card reader, count-in and count-out times" />
          </>
        ),
      },
      // Set list (job 313): songs in order per act; Create PDF up top.
      ...(template ? [] : [{
        key: "setlist", label: "Set list",
        summary: (() => { const n = (mi.setlists || []).reduce((a, s) => a + (s.songs || []).filter((x) => x.kind !== "break" && x.title).length, 0); return n ? `${n} song${n === 1 ? "" : "s"}` : "Songs in order"; })(),
        state: (mi.setlists || []).some((s) => (s.songs || []).some((x) => x.kind !== "break" && x.title)) ? "done" : "empty",
        headAction: () => ((mi.setlists || []).some((s) => (s.songs || []).some((x) => x.kind !== "break" && x.title)) ? (
          <button type="button" onClick={() => setPdfMaker("setlist")} className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12px] font-bold tracking-[0.06em]" style={{ background: "#111", border: `1px solid ${color}88`, color }}>
            <FileText className="w-3.5 h-3.5" /> CREATE PDF
          </button>
        ) : null),
        render: () => (
          <SetListEditor acts={(gig.bands || []).map((b) => b.band_name).filter(Boolean)} setlists={mi.setlists} onChange={(v) => setMi("setlists", v)} editable={!off} color={color} />
        ),
      }]),
      docsTab(mi.documents, (docs) => setMi("documents", docs), "manager"),
      requestsTab("manager"),
    ];
  };

  const managerSide = () => {
    const run = buildRunOfShow(gig);
    const waiting = {};
    (mi.checklist || []).filter((c) => !c.done && c.label).forEach((c) => { const w = c.who || "Unassigned"; waiting[w] = (waiting[w] || 0) + 1; });
    const text = [`${gig.event_name || gig.band_name || "Show"} · ${gig.date ? shortDate(gig.date) : ""} · ${gig.venue || ""}`, ...run.map((r) => `${r.time || "--"}  ${r.label}`)].join("\n");
    // Acts in the lineup that don't have a start time yet still show, in
    // playing order, so the run of show is never just a blank box.
    const untimed = (gig.bands || []).filter((b) => b.band_name && !has((mi.set_times || {})[b.band_name]));
    const sideBtn = "self-start mt-1 text-[13px] font-semibold px-3 py-1.5 rounded-md border";
    return {
      body: (
        <>
          <SideLabel>RUN OF SHOW{gig.date ? ` · ${shortDate(gig.date).toUpperCase()}` : ""}</SideLabel>
          <div className="bg-[#151515] border border-[#262626] rounded-[10px] p-4 flex flex-col gap-2">
            {run.length > 0 && (
              <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-y-2 text-[16px]">
                {run.map((r, i) => (
                  <React.Fragment key={i}>
                    <span className="text-[13px]" style={{ fontFamily: SCENE_MONO, color: r.kind === "set" ? color : "rgba(255,255,255,0.55)" }}>{r.time || "--"}</span>
                    <span style={{ color: r.kind === "set" ? color : undefined, fontWeight: r.kind === "set" ? 700 : 400 }}>{r.label}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
            {untimed.length > 0 && (
              <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-y-2 text-[16px]">
                {untimed.map((b, i) => (
                  <React.Fragment key={b.band_name + i}>
                    <span className="text-[13px] text-white/30" style={{ fontFamily: SCENE_MONO }}>--:--</span>
                    <span className="min-w-0">
                      <span className="font-semibold text-white/75">{b.band_name}</span>
                      <span className="ml-2 text-[10px] tracking-[0.1em]" style={{ fontFamily: SCENE_MONO, color: AMBER }}>TIME NEEDED</span>
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}
            {!run.length && !untimed.length && (
              <p className="text-[14px] text-white/40">Add acts and set times in Performers. The venue's schedule and your arrival join them here.</p>
            )}
            {(untimed.length > 0 || !run.length) && active !== "lineup" && tabs.some((t) => t.key === "lineup") && (
              <button type="button" onClick={() => setActive("lineup")} className={sideBtn} style={{ color, borderColor: color + "66" }}>
                {untimed.length ? "Add set times" : "Open lineup"}
              </button>
            )}
          </div>
          <SideLabel className="mt-1">STILL WAITING ON</SideLabel>
          {Object.keys(waiting).length ? (
            Object.entries(waiting).map(([w, n]) => <SideRow key={w} left={`${w} · ${n} item${n === 1 ? "" : "s"}`} right="OPEN" rightColor={AMBER} />)
          ) : (mi.checklist || []).length ? (
            <p className="text-[14px] text-white/35">Everything on the checklist is confirmed.</p>
          ) : (
            <div className="flex flex-col gap-1">
              <p className="text-[14px] text-white/40">Nothing tracked yet. The advance checklist shows who still owes you an answer.</p>
              {ed ? (
                <button type="button" onClick={() => { setMi("checklist", DEFAULT_CHECKLIST.map(([label, who]) => ({ id: uid(), label, who, done: false }))); setActive("advance"); }}
                  className={`${sideBtn} border-[#2a2a2a] text-white/75 hover:text-white`}>Start the usual advance</button>
              ) : null}
            </div>
          )}
        </>
      ),
      action: run.length ? { label: copied === "run" ? "COPIED" : "COPY RUN OF SHOW", onClick: () => copy(text, "run") } : null,
    };
  };

  // Manager and Artist each get their half of the manager pages; Audio and
  // Lighting each get their own crew page. A template (one section saved
  // whole) still uses every page of its section.
  const MANAGER_PAGES = ["contact", "advance", "guests", "setlist", "documents", "requests"];
  const ARTIST_PAGES = ["lineup", "setlist", "travel", "merch", "requests"];
  const builders = {
    venue: venueTabs,
    manager: () => (template || combined ? managerTabs() : managerTabs().filter((t) => MANAGER_PAGES.includes(t.key))),
    band: () => managerTabs().filter((t) => ARTIST_PAGES.includes(t.key)),
    engineer: () => (template || combined ? engineerTabs() : engineerTabsFor("audio")),
    lighting: () => engineerTabsFor("lighting"),
  };
  const tplParts = template && role === "venue";
  const toggleInclude = (key) => {
    const ex = new Set(gig.template_exclude || []);
    if (ex.has(key)) ex.delete(key); else ex.add(key);
    p.update("template_exclude", [...ex]);
  };
  const includeToggle = (page) => {
    if (!tplParts || !page) return null;
    const on = !page.excluded;
    return (
      <button type="button" onClick={() => toggleInclude(page.key)} aria-pressed={on}
        className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full text-[11.5px] font-bold tracking-[0.08em]"
        style={on ? { color, border: `1px solid ${color}80`, background: `${color}14`, fontFamily: SCENE_MONO } : { color: "rgba(255,255,255,0.6)", border: "1px solid #333", fontFamily: SCENE_MONO }}>
        {on && <Check className="w-3.5 h-3.5" strokeWidth={3} />}{on ? "IN THIS TEMPLATE" : "LEFT OUT"}
      </button>
    );
  };
  const baseTabs = useMemo(
    () => {
      let list = builders[role]();
      if (template) {
        list = list.filter((t) => (TEMPLATE_TABS[role] || []).includes(t.key));
        if (role !== "venue") return list;
        // The venue picks which parts the template carries (job 185).
        const ex = new Set(gig.template_exclude || []);
        return list.map((t) => (ex.has(t.key) ? {
          ...t, excluded: true, state: "empty", summary: "Not in this template",
          render: () => <ExcludedPart label={t.label} onInclude={() => toggleInclude(t.key)} color={color} />,
        } : t));
      }
      // No Documents page on an event (job 171): files go in Paperwork's
      // Other section. Templates keep theirs (they have no Paperwork).
      list = list.filter((t) => t.key !== "documents");
      const extra = bizTabs();
      if (extra.length) {
        const at = list.findIndex((t) => t.key === "requests");
        list = at === -1 ? [...list, ...extra] : [...list.slice(0, at), ...extra, ...list.slice(at)];
      }
      // From the venue's / manager's My Template page (job 297): their names
      // and order for the pages, their own fields under a page, and their
      // own sections as pages.
      const secKey = role === "venue" ? "venue_info" : role === "manager" ? "manager_info" : null;
      const sec = secKey ? gig[secKey] || {} : {};
      if (secKey && (sec.layout || (sec.custom_sections || []).length)) {
        const own = Array.isArray(sec.custom_sections) ? sec.custom_sections : [];
        const names = sec.layout?.names || {};
        const order = sec.layout?.order || [];
        const setOwn = (id, fields) => p.update(secKey, { ...(gig[secKey] || {}), custom_sections: own.map((c) => (c.id === id ? { ...c, fields } : c)) });
        list = list.map((t) => {
          const x = own.find((c) => c.part === t.key);
          const named = names[t.key] ? { ...t, label: names[t.key] } : t;
          if (!x) return named;
          return { ...named, render: () => (<>{t.render()}<div className="mt-5 pt-4 border-t border-[#262626]"><CustomFieldsView fields={x.fields} edit={ed} color={color} heading="YOUR OWN FIELDS" onChange={(f) => setOwn(x.id, f)} /></div></>) };
        });
        const ownPages = own.filter((c) => !c.part).map((c) => {
          const n = (c.fields || []).filter((f) => f.value !== undefined && f.value !== null && String(f.value).trim() !== "").length;
          return {
            key: `own_${c.id}`, label: c.name || "Your section", summary: n ? `${n} of ${(c.fields || []).length} filled` : "Not filled in",
            state: n === 0 ? "empty" : n < (c.fields || []).length ? "partial" : "done",
            render: () => <CustomFieldsView fields={c.fields || []} edit={ed} color={color} onChange={(f) => setOwn(c.id, f)} />,
          };
        });
        const at = list.findIndex((t) => t.key === "requests");
        list = at === -1 ? [...list, ...ownPages] : [...list.slice(0, at), ...ownPages, ...list.slice(at)];
        if (order.length) {
          const pos = (t) => { const k = t.key.startsWith("own_") ? t.key.slice(4) : t.key; const i = order.indexOf(k); return i === -1 ? 1000 : i; };
          list = list.map((t, i) => ({ t, i })).sort((a, b) => (pos(a.t) - pos(b.t)) || (a.i - b.i)).map(({ t }) => t);
        }
      }
      // Tasks aren't a page of the profile any more: they live in the Tasks
      // feature in the web's corner, which opens the event's task page
      // (/gig/tasks, Oct 21).
      // Schedule is a feature box in the web's corner on every profile (job
      // 212): the venue's own Schedule & curfew page moves there; everyone
      // else gets the event's run of show, read-only.
      if (outsideTech) {
        // No Schedule on the Audio / Lighting web for venues and acts (job 549).
      } else if (list.some((t) => t.key === "schedule")) {
        list = list.map((t) => (t.key === "schedule" ? { ...t, feature: true } : t));
      } else {
        const run = buildRunOfShow(gig);
        list = [...list, {
          key: "schedule", label: "Schedule", feature: true, viewOnly: true,
          summary: run.length ? `${run.length} time${run.length === 1 ? "" : "s"}` : "No times yet",
          state: run.length ? "done" : "empty",
          render: () => <ScheduleView gig={gig} color={color} />,
        }];
      }
      // A page marked done counts as done (job 148).
      return list.map((t) => (isPageMarkedDone(role, gig, t.key) ? { ...t, state: "done", marked: true } : t));
    },
    // The pages' render() reads p (e.g. which acts are expanded), so the
    // list is rebuilt when those change too (job 148: the Members dropdown).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [role, combined, gig, ed, p.canEdit, lineupEd, biz, p.expandedBands, p.iemMonitorColors, advRows, advKey, stageEditable, answered, outsideTech]
  );
  const [active, setActiveRaw] = useState(initialTab || null);
  // Several acts (job 494): the Artist / Management web opens a web of the
  // acts first. Each act opens its own pages; "All acts" is the Artist /
  // Management web as it was (lineup order, guest list, documents...). With
  // one act none of this shows.
  const multiAct = !template && (role === "manager" || role === "band") && isMultiAct(gig);
  const [actWeb, setActWeb] = useState("acts"); // "acts" | "all" | an act's index in gig.bands
  const level = multiAct ? actWeb : "all";
  const goLevel = (lv) => { setActWeb(lv); setActiveRaw(null); };
  const setActive = (k) => {
    if (multiAct && level === "acts" && k) {
      if (k === "all_acts") { goLevel("all"); return; }
      const hit = /^act:(\d+)$/.exec(k);
      if (hit) { goLevel(Number(hit[1])); return; }
    }
    setActiveRaw(k);
  };
  const actIdx = typeof level === "number" && has((gig.bands || [])[level]?.band_name) ? level : null;
  const actBand = actIdx !== null ? gig.bands[actIdx] : null;
  const actTimes = (gig.manager_info || {}).set_times || {};
  const tabs = !multiAct || level === "all" || (typeof level === "number" && !actBand) ? baseTabs
    : level === "acts"
      ? actLevelTabs({ gig, renderList: () => <ActsList gig={gig} color={color} onOpen={(i) => goLevel(i)} onAll={() => goLevel("all")} /> })
      : actPageTabs({
        gig, i: actIdx, color, edit: lineupEd, editTimes: !off, canPay: !!biz?.can_view, ui: { In, Grid },
        update: (field, v) => p.updateBand(actIdx, field, v),
        rename: (v) => {
          const old = actBand.band_name;
          p.updateBand(actIdx, "band_name", v);
          if (old && has(actTimes[old])) { const t = { ...actTimes, [v]: actTimes[old] }; delete t[old]; setMi("set_times", t); }
        },
        setSetTime: (v) => setMi("set_times", { ...actTimes, [actBand.band_name]: v }),
        openStage: () => setStageAt(actIdx),
        openNotes: () => { setFxAct(actIdx); setFxTarget(actIdx); },
      });
  // Picked again from the event web: back to the acts (or straight to an
  // All acts page the event web asked for).
  useEffect(() => {
    if (!focus?.n) return;
    setActWeb(focus.key && baseTabs.some((t) => t.key === focus.key) ? "all" : "acts");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);
  // "pages" layout (the event's main space): this profile is one dropdown, its
  // pages are dropdowns inside it. The web is only a way to reach them.
  const [blockOpen, setBlockOpen] = useState(!!defaultOpen);
  const blockRef = useRef(null);
  const rowRefs = useRef({});
  const reveal = (key) => {
    setBlockOpen(true);
    // Desktop: tapping the open page's circle again goes back to the page
    // list (there's no "All pages" button any more, job 169).
    if (solo && key && key === active) { setActive(null); return; }
    if (key) setActive(key);
    setTimeout(() => {
      const el = (key && rowRefs.current[key]) || blockRef.current;
      el?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }, 60);
  };
  useEffect(() => {
    if (layout !== "pages" || !focus || !focus.n) return;
    // Solo (desktop): the profile's circle shows its page list, a page shows that page.
    if (solo) { setBlockOpen(true); setActive(focus.key || null); return; }
    reveal(focus.key || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);
  // The task summary, for this workspace's tasks (claim / let go / done /
  // details go through useRoleProfile, so the event web refreshes too).
  const openTask = openTaskId ? (gig.tasks || []).find((t) => t.id === openTaskId) : null;
  // Venue and Manager can fill their section from a saved template; it only
  // changes the screen until the section's Save.
  // Artist (job 125): an Artist template goes into the lineup as that act
  // (fills the act with the same name, or an empty one, else adds it).
  const canLoadTpl = ed && !template && !!p.user && (role === "venue" || role === "manager" || role === "band");
  const loadArtistAct = (n, data) => {
    const act = artistFromTemplate(n, data);
    const bands = [...(gig.bands || [])];
    const key = String(act.band_name || "").trim().toLowerCase();
    let i = bands.findIndex((b) => key && String(b.band_name || "").trim().toLowerCase() === key);
    if (i === -1) i = bands.findIndex((b) => !String(b.band_name || "").trim());
    if (i === -1) bands.push({ role: "N/A", ...act, sort_order: bands.length });
    else bands[i] = { ...bands[i], ...act };
    p.update("bands", bands);
  };
  // Venue (job 185): pick the parts, then load. Pages change on screen
  // (SAVE keeps them); the deal and an existing link's questions save now.
  const [venueLoad, setVenueLoad] = useState(null);
  const [loadNote, setLoadNote] = useState("");
  const loadVenueParts = async (parts, { linkExists }) => {
    const { name, data } = venueLoad;
    const sec = data?.section || {};
    applyTemplate("venue", data, gig, p.update, parts);
    const notes = [];
    try {
      if (parts.has("deal") && sec.tpl_deal && gig.id && !String(gig.id).startsWith("tpl_")) {
        const cur = biz?.deal;
        if (!cur || cur.status === "draft") {
          await saveDeal(gig.id, { ...(cur?.terms || {}), ...dealTermsFromTemplate(sec.tpl_deal) }, "draft");
          await reloadBiz();
          notes.push("The deal is saved as a draft on Paperwork.");
        }
      }
      // Task presets become this event's tasks (only the event owner can add tasks).
      const presets = (sec.task_presets || []).filter((t) => String(t.title || "").trim());
      const tok = p.token || gig.share_token;
      if (parts.has("task_presets") && presets.length && tok) {
        const have = new Set((gig.tasks || []).map((t) => `${t.section}|${String(t.title || "").trim().toLowerCase()}`));
        const added = [];
        let refused = false;
        for (const t of presets) {
          const sectionKey = t.section === "engineer" ? "engineer" : "manager";
          const title = String(t.title).trim();
          if (have.has(`${sectionKey}|${title.toLowerCase()}`)) continue;
          const { data: row, error } = await supabase.rpc("add_gig_task", { p_token: tok, p_section: sectionKey, p_title: title, p_due_date: presetDue(gig.date, t.days_before) });
          if (error) { console.error(error); refused = true; break; }
          let task = row;
          if (t.kind === "upload" && row?.id) {
            const { data: setUp, error: kErr } = await supabase.rpc("set_gig_task_setup", { p_token: tok, p_task_id: row.id, p_kind: "upload", p_spec: {} });
            if (kErr) console.error(kErr); else if (setUp?.id) task = setUp;
          }
          added.push(task);
        }
        if (added.length) { p.update("tasks", [...(gig.tasks || []), ...added]); notes.push(`${added.length} task${added.length === 1 ? "" : "s"} added.`); }
        if (refused) notes.push("Only the event owner can add tasks.");
      }
      if (parts.has("advance") && gig.date && (sec.advance_steps || []).length) {
        const r = await scheduleAdvance(gig.id, gig.date, sec.advance_steps);
        if (r.added) notes.push(`${r.added} advance step${r.added === 1 ? "" : "s"} scheduled.`);
        if (r.past) notes.push(`${r.past} already past, left out.`);
        setAdvKey((k) => k + 1);
      }
      if (parts.has("event_link") && linkExists && sec.event_link_setup?.asks?.length) {
        await saveEventLink(gig.id, { blocks: [], asks: sec.event_link_setup.asks, message: sec.event_link_setup.message || "" });
        notes.push("The link's questions are updated.");
      }
    } catch (e) {
      console.error(e);
      notes.push("Couldn't save the deal or link part. Try loading it again.");
    }
    setVenueLoad(null);
    setLoadNote(notes.join(" "));
    setTplLoaded(name);
  };
  const venueLoadSheet = venueLoad ? (
    <VenueLoadSheet name={venueLoad.name} data={venueLoad.data} gig={gig} deal={biz?.deal || null} color={color}
      onClose={() => setVenueLoad(null)} onLoad={loadVenueParts} />
  ) : null;
  const tplPicker = canLoadTpl ? (
    <>
      {venueLoadSheet}
      <LoadTemplateButton category={role === "band" ? "artist" : role} hideTrigger open={tplOpen} onOpenChange={setTplOpen}
        onLoad={(n, data) => { if (role === "band") { loadArtistAct(n, data); setTplLoaded(n); } else if (role === "venue") setVenueLoad({ name: n, data }); else { applyTemplate(role, data, gig, p.update); setTplLoaded(n); } }} />
      {tplLoaded && createPortal(
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[95] px-4 py-2.5 rounded-xl bg-[#111] border border-[#2a2a2a] text-[14px] text-white shadow-[0_12px_30px_rgba(0,0,0,0.6)]">
          Loaded <b>{tplLoaded}</b>. Press Save to keep it.{loadNote ? ` ${loadNote}` : ""}
        </div>, document.body)}
    </>
  ) : null;
  const taskSheet = openTask ? (
    <TaskSheet
      task={openTask}
      color={ROLE_COLOR[openTask.section] || color}
      label={SECTION_NAME[openTask.section] || openTask.section}
      userId={p.user?.id}
      signedIn={!!p.user}
      isOwner={!!p.permissions?.is_owner}
      canWork={openTask.section === "engineer" ? !!p.canEditSection?.("engineer") || !!p.canEditSection?.("lighting") : !!p.canEditSection?.(openTask.section)}
      onClose={() => setOpenTaskId(null)}
      onClaim={async () => { await p.claimTask(openTask.id, true); if (openTask.section === section) setActive("tasks"); }}
      onRelease={() => p.claimTask(openTask.id, false)}
      onDone={async () => { await p.markTaskDone(openTask.id, true); setOpenTaskId(null); }}
      onSaveDetails={(d) => p.setTaskDetails(openTask.id, d)}
      onSaveDue={p.setTaskDueDate ? (d) => p.setTaskDueDate(openTask.id, d) : undefined}
      shareToken={p.token || null}
      onChanged={(d) => p.mergeTask?.(openTask.id, d)}
    />
  ) : null;
  const current = tabs.find((t) => t.key === active) || tabs.find((t) => t.key === "tasks" && t.state === "partial") || tabs[0];
  const side = template ? templateSide(role, color) : role === "venue" ? venueSide() : (role === "engineer" || role === "lighting") ? engineerSide() : managerSide();
  // Load a saved template into this event / save this section as one.
  const templateTools = ed && !template && p.user && role !== "engineer" && role !== "lighting" && role !== "band" ? (
    <TemplateTools role={role} color={color} gig={gig} update={p.update} userId={p.user.id} onLoadVenue={role === "venue" ? (n, data) => setVenueLoad({ name: n, data }) : null} />
  ) : null;
  // Requests and Paperwork are running lists, not fields to fill: left out of
  // the FILLED count, same as the event's progress (profileProgress.js).
  const counted = (list) => list.filter((t) => !t.excluded && !t.viewOnly && t.key !== "requests" && t.key !== "tasks" && t.key !== "paperwork" && (template || t.key !== "event_link") && t.key !== "advance_sched");
  const doneTabs = counted(tabs).filter((t) => t.state === "done").length;
  const totalTabs = counted(tabs).length;
  const dateLabel = gig.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "";

  // The other company sections on this event, as simple progress lines.
  const included = () => true;
  const others = template ? [] : COMPANY_ROLES.filter((r) => r !== role && included(r)).map((r) => {
    const parts = counted(builders[r]());
    const openReqs = (gig.requirements || []).filter((q) => q.section === SECTION_OF[r] && q.status !== "confirmed").length;
    return { role: r, done: parts.filter((t) => t.state === "done").length, total: parts.length, openReqs, mine: !!p.canEditSection?.(SECTION_OF[r]) };
  });
  // Everything that's waiting on the person looking: open tasks the owner
  // pointed at any section they hold.
  const mySections = COMPANY_ROLES.filter((r) => p.canEditSection?.(SECTION_OF[r]));
  const neededFromMe = (gig.tasks || []).filter((t) => t.status !== "done" && mySections.includes(t.section));

  // Features (DCAs) sit in the web's four corners; empty corners are open
  // slots. Tasks are not a feature here: they open from the TASKS icon in the
  // event header (next to the fan page ticket), which carries your count.
  const [linksOpen, setLinksOpen] = useState(false);
  const linksOn = !template && isDesktopNow() && !!p.user && !!gig.id && (role === "engineer" || role === "lighting");
  const linksSheet = linksOpen && <EventLinksSheet gig={gig} user={p.user} isOwner={!!p.permissions?.is_owner} color={color} onClose={() => setLinksOpen(false)} />;
  // FX / Artist Notes (job 205), over the Performers page and the stage page.
  const fxSheet = fxTarget !== null && (
<FxNotesWindow
                acts={gig.bands || []}
                target={fxTarget}
                onTarget={setFxTarget}
                showNotes={fxShowDraft ?? (ei.show_notes || "")}
                onShowNotes={p.canEditSection?.("engineer") ? (v) => setFxShowDraft(v) : null}
                onActNotes={lineupEd ? (i, v) => { const list = [...(gig.bands || [])]; list[i] = { ...list[i], general_notes: v, artist_fx_notes: [] }; p.update("bands", list); setFxActsDirty(true); } : null}
                onSave={async () => {
                  // Desktop pages save one section at a time, so the notes
                  // window saves its own: General -> Audio / Lighting (from the
                  // latest engineer_info), act notes -> the lineup.
                  setFxSaving(true);
                  try {
                    if (fxShowDraft !== null) {
                      const { data: fresh } = await supabase.rpc("get_shared_gig", { p_token: p.token });
                      const cur = (fresh?.engineer_info && typeof fresh.engineer_info === "object") ? fresh.engineer_info : ei;
                      const next = { ...cur, show_notes: fxShowDraft };
                      const { error } = await supabase.rpc("update_gig_section", { p_token: p.token, p_section: "engineer", p_updates: next });
                      if (error) throw error;
                      p.update("engineer_info", next);
                      setFxShowDraft(null);
                    }
                    if (fxActsDirty) {
                      const { error } = await supabase.rpc("update_shared_gig", { p_token: p.token, p_updates: { bands: gig.bands || [], _bands_loaded: gig._bands_loaded } });
                      if (error) throw error;
                      setFxActsDirty(false);
                    }
                    setFxSaved(true); setTimeout(() => setFxSaved(false), 1800);
                  } catch (e) { console.error(e); }
                  setFxSaving(false);
                }}
                saving={fxSaving}
                saved={fxSaved}
                actOnly={fxAct}
                onActPatch={lineupEd ? (i, patch) => { p.update("bands", (gig.bands || []).map((b, k) => (k === i ? { ...b, ...patch } : b))); setFxActsDirty(true); } : null}
                onClose={() => { setFxTarget(null); setFxAct(null); setFxShowDraft(null); }}
              />
  );
  // The full stage plot page (job 278). Whoever can edit the lineup edits
  // members there (each change saved straight away, onto the latest lineup
  // so nobody else's edits are lost); Audio / Lighting crew can move people.
  const stageSheet = stageAt !== null && !template && (role === "lighting" || ldViewer ? (
    // The LD: the event's 3D stage with the act and its cues (job 383).
    <LdStageWindow acts={gig.bands || []} start={stageAt} rig={gig.lighting_rig || null} onClose={() => setStageAt(null)} />
  ) : (
    <StagePlotView
      acts={gig.bands || []}
      event={template ? null : gig}
      start={stageAt}
      onClose={() => setStageAt(null)}
      token={p.token || null}
      onActs={(bands) => bands.forEach((b, k) => syncMembers(k, b.band_members || []))}
      onEditMembers={stageEditable ? saveActMembers : null}
      busColors={p.iemMonitorColors || null}
      onOpenNotes={(i) => { setFxAct(i); setFxTarget(i); }}
      rig={gig.lighting_rig || null}
    />
  ));
  // Pages opened from a feature button stay off the web and the page cards.
  const webTabs = tabs.filter((t) => !t.feature);
  const eventFormOn = tabs.some((t) => t.key === "event_link" && t.feature);
  const scheduleOn = tabs.some((t) => t.key === "schedule" && t.feature);
  const pdfsOn = !template && !!gig.id && (role === "venue" || role === "manager" || role === "band");
  const tplHeadBtn = canLoadTpl && pdfsOn ? (
    <button type="button" onClick={() => setTplOpen(true)} className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12px] font-bold tracking-[0.06em] text-white/80 hover:text-white" style={{ background: "#111", border: "1px solid #ffffff44" }}>
      <FolderOpen className="w-3.5 h-3.5" /> LOAD TEMPLATE
    </button>
  ) : null;
  // Create PDFs -> the event's Paperwork, under Other (job 319). Since job
  // 171 the event's files live in Paperwork; the old Documents lists aren't
  // shown anywhere, so PDFs added there seemed to vanish. Same as the phone.
  const addPdfToDocs = async (file) => {
    // Never hang (job 316): give up after 30 seconds and say so.
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timed out")), 30_000));
    try {
      await Promise.race([fileRecord(gig.id, { kind: "other", title: file.name.replace(/\.pdf$/i, ""), file }), timeout]);
      return true;
    } catch (e) { console.error(e); return false; }
  };
  // Pin to board (job 314): this profile's pins, saved with its own info.
  const ownPinList = (role === "venue" ? gig.venue_info?.pins : mi.pins) || [];
  // Saved straight away (job 319) so the board shows it without SAVE.
  // Toggled against the latest saved list (job 73, 2026-11-13), so a second
  // pin made before the first one saved doesn't erase it.
  const togglePin = async (type) => {
    const list = Array.isArray(ownPinList) ? ownPinList : [];
    const pinning = !list.some((x) => x.type === type);
    const apply = (cur) => {
      const l = (Array.isArray(cur) ? cur : []).filter((x) => x && x.type !== type);
      return pinning ? [...l, { type, at: new Date().toISOString() }] : l;
    };
    if (p.saveField) {
      try { await p.saveField(role === "venue" ? "venue_info" : "manager_info", "pins", apply); }
      catch (e) { console.error(e); }
    } else if (role === "venue") setVi("pins", apply(list)); else setMi("pins", apply(list));
  };
  const pdfSheet = pdfMaker && pdfsOn ? (
    <PdfMaker gig={gig} role={role} color={color} runOfShow={buildRunOfShow(gig)} canRsvps={role === "manager" && !!onOpenFanPage}
      ownPins={(Array.isArray(ownPinList) ? ownPinList : []).map((x) => x.type)} onTogglePin={ed ? togglePin : null}
      onAddToDocs={ed && gig.id ? addPdfToDocs : null} docsLabel="Add to the event's Paperwork (Other)"
      initial={typeof pdfMaker === "string" ? pdfMaker : null} onClose={() => setPdfMaker(null)} />
  ) : null;
  const featureDcas = [
    eventFormOn ? { key: "event_form", label: "Event Form", color, onClick: () => (layout === "pages" ? reveal("event_link") : setActive("event_link")) } : null,
    scheduleOn ? { key: "schedule", label: "Schedule", color, onClick: () => (layout === "pages" ? reveal("schedule") : setActive("schedule")) } : null,
    role === "band" && ed && gig.id ? { key: "dj", label: "DJ Tools", color: "#FDE047", onClick: () => (onOpenDj ? onOpenDj() : navigate(`/dj?show=${gig.id}`)) } : null,
    role === "manager" && onOpenFanPage ? { key: "fan", label: "Fan page", color: "#E4E0FF", onClick: onOpenFanPage } : null,
    // Create PDFs (job 313) takes the bottom right on Venue / Artist /
    // Manager; Load template moves to the page header there (tplHeadBtn).
    pdfsOn ? { key: "pdfs", label: "Create PDFs", color, corner: 3, iconSize: 28, icon: <FileText className="w-full h-full" />, onClick: () => setPdfMaker(true) } : null,
    canLoadTpl && !pdfsOn ? { key: "tpl", label: "Load template", color: "#FFFFFF", onClick: () => setTplOpen(true) } : null,
    // Links (desktop, Audio / Lighting web): this event's intake links, which
    // on desktop live here instead of in Settings (Oct 26).
    linksOn ? { key: "links", label: "Links", color: "#60A5FA", onClick: () => setLinksOpen(true) } : null,
    // Stage plot (job 278): the Audio web's bottom right corner opens the
    // acts' full stage plot page.
    role === "engineer" && !template && (stageEditable || (gig.bands || []).some(hasStagePlot))
      ? { key: "stage", label: "Stage plot", color: G, corner: outsideTech ? 1 : 3, icon: <StageIcon className="w-full h-full" />, onClick: () => setStageAt(0) } : null,
  ].filter(Boolean);

  // Mark as done (job 148): on every page you can edit. Done pages light up
  // on the web; tap again to undo.
  const [markBusy, setMarkBusy] = useState(null);
  const markDoneBtn = (page) => {
    if (!ed || template || !p.markPage || !page || page.key === "tasks" || page.noMark) return null;
    const on = !!page.marked;
    const toggle = async () => {
      setMarkBusy(page.key);
      try { await p.markPage(role, page.key, !on); } catch (e) { console.error(e); }
      setMarkBusy(null);
    };
    return (
      <button type="button" onClick={toggle} disabled={markBusy === page.key} aria-pressed={on}
        className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[12px] font-bold tracking-[0.06em] disabled:opacity-60"
        style={on ? { background: G + "1f", border: `1px solid ${G}`, color: G } : { background: "#111", border: "1px solid #333", color: "rgba(255,255,255,0.8)" }}
      >
        <Check className="w-3.5 h-3.5" strokeWidth={3} />
        {markBusy === page.key ? "..." : on ? "DONE" : "MARK AS DONE"}
      </button>
    );
  };

  // The profile's own picture (job 147): set from the center of its web.
  const photoControl = ed && !template && p.savePhoto ? (
    <SectionPhotoButton
      value={ownSectionPhoto(role, gig)}
      onSave={(url) => p.savePhoto(role, url)}
      color={color}
      label={ROLE_TITLE[role].toLowerCase()}
    />
  ) : null;

  // The middle of the web: the act when one is open (job 494).
  const actCount = actsOf(gig).length;
  const webTitle = actBand ? actBand.band_name : roleTitle;
  const webSub = !multiAct ? (ed ? "CAN EDIT" : "VIEW ONLY")
    : level === "acts" ? `${actCount} ACTS`
    : level === "all" ? "ALL ACTS"
    : (actBand?.role && actBand.role !== "N/A" ? actBand.role.replace("Performer/Group", "Performer").toUpperCase() : "ACT");
  const webImage = actBand ? actBand.photo_url || "" : sectionPhoto(role, gig);
  const webBack = multiAct && level !== "acts" ? () => goLevel("acts") : onBack;
  const webPhotoCtl = multiAct && level !== "all" ? null : photoControl;
  const webDcas = actBand ? [] : featureDcas;

  // Inside an act or All acts: a way back to the acts in the page lists (job 494).
  const actsBackRow = multiAct && level !== "acts" ? (
    <button type="button" onClick={() => goLevel("acts")} className="flex items-center gap-2 min-h-[44px] px-3 rounded-xl border text-left" style={{ borderColor: color + "55", color }}>
      <ArrowLeft className="w-4 h-4 shrink-0" />
      <span className="min-w-0 truncate text-[15px] font-semibold">{actBand ? `All the acts · now ${actBand.band_name}` : "All the acts · now All acts"}</span>
    </button>
  ) : null;

  // One page's fields by themselves: My Template's section sheet edits them
  // in place (job 303), with no tabs, header or save button around them.
  if (onlyTab) {
    const t = tabs.find((x) => x.key === onlyTab);
    return t ? <div className="flex flex-col gap-3">{t.render()}</div> : null;
  }

  if (layout === "pages") {
    const dotColor = { done: G, partial: AMBER, empty: "rgba(255,255,255,0.22)" };
    const web = webSlot
      ? createPortal(
          <ProfileWeb
            color={color}
            title={webTitle}
            sub={webSub}
            tabs={webTabs}
            activeKey={active}
            onPick={(k) => reveal(k)}
            dcas={webDcas}
            onBack={webBack}
            leaving={leaving}
            home={{ title: gig.event_name || gig.band_name, imageUrl: homeIcon || gig.icon_url, eventType: gig.event_type, onClick: onBack }}
            imageUrl={webImage}
            photoControl={webPhotoCtl}
            emptySlots={!outsideTech}
          />,
          webSlot
        )
      : null;
    // Desktop: the web picks what shows here. A profile shows its page list;
    // a page shows on its own, with a way back to the list.
    if (solo) {
      const page = tabs.find((t) => t.key === active) || null;
      // Save at the top of every profile board (job 128, just "SAVE"), pinned while you
      // scroll; the one at the bottom stays for long pages.
      const topSave = ed ? (
        <button type="button" onClick={p.handleSave} disabled={p.saving} className="shrink-0 px-4 py-2 rounded-[10px] text-[13px] font-bold tracking-[0.06em] disabled:opacity-60" style={{ background: G, color: "#0d0d0d" }}>
          {p.saved ? "SAVED ✓" : p.saving ? "SAVING..." : "SAVE"}
        </button>
      ) : null;
      // Status, Mark as done and SAVE sit in the profile's header box on the
      // event web (headSlot, job 169); without one they're a bar on top.
      // No "All pages" button: the web around the profile picks the page.
      const headBar = (controls) => (headSlot
        ? createPortal(<div className="flex items-center gap-2.5" style={{ fontFamily: SCENE_FONT }}>{controls}</div>, headSlot)
        : <div className="sticky top-0 z-20 -mx-5 px-5 py-2 -mt-2 flex items-center justify-end gap-3 bg-[#151515]">{controls}</div>);
      return (
        <>
          {web}
          {taskSheet}{tplPicker}{linksSheet}{fxSheet}{stageSheet}{pdfSheet}
          <div ref={blockRef} className="text-white flex flex-col gap-3" style={{ fontFamily: SCENE_FONT }}>
            {page ? (
              <>
                {headBar(
                  <>
                    {/* No page status in the header (job 305); a page's own button
                        (e.g. the guest list's Create PDF) sits by Mark as done. */}
                    {multiAct && level !== "all" ? null : tplHeadBtn}
                    {page.headAction?.()}
                    {markDoneBtn(page)}
                    {topSave}
                  </>
                )}
                <h2 className="text-[26px] font-bold leading-none">{page.label}</h2>
                <div className="flex flex-col gap-4 min-w-0 overflow-x-auto pt-2 -mt-2">
                  {page.key === "tasks" || page.key === "house_gear" ? page.render() : <fieldset disabled={!ed} className="contents">{page.render()}</fieldset>}
                </div>
              </>
            ) : (
              <>
                {headBar(
                  <>
                    {topSave}
                  </>
                )}
                {actsBackRow}
                {/* Two cards a row, each with an icon for what's on the page (job 168). */}
                <div className="grid gap-2" style={{ gridTemplateColumns: wide ? "repeat(3, minmax(0, 1fr))" : "repeat(auto-fill, minmax(220px, 1fr))" }}>
                  {webTabs.map((t) => {
                    const Icon = PAGE_ICONS[t.key] || FileText;
                    return (
                      <button key={t.key} type="button" onClick={() => setActive(t.key)} className="relative min-w-0 flex items-center gap-2.5 pl-2.5 pr-3 py-2.5 rounded-xl border border-[#232323] bg-[#151515] hover:border-white/25 text-left">
                        <span className={`w-9 h-9 shrink-0 ${t.imageUrl || t.place ? "rounded-full overflow-hidden" : "rounded-[9px]"} flex items-center justify-center`} style={{ background: color + "1a", color }}>
                          {t.imageUrl ? <img src={t.imageUrl} alt="" className="w-full h-full object-cover" /> : t.place ? <span className="text-[15px] font-bold">{t.place}</span> : <Icon className="w-[18px] h-[18px]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold leading-tight truncate pr-3">{t.label}</span>
                          {t.summary && <span className="block text-[12px] text-white/40 leading-tight truncate mt-0.5">{t.summary}</span>}
                        </span>
                        <span className="absolute top-2 right-2 w-2 h-2 rounded-full" style={{ background: dotColor[t.state] || dotColor.empty }} aria-label={t.state === "done" ? "Done" : t.state === "partial" ? "In progress" : "Not started"} />
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </>
      );
    }
    return (
      <>
        {web}
        {taskSheet}{tplPicker}{linksSheet}{fxSheet}{stageSheet}{pdfSheet}
        <div ref={blockRef} className="rounded-2xl bg-[#111] text-white" style={{ fontFamily: SCENE_FONT, border: `1px solid ${selected ? color + "99" : "#1f1f1f"}`, boxShadow: selected ? `0 0 0 1px ${color}33, 0 0 18px ${color}22` : undefined, scrollMarginTop: 12 }}>
          <div className="flex items-center gap-1 pr-2">
            <button type="button" onClick={() => setBlockOpen((o) => !o)} aria-expanded={blockOpen} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3.5 text-left">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
              <span className="min-w-0 flex-1">
                <span className="block text-[19px] font-bold leading-none tracking-wide truncate" style={{ color: blockOpen || selected ? color : undefined }}>{roleTitle}</span>
              </span>
              <ChevronDown className="w-4 h-4 shrink-0 text-white/40 transition-transform" style={{ transform: blockOpen ? "rotate(180deg)" : undefined }} />
            </button>
            {onInvite && (
              <button type="button" onClick={onInvite} aria-label={`Invite to ${roleTitle}`} className="shrink-0 flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-full border border-white/20 text-white/65 hover:text-white hover:border-white/40">
                <UserPlus className="w-3.5 h-3.5" /> Invite
              </button>
            )}
          </div>
          {blockOpen && role === "engineer" && !ed && !template && !outsideTech ? (
            // Everyone else on the event sees the techs as their cards (or
            // their name and number when no card is connected); the tech's
            // own work stays on the tech's page (Jay, Dec 4, job 539).
            <div className="px-4 pb-3">
              <OnCallStrip gig={gig} ownerType={p.permissions?.owner_account_type} />
              {!(gig.engineer_info?.audio?.contact_name || gig.engineer_info?.audio?.card_user_id || gig.engineer_info?.lighting?.contact_name || gig.engineer_info?.lighting?.card_user_id || p.permissions?.owner_account_type === "engineer" || p.permissions?.owner_account_type === "lighting") && (
                <p className="text-[14px] text-white/45 py-1">No one on audio or lights yet.</p>
              )}
            </div>
          ) : blockOpen && (
            <div className="px-3 pb-3 flex flex-col gap-1.5">
              {actsBackRow}
              {tabs.map((t) => {
                const on = active === t.key;
                return (
                  <div key={t.key} ref={(el) => { rowRefs.current[t.key] = el; }} className="rounded-xl border bg-[#151515]" style={{ borderColor: on ? color + "66" : "#232323", scrollMarginTop: 12 }}>
                    <button type="button" onClick={() => setActive(on ? null : t.key)} aria-expanded={on} className="w-full flex items-center gap-3 px-3.5 py-3 text-left">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: dotColor[t.state] || dotColor.empty }} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-semibold leading-tight truncate">{t.label}</span>
                        {!on && t.summary && <span className="block text-[13px] text-white/40 leading-tight truncate mt-0.5">{t.summary}</span>}
                      </span>
                      <ChevronDown className="w-4 h-4 shrink-0 text-white/35 transition-transform" style={{ transform: on ? "rotate(180deg)" : undefined }} />
                    </button>
                    {on && (
                      <div className="px-3.5 pb-3.5 flex flex-col gap-4 min-w-0 overflow-x-auto pt-2 -mt-2">
                        {t.key === "tasks" || t.key === "house_gear" || outsideTech ? t.render() : <fieldset disabled={!ed} className="contents">{t.render()}</fieldset>}
                      </div>
                    )}
                  </div>
                );
              })}
              {ed && (
                <button type="button" onClick={p.handleSave} disabled={p.saving} className="mt-1 py-3 rounded-[10px] text-[15px] font-bold tracking-[0.06em] disabled:opacity-60" style={{ background: G, color: "#0d0d0d" }}>
                  {p.saved ? "SAVED ✓" : p.saving ? "SAVING..." : `SAVE ${roleTitle.toUpperCase()}`}
                </button>
              )}
            </div>
          )}
        </div>
      </>
    );
  }

  if (layout === "web") {
    // Features (DCAs) sit in the web's four corners (featureDcas, above).
    const dcas = webDcas;
    const web = webSlot
      ? createPortal(
          <ProfileWeb
            color={color}
            title={webTitle}
            sub={webSub}
            tabs={webTabs}
            activeKey={current?.key}
            onPick={setActive}
            dcas={dcas}
            onBack={webBack}
            leaving={leaving}
            home={{ title: gig.event_name || gig.band_name, imageUrl: homeIcon || gig.icon_url, eventType: gig.event_type, onClick: onBack }}
            imageUrl={webImage}
            photoControl={webPhotoCtl}
            emptySlots={!outsideTech}
          />,
          webSlot
        )
      : null;
    if (!showContent) return web;
    // No web to pick tabs from (a template on a phone): a row of tab chips.
    const tabChips = !webSlot ? (
      <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
        {tabs.map((t) => {
          const on = current?.key === t.key;
          return (
            <button key={t.key} type="button" onClick={() => setActive(t.key)} className="shrink-0 px-3 py-2 rounded-full text-[14px] font-semibold whitespace-nowrap" style={on ? { background: color, color: "#0d0d0d" } : { border: `1px solid ${color}55`, color: t.state === "empty" ? "rgba(255,255,255,0.6)" : "#fff" }}>
              {t.label}
            </button>
          );
        })}
      </div>
    ) : null;

    if (!ed) {
      const sectionTasks = (gig.tasks || []).filter((t) => t.section === section);
      const theirOpenReqs = reqs(section).filter((q) => q.status !== "confirmed");
      const myCompany = mySections.filter((r) => COMPANY_ROLES.includes(r) && r !== role);
      return (
        <>
          {web}
          {taskSheet}{tplPicker}{linksSheet}{fxSheet}{stageSheet}{pdfSheet}
          <div className="flex flex-col gap-5 text-white" style={{ fontFamily: SCENE_FONT }}>
            {!p.canEdit && (
              <p className="text-[15px] text-white/55 bg-[#111] border border-[#1f1f1f] rounded-[10px] px-4 py-3">Sign in to see what's needed from you and to open your own section.</p>
            )}
            <section className="flex flex-col gap-1.5">
              <div className="flex items-center gap-3">
                <h2 className="text-[24px] font-bold leading-none">{current?.label}</h2>
              </div>
              <p className="text-[15px] text-white/50">Only {roleTitle} works on the details here. You can see where it's at and what's needed from you.</p>
            </section>
            <section>
              <SideLabel className="mb-2">NEEDED FROM YOU</SideLabel>
              {neededFromMe.length ? (
                <TaskList tasks={neededFromMe} editable onToggle={p.setTaskDone} color={G} showSection />
              ) : (
                <p className="text-[15px] text-white/40">Nothing waiting on you right now.</p>
              )}
            </section>
            {(theirOpenReqs.length > 0 || sectionTasks.some((t) => t.status !== "done")) && (
              <section>
                <SideLabel className="mb-2">{roleTitle.toUpperCase()} IS WAITING ON</SideLabel>
                <div className="flex flex-col gap-1.5">
                  {theirOpenReqs.map((q) => <SideRow key={q.id} left={q.name} right={(q.status || "requested").toUpperCase()} rightColor={q.status === "conflict" ? "#F87171" : AMBER} />)}
                  {sectionTasks.filter((t) => t.status !== "done").map((t) => (
                    <button key={t.id} type="button" onClick={() => setOpenTaskId(t.id)} className="text-left">
                      <SideRow left={t.title} right={t.claimed_by ? `CLAIMED · ${claimText(t, p.user?.id).toUpperCase()}` : "TASK"} rightColor={t.claimed_by ? color : AMBER} />
                    </button>
                  ))}
                </div>
              </section>
            )}
            {myCompany.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {myCompany.map((r) => (
                  <button key={r} type="button" onClick={() => onOpenRole?.(r)} className="px-4 py-2.5 rounded-[10px] text-[15px] font-bold tracking-[0.04em]" style={{ border: `1px solid ${ROLE_COLOR[r]}73`, background: `${ROLE_COLOR[r]}1a`, color: ROLE_COLOR[r] }}>
                    OPEN {ROLE_TITLE[r].toUpperCase()}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      );
    }

    return (
      <>
        {web}
        {taskSheet}{tplPicker}{linksSheet}{fxSheet}{stageSheet}{pdfSheet}
        <div className="flex flex-col gap-4 text-white" style={{ fontFamily: SCENE_FONT }}>
          {tabChips}
          <div className="flex items-center gap-3">
            <h2 className="text-[24px] font-bold leading-none">{current?.label}</h2>
            <span className="ml-auto" />
            {multiAct && level !== "all" ? null : tplHeadBtn}
            {current?.headAction?.()}
            {current && markDoneBtn(current)}
            {includeToggle(current)}
          </div>
          <div className="flex flex-col gap-4 min-w-0 overflow-x-auto pt-2 -mt-2">{current?.render()}</div>
          {templateTools}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-[#1c1c1c]">
            {side.action && (
              <button type="button" onClick={side.action.onClick} className="flex-1 py-3 rounded-[10px] text-[15px] font-bold tracking-[0.06em]" style={{ border: `1px solid ${color}73`, background: `${color}1a`, color }}>
                {side.action.label}
              </button>
            )}
            <button type="button" onClick={p.handleSave} disabled={p.saving} className="flex-1 py-3 rounded-[10px] text-[15px] font-bold tracking-[0.06em] disabled:opacity-60" style={{ background: G, color: "#0d0d0d", boxShadow: "0 0 16px rgba(140,255,61,0.3)" }}>
              {p.saved ? "SAVED ✓" : p.saving ? "SAVING..." : "SAVE"}
            </button>
          </div>
        </div>
      </>
    );
  }

  const header = template ? (
    <header className="h-[72px] shrink-0 flex items-center gap-4 px-7 border-b border-[#1a1a1a]">
      <button type="button" onClick={onClose} className="flex items-center gap-1.5 text-[15px] font-semibold text-white/55 hover:text-white">
        <ArrowLeft className="w-4 h-4" /> My Templates
      </button>
      <h1 className="text-[32px] font-bold tracking-wide leading-none whitespace-nowrap">{roleTitle} template</h1>
      <input
        value={template.name}
        onChange={(e) => template.setName(e.target.value)}
        placeholder="Template name"
        aria-label="Template name"
        className="flex-1 min-w-0 max-w-[420px] bg-[#111] border border-[#2a2a2a] rounded-lg px-3 py-2 text-[17px] font-semibold text-white placeholder:text-white/30 outline-none focus:border-white/40"
      />
      <div className="ml-auto flex items-center gap-3.5 shrink-0">
        <span className="text-[12px] tracking-[0.08em]" style={{ fontFamily: SCENE_MONO, color }}>{doneTabs} OF {totalTabs} FILLED IN</span>
        <div className="w-[150px] h-2 rounded bg-[#1f1f1f] overflow-hidden"><div className="h-full" style={{ width: `${totalTabs ? (doneTabs / totalTabs) * 100 : 0}%`, background: color }} /></div>
      </div>
    </header>
  ) : (
    <header className="h-[72px] shrink-0 flex items-center gap-4 px-7 border-b border-[#1a1a1a]">
      <button type="button" onClick={onClose} className="flex items-center gap-1.5 text-[15px] font-semibold text-white/55 hover:text-white">
        <ArrowLeft className="w-4 h-4" /> {modal ? "Back to board" : "Event board"}
      </button>
      <h1 className="text-[32px] font-bold tracking-wide leading-none whitespace-nowrap">{roleTitle}</h1>
      <span className="text-[12px] tracking-[0.08em] text-white/55 border border-[#262626] rounded-md px-2.5 py-1.5 truncate uppercase" style={{ fontFamily: SCENE_MONO }}>
        {[gig.event_name || gig.band_name, dateLabel, gig.venue].filter(Boolean).join(" · ")}
      </span>
      <div className="ml-auto flex items-center gap-3.5 shrink-0">
        <span className="text-[12px] tracking-[0.08em]" style={{ fontFamily: SCENE_MONO, color }}>{doneTabs} OF {totalTabs} FILLED IN</span>
        <div className="w-[150px] h-2 rounded bg-[#1f1f1f] overflow-hidden"><div className="h-full" style={{ width: `${totalTabs ? (doneTabs / totalTabs) * 100 : 0}%`, background: color }} /></div>
      </div>
    </header>
  );

  const otherSections = others.length > 0 && (
    <>
      <SideLabel className="mt-5 mb-1.5">OTHER SECTIONS</SideLabel>
      <div className="bg-[#111] border border-[#1f1f1f] rounded-[10px] overflow-hidden divide-y divide-[#1c1c1c]">
        {others.map((o) => (
          <button key={o.role} type="button" onClick={() => onOpenRole?.(o.role)} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left hover:bg-white/[0.03]">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: ROLE_COLOR[o.role] }} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-tight truncate">{ROLE_TITLE[o.role]}{o.mine && !p.permissions?.is_owner ? " · yours" : ""}</span>
              <span className="block text-[12.5px] leading-tight truncate mt-0.5 text-white/42" style={{ color: "rgba(255,255,255,0.42)" }}>
                {o.done} of {o.total} filled in{o.openReqs ? ` · ${o.openReqs} open request${o.openReqs === 1 ? "" : "s"}` : ""}
              </span>
            </span>
            <ChevronRight className="w-4 h-4 shrink-0 text-white/20" />
          </button>
        ))}
      </div>
    </>
  );

  // Someone else's section: just where they're at and what's needed from
  // the viewer - not their working details.
  if (!ed) {
    const sectionTasks = (gig.tasks || []).filter((t) => t.section === section);
    const theirOpenReqs = reqs(section).filter((q) => q.status !== "confirmed");
    return (
      <Shell modal={modal} onClose={onClose}>
        {header}
        <div className="flex-1 min-h-0 grid grid-cols-[300px_minmax(0,1fr)]">
          <div className="min-h-0 overflow-y-auto border-r border-[#1c1c1c] px-5 py-4">
            {mySections.filter((r) => COMPANY_ROLES.includes(r)).length > 0 && (
              <>
                <SideLabel className="mb-1.5">YOUR SECTION{mySections.length > 1 ? "S" : ""}</SideLabel>
                <div className="flex flex-col gap-2">
                  {mySections.filter((r) => COMPANY_ROLES.includes(r)).map((r) => (
                    <button key={r} type="button" onClick={() => onOpenRole?.(r)} className="py-2.5 rounded-[10px] text-[15px] font-bold tracking-[0.04em]" style={{ border: `1px solid ${ROLE_COLOR[r]}73`, background: `${ROLE_COLOR[r]}1a`, color: ROLE_COLOR[r] }}>
                      OPEN {ROLE_TITLE[r].toUpperCase()}
                    </button>
                  ))}
                </div>
              </>
            )}
            {otherSections}
          </div>
          <div className="min-h-0 overflow-y-auto px-8 py-6">
            <div className="max-w-[760px] flex flex-col gap-6">
              {!p.canEdit && (
                <p className="text-[15px] text-white/55 bg-[#111] border border-[#1f1f1f] rounded-[10px] px-4 py-3">Sign in to see what's needed from you and to open your own section.</p>
              )}
              <section>
                <SideLabel className="mb-2">NEEDED FROM YOU</SideLabel>
                {neededFromMe.length ? (
                  <TaskList tasks={neededFromMe} editable onToggle={p.setTaskDone} color={G} showSection />
                ) : (
                  <p className="text-[15px] text-white/40">Nothing waiting on you right now.</p>
                )}
              </section>
              <section>
                <SideLabel className="mb-2">WHERE {roleTitle.toUpperCase()} IS AT</SideLabel>
                <div className="bg-[#111] border border-[#1f1f1f] rounded-[10px] divide-y divide-[#1c1c1c]">
                  {counted(tabs).map((t) => (
                    <div key={t.key} className="flex items-center gap-3 px-4 py-3">
                      <span className="w-[18px] h-[18px] rounded-[5px] shrink-0 flex items-center justify-center" style={{ background: t.state === "done" ? G : "transparent", border: t.state === "done" ? "none" : `1px solid ${t.state === "partial" ? AMBER : "#3a3a3a"}` }}>
                        {t.state === "done" && <Check className="w-3 h-3 text-[#0d0d0d]" strokeWidth={3.2} />}
                      </span>
                      <span className="flex-1 text-[16px] font-semibold">{t.label}</span>
                      <span className="text-[12px] tracking-[0.08em]" style={{ fontFamily: SCENE_MONO, color: t.state === "done" ? G : t.state === "partial" ? AMBER : "rgba(255,255,255,0.35)" }}>
                        {t.state === "done" ? "DONE" : t.state === "partial" ? "IN PROGRESS" : "NOT STARTED"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              {(theirOpenReqs.length > 0 || sectionTasks.some((t) => t.status !== "done")) && (
                <section>
                  <SideLabel className="mb-2">{roleTitle.toUpperCase()} IS WAITING ON</SideLabel>
                  <div className="flex flex-col gap-1.5">
                    {theirOpenReqs.map((q) => <SideRow key={q.id} left={q.name} right={(q.status || "requested").toUpperCase()} rightColor={q.status === "conflict" ? "#F87171" : AMBER} />)}
                    {sectionTasks.filter((t) => t.status !== "done").map((t) => (
                    <button key={t.id} type="button" onClick={() => setOpenTaskId(t.id)} className="text-left">
                      <SideRow left={t.title} right={t.claimed_by ? `CLAIMED · ${claimText(t, p.user?.id).toUpperCase()}` : "TASK"} rightColor={t.claimed_by ? color : AMBER} />
                    </button>
                  ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell modal={modal} onClose={onClose}>
      {header}
      {taskSheet}{tplPicker}{linksSheet}{fxSheet}{stageSheet}{pdfSheet}

      <div className="flex-1 min-h-0 grid grid-cols-[300px_minmax(0,1fr)_380px]">
        <div role="tablist" aria-orientation="vertical" className="min-h-0 overflow-y-auto border-r border-[#1c1c1c] px-5 py-4">
          <SideLabel className="mb-1.5">{tplParts ? "WHAT THIS TEMPLATE INCLUDES" : template ? "WHAT THE TEMPLATE FILLS IN" : "YOUR SECTION"}</SideLabel>
          <div className="bg-[#111] border border-[#1f1f1f] rounded-[10px] overflow-hidden divide-y divide-[#1c1c1c]">
            {tabs.map((t) => {
              const on = current?.key === t.key;
              const row = (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setActive(t.key)}
                  className={`w-full flex items-center gap-2.5 ${tplParts ? "pl-1 pr-3.5" : "px-3.5"} py-2.5 text-left`}
                  style={tplParts ? undefined : { background: on ? `${color}14` : "transparent", boxShadow: on ? `inset 3px 0 0 ${color}` : "none" }}
                >
                  <span
                    className="w-[18px] h-[18px] rounded-[5px] shrink-0 flex items-center justify-center"
                    style={{ background: t.state === "done" ? G : "transparent", border: t.state === "done" ? "none" : `1px solid ${t.state === "partial" ? AMBER : "#3a3a3a"}` }}
                    aria-label={t.state === "done" ? "Filled in" : t.state === "partial" ? "Partly filled in" : "Not started"}
                  >
                    {t.state === "done" && <Check className="w-3 h-3 text-[#0d0d0d]" strokeWidth={3.2} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-semibold leading-tight truncate" style={{ color: t.state === "empty" ? "rgba(255,255,255,0.65)" : "#fff" }}>{t.label}</span>
                    <span className="block text-[12.5px] leading-tight truncate mt-0.5" style={{ color: t.state === "partial" ? AMBER : "rgba(255,255,255,0.42)" }}>{t.summary}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0" style={{ color: on ? color : "rgba(255,255,255,0.2)" }} />
                </button>
              );
              if (!tplParts) return row;
              // Venue template: a tick per part, in or out of the template (job 185).
              return (
                <div key={t.key} className="flex items-center" style={{ background: on ? `${color}14` : "transparent", boxShadow: on ? `inset 3px 0 0 ${color}` : "none" }}>
                  <label className="w-11 h-11 shrink-0 flex items-center justify-center cursor-pointer" title={t.excluded ? "Left out of this template" : "In this template"}>
                    <input type="checkbox" checked={!t.excluded} onChange={() => toggleInclude(t.key)} aria-label={`Include ${t.label} in this template`} className="w-[18px] h-[18px]" style={{ accentColor: color }} />
                  </label>
                  <div className="min-w-0 flex-1" style={{ opacity: t.excluded ? 0.55 : 1 }}>{row}</div>
                </div>
              );
            })}
          </div>
          {otherSections}
        </div>

        <div role="tabpanel" className="min-h-0 overflow-y-auto px-7 py-5 flex flex-col gap-4">
          <div className="flex items-center gap-3"><h2 className="text-[28px] font-bold leading-none">{current?.label}</h2><span className="ml-auto" />{includeToggle(current)}</div>
          {current?.render()}
        </div>

        <aside className="min-h-0 flex flex-col border-l border-[#1c1c1c] bg-[#0a0a0a]">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-5 pb-3 flex flex-col gap-3">{side.body}</div>
          <div className="shrink-0 px-5 pt-3 pb-5 border-t border-[#1c1c1c] flex flex-col gap-2.5">
            {templateTools}
            {side.action && (
              <button type="button" onClick={side.action.onClick} className="py-3 rounded-[10px] text-[16px] font-bold tracking-[0.06em]" style={{ border: `1px solid ${color}73`, background: `${color}1a`, color }}>
                {side.action.label}
              </button>
            )}
            <button type="button" onClick={p.handleSave} disabled={p.saving} className="py-3 rounded-[10px] text-[16px] font-bold tracking-[0.06em] disabled:opacity-60" style={{ background: G, color: "#0d0d0d", boxShadow: "0 0 16px rgba(140,255,61,0.3)" }}>
              {p.saved ? "SAVED ✓" : p.saving ? "SAVING..." : "SAVE"}
            </button>
          </div>
        </aside>
      </div>
    </Shell>
  );
}

// Full page (its own window) or a pop-up over Gig Web, like the Fan page
// editor: dimmed backdrop, rounded panel, click outside or Esc to go back.
function Shell({ modal, onClose, children }) {
  useEffect(() => {
    if (!modal) return;
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal, onClose]);
  if (!modal) {
    return <div className="h-screen flex flex-col bg-[#0d0d0d] text-white" style={{ fontFamily: SCENE_FONT }}>{children}</div>;
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" style={{ fontFamily: SCENE_FONT }}>
      <div className="absolute inset-0 bg-black/65" onClick={onClose} />
      <div role="dialog" aria-modal="true" className="relative w-full max-w-[1320px] h-[min(94vh,880px)] flex flex-col bg-[#0d0d0d] text-white border border-[#2a2a2a] rounded-[18px] shadow-[0_20px_60px_rgba(0,0,0,0.6)] overflow-hidden">
        {children}
      </div>
    </div>
  );
}

const COMPANY_ROLES = ["venue", "manager", "band", "engineer", "lighting"];
const SECTION_NAME = { venue: "Venue", manager: "Artist / MGMT", engineer: "Audio / Lighting" };

// Owner-assigned to-dos (gig_tasks). The section holder ticks them off;
// set_gig_task_status does its own permission check.
// The Current tasks node on a profile's web: what you've claimed first, then
// the section's unclaimed tasks you could pick up, then ones other people
// hold, then done. Each opens its summary (TaskSheet) to claim / finish it.
function CurrentTasks({ tasks, userId, color, onOpen }) {
  if (!tasks.length) return <p className="text-[15px] text-white/40">The event owner hasn't assigned anything to this section yet.</p>;
  const open = tasks.filter((t) => t.status !== "done");
  const groups = [
    ["YOURS", open.filter((t) => userId && t.claimed_by === userId), "Nothing claimed yet. Pick a task below and claim it."],
    ["UP FOR GRABS", open.filter((t) => !t.claimed_by), null],
    ["CLAIMED BY OTHERS", open.filter((t) => t.claimed_by && t.claimed_by !== userId), null],
    ["DONE", tasks.filter((t) => t.status === "done"), null],
  ];
  return (
    <div className="flex flex-col gap-4">
      {groups.map(([title, list, empty]) => (list.length || empty) ? (
        <section key={title}>
          <SideLabel className="mb-1.5">{title}{list.length ? ` · ${list.length}` : ""}</SideLabel>
          {list.length ? (
            <div className="bg-[#111] border border-[#1f1f1f] rounded-[10px] divide-y divide-[#1c1c1c]">
              {list.map((t) => {
                const done = t.status === "done";
                const who = claimText(t, userId);
                return (
                  <button key={t.id} type="button" onClick={() => onOpen(t.id)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.03]">
                    <span className="w-[20px] h-[20px] rounded-[5px] shrink-0 flex items-center justify-center" style={{ background: done ? color : "transparent", border: done ? "none" : `1px solid ${who === "You" ? color : "#3a3a3a"}` }}>
                      {done && <Check className="w-3.5 h-3.5 text-[#0d0d0d]" strokeWidth={3.2} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-[16px] truncate ${done ? "line-through text-white/35" : ""}`}>{t.title}</span>
                      {(t.details || t.due_date || (who && who !== "You")) && (
                        <span className="block text-[12.5px] text-white/45 truncate">
                          {[who && who !== "You" && `Claimed by ${who}`, t.due_date && `Due ${new Date(t.due_date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}`, t.details && t.details.split("\n")[0]].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="w-4 h-4 text-white/30 shrink-0" />
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[14px] text-white/40">{empty}</p>
          )}
        </section>
      ) : null)}
    </div>
  );
}

function TaskList({ tasks, editable, onToggle, color, showSection = false }) {
  if (!tasks.length) return <p className="text-[15px] text-white/40">The event owner hasn't assigned anything to this section yet.</p>;
  const sorted = [...tasks].sort((a, b) => (a.status === "done") - (b.status === "done"));
  return (
    <div className="bg-[#111] border border-[#1f1f1f] rounded-[10px] divide-y divide-[#1c1c1c]">
      {sorted.map((t) => {
        const done = t.status === "done";
        return (
          <label key={t.id} className="flex items-center gap-3 px-4 py-3 cursor-pointer">
            <input type="checkbox" className="sr-only" checked={done} disabled={!editable} onChange={() => onToggle?.(t.id, !done)} />
            <span className="w-[20px] h-[20px] rounded-[5px] shrink-0 flex items-center justify-center" style={{ background: done ? color : "transparent", border: done ? "none" : "1px solid #3a3a3a" }}>
              {done && <Check className="w-3.5 h-3.5 text-[#0d0d0d]" strokeWidth={3.2} />}
            </span>
            <span className={`flex-1 text-[16px] ${done ? "line-through text-white/35" : ""}`}>{t.title}</span>
            {showSection && <span className="text-[11.5px] tracking-[0.08em] text-white/40 uppercase" style={{ fontFamily: SCENE_MONO }}>{SECTION_NAME[t.section] || t.section}</span>}
          </label>
        );
      })}
    </div>
  );
}

// Right column while editing a template: what it does and what stays out.
const TEMPLATE_LEFT_OUT = {
  venue: "Tick the parts this template carries. On an event you pick again which of them to load. The deal goes on as a draft for you to send.",
  manager: "Left out: the lineup, set times, arrival time and hotel. Advance items start unticked on each show.",
};
function templateSide(role, color) {
  return {
    body: (
      <>
        <SideLabel>HOW TEMPLATES WORK</SideLabel>
        <div className="bg-[#151515] border border-[#262626] rounded-[10px] p-4 flex flex-col gap-3 text-[15px] leading-snug text-white/75">
          <p>Fill this in once. On any event, open your {roleTitle} section and press <span style={{ color }}>LOAD TEMPLATE</span> to drop it in.</p>
          <p>Loading only fills what the template has. Anything already on the event that the template leaves blank stays as it is. Files are added, not replaced.</p>
          <p className="text-white/50">{TEMPLATE_LEFT_OUT[role]}</p>
        </div>
      </>
    ),
    action: null,
  };
}

// LOAD TEMPLATE / SAVE AS TEMPLATE for a section on a real event. Loading
// only changes the screen; the section's own Save keeps it.
function TemplateTools({ role, color, gig, update, userId, onLoadVenue = null }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [state, setState] = useState(""); // "", "saving", "saved", "error"
  const [loaded, setLoaded] = useState("");

  const startSave = () => { setName(suggestTemplateName(role, gig)); setNaming(true); setState(""); };
  const save = async () => {
    const n = name.trim();
    if (!n) return;
    setState("saving");
    try {
      const data = templateFromGig(role, gig);
      const { data: existing } = await supabase.from("saved_templates").select("id").eq("owner_id", userId).eq("category", role).eq("name", n).maybeSingle();
      let { error } = existing
        ? await supabase.from("saved_templates").update({ data: await keepNamed(existing.id, data), updated_at: new Date().toISOString() }).eq("id", existing.id)
        : await supabase.from("saved_templates").insert({ owner_id: userId, category: role, name: n, data });
      // A venue / manager account keeps one template of its own (job 295):
      // saving under a new name updates that one instead.
      if (error && /TEMPLATE_LIMIT/.test(error.message || "")) {
        const { data: mine } = await supabase.from("saved_templates").select("id").eq("owner_id", userId).eq("category", role).limit(1).maybeSingle();
        // Keeps the named offer / event templates on it (job 434).
        if (mine) ({ error } = await supabase.from("saved_templates").update({ name: n, data: await keepNamed(mine.id, data), updated_at: new Date().toISOString() }).eq("id", mine.id));
      }
      if (error) throw error;
      setState("saved");
      setTimeout(() => { setNaming(false); setState(""); }, 1400);
    } catch (e) {
      console.error(e);
      setState("error");
    }
  };

  const pill = "flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-[10px] text-[14px] font-bold tracking-[0.06em]";
  return (
    <div className="flex flex-col gap-2">
      {!naming ? (
        <div className="flex gap-2">
          <LoadTemplateButton
            category={role}
            onLoad={(n, data) => { if (onLoadVenue) { onLoadVenue(n, data); return; } applyTemplate(role, data, gig, update); setLoaded(n); }}
            className={pill}
            buttonStyle={{ border: "1px solid #2a2a2a", background: "#111", color: "rgba(255,255,255,0.85)" }}
          >
            <FolderOpen className="w-4 h-4" style={{ color }} /> LOAD TEMPLATE
          </LoadTemplateButton>
          <button type="button" onClick={startSave} className={pill} style={{ border: "1px solid #2a2a2a", background: "#111", color: "rgba(255,255,255,0.85)" }}>
            <Save className="w-4 h-4" style={{ color }} /> SAVE AS TEMPLATE
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 rounded-[10px] p-3" style={{ border: `1px solid ${color}55`, background: `${color}0d` }}>
          <span className="text-[11px] tracking-[0.12em] text-white/55" style={{ fontFamily: SCENE_MONO }}>SAVE THIS {roleTitle.toUpperCase()} SECTION AS A TEMPLATE</span>
          <div className="flex gap-2">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setNaming(false); }}
              placeholder="Template name"
              className="flex-1 min-w-0 bg-[#0d0d0d] border border-[#2a2a2a] rounded-lg px-3 py-2 text-[16px] text-white placeholder:text-white/30 outline-none focus:border-white/40"
            />
            <button type="button" onClick={save} disabled={!name.trim() || state === "saving"} className="px-4 rounded-lg text-[14px] font-bold tracking-[0.06em] disabled:opacity-40" style={{ background: color, color: "#0d0d0d" }}>
              {state === "saved" ? "SAVED ✓" : state === "saving" ? "..." : "SAVE"}
            </button>
            <button type="button" onClick={() => setNaming(false)} className="px-2 text-[13px] font-bold text-white/50">CANCEL</button>
          </div>
          <span className="text-[13px] text-white/45">{state === "error" ? "Couldn't save the template. Try again." : "Same name as one you have? It gets replaced. Dates and one-night details stay off."}</span>
        </div>
      )}
      {loaded && !naming && <span className="text-[13px]" style={{ color }}>Loaded “{loaded}”. Press Save to keep it on this event.</span>}
    </div>
  );
}

// "View <name>'s ShowPilot card" for the person connected to a crew spot.
// token: the card's link when it's known (a Fellow Pilot's card, job 326);
// otherwise it's looked up, which only works for your own card.
// A tech's digital card on their Audio / Lighting spot (job 535): the card's
// face as they designed it; tap it for the whole card.
function TechDigitalCard({ token, userId, me }) {
  const [tok, setTok] = useState(token || null);
  const [card, setCard] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (token) { setTok(token); return; }
    if (userId && userId === me) supabase.from("user_preferences").select("card_share_token").eq("user_id", userId).maybeSingle().then(({ data }) => setTok(data?.card_share_token || null));
  }, [token, userId, me]);
  useEffect(() => {
    if (!tok) return undefined;
    let alive = true;
    supabase.rpc("get_pilot_card_by_token", { p_token: tok }).then(({ data }) => { if (alive) setCard(Array.isArray(data) ? data[0] || null : data || null); });
    return () => { alive = false; };
  }, [tok]);
  if (!card) return <div className="w-full max-w-sm aspect-[16/10] rounded-3xl bg-[#151515] border border-[#222] animate-pulse" />;
  const tc = card.card_text_color || "#FFFFFF";
  const sh = { color: tc, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" };
  return (
    <>
      {/* A div, not a button: read-only sections sit in a disabled fieldset,
          which would switch a button off. */}
      <div role="button" tabIndex={0} onClick={() => setOpen(true)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } }} aria-label={`Open ${card.display_name || "their"} digital card`}
        className="cursor-pointer w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl border border-[#222] aspect-[16/10] relative flex flex-col justify-end p-5 text-left"
        style={{ backgroundColor: card.card_bg_color || "#111111", backgroundImage: card.card_bg_image_url ? `url(${card.card_bg_image_url})` : undefined, backgroundSize: "cover", backgroundPosition: "center" }}>
        <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
        <span className="relative flex items-center gap-3 mb-2.5">
          <span className="w-12 h-12 rounded-full bg-white/10 border-2 flex items-center justify-center overflow-hidden shrink-0" style={{ borderColor: tc }}>
            {card.profile_photo_url ? <img src={card.profile_photo_url} alt="" className="w-full h-full object-cover" /> : <UserRound className="w-6 h-6" style={{ color: tc }} />}
          </span>
          <span className="min-w-0">
            <span className="block font-bold text-[19px] tracking-wide truncate" style={sh}>{card.display_name || "ShowPilot user"}</span>
            {card.job_title && <span className="block text-[14px] font-medium truncate" style={sh}>{card.job_title}</span>}
          </span>
        </span>
        <span className="relative flex flex-col gap-1 text-[13.5px] font-medium">
          {card.contact_phone && <span className="flex items-center gap-2 truncate" style={sh}><Phone className="w-4 h-4 shrink-0" /> {card.contact_phone}</span>}
          {card.contact_email && <span className="flex items-center gap-2 truncate" style={sh}><Mail className="w-4 h-4 shrink-0" /> {card.contact_email}</span>}
        </span>
      </div>
      {open && createPortal(<PilotCardView token={tok} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function PilotCardLink({ userId, token = null, name = "", color }) {
  const [card, setCard] = useState(token ? { card_share_token: token, display_name: name } : null);
  useEffect(() => {
    if (token) { setCard({ card_share_token: token, display_name: name }); return undefined; }
    let alive = true;
    supabase.from("user_preferences").select("display_name, card_share_token").eq("user_id", userId).maybeSingle()
      .then(({ data }) => { if (alive) setCard(data || null); });
    return () => { alive = false; };
  }, [userId, token, name]);
  if (!card?.card_share_token) return null;
  return (
    <a href={`/pilot/${card.card_share_token}`} target="_blank" rel="noopener noreferrer" className="self-start text-[14px] font-semibold hover:underline" style={{ color }}>
      View {card.display_name || "their"} ShowPilot card ↗
    </a>
  );
}
