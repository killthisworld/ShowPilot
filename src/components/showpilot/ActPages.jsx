import React, { useState } from "react";
import { Guitar, StickyNote, Receipt, ChevronRight } from "lucide-react";
import SectionPhotoButton from "@/components/showpilot/SectionPhotoButton";
import TimeSelect from "@/components/showpilot/TimeSelect";
import SettlementSheet from "@/components/showpilot/SettlementSheet";
import { SCENE_MONO } from "@/lib/sceneStyle";

// Several acts on an event (job 494). The Artist / Management circle opens a
// web of the acts; each act opens its own web of pages (profile, contact,
// stage and members, set time, notes, pay). With one act, none of this shows:
// the Artist / Management web is that act's, as before. What's for the whole
// event (lineup order, guest list, documents, the manager contact) stays on
// the "All acts" circle, which is the Artist / Management web as it was.

const has = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== "");
export const ACT_BILLING = ["Headliner", "Opener", "Performer/Group", "N/A"];
const BILLING_WORD = { "Performer/Group": "Performer / group", "N/A": "Not set" };

// The acts on the event that have a name, with their place in the lineup.
export const actsOf = (gig) => (gig?.bands || []).map((b, i) => ({ b, i })).filter(({ b }) => has(b.band_name));
export const isMultiAct = (gig) => actsOf(gig).length >= 2;

const stateOf = (n, total) => (n <= 0 ? "empty" : n >= total ? "done" : "partial");
const short = (s, n = 10) => { const t = String(s || "").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const setTimeOf = (gig, b) => ((gig.manager_info || {}).set_times || {})[b.band_name] || "";

function actState(gig, b) {
  const filled = [b.photo_url || has(b.genre_tags), has(b.band_members) || has(b.stage_plot_url) || has(b.stage_plot_files), setTimeOf(gig, b), b.submitter_name || b.submitter_email || b.submitter_phone];
  return stateOf(filled.filter(Boolean).length, filled.length);
}

// The circles at the acts level: one per act (its photo), then All acts.
export function actLevelTabs({ gig, renderList }) {
  const acts = actsOf(gig);
  return [
    ...acts.map(({ b, i }, n) => ({
      key: `act:${i}`,
      label: b.band_name,
      short: short(b.band_name, 16),
      wrap: true,
      place: n + 1,
      imageUrl: b.photo_url || "",
      state: actState(gig, b),
      summary: [b.role && b.role !== "N/A" ? BILLING_WORD[b.role] || b.role : "", setTimeOf(gig, b) ? `on at ${setTimeOf(gig, b)}` : "", has(b.band_members) ? `${b.band_members.length} member${b.band_members.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") || "Open this act",
      noMark: true,
      render: renderList,
    })),
    { key: "all_acts", label: "All acts", short: "All acts", wrap: true, state: "partial", summary: "Contact, lineup and set times, guest list, documents", noMark: true, render: renderList },
  ];
}

// The list under the acts web (phone) and the acts on their own (desktop).
export function ActsList({ gig, color, onOpen, onAll }) {
  const acts = actsOf(gig);
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-[14px] text-white/55" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>{acts.length} acts on this event. Open one for its own pages, or All acts for the lineup, guest list and documents.</p>
      {acts.map(({ b, i }, n) => (
        <button key={i} type="button" onClick={() => onOpen(i)} className="flex items-center gap-3 p-2.5 pr-3 rounded-xl border border-[#232323] bg-[#151515] hover:border-white/25 text-left">
          <span className="w-12 h-12 shrink-0 rounded-full overflow-hidden flex items-center justify-center text-[18px] font-bold" style={{ background: color + "1f", color, border: `1.5px solid ${color}66` }}>
            {b.photo_url ? <img src={b.photo_url} alt="" className="w-full h-full object-cover" /> : (n + 1)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold truncate">{b.band_name}</span>
            <span className="block text-[12.5px] text-white/45 truncate" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>{[`#${n + 1}`, b.role && b.role !== "N/A" ? BILLING_WORD[b.role] || b.role : "", setTimeOf(gig, b) ? `on at ${setTimeOf(gig, b)}` : ""].filter(Boolean).join(" · ")}</span>
          </span>
          <ChevronRight className="w-4 h-4 text-white/35 shrink-0" />
        </button>
      ))}
      <button type="button" onClick={onAll} className="flex items-center justify-between gap-3 px-4 min-h-[52px] rounded-xl border border-dashed text-left" style={{ borderColor: color + "77", color }}>
        <span className="text-[15px] font-semibold">All acts: lineup, guest list, documents</span>
        <ChevronRight className="w-4 h-4 shrink-0" />
      </button>
    </div>
  );
}

// Pay: the act's line on the night's settlement (job 493).
function ActPay({ gig, b, color }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-3" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <p className="m-0 text-[14px] text-white/60">Each act's deal, what it's owed on the night and whether it's paid live on the event's settlement. The venue settles it; {b.band_name} sees only its own line.</p>
      <button type="button" onClick={() => setOpen(true)} className="self-start h-11 px-4 rounded-[10px] border text-[14px] font-semibold flex items-center gap-2" style={{ borderColor: color + "77", color }}>
        <Receipt className="w-4 h-4" />Open the settlement
      </button>
      {open && <SettlementSheet gig={gig} accent={color} onClose={() => setOpen(false)} />}
    </div>
  );
}

// One act's pages. ui: RoleWorkspace's form bits ({ In, Area, Grid, labelCls }).
//   edit: can change the lineup; editTimes: can set set times
//   update(field, value): change this act; setSetTime(v); openStage(); openNotes()
export function actPageTabs({ gig, i, color, edit, editTimes, canPay, ui, update, rename, setSetTime, openStage, openNotes }) {
  const b = (gig.bands || [])[i] || {};
  const { In, Grid } = ui;
  const total = actsOf(gig).length;
  const place = actsOf(gig).findIndex((x) => x.i === i) + 1;
  const st = setTimeOf(gig, b);
  const members = b.band_members || [];
  const plot = has(b.stage_plot_url) || has(b.stage_plot_files);
  const mono = { fontFamily: SCENE_MONO };
  const tabs = [
    {
      key: "act_profile", label: "Profile", noMark: true,
      summary: [b.role && b.role !== "N/A" ? BILLING_WORD[b.role] || b.role : "", has(b.genre_tags) ? b.genre_tags.join(", ") : ""].filter(Boolean).join(" · ") || "Photo, billing, genre",
      state: stateOf([b.photo_url, b.role && b.role !== "N/A", has(b.genre_tags)].filter(Boolean).length, 3),
      render: () => (
        <>
          <div className="flex items-center gap-4">
            <span className="w-20 h-20 shrink-0 rounded-full overflow-hidden flex items-center justify-center text-[26px] font-bold" style={{ background: color + "1f", color, border: `1.5px solid ${color}66` }}>
              {b.photo_url ? <img src={b.photo_url} alt="" className="w-full h-full object-cover" /> : place}
            </span>
            {edit && <SectionPhotoButton value={b.photo_url || ""} onSave={(url) => update("photo_url", url || "")} color={color} label={`${b.band_name} photo`} wide />}
          </div>
          <In label="Act name" value={b.band_name} onChange={(v) => rename(v)} disabled={!edit} />
          <Grid>
            <label className="flex flex-col gap-1.5 min-w-0">
              <span className="text-[11px] tracking-[0.12em] text-white/50" style={mono}>BILLING</span>
              <select value={b.role || "N/A"} onChange={(e) => update("role", e.target.value)} disabled={!edit} className="w-full h-10 px-3 rounded-lg bg-[#0b0b0b] border border-[#2a2a2a] text-white text-base outline-none focus:border-white/40 disabled:opacity-60">
                {ACT_BILLING.map((r) => <option key={r} value={r}>{BILLING_WORD[r] || r}</option>)}
              </select>
            </label>
            <In label="Genre" value={(b.genre_tags || []).join(", ")} onChange={(v) => update("genre_tags", v.split(",").map((s) => s.trim()).filter(Boolean))} placeholder="Hip hop, indie rock" disabled={!edit} />
          </Grid>
        </>
      ),
    },
    {
      key: "act_contact", label: "Contact", noMark: true,
      summary: b.submitter_name || b.submitter_email || "Who to reach for this act",
      state: stateOf([b.submitter_name, b.submitter_phone || b.submitter_email].filter(Boolean).length, 2),
      render: () => (
        <>
          <In label="Name" value={b.submitter_name} onChange={(v) => update("submitter_name", v)} disabled={!edit} />
          <Grid>
            <In label="Phone" value={b.submitter_phone} onChange={(v) => update("submitter_phone", v)} type="tel" disabled={!edit} />
            <In label="Email" value={b.submitter_email} onChange={(v) => update("submitter_email", v)} type="email" disabled={!edit} />
          </Grid>
          <p className="m-0 text-[12.5px] text-white/45" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
            {b.submitter_card_user_id ? "Linked to their Showpilot account: they see their own line on the settlement." : "Filled in from the act's event link. If they send it while signed in, it links to their account."}
          </p>
        </>
      ),
    },
    {
      key: "act_stage", label: "Stage & members", short: "Stage", noMark: true,
      summary: [members.length ? `${members.length} member${members.length === 1 ? "" : "s"}` : "", plot ? "stage plot in" : ""].filter(Boolean).join(" · ") || "Members, stage plot, inputs",
      state: stateOf([members.length > 0, plot].filter(Boolean).length, 2),
      render: () => (
        <>
          {members.length > 0 ? (
            <div className="bg-[#111] border border-[#1f1f1f] rounded-xl divide-y divide-[#1a1a1a]">
              {members.map((mb, k) => (
                <div key={k} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[15px]">
                  <span className="truncate">{mb.name || `Member ${k + 1}`}</span>
                  <span className="text-white/45 text-[13px] truncate" style={mono}>{[mb.instrument, mb.role].filter(Boolean).join(" · ")}</span>
                </div>
              ))}
            </div>
          ) : <p className="m-0 text-[14px] text-white/45" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>No members yet. Add them on the stage plot, or the act adds them from its event link.</p>}
          <button type="button" onClick={openStage} className="self-start h-11 px-4 rounded-[10px] border bg-black flex items-center gap-2 text-[14px] font-semibold" style={{ borderColor: "#8CFF3D55", color: "#8CFF3D" }}>
            <Guitar className="w-4 h-4" />{plot || members.length ? "Open the stage plot" : "Start the stage plot"}
          </button>
        </>
      ),
    },
    {
      key: "act_set", label: "Set time", short: "Set", noMark: true,
      summary: [`#${place} of ${total}`, st ? `on at ${st}` : "", b.set_length_minutes ? `${b.set_length_minutes} min` : ""].filter(Boolean).join(" · "),
      state: stateOf([st, b.set_length_minutes].filter(Boolean).length, 2),
      render: () => (
        <>
          <p className="m-0 text-[15px] text-white/70" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
            #{place} of {total} in the lineup{b.requested_order ? ` · asked for #${b.requested_order}` : ""}. Change the order on All acts.
          </p>
          <Grid>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] tracking-[0.12em] text-white/50" style={mono}>ON AT</span>
              <TimeSelect value={st} onChange={setSetTime} disabled={!editTimes} color={color} label={`${b.band_name} set time`} />
            </div>
            <In label="Minutes" value={b.set_length_minutes || ""} onChange={(v) => update("set_length_minutes", v.replace(/[^0-9]/g, ""))} placeholder="45" disabled={!edit} />
          </Grid>
        </>
      ),
    },
    {
      key: "act_notes", label: "Notes", noMark: true,
      summary: b.general_notes ? short(b.general_notes, 40) : "Notes for the crew",
      state: has(b.general_notes) || has(b.artist_fx_notes) ? "done" : "empty",
      render: () => (
        <>
          {b.general_notes ? <p className="m-0 whitespace-pre-wrap text-[15px] text-white/80" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>{b.general_notes}</p>
            : <p className="m-0 text-[14px] text-white/45" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>No notes yet.</p>}
          <button type="button" onClick={openNotes} className="self-start h-11 px-4 rounded-[10px] border text-[14px] font-semibold flex items-center gap-2" style={{ borderColor: color + "77", color }}>
            <StickyNote className="w-4 h-4" />{edit ? "Edit the notes" : "Open the notes"}
          </button>
        </>
      ),
    },
  ];
  if (canPay) tabs.push({ key: "act_pay", label: "Pay", noMark: true, summary: "This act on the settlement", state: "empty", render: () => <ActPay gig={gig} b={b} color={color} /> });
  return tabs;
}
