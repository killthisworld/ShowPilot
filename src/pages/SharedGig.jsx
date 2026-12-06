import React, { useState, useEffect, useRef } from "react";
import HouseGear from "@/components/showpilot/HouseGear";
import FxNotesWindow, { ActNotesButton } from "@/components/showpilot/FxNotesWindow";
import { useEventTracks, ActTracksButton, ActTracksSheet } from "@/components/showpilot/ActTracks";
import { StagePlotView, StagePlotCard, ActStagePlotButton, useMyStageColors, instrumentsOf } from "@/components/showpilot/StagePlotView";
import CueSheetWindow, { ActCuesButton, CueSheetButton } from "@/components/showpilot/CueSheetWindow";
import { getLdBandCues, saveLdBandCues } from "@/lib/ldStages";
import LdStageWindow, { LdActStage } from "@/components/showpilot/LdStageWindow";
import { openCueSheetPdf } from "@/lib/cueSheetPdf";
import { cueSheetHasAny } from "@/lib/cueSheet";
import { toast } from "@/components/ui/use-toast";
import StageEditor from "@/components/showpilot/StageEditor";
import OnCallStrip from "@/components/showpilot/OnCallStrip";
import SameAsAudioCheck from "@/components/showpilot/SameAsAudioCheck";
import SubmittedBy from "@/components/showpilot/SubmittedBy";
import { eventTitle } from "@/lib/eventTitle";
import VocalsQuestion, { isVocalInput, memberSings, setMemberVocals } from "@/components/showpilot/VocalsQuestion";
import { DIRECT_MESSAGES_OPEN } from "@/lib/hiddenProfiles";
import { useNavigate } from "react-router-dom";
import { useGoBack } from "@/lib/navHistory";
import { supabase } from "@/api/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MapPin, Calendar, Music, LogIn, UserPlus, Plus, Trash2, Save, ArrowLeft, ArrowUp, ArrowDown, Wifi, Speaker, Zap, Lock, User, ChevronDown, Users, Image as ImageIcon, Copy, Check, X, Headphones, ExternalLink, Share2, FolderOpen, MessageCircle, MessageSquare } from "lucide-react";
import BottomTabs from "@/components/showpilot/BottomTabs";
import BandBottomTabs from "@/components/showpilot/BandBottomTabs";
import LoadTemplateButton from "@/components/showpilot/LoadTemplateButton";
import { venueFromTemplate, artistFromTemplate } from "@/lib/showTemplates";
import DocumentsUploader from "@/components/showpilot/DocumentsUploader";
import { usePreferences } from "@/hooks/usePreferences";
import useIsDesktop from "@/hooks/useIsDesktop";
import useGigAutoSave, { gigChanged, venueUpdates } from "@/hooks/useGigAutoSave";
import EventBanner from "@/components/showpilot/EventBanner";
import { fetchMyIcons } from "@/lib/eventIcons";
import { TasksButton } from "@/components/showpilot/TasksPopup";
import { buildEventTypeOptions, eventTypeLabel } from "@/lib/eventTypes";
import { ACCOUNT_TYPE_STYLES, accountTypeOf } from "@/lib/accountTypeStyle";
import PinnedBoard from "@/components/showpilot/PinnedBoard";
import EventInviteView from "@/pages/EventInviteView";
import { setGuestKey, guestKeyFor } from "@/lib/guestKey";
import InviteKeyGate from "@/components/showpilot/InviteKeyGate";
import { shortenUrl } from "@/lib/shortLink";

export const ROLE_COLORS = {
  Headliner: { text: "text-blue-400", bg: "bg-blue-500/10", border: "border-blue-400/40" },
  Opener: { text: "text-[#8CFF3D]", bg: "bg-[#8CFF3D]/10", border: "border-[#8CFF3D]/40" },
  "Performer/Group": { text: "text-purple-400", bg: "bg-purple-500/10", border: "border-purple-400/40" },
  "N/A": { text: "text-white/50", bg: "bg-white/10", border: "border-white/20" },
};
export const ROLE_OPTIONS = ["Opener", "Headliner", "Performer/Group", "N/A"];

// One color per section, consistent everywhere this app shows section
// progress (the Home page progress bar uses the same palette) so position
// and color together become a language the user only has to learn once.
export const SECTION_COLORS = {
  venue: "#60A5FA",
  manager: "#EF4444",
  engineer: "#8CFF3D",
};
export const ENGINEER_ROLE_OPTIONS = [
  { value: "engineer", label: "Audio Engineer" },
  { value: "lighting", label: "Lighting Tech" },
];

// Generates and shares a one-time invite link for one section of a gig -
// pulled out of SharedGig's own state so Gig Web's Profile tab can offer
// the same "Invite" flow for whoever can already touch that section
// (the owner, or someone who already holds/was granted it), not just
// from the accordion page. `gigId`/`user` are all it needs; the invite
// link itself never carries a share token, only the gig_invites row's
// own invite_token.
export function useGigInvite({ gigId, user }) {
  const [inviteFor, setInviteFor] = useState(null); // { section, label } while the invite popover is open
  const [inviteRoleChoice, setInviteRoleChoice] = useState(null); // for the engineer section's dual role choice
  const [inviteUrl, setInviteUrl] = useState(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [generatingInvite, setGeneratingInvite] = useState(false);

  const openInvite = (section, label) => {
    setInviteFor({ section, label });
    setInviteRoleChoice(null);
    setInviteUrl(null);
    setInviteCopied(false);
  };
  const closeInvite = () => setInviteFor(null);

  const generateInvite = async (role) => {
    if (!gigId || !user) return;
    setGeneratingInvite(true);
    try {
      const { data, error } = await supabase
        .from("gig_invites")
        .insert({ show_id: gigId, invited_role: role, created_by: user.id })
        .select()
        .single();
      if (error) throw error;
      setInviteUrl(await shortenUrl(`/gig/shared?invite=${data.invite_token}`));
    } catch (e) {
      console.error(e);
    }
    setGeneratingInvite(false);
  };

  const chooseEngineerRole = (role) => {
    setInviteRoleChoice(role);
    generateInvite(role);
  };

  const copyInviteUrl = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 1500);
    } catch (e) {
      console.error(e);
    }
  };

  const shareInviteUrl = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.share({ title: `${inviteFor?.label || "Gig"} Invite`, url: inviteUrl });
    } catch (e) {
      // user cancelled - nothing to do
    }
  };

  return {
    inviteFor, inviteRoleChoice, inviteUrl, inviteCopied, generatingInvite,
    openInvite, closeInvite, generateInvite, chooseEngineerRole, copyInviteUrl, shareInviteUrl,
  };
}

// The invite popover itself - who to invite (with the engineer/lighting
// dual choice) then the generated link to copy or share. Pure/presentational:
// all state comes from useGigInvite above.
export function InviteModal({ inviteFor, inviteRoleChoice, inviteUrl, inviteCopied, generatingInvite, onClose, onChooseEngineerRole, onGenerate, onCopy, onShare }) {
  if (!inviteFor) return null;
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 px-4" onClick={onClose}>
      <div className="bg-[#161616] border border-[#2a2a2a] rounded-2xl p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-white font-bold text-base">Invite to {inviteFor.label}</h3>
          <button onClick={onClose} className="text-white/40 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        {inviteFor.section === "engineer_lighting" && !inviteRoleChoice ? (
          <>
            <p className="text-white/40 text-xs mb-4">Which role is this invite for?</p>
            <div className="grid grid-cols-2 gap-2">
              {ENGINEER_ROLE_OPTIONS.map((r) => (
                <button
                  key={r.value}
                  onClick={() => onChooseEngineerRole(r.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#2a2a2a] text-white/70 text-sm hover:border-[#8CFF3D]/40 hover:text-white transition-colors"
                >
                  {r.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="text-white/40 text-xs mb-4">Share this link so they can fill in and update their section.</p>
            {!inviteUrl ? (
              <Button
                onClick={() => onGenerate(inviteRoleChoice || inviteFor.section)}
                disabled={generatingInvite}
                className="w-full bg-[#8CFF3D] text-black font-semibold hover:bg-[#7ae62e]"
              >
                {generatingInvite ? "Generating..." : "Generate Invite Link"}
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <div className="flex-1 text-xs text-white/40 truncate bg-[#111] rounded-lg px-2 py-2">
                  {inviteUrl}
                </div>
                <button
                  onClick={onCopy}
                  className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-[#8CFF3D]/10 text-[#8CFF3D] hover:bg-[#8CFF3D]/20"
                >
                  {inviteCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
                {typeof navigator !== "undefined" && navigator.share && (
                  <button
                    onClick={onShare}
                    className="shrink-0 w-9 h-9 flex items-center justify-center rounded-lg bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// A card wrapper for each role-owned section. Collapsed by default so a
// long list of sections stays scannable; outlined in the role's color so
// position + color together teach the viewer what's what across every
// event. Shows a lock indicator when the section is claimed by a role the
// current viewer doesn't hold, an inline Invite affordance for the owner,
// and a per-section Update button for whoever can actually edit it - so
// nobody has to save the whole page just to log their own update.
export function GigSection({ title, icon: Icon, color, locked, editable, isOwner, onInvite, onSave, saving, saved, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border-2 overflow-hidden" style={{ borderColor: color }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 p-3.5"
        style={{ backgroundColor: color + "14" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Icon className="w-4 h-4 shrink-0" style={{ color }} />
          <p className="font-semibold text-sm truncate" style={{ color }}>{title}</p>
          {locked && <Lock className="w-3 h-3 text-white/30 shrink-0" />}
        </div>
        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          {isOwner && onInvite && (
            <button
              type="button"
              onClick={onInvite}
              className="text-[10px] font-semibold px-2 py-1 rounded-full border border-white/20 text-white/60 hover:text-white hover:border-white/40 transition-colors"
            >
              Invite
            </button>
          )}
          {editable && onSave && (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="text-[10px] font-semibold px-2 py-1 rounded-full transition-colors disabled:opacity-50"
              style={{ color, backgroundColor: color + "22" }}
            >
              {saved ? "Updated ✓" : saving ? "Saving..." : "Update"}
            </button>
          )}
          <ChevronDown className={`w-4 h-4 text-white/40 transition-transform shrink-0 ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      {open && <div className="p-4 space-y-3 bg-[#161616]">{children}</div>}
    </div>
  );
}

export function Field({ label, value, onChange, editable, placeholder, type = "text" }) {
  return (
    <div>
      <Label className="text-white/50 text-xs">{label}</Label>
      {editable ? (
        <Input
          type={type}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="mt-1 bg-[#111] border-[#222] text-white"
        />
      ) : (
        <p className="mt-1 text-white/70 text-sm min-h-[20px]">{value || <span className="text-white/25">Not filled in yet</span>}</p>
      )}
    </div>
  );
}

const SECTION_LABELS = { venue: "Venue", manager: "Manager/Artist", engineer: "Audio/Lighting" };
const REQUIREMENT_STATUS_STYLES = {
  requested: { label: "Requested", color: "#EAB308" },
  confirmed: { label: "Confirmed", color: "#8CFF3D" },
  conflict: { label: "Conflict", color: "#EF4444" },
};

// A lightweight, per-section checklist of specific things that need to be
// true for the show - not a text field to read once, but a tracked item
// with a status that can flip to Conflict when it turns out to be a
// problem. Saves immediately per action rather than batching into the
// section's own Update button, since each item is its own small decision.
export function RequirementsList({ requirements, editable, onAdd, onUpdateStatus, onDelete }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [addError, setAddError] = useState("");
  const inputRef = useRef(null);

  const cancelAdd = () => {
    setAdding(false);
    setName("");
    setAddError("");
  };

  // Stays open after each successful add - a Show Advance often needs
  // several requirements logged in one sitting, so re-opening "+ Add"
  // for every single one would be tedious. Re-focuses the input each
  // time so the next one can be typed immediately.
  const handleAdd = async () => {
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    setAddError("");
    try {
      await onAdd(name.trim(), "");
      setName("");
      inputRef.current?.focus();
    } catch (e) {
      setAddError("Couldn't save that - check your connection and try again.");
    }
    setSubmitting(false);
  };

  const cycleStatus = (current) => {
    const order = ["requested", "confirmed", "conflict"];
    return order[(order.indexOf(current) + 1) % order.length];
  };

  return (
    <div className="pt-2 border-t border-white/10">
      <div className="flex items-center justify-between mb-1">
        <p className="text-white/40 text-[11px] uppercase tracking-wide font-semibold">Requirements</p>
        {editable && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-[#8CFF3D] text-xs font-semibold hover:bg-[#8CFF3D]/10 px-2 py-1 rounded-lg">
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        )}
      </div>
      {requirements.length === 0 && (
        <p className="text-white/25 text-xs mb-1">Track specific facts here, like "Load-in Time — 8:00 AM" — for files, use Documents above.</p>
      )}
      <div className="space-y-1.5">
        {requirements.map((r) => {
          const style = REQUIREMENT_STATUS_STYLES[r.status] || REQUIREMENT_STATUS_STYLES.requested;
          return (
            <div key={r.id} className="bg-[#111] rounded-lg px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-white text-sm truncate">
                    {r.name}
                    {r.value && <span className="text-white/50"> — {r.value}</span>}
                  </p>
                  {r.note && <p className="text-white/40 text-xs mt-0.5 truncate">{r.note}</p>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => editable && onUpdateStatus(r.id, cycleStatus(r.status))}
                    className={`text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full transition-all ${editable ? "hover:brightness-110" : ""}`}
                    style={{ color: style.color, backgroundColor: style.color + "1A" }}
                  >
                    {style.label}
                  </button>
                  {editable && (
                    <button type="button" onClick={() => onDelete(r.id)} className="text-white/20 hover:text-red-400 p-1">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {editable && adding && (
        <div className="space-y-1.5 mt-2">
          <Input ref={inputRef} autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAdd(); } }} placeholder='e.g. Load-in Time — 8:00 AM' className="h-8 bg-[#111] border-[#222] text-white text-xs w-full" />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAdd}
              disabled={!name.trim() || submitting}
              className={`flex-1 h-8 rounded-lg text-xs font-semibold transition-colors ${name.trim() && !submitting ? "bg-[#8CFF3D] text-black hover:bg-[#7ae62e]" : "bg-white/5 text-white/30"}`}
            >
              {submitting ? "Adding..." : "Add Requirement"}
            </button>
            <button type="button" onClick={cancelAdd} className="h-8 px-3 text-white/30 hover:text-white/60 shrink-0 text-xs font-medium">
              Done
            </button>
          </div>
          {addError && <p className="text-red-400 text-xs">{addError}</p>}
        </div>
      )}
    </div>
  );
}

// Technical details for one act - band members with per-instrument mic/DI
// and phantom power needs, stage plot files, and per-member FX notes plus
// general notes. Read-only for anyone without access; fully editable for
// anyone who does, matching what the event owner can already do on their
// own version of this show.
function getMemberNote(fxNotes, name) {
  return (fxNotes || []).find((n) => n.artist_name === name)?.notes || "";
}

// `wide` (the desktop event web's Performers page, job 278): the stage with
// every member's line on one side, the stage plot files and notes on the
// other, editable or look-only.
export function BandDetails({ band, editable, onUpdate, iemMonitorColors, wide = false, onBusSettings = null, canUpload = true }) {
  const [noteModal, setNoteModal] = useState(null); // { label, value, onChange }
  const [collapsedMembers, setCollapsedMembers] = useState({}); // memberIndex -> bool

  const members = band.band_members || [];
  const stageColors = useMyStageColors();
  const fxNotes = band.artist_fx_notes || [];
  const stagePlotFiles = band.stage_plot_files || [];

  const updateMembers = (next) => onUpdate("band_members", next);
  const updateMemberBusType = (i, busType) => {
    const next = [...members];
    next[i] = { ...next[i], bus_type: busType };
    updateMembers(next);
  };

  const addMember = () => updateMembers([...members, { name: "", instruments: [] }]);
  const updateMemberName = (i, name) => {
    const next = [...members];
    next[i] = { ...next[i], name };
    updateMembers(next);
  };
  const removeMember = (i) => updateMembers(members.filter((_, idx) => idx !== i));

  const addInstrument = (i) => {
    const next = [...members];
    next[i] = { ...next[i], instruments: [...(next[i].instruments || []), { name: "", mic_di: "", phantom_power: false }] };
    updateMembers(next);
  };
  const updateInstrument = (i, ii, field, val) => {
    const next = [...members];
    const instruments = [...(next[i].instruments || [])];
    instruments[ii] = { ...instruments[ii], [field]: val };
    next[i] = { ...next[i], instruments };
    updateMembers(next);
  };
  // Vocals? Yes / No per member, as on the intake forms (job 153).
  const setVocals = (i, yes) => {
    const next = [...members];
    next[i] = setMemberVocals(next[i], next[i].instruments || [], yes);
    updateMembers(next);
  };
  const removeInstrument = (i, ii) => {
    const next = [...members];
    next[i] = { ...next[i], instruments: (next[i].instruments || []).filter((_, idx) => idx !== ii) };
    updateMembers(next);
  };

  const updateMemberNote = (name, notes) => {
    const existing = [...fxNotes];
    const idx = existing.findIndex((n) => n.artist_name === name);
    if (idx >= 0) existing[idx] = { ...existing[idx], notes };
    else existing.push({ artist_name: name, notes });
    onUpdate("artist_fx_notes", existing);
  };

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    // One update for all the files: onUpdate may read the act from before
    // this upload, so a second call would drop the first (job 278).
    if (wide) {
      const added = [];
      for (const file of files) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          const filePath = `${user.id}/${Date.now()}_${file.name}`;
          const { error } = await supabase.storage.from("stage-plots").upload(filePath, file);
          if (error) throw error;
          const { data: urlData } = supabase.storage.from("stage-plots").getPublicUrl(filePath);
          added.push({ url: urlData.publicUrl, name: file.name, type: file.type });
        } catch (err) {
          console.error(err);
        }
      }
      if (added.length) onUpdate("stage_plot_files", [...(band.stage_plot_files || []), ...added]);
      e.target.value = "";
      return;
    }
    for (const file of files) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        const filePath = `${user.id}/${Date.now()}_${file.name}`;
        const { error } = await supabase.storage.from("stage-plots").upload(filePath, file);
        if (error) throw error;
        const { data: urlData } = supabase.storage.from("stage-plots").getPublicUrl(filePath);
        const isImage = file.type.startsWith("image/");
        onUpdate("stage_plot_files", [...(band.stage_plot_files || []), { url: urlData.publicUrl, name: file.name, type: file.type }]);
        if (isImage && !band.stage_plot_url) onUpdate("stage_plot_url", urlData.publicUrl);
      } catch (err) {
        console.error(err);
      }
    }
    e.target.value = "";
  };

  const removeFile = (i) => onUpdate("stage_plot_files", stagePlotFiles.filter((_, idx) => idx !== i));

  const stagePlotImages = [...(band.stage_plot_url ? [{ url: band.stage_plot_url, type: "image/" }] : []), ...stagePlotFiles];

  const noteModalOverlay = noteModal && (
    <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4" onClick={() => setNoteModal(null)}>
      <div className="bg-[#161616] border border-[#2a2a2a] rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 p-4 border-b border-[#222] shrink-0">
          <button onClick={() => setNoteModal(null)} className="text-white/50 hover:text-white p-1.5 -ml-1.5 rounded-lg hover:bg-white/5">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <p className="text-white font-semibold text-sm">{noteModal.label}</p>
        </div>
        <div className="p-4 overflow-y-auto">
          <Textarea
            value={noteModal.value}
            onChange={noteModal.onChange ? (e) => { const v = e.target.value; noteModal.onChange(v); setNoteModal((n) => (n ? { ...n, value: v } : n)); } : undefined}
            readOnly={!noteModal.onChange}
            autoFocus={!!noteModal.onChange}
            className="bg-[#111] border-[#222] text-white text-sm min-h-[220px]"
          />
        </div>
      </div>
    </div>
  );

  if (wide) {
    const label = "flex items-center gap-1.5 text-white/40 text-[11px] uppercase tracking-wide font-semibold mb-1.5";
    return (
      <div className="grid gap-4 items-start" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <div className="min-w-0">
          <p className={label}><Users className="w-3 h-3" /> Members</p>
          <StageEditor
            members={members}
            setMembers={updateMembers}
            getInstruments={instrumentsOf}
            colors={stageColors}
            onRemoveMember={removeMember}
            showAllLines
            canEdit={editable}
            canMove={editable}
            busColors={iemMonitorColors || { IEM: "#EAB308", Monitor: "#F97316" }}
            onBusSettings={editable ? onBusSettings : null}
            renderMemberExtra={(m) => (m?.name && (editable || getMemberNote(fxNotes, m.name)) ? (
              <button type="button" onClick={() => setNoteModal({ label: `${m.name} — Notes`, value: getMemberNote(fxNotes, m.name), onChange: editable ? (v) => updateMemberNote(m.name, v) : null })}
                className="w-full text-left rounded-lg border border-[#222] bg-[#111] px-3 py-2.5 text-sm text-white/55 hover:border-[#8CFF3D]/40 hover:text-white/75 truncate">
                {getMemberNote(fxNotes, m.name) || "Add notes for this member (FX, monitor mix, etc.)"}
              </button>
            ) : null)}
          />
          {!members.length && !editable && <p className="text-white/35 text-sm">No members yet.</p>}
        </div>
        <div className="min-w-0 flex flex-col gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className={label + " !mb-0"}><ImageIcon className="w-3 h-3" /> Stage Plot</p>
              {editable && canUpload && (
                <label className="text-[#8CFF3D] text-xs font-medium hover:bg-[#8CFF3D]/10 px-3 py-2 rounded-lg cursor-pointer">
                  + Upload
                  <input type="file" accept="image/*,.pdf" multiple className="hidden" onChange={handleUpload} />
                </label>
              )}
            </div>
            {stagePlotImages.length ? (
              <div className="flex gap-2 flex-wrap">
                {stagePlotImages.map((f, i) => {
                  const own = band.stage_plot_url ? i - 1 : i; // index in stage_plot_files
                  return (
                    <div key={i} className="relative w-24 h-24 rounded-lg overflow-hidden border border-[#333]">
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="block w-full h-full">
                        {f.type?.startsWith("image/") ? <img src={f.url} alt={f.name || "Stage plot"} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-[#1a1a1a] flex items-center justify-center text-white/40 text-[10px] p-1 text-center">{f.name}</div>}
                      </a>
                      {editable && own >= 0 && <button type="button" onClick={() => removeFile(own)} aria-label="Remove file" className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/70 text-white/80 hover:text-white flex items-center justify-center text-sm">✕</button>}
                    </div>
                  );
                })}
              </div>
            ) : <p className="text-white/35 text-sm">{editable && canUpload ? "Have your own stage plot? Upload it." : "No files."}</p>}
          </div>
          <SubmittedBy name={band.submitter_name} phone={band.submitter_phone} email={band.submitter_email} cardToken={band.submitter_card_share_token} cardName={band.submitter_card_display_name} />
          {(editable || band.general_notes) && (
            <button type="button" onClick={() => setNoteModal({ label: "General Notes", value: band.general_notes || "", onChange: editable ? (v) => onUpdate("general_notes", v) : null })} className="w-full text-left">
              <Label className="text-white/40 text-[11px] uppercase tracking-wide font-semibold cursor-pointer">General Notes</Label>
              <p className="mt-1 bg-[#111] border border-[#222] rounded-lg px-3 py-2.5 text-white/50 text-sm line-clamp-3 hover:border-[#8CFF3D]/40 hover:text-white/70">
                {band.general_notes || "Add general notes"}
              </p>
            </button>
          )}
        </div>
        {noteModalOverlay}
      </div>
    );
  }

  if (!editable) {
    return (
      <div className="px-3 pb-3 pt-1 space-y-3 border-t border-[#222] mt-1">
        {members.length > 0 && (
          <div>
            <p className="flex items-center gap-1.5 text-white/40 text-[11px] uppercase tracking-wide font-semibold mb-1.5">
              <Users className="w-3 h-3" /> Members
            </p>
            <div className="space-y-1.5">
              {members.map((m, mi) => {
                const note = getMemberNote(fxNotes, m.name);
                return (
                  <div key={mi} className="text-sm">
                    <span className="text-white font-medium">{m.name || "Unnamed"}</span>
                    {m.bus_type && (
                      <span className="ml-1.5 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full" style={{ backgroundColor: iemMonitorColors[m.bus_type] + "22", color: iemMonitorColors[m.bus_type] }}>{m.bus_type}</span>
                    )}
                    {m.instruments && m.instruments.length > 0 && (
                      <span className="text-white/50">
                        {" — "}
                        {m.instruments.map((inst, ii) => (
                          <span key={ii}>
                            {ii > 0 && ", "}
                            {inst.name}
                            {(inst.mic_di || inst.phantom_power) && (
                              <span className="text-white/30">
                                {" ("}
                                {[inst.mic_di, inst.phantom_power ? "+48V" : null].filter(Boolean).join(", ")}
                                {")"}
                              </span>
                            )}
                          </span>
                        ))}
                      </span>
                    )}
                    {note && (
                      <p
                        onClick={() => setNoteModal({ label: `${m.name || "Member"} — Notes`, value: note })}
                        className="text-white/30 text-xs mt-0.5 truncate cursor-pointer hover:text-white/50"
                      >
                        {note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {stagePlotImages.length > 0 && (
          <div>
            <p className="flex items-center gap-1.5 text-white/40 text-[11px] uppercase tracking-wide font-semibold mb-1.5">
              <ImageIcon className="w-3 h-3" /> Stage Plot
            </p>
            <div className="flex gap-2 flex-wrap">
              {stagePlotImages.map((f, ui) => (
                <a key={ui} href={f.url} target="_blank" rel="noopener noreferrer" className="block w-20 h-20 rounded-lg overflow-hidden border border-[#333] hover:border-[#8CFF3D]/50">
                  {(!f.type || f.type.startsWith("image/")) ? (
                    <img src={f.url} alt="Stage plot" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-[#1a1a1a] flex items-center justify-center text-white/40 text-[10px] p-1 text-center">{f.name}</div>
                  )}
                </a>
              ))}
            </div>
          </div>
        )}
        <SubmittedBy name={band.submitter_name} phone={band.submitter_phone} email={band.submitter_email} cardToken={band.submitter_card_share_token} cardName={band.submitter_card_display_name} boxed={false} />
        {band.general_notes && (
          <div>
            <p className="text-white/40 text-[11px] uppercase tracking-wide font-semibold mb-1">General Notes</p>
            <p
              onClick={() => setNoteModal({ label: "General Notes", value: band.general_notes })}
              className="text-white/70 text-sm truncate cursor-pointer hover:text-white"
            >
              {band.general_notes}
            </p>
          </div>
        )}
        {noteModalOverlay}
      </div>
    );
  }

  return (
    <div className="px-3 pb-3 pt-1 space-y-3 border-t border-[#222] mt-1">
      {/* Members are built on the stage (job 267): who stands where and what
          they play, instead of the old list of member rows. */}
      <div>
        <p className="flex items-center gap-1.5 text-white/40 text-[11px] uppercase tracking-wide font-semibold mb-1.5">
          <Users className="w-3 h-3" /> Members
        </p>
        <StageEditor
          members={members}
          setMembers={updateMembers}
          getInstruments={instrumentsOf}
          colors={stageColors}
          onRemoveMember={removeMember}
          busColors={iemMonitorColors || { IEM: "#EAB308", Monitor: "#F97316" }}
          renderMemberExtra={(m) => (m?.name ? (
            <button type="button" onClick={() => setNoteModal({ label: `${m.name} — Notes`, value: getMemberNote(fxNotes, m.name), onChange: (v) => updateMemberNote(m.name, v) })}
              className="w-full text-left rounded-lg border border-[#222] bg-[#111] px-3 py-2.5 text-sm text-white/55 hover:border-[#8CFF3D]/40 hover:text-white/75 truncate">
              {getMemberNote(fxNotes, m.name) || "Add notes for this member (FX, monitor mix, etc.)"}
            </button>
          ) : null)}
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="flex items-center gap-1.5 text-white/40 text-[11px] uppercase tracking-wide font-semibold">
            <ImageIcon className="w-3 h-3" /> Stage Plot
          </p>
          <label className="text-[#8CFF3D] text-xs font-medium hover:bg-[#8CFF3D]/10 px-3 py-2 rounded-lg cursor-pointer">
            + Upload
            <input type="file" accept="image/*,.pdf" multiple className="hidden" onChange={handleUpload} />
          </label>
        </div>
        <div className="flex gap-2 flex-wrap">
          {stagePlotFiles.map((f, i) => (
            <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden border border-[#333]">
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="block w-full h-full">
                {f.type?.startsWith("image/") ? (
                  <img src={f.url} alt={f.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-[#1a1a1a] flex items-center justify-center text-white/40 text-[10px] p-1 text-center">{f.name}</div>
                )}
              </a>
              <button onClick={() => removeFile(i)} className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-black/70 text-white/80 hover:text-white flex items-center justify-center text-sm">✕</button>
            </div>
          ))}
        </div>
      </div>

      <SubmittedBy name={band.submitter_name} phone={band.submitter_phone} email={band.submitter_email} cardToken={band.submitter_card_share_token} cardName={band.submitter_card_display_name} />

      <button
        onClick={() => setNoteModal({ label: "General Notes", value: band.general_notes || "", onChange: (v) => onUpdate("general_notes", v) })}
        className="w-full text-left"
      >
        <Label className="text-white/40 text-[11px] uppercase tracking-wide font-semibold cursor-pointer">General Notes</Label>
        <p className="mt-1 bg-[#111] border border-[#222] rounded-lg px-3 py-2.5 text-white/50 text-sm truncate hover:border-[#8CFF3D]/40 hover:text-white/70">
          {band.general_notes || "Add general notes"}
        </p>
      </button>

      {noteModalOverlay}
    </div>
  );
}

export default function SharedGig() {
  const isDesktop = useIsDesktop();
  const navigate = useNavigate(); const goBack = useGoBack();
  const params = new URLSearchParams(window.location.search);
  const urlToken = params.get("token");
  const inviteToken = params.get("invite");
  const [resolvedToken, setResolvedToken] = useState(inviteToken ? null : urlToken);
  const currentPath = window.location.pathname + window.location.search;

  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [gig, setGig] = useState(null);
  const [serverPermissions, setPermissions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const { preferences } = usePreferences();
  const [sectionSaving, setSectionSaving] = useState({});
  const [sectionSaved, setSectionSaved] = useState({});
  const {
    inviteFor, inviteRoleChoice, inviteUrl, inviteCopied, generatingInvite,
    openInvite, closeInvite, generateInvite, chooseEngineerRole, copyInviteUrl, shareInviteUrl,
  } = useGigInvite({ gigId: gig?.id, user });
  const [engineerCards, setEngineerCards] = useState({});
  // FX / Artist Notes window (job 205): opened from each act's row.
  const [fxOpen, setFxOpen] = useState(false);
  // Tech phone (job 302): tap the event banner to open the event dropdown -
  // the event's details and Engineers on call.
  const [eventOpen, setEventOpen] = useState(false);
  const [cuesAt, setCuesAt] = useState(null); // an act's lighting cue sheet (job 377)
  const [cuesSaving, setCuesSaving] = useState(false);
  const [fxTarget, setFxTarget] = useState("__show__");
  const [fxAct, setFxAct] = useState(null); // from a stage: just that act's notes (job 278)
  // Tracks each act sent for this event, by its set time (job 219).
  const { tracksFor } = useEventTracks(gig?.id);
  const [tracksAct, setTracksAct] = useState(null);
  const [plotAt, setPlotAt] = useState(null); // stage plot open on this act (job 251)
  const [fxDirty, setFxDirty] = useState({ acts: false, show: false });
  const [fxSaving, setFxSaving] = useState(false);
  const [fxSaved, setFxSaved] = useState(false);
  const [isLinkedAlready, setIsLinkedAlready] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  // Invite link (job 143): what it's for, and what happened when we accepted it.
  const [inviteInfo, setInviteInfo] = useState(null);
  const [inviteState, setInviteState] = useState(null); // null | "accepted" | "taken" | "error"
  const [inviteMsg, setInviteMsg] = useState("");

  useEffect(() => {
    const audioId = (gig?.engineer_info || {}).audio?.card_user_id;
    const lightingId = (gig?.engineer_info || {}).lighting?.card_user_id;
    const ids = [audioId, lightingId].filter(Boolean);
    if (ids.length === 0) return;
    supabase
      .from("user_preferences")
      .select("user_id, display_name, card_share_token")
      .in("user_id", ids)
      .then(({ data }) => {
        const map = {};
        (data || []).forEach((row) => { map[row.user_id] = row; });
        setEngineerCards(map);
      });
  }, [gig?.engineer_info]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user || null);
      setCheckingAuth(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user || null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!inviteToken) return;
    const resolveInvite = async () => {
      try {
        const { data, error } = await supabase.rpc("get_gig_invite", { p_token: inviteToken });
        if (error || !data || !data.share_token) { setNotFound(true); setLoading(false); return; }
        setInviteInfo(data);
        setResolvedToken(data.share_token);
      } catch (e) {
        console.error(e);
        setNotFound(true);
        setLoading(false);
      }
    };
    resolveInvite();
  }, [inviteToken]);

  useEffect(() => {
    const load = async () => {
      if (!resolvedToken) {
        if (!inviteToken && !urlToken) { setNotFound(true); setLoading(false); }
        return;
      }
      try {
        const [gigRes, permsRes] = await Promise.all([
          supabase.rpc("get_shared_gig", { p_token: resolvedToken }),
          supabase.rpc("get_gig_section_permissions", { p_token: resolvedToken }),
        ]);
        if (gigRes.error) throw gigRes.error;
        if (!gigRes.data) { setNotFound(true); setLoading(false); return; }
        setGig({ ...gigRes.data, bands: (gigRes.data.bands || []).map((b, i) => ({ ...b, sort_order: i })) });
        if (permsRes.error) console.error(permsRes.error);
        setPermissions(permsRes.data || { is_owner: false, my_roles: [], claimed_roles: [], invited_roles: [], granted_sections: [] });

        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (authUser && gigRes.data.id) {
          const { data: linkRow } = await supabase
            .from("linked_gigs")
            .select("id")
            .eq("user_id", authUser.id)
            .eq("show_id", gigRes.data.id)
            .maybeSingle();
          setIsLinkedAlready(!!linkRow);
        }
      } catch (e) {
        console.error(e);
        setNotFound(true);
      }
      setLoading(false);
    };
    load();
  }, [resolvedToken]);

  // Accept the invite as soon as the person is signed in on its link (job
  // 143) - before, it only happened on their first Save here, so most
  // invites stayed "waiting". The server allows one person per invite.
  const acceptedFor = useRef(null);
  // A venue's invite that's still open shows as a web first (job 322): they
  // join when they press Accept the show there, not just by opening it.
  // Signed out, a venue can skip the invite web and fill in as a guest (job 528).
  const venueInviteView = !!inviteToken && inviteInfo?.invited_role === "venue" && !inviteInfo.is_owner && !inviteInfo.yours && !inviteInfo.taken && inviteInfo.status === "pending";
  // The guest key (job 528): an open invite opened signed out holds its key
  // and opens the event the way an account holding that role sees it (the
  // event web). A venue's invite does it from "Fill in your part without an
  // account" on its invite web.
  const openGuestInvite = !user && !checkingAuth && !!inviteToken && !!resolvedToken && inviteInfo?.status === "pending" && !inviteInfo.taken && !inviteInfo.is_owner;
  // The invite keyword (job 536): a device that already unlocked this invite
  // goes straight in; otherwise the key asks for the keyword (or, the first
  // time, has the invited person make one).
  const [keyGate, setKeyGate] = useState(false);
  const goInAsGuest = (secret) => {
    setGuestKey({ invite: inviteToken, share: resolvedToken, role: inviteInfo.invited_role, granted: inviteInfo.granted_sections || [], secret });
    // Keep the invite in the address so a refresh or a reopened tab finds the key (job 531).
    navigate(`/gig/web?token=${resolvedToken}&invite=${inviteToken}`, { replace: true });
  };
  const enterAsGuest = () => {
    const held = guestKeyFor(resolvedToken);
    if (held?.secret && held.invite === inviteToken && inviteInfo?.has_keyword) goInAsGuest(held.secret);
    else setKeyGate(true);
  };
  useEffect(() => {
    if (openGuestInvite && !venueInviteView) enterAsGuest();
  }, [openGuestInvite, venueInviteView]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!inviteToken || !user?.id || !resolvedToken || !gig?.id || venueInviteView) return;
    const key = `${inviteToken}:${user.id}`;
    if (acceptedFor.current === key) return;
    acceptedFor.current = key;
    (async () => {
      const { data, error } = await supabase.rpc("accept_gig_invite", { p_token: inviteToken });
      if (error) {
        console.error(error);
        const taken = /already joined/i.test(error.message || "");
        setInviteState(taken ? "taken" : "error");
        setInviteMsg(taken ? error.message : "Couldn't join with this invite just now. Try reloading the page.");
        return;
      }
      if (data?.status === "owner") return;
      // You're on the event now: link it to your account and refresh what you can edit.
      await supabase.from("linked_gigs").upsert({ user_id: user.id, show_id: gig.id, share_token: resolvedToken }, { onConflict: "user_id,show_id", ignoreDuplicates: true });
      setIsLinkedAlready(true);
      const { data: perms } = await supabase.rpc("get_gig_section_permissions", { p_token: resolvedToken });
      if (perms) setPermissions(perms);
      if (data?.status === "accepted") setInviteState("accepted");
      // Then open the event the way they'll use it from now on: the event
      // web (audio / lighting phones get their tech page there), the same
      // page a guest gets on the link (job 539).
      navigate(`/gig/web?token=${resolvedToken}`, { replace: true });
    })();
  }, [inviteToken, user?.id, resolvedToken, gig?.id, venueInviteView]);
  const inviteRoleLabel = inviteInfo ? (ACCOUNT_TYPE_STYLES[inviteInfo.invited_role]?.label || inviteInfo.invited_role) : "";

  const update = (field, val) => setGig((g) => ({ ...g, [field]: val }));
  const updateSection = (section, field, val) =>
    setGig((g) => ({ ...g, [section]: { ...(g[section] || {}), [field]: val } }));
  const updateEngineerRole = (role, field, val) =>
    setGig((g) => ({
      ...g,
      engineer_info: {
        ...(g.engineer_info || {}),
        [role]: { ...((g.engineer_info || {})[role] || {}), [field]: val },
      },
    }));
  const toggleConnectCard = (role) => {
    if (!user) {
      const path = window.location.pathname + window.location.search;
      try { sessionStorage.setItem("post_auth_redirect", path); } catch {}
      navigate("/login?redirect=" + encodeURIComponent(path));
      return;
    }
    const current = (gig.engineer_info || {})[role] || {};
    updateEngineerRole(role, "card_user_id", current.card_user_id === user.id ? null : user.id);
  };
  const [expandedBands, setExpandedBands] = useState(new Set());
  const toggleExpanded = (i) => {
    setExpandedBands((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      return next;
    });
  };

  const updateBand = (i, field, val) => {
    const bands = [...gig.bands];
    bands[i] = { ...bands[i], [field]: val };
    update("bands", bands);
  };
  const addBand = () => update("bands", [...(gig.bands || []), { role: "N/A", band_name: "", genre_tags: [], set_length_minutes: "", sort_order: gig.bands.length }]);
  const removeBand = (i) => update("bands", gig.bands.filter((_, idx) => idx !== i));
  // Lineup order (job 120): move an act up or down; saved with the section.
  const moveBand = (i, dir) => {
    const j = i + dir;
    const list = [...(gig.bands || [])];
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    update("bands", list.map((b, k) => ({ ...b, sort_order: k })));
    setExpandedBands(new Set());
  };

  // Loads a saved venue/artist template (from My Templates) into this
  // shared gig - a venue template fills the Venue section, an artist
  // template gets added as a new act in the lineup, pre-filled so the
  // engineer doesn't retype a room or act they already know.
  const loadVenueTemplate = (name, data) => {
    setGig((g) => ({ ...g, ...venueFromTemplate(name, data, g) }));
  };
  const loadArtistTemplateAsNewBand = (name, data) => {
    update("bands", [...(gig.bands || []), {
      role: "N/A",
      ...artistFromTemplate(name, data),
      sort_order: (gig.bands || []).length,
    }]);
  };

  // Loads the viewer's own single saved template (from My Templates) into
  // the matching section - venue/manager each keep
  // one reusable template, unlike the engineer/lighting multi-template
  // library above. Uploaded documents merge in rather than overwrite, so
  // loading twice doesn't duplicate files already on the gig.
  const mergeDocuments = (existing, incoming) => [
    ...(existing || []),
    ...(incoming || []).filter((d) => !(existing || []).some((e) => e.url === d.url)),
  ];
  const fetchMySectionTemplate = async () => {
    if (!user) return {};
    const { data } = await supabase.from("user_preferences").select("section_template").eq("user_id", user.id).maybeSingle();
    return data?.section_template || {};
  };
  const loadOwnVenueTemplate = async () => {
    const t = await fetchMySectionTemplate();
    setGig((g) => ({
      ...g,
      city: t.city || g.city,
      state: t.state || g.state,
      wifi_network: t.wifi_network || g.wifi_network,
      wifi_password: t.wifi_password || g.wifi_password,
      console: t.console || g.console,
      power_notes: t.power_notes || g.power_notes,
      venue_documents: mergeDocuments(g.venue_documents, t.documents),
    }));
  };
  const loadOwnManagerTemplate = async () => {
    const t = await fetchMySectionTemplate();
    setGig((g) => ({
      ...g,
      manager_info: {
        ...(g.manager_info || {}),
        contact_name: t.contact_name || (g.manager_info || {}).contact_name,
        contact_title: t.contact_title || (g.manager_info || {}).contact_title,
        contact_phone: t.contact_phone || (g.manager_info || {}).contact_phone,
        contact_email: t.contact_email || (g.manager_info || {}).contact_email,
        advancing_notes: t.advancing_notes || (g.manager_info || {}).advancing_notes,
        guest_list: t.guest_list || (g.manager_info || {}).guest_list,
        documents: mergeDocuments((g.manager_info || {}).documents, t.documents),
      },
    }));
  };
  const loadOwnBandAsNewAct = async () => {
    if (!user) return;
    const { data } = await supabase.from("user_preferences").select("band_template").eq("user_id", user.id).maybeSingle();
    const t = data?.band_template || {};
    update("bands", [...(gig.bands || []), {
      role: "N/A",
      band_name: t.band_name || preferences?.display_name || "My Artist",
      genre_tags: t.genre_tags || [],
      band_members: t.band_members || [],
      stage_plot_url: t.stage_plot_url || "",
      stage_plot_files: t.stage_plot_files || [],
      general_notes: t.general_notes || "",
      set_length_minutes: "",
      sort_order: (gig.bands || []).length,
    }]);
  };

  // The guest key (job 528): signed out on an invite nobody has joined with
  // an account yet, the link itself lets them fill in that role's section
  // (and any sections the owner handed over) - nothing else in Show Pilot.
  // Once someone joins with an account, the invite is theirs and the key closes.
  // Here on a held key: a tech phone's event page (the event web sends audio
  // and lighting phones here, the same as for an account).
  const heldKey = !user ? guestKeyFor(resolvedToken) : null;
  const guest = !!heldKey;
  const permissions = guest
    ? { ...(serverPermissions || {}), is_owner: false, my_roles: [heldKey.role], granted_sections: heldKey.granted || [], guest: true }
    : serverPermissions;
  // On a held key, lib/guestKey sends these calls through guest_gig_call.
  const rpc = (fn, args) => supabase.rpc(fn, args);
  const canEdit = !!user || guest;
  // A guest sees the event the way their invited role would.
  const isTechProductionAccount = ["engineer", "lighting"].includes((guest ? heldKey.role : accountTypeOf(preferences)) || "engineer");
  // Tech profiles only see what matters to the tech side of the show (job 120):
  // no requirements checklists, no guest list.
  const techView = isTechProductionAccount;
  // On a tech phone the event is just these dropdowns: no web, tasks in a box from the header.
  const techPhone = isTechProductionAccount && !isDesktop;
  // Your own picture for this event (if you set one) for the banner.
  const [myIcon, setMyIcon] = useState(null);
  const gigId = gig?.id;
  useEffect(() => {
    if (!techPhone || !gigId) return;
    let off = false;
    fetchMyIcons().then((m) => { if (!off) setMyIcon(m?.[gigId] || null); }).catch(() => {});
    return () => { off = true; };
  }, [techPhone, gigId]);
  // No account, no templates to load from (job 528).
  const myAccountType = guest ? null : accountTypeOf(preferences);
  const busPresets = preferences?.mix_bus_presets || [];
  const iemMonitorColors = {
    IEM: busPresets.find((p) => p.bus_type === "IEM")?.color || "#EAB308",
    Monitor: busPresets.find((p) => p.bus_type === "Monitor")?.color || "#F97316",
  };
  const canEditSection = (section) => {
    if (!canEdit) return false;
    if (permissions?.is_owner) return true;
    if (permissions?.my_roles?.includes(section)) return true;
    // An Artist invite holds the Artist / MGMT section (job 528).
    if (section === "manager" && permissions?.my_roles?.includes("band")) return true;
    // A section the owner explicitly delegated to this person (set when
    // they were invited to their own role) works like holding that role
    // outright - it's a deliberate grant, so it isn't blocked by someone
    // else already holding the section.
    if (permissions?.granted_sections?.includes(section)) return true;
    // Everything else is locked. A pending invite no longer opens a section
    // to everyone (job 143): the invited person joins when they open their
    // link signed in, and then holds the role.
    return false;
  };
  const isLocked = (section) => canEdit && !permissions?.is_owner && !canEditSection(section);

  // The Engineer/Lighting section covers two distinct invite roles that
  // write to the same data, so its permission check considers either role
  // invited/held, and the section counts as "claimed" if either has been accepted.
  const canEditEngineerSection = () => {
    if (!canEdit) return false;
    if (permissions?.is_owner) return true;
    if (permissions?.my_roles?.includes("engineer") || permissions?.my_roles?.includes("lighting")) return true;
    if (permissions?.granted_sections?.includes("engineer") || permissions?.granted_sections?.includes("lighting")) return true;
    return false;
  };
  const isEngineerLocked = () => canEdit && !permissions?.is_owner && !canEditEngineerSection();
  // Every event has all three profiles (venue, manager / artist, audio / lighting).
  const isSectionIncluded = () => true;
  const ACCOUNT_TYPE_TO_SECTION = { band: "manager", venue: "venue", manager: "manager" };
  const isMyOwnerSection = (key) => permissions?.is_owner && ACCOUNT_TYPE_TO_SECTION[accountTypeOf(preferences)] === key;
  const isMyOwnerEngineerSection = () => permissions?.is_owner && ["engineer", "lighting"].includes(accountTypeOf(preferences));
  const myEngineerRole = () => (permissions?.my_roles?.includes("lighting") && !permissions?.my_roles?.includes("engineer") ? "lighting" : "engineer");

  // Marks the gig as linked to this account and accepts any invite that
  // brought them here - called after any section save so a person only
  // ever touching their own section still ends up properly linked.
  const markLinkedAndAccepted = async () => {
    if (!gig?.id) return;
    // The owner never needs to be linked to their own show - doing so
    // creates a self-referential linked_gigs row that then makes the
    // event appear twice on their own Home page (once as owned, once as
    // linked).
    if (permissions?.is_owner) return;
    if (guest) return; // a guest has no account to link it to
    // Read the signed-in account at click time: someone who signed in from
    // the shared link can still have a stale `user` from before sign-in.
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const uid = authUser?.id || user?.id;
    if (!uid) throw new Error("Sign in to save this event to Linked.");
    const { error: linkError } = await supabase
      .from("linked_gigs")
      // ignoreDuplicates = ON CONFLICT DO NOTHING. linked_gigs has no UPDATE
      // policy, so a plain upsert is rejected when you're already linked
      // (job 109); this adds new links and leaves existing ones alone.
      .upsert({ user_id: uid, show_id: gig.id, share_token: resolvedToken }, { onConflict: "user_id,show_id", ignoreDuplicates: true });
    // Don't show "Saved" when the event never reached the Linked tab.
    if (linkError) throw linkError;
    if (inviteToken) {
      const { error: inviteError } = await supabase.rpc("accept_gig_invite", { p_token: inviteToken });
      if (inviteError) console.error(inviteError);
    }
    setIsLinkedAlready(true);
  };

  // A save that didn't go through says so (job 528: before, the button just
  // stopped spinning and nothing was saved).
  const saveFailedToast = (e) => toast({ title: "Couldn't save", description: e?.message || "Check your connection and try again.", variant: "destructive" });

  const saveSection = async (sectionKey, data) => {
    setSectionSaving((s) => ({ ...s, [sectionKey]: true }));
    try {
      const { error } = await rpc("update_gig_section", { p_token: resolvedToken, p_section: sectionKey, p_updates: data });
      if (error) throw error;
      await markLinkedAndAccepted();
      setSectionSaved((s) => ({ ...s, [sectionKey]: true }));
      setTimeout(() => setSectionSaved((s) => ({ ...s, [sectionKey]: false })), 2000);
    } catch (e) {
      console.error(e);
      saveFailedToast(e);
    }
    setSectionSaving((s) => ({ ...s, [sectionKey]: false }));
  };

  const saveVenueSection = () => saveSection("venue", {
    venue: gig.venue, city: gig.city, state: gig.state,
    wifi_network: gig.wifi_network, wifi_password: gig.wifi_password,
    console: gig.console, power_notes: gig.power_notes, venue_checklist: gig.venue_checklist,
    // What this page loaded (job 569): only the fields changed here get saved.
    ...(gig._base ? { _base: gig._base } : {}),
  });
  // This section covers both the Manager contact fields (saved via
  // update_gig_section) and the Lineup/band members list, which lives in
  // a separate table and is only persisted through update_shared_gig -
  // so its Update button needs to trigger both saves together.
  const saveManagerSection = async () => {
    setSectionSaving((s) => ({ ...s, manager: true }));
    try {
      const [sectionRes, bandsRes] = await Promise.all([
        rpc("update_gig_section", { p_token: resolvedToken, p_section: "manager", p_updates: gig.manager_info || {} }),
        rpc("update_shared_gig", { p_token: resolvedToken, p_updates: { bands: gig.bands || [], _bands_loaded: gig._bands_loaded } }),
      ]);
      if (sectionRes.error) throw sectionRes.error;
      if (bandsRes.error) throw bandsRes.error;
      await markLinkedAndAccepted();
      setSectionSaved((s) => ({ ...s, manager: true }));
      setTimeout(() => setSectionSaved((s) => ({ ...s, manager: false })), 2000);
    } catch (e) {
      console.error(e);
      saveFailedToast(e);
    }
    setSectionSaving((s) => ({ ...s, manager: false }));
  };
  const saveEngineerSection = () => saveSection(myEngineerRole(), gig.engineer_info || {});

  // Requirements are small enough that each action saves immediately -
  // there's no batched "Update" step, since a checklist item is its own
  // decision rather than a form field to fill in over time.
  const addRequirement = async (section, name, value) => {
    const { data, error } = await rpc("add_show_requirement", { p_token: resolvedToken, p_section: section, p_name: name, p_value: value || null });
    if (error) {
      console.error(error);
      throw error;
    }
    setGig((g) => ({ ...g, requirements: [...(g.requirements || []), data] }));
  };
  const updateRequirementStatus = async (id, status) => {
    try {
      const { data, error } = await rpc("update_show_requirement", { p_token: resolvedToken, p_requirement_id: id, p_status: status });
      if (error) throw error;
      setGig((g) => ({ ...g, requirements: (g.requirements || []).map((r) => (r.id === id ? data : r)) }));
    } catch (e) {
      console.error(e);
      saveFailedToast(e);
    }
  };
  const deleteRequirement = async (id) => {
    try {
      const { error } = await rpc("delete_show_requirement", { p_token: resolvedToken, p_requirement_id: id });
      if (error) throw error;
      setGig((g) => ({ ...g, requirements: (g.requirements || []).filter((r) => r.id !== id) }));
    } catch (e) {
      console.error(e);
    }
  };
  const scrollToSection = (section) => {
    const el = document.getElementById(`section-${section}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Handles the top-level event details (name, date, venue basics) plus
  // marking the gig linked - the 5 role sections below now save
  // independently via their own Update buttons.
  //
  // Only the owner is allowed to persist event_name/date/venue/etc (the
  // update_shared_gig RPC enforces this and throws "Only the owner can
  // edit event details" for anyone else). Sending the whole `gig` object
  // regardless of who's saving means that RPC call always fails for a
  // non-owner - and since it throws before markLinkedAndAccepted() runs,
  // an invited collaborator pressing Save would never actually get linked
  // or have their invite accepted; the shared gig just wouldn't show up
  // on their Linked tab. Gate the event-details RPC to owners only;
  // everyone else's Save just needs to link/accept the invite.
  const handleSave = async () => {
    setSaving(true);
    setSaveFailed(false);
    try {
      if ((await auto.flush()) === false) throw new Error("Couldn't save");
      await markLinkedAndAccepted();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error(e);
      setSaveFailed(true);
    }
    setSaving(false);
  };

  // Every edit saves by itself, and the page keeps up with the other device
  // (cross-device audit, 2026-12-06): Update / Save just save now.
  const EVENT_FIELDS = ["event_name", "band_name", "venue", "date", "city", "state", "event_type", "event_subtype", "event_type_meta"];
  const sameJ = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const mayLineup = canEdit && (!!permissions?.is_owner || canEditSection("manager"));
  const parts = (a, b) => ({
    event: !!permissions?.is_owner && EVENT_FIELDS.some((k) => !sameJ(a?.[k], b?.[k])),
    venue: canEditSection("venue") && gigChanged.venue(a, b),
    manager: canEditSection("manager") && gigChanged.manager(a, b),
    bands: mayLineup && gigChanged.bands(a, b),
    engineer: canEditEngineerSection() && gigChanged.engineer(a, b),
  });
  const auto = useGigAutoSave({
    value: gig,
    setValue: setGig,
    fetchFresh: async () => {
      if (!resolvedToken) return null;
      const { data, error } = await supabase.rpc("get_shared_gig", { p_token: resolvedToken });
      if (error || !data) return null;
      return { ...data, bands: (data.bands || []).map((b, i) => ({ ...b, sort_order: i })) };
    },
    dirtyOf: (a, b) => Object.values(parts(a, b)).some(Boolean),
    save: async (before, now) => {
      const d = parts(before, now);
      const jobs = [];
      if (d.event || d.bands) {
        const up = {};
        if (d.event) { EVENT_FIELDS.forEach((k) => { up[k] = now[k]; }); if (now._base) up._base = now._base; }
        if (d.bands) { up.bands = now.bands || []; up._bands_loaded = now._bands_loaded; }
        jobs.push(rpc("update_shared_gig", { p_token: resolvedToken, p_updates: up }));
      }
      if (d.venue) jobs.push(rpc("update_gig_section", { p_token: resolvedToken, p_section: "venue", p_updates: venueUpdates(now) }));
      if (d.manager) jobs.push(rpc("update_gig_section", { p_token: resolvedToken, p_section: "manager", p_updates: now.manager_info || {} }));
      if (d.engineer) jobs.push(rpc("update_gig_section", { p_token: resolvedToken, p_section: myEngineerRole(), p_updates: now.engineer_info || {} }));
      if (!jobs.length) return;
      const res = await Promise.all(jobs);
      const bad = res.find((r) => r.error);
      if (bad) { saveFailedToast(bad.error); throw bad.error; }
      await markLinkedAndAccepted();
    },
    enabled: !loading && !!gig && canEdit,
  });

  if (loading || checkingAuth) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
      </div>
    );
  }

  if (notFound || !gig) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-white/50 text-lg mb-2">Gig not found</p>
          <p className="text-white/30 text-sm">This share link may be invalid.</p>
        </div>
      </div>
    );
  }

  if (keyGate && openGuestInvite) {
    const signIn = () => {
      const path = `/gig/shared?invite=${inviteToken}`;
      try { sessionStorage.setItem("post_auth_redirect", path); } catch {}
      navigate("/login?redirect=" + encodeURIComponent(path));
    };
    return <InviteKeyGate invite={inviteInfo} gig={gig} inviteToken={inviteToken} shareToken={resolvedToken} onUnlocked={goInAsGuest} onSignIn={signIn} />;
  }

  if (venueInviteView) {
    return <EventInviteView invite={inviteInfo} gig={gig} shareToken={resolvedToken} inviteToken={inviteToken} user={user}
      onGuest={enterAsGuest} />;
  }

  const title = eventTitle(gig);
  // Only the event owner or the Artist / MGMT can change the lineup (the
  // server refuses anyone else); everyone else sees it read-only, in order.
  const canEditLineup = canEdit && (!!permissions?.is_owner || canEditSection("manager"));
  // Stage plot on the event (job 255): artist / mgmt and audio profiles see it on
  // desktop; whoever can edit the lineup can build / edit the stage from it.
  const stageRole = ["engineer", "manager", "band"].includes(myAccountType || "engineer");
  // Lighting cues (job 377): the LD on this event (or whoever runs the
  // lineup) opens and edits an act's cue sheet; it saves on its own.
  const isLightingViewer = accountTypeOf(preferences) === "lighting" || !!permissions?.my_roles?.includes("lighting");
  // An act's cue sheet as a PDF (jobs 418, 431).
  const ldCuePdf = (b) => openCueSheetPdf({ actName: b.band_name || "Act", eventLine: [gig?.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "", gig?.venue].filter(Boolean).join(" · "), sheet: b.lighting_cues }).catch(() => {});
  const canEditCues = canEdit && (!!permissions?.is_owner || canEditSection("manager") || !!permissions?.my_roles?.includes("lighting"));
  const saveCues = async () => {
    const b = (gig?.bands || [])[cuesAt];
    if (!b) return;
    setCuesSaving(true);
    const { error } = await rpc("set_act_lighting_cues", { p_token: resolvedToken, p_sort_order: b.sort_order ?? cuesAt, p_band_name: b.band_name || null, p_cues: b.lighting_cues || null });
    setCuesSaving(false);
    if (error) { console.error(error); toast({ title: "Couldn't save the cues", description: error.message, variant: "destructive" }); return; }
    // The LD keeps it with their template for the band too (job 435).
    if (isLightingViewer && b.band_name && cueSheetHasAny(b.lighting_cues)) saveLdBandCues({ name: b.band_name, cues: b.lighting_cues }).catch((e) => console.error(e));
    toast({ title: "Cues saved" });
    setCuesAt(null);
  };
  // The LD opens an act's cue sheet (job 435): when the act sent none, it
  // starts from the LD's template for the band, if it has one.
  const openLdCues = async (i) => {
    const b = (gig?.bands || [])[i];
    if (b && !cueSheetHasAny(b.lighting_cues) && b.band_name) {
      const saved = await getLdBandCues(b.band_name).catch(() => null);
      if (saved) setGig((g) => ({ ...g, bands: (g.bands || []).map((x, k) => (k === i ? { ...x, lighting_cues: saved } : x)) }));
    }
    setCuesAt(i);
  };
  const editStage = canEditLineup ? async (i, list) => {
    const bands = (gig?.bands || []).map((b, k) => (k === i ? { ...b, band_members: list } : b));
    const { error } = await rpc("update_shared_gig", { p_token: resolvedToken, p_updates: { bands } });
    if (error) { console.error(error); return "Couldn't save the stage. Try again."; }
    setGig((g) => ({ ...g, bands }));
    return null;
  } : null;
  const location = [gig.venue, [gig.city, gig.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const managerInfo = gig.manager_info || {};

  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-16">
      <div className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-b border-[#1a1a1a]">
        <div className="px-4 py-4 max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button onClick={() => goBack()} className="p-1 text-white/60 hover:text-white shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </button>
            {/* Tech phones: the title lives in the event banner below (job 134). */}
            {!techPhone && (
            <div className="min-w-0">
              <h1 className="text-white font-bold text-lg leading-tight truncate">{title}</h1>
              <p className="text-white/40 text-xs mt-0.5">{canEdit ? "Editing shared gig" : "Viewing shared gig"}</p>
            </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {guest ? null : techPhone ? (
              // No chat icon: chats live on the Chats tab (job 134).
              <TasksButton token={resolvedToken} />
            ) : (<>
              {/* Tasks with your number on it, on every layout (job 210). */}
              <TasksButton token={resolvedToken} />
              <button
                onClick={() => navigate(`/gig/web?token=${resolvedToken}`)}
                className="flex items-center gap-1.5 bg-[#1a1a1a] border border-[#2a2a2a] text-white/70 font-semibold text-sm px-3 py-2 rounded-xl hover:bg-[#222] transition-colors"
                title="View this gig as a role hub"
              >
                Gig Web
              </button>
            </>)}
          {canEdit && !guest && (
            <>
              {!techPhone && (<>
              {DIRECT_MESSAGES_OPEN && <button
                onClick={() => navigate(`/gig/messages?token=${resolvedToken}`)}
                className="flex items-center gap-1.5 bg-[#1a1a1a] border border-[#2a2a2a] text-white/70 font-semibold text-sm px-3 py-2 rounded-xl hover:bg-[#222] transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>DMs</span>
              </button>}
              <button
                onClick={() => navigate(`/gig/rooms?token=${resolvedToken}`)}
                className="flex items-center gap-1.5 bg-[#1a1a1a] border border-[#2a2a2a] text-white/70 font-semibold text-sm px-3 py-2 rounded-xl hover:bg-[#222] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Rooms</span>
              </button>
              </>)}
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-1.5 bg-[#8CFF3D] text-black font-semibold text-sm px-3 py-2 rounded-xl hover:bg-[#7ae62e] transition-colors disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Saving..." : saved ? "Saved ✓" : saveFailed ? "Not saved, try again" : (permissions?.is_owner || isLinkedAlready || techPhone) ? "Save" : "Save to Linked"}
              </button>
            </>
          )}
          </div>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-lg mx-auto space-y-3">
        {inviteState === "accepted" && (
          <div className="rounded-2xl p-3.5 flex items-center gap-2 text-[13px]" style={{ background: "rgba(140,255,61,0.1)", border: "1px solid rgba(140,255,61,0.4)", color: "#8CFF3D" }}>
            <Check className="w-4 h-4 shrink-0" /> You're on this event as {inviteRoleLabel}. It's in your Linked events.
          </div>
        )}
        {(inviteState === "taken" || inviteState === "error") && (
          <div className="rounded-2xl p-3.5 text-[13px] text-red-300 bg-red-500/10 border border-red-400/30">{inviteMsg}</div>
        )}
        {guest && (
          <div className="rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2" style={{ background: "rgba(140,255,61,0.08)", border: "1px solid rgba(140,255,61,0.35)" }}>
            <p className="text-[13px] text-white/85 min-w-0">
              <span className="font-semibold text-[#8CFF3D]">You're in as a guest</span> for {ACCOUNT_TYPE_STYLES[heldKey.role]?.label || heldKey.role}. Make an account to keep this show.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  try { sessionStorage.setItem("post_auth_redirect", `/gig/shared?invite=${heldKey.invite}`); } catch {}
                  window.location.href = "/login?redirect=" + encodeURIComponent(`/gig/shared?invite=${heldKey.invite}`);
                }}
                className="text-xs font-semibold text-white/70 hover:text-white px-2 py-1.5"
              >
                Sign in
              </button>
              <button
                onClick={() => {
                  try { sessionStorage.setItem("post_auth_redirect", `/gig/shared?invite=${heldKey.invite}`); } catch {}
                  window.location.href = "/register?redirect=" + encodeURIComponent(`/gig/shared?invite=${heldKey.invite}`);
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-black bg-[#8CFF3D] px-3 py-1.5 rounded-lg hover:bg-[#7ae62e]"
              >
                <UserPlus className="w-3.5 h-3.5" /> Make an account
              </button>
            </div>
          </div>
        )}
        {!canEdit && (
          <div className="bg-[#111] border border-[#222] rounded-2xl p-4 flex items-center justify-between gap-3">
            <p className="text-white/50 text-xs">{inviteToken && inviteRoleLabel ? `Sign in or create an account to join this event as ${inviteRoleLabel}` : "Sign in to edit this gig"}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  try { sessionStorage.setItem("post_auth_redirect", currentPath); } catch {}
                  window.location.href = "/login?redirect=" + encodeURIComponent(currentPath);
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-white bg-[#1a1a1a] border border-[#2a2a2a] px-3 py-1.5 rounded-lg hover:bg-[#222]"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign In
              </button>
              <button
                onClick={() => {
                  try { sessionStorage.setItem("post_auth_redirect", currentPath); } catch {}
                  window.location.href = "/register?redirect=" + encodeURIComponent(currentPath);
                }}
                className="flex items-center gap-1.5 text-xs font-semibold text-black bg-[#8CFF3D] px-3 py-1.5 rounded-lg hover:bg-[#7ae62e]"
              >
                <UserPlus className="w-3.5 h-3.5" /> Create Account
              </button>
            </div>
          </div>
        )}

        {/* Invited, on a tech phone (job 539): their own tech page, with one
            line saying whose event it is and what they're on. */}
        {techPhone && gig && !permissions?.is_owner && (permissions?.my_roles || []).some((r) => r === "engineer" || r === "lighting") && (
          <div className="rounded-2xl px-3.5 py-2.5 flex items-center gap-3" style={{ background: "rgba(140,255,61,0.08)", border: "1px solid rgba(140,255,61,0.4)" }}>
            <span className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-[13px] font-bold" style={{ color: "#8CFF3D", border: "2px solid #8CFF3D", background: "#0f1a09" }}>
              {String(gig.owner_display_name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
            </span>
            <p className="text-[13.5px] leading-snug text-white/85 min-w-0">
              <span className="font-semibold text-[#8CFF3D]">{gig.owner_display_name || "Someone"} invited you</span> on {(permissions?.my_roles || []).includes("lighting") ? "lighting" : "audio"}
              <span className="block text-[12px] text-white/45">Your tech page for their event.</span>
            </p>
          </div>
        )}
        {techPhone && (
          <button type="button" onClick={() => setEventOpen((o) => !o)} aria-expanded={eventOpen} aria-label={eventOpen ? "Hide event info" : "Show event info"}
            className="relative block w-full text-left p-0 bg-transparent border-0 rounded-2xl">
            <EventBanner gig={gig} imageUrl={myIcon} title={title} />
            <span className="absolute right-3 bottom-3 w-9 h-9 rounded-full bg-black/55 border border-white/15 flex items-center justify-center text-white/85">
              <ChevronDown className={`w-5 h-5 transition-transform ${eventOpen ? "rotate-180" : ""}`} />
            </span>
          </button>
        )}
        {/* Engineers on call right under the banner, as on the tech's own
            event page (job 539). */}
        {techPhone && gig && (
          <OnCallStrip
            gig={gig}
            ownerType={permissions?.owner_account_type}
            canEdit={canEditEngineerSection()}
            onSetLightsToo={async (v) => {
              const ei = gig.engineer_info || {};
              const next = { ...ei, lighting: { ...(ei.lighting || {}), same_as_audio: v } };
              setGig((g) => ({ ...g, engineer_info: next }));
              await saveSection(myEngineerRole(), next);
            }}
          />
        )}
        {/* Pinned sheets (job 314): what the Venue / Manager pinned, live. */}
        {techPhone && gig && <div className="mt-3"><PinnedBoard gig={gig} /></div>}
        {/* The stage plot card is off the tech phone (job 302): it's in the
            Performers tab. Desktop keeps it. */}
        {isDesktop && stageRole && !techPhone && <StagePlotCard acts={gig?.bands || []} token={resolvedToken} onActs={(bands) => setGig((g) => ({ ...g, bands }))} busColors={iemMonitorColors} onEditMembers={editStage} onOpenNotes={(i) => { setFxTarget(i); setFxAct(i); setFxDirty({ acts: false, show: false }); setFxOpen(true); }} />}

        {(!techPhone || eventOpen) && (
        <div className="bg-[#161616] rounded-2xl border border-[#222] p-4 space-y-3">
          {/* Only the owner can actually persist these (update_shared_gig
              rejects anyone else), so show them as editable only for the
              owner - otherwise a collaborator could type into a field that
              looks savable but silently never saves. */}
          {permissions?.is_owner ? (
            <>
              <div>
                <Label className="text-white/50 text-xs">Event Name</Label>
                <Input value={gig.event_name || ""} onChange={(e) => update("event_name", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white" placeholder="e.g. Friday Night Showcase" />
              </div>
              <div>
                <Label className="text-white/50 text-xs">Event Type</Label>
                <Select value={gig.event_type || ""} onValueChange={(v) => update("event_type", v)}>
                  <SelectTrigger className="mt-1 h-10 bg-[#111] border-[#222] text-white w-48">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                    {[...buildEventTypeOptions([], preferences?.custom_event_types, preferences?.hidden_event_types, gig.event_type), "Other"].map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-white/50 text-xs">Date *</Label>
                <Input type="date" value={gig.date || ""} onChange={(e) => update("date", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white [color-scheme:dark] w-44" />
              </div>
            </>
          ) : (
            <>
              {gig.date && (
                <div className="flex items-center gap-2 text-white/70 text-sm">
                  <Calendar className="w-4 h-4 text-white/30 shrink-0" />
                  <span>{new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
                </div>
              )}
              {gig.event_type && <p className="text-white/40 text-xs">{eventTypeLabel(gig)}</p>}
            </>
          )}
        </div>
        )}

        {(() => {
          // Tech phones: no Needs Attention block (job 119).
          if (techPhone) return null;
          const attention = (gig.requirements || []).filter((r) => r.status === "conflict" || r.status === "requested");
          if (attention.length === 0) return null;
          const sorted = [...attention].sort((a, b) => (a.status === "conflict" ? 0 : 1) - (b.status === "conflict" ? 0 : 1));
          return (
            <div className="bg-[#161616] border border-[#2a2a2a] rounded-2xl p-4">
              <p className="text-white/40 text-xs uppercase tracking-wider font-semibold mb-2">Needs Attention</p>
              <div className="space-y-1.5">
                {sorted.map((r) => {
                  const sectionColor = SECTION_COLORS[r.section] || "#999";
                  const isConflict = r.status === "conflict";
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => scrollToSection(r.section)}
                      className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-lg hover:bg-white/5 transition-colors"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isConflict ? "bg-red-400" : "bg-amber-400"}`} />
                      <span className="text-[10px] font-bold uppercase tracking-wide shrink-0" style={{ color: sectionColor }}>{SECTION_LABELS[r.section]}</span>
                      <span className="text-white/70 text-sm truncate flex-1">{r.name}{r.value ? ` — ${r.value}` : ""}</span>
                      <span className={`text-[10px] font-bold uppercase shrink-0 ${isConflict ? "text-red-400" : "text-amber-400"}`}>{isConflict ? "Conflict" : "Pending"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {isSectionIncluded("venue") && (
        <div id="section-venue">
        <GigSection title={`${techPhone ? "Venue Info" : "Venue"}${(permissions?.my_roles?.includes("venue") || isMyOwnerSection("venue")) ? " (You)" : ""}`} icon={MapPin} color={SECTION_COLORS.venue} locked={isLocked("venue")} editable={canEditSection("venue")} isOwner={permissions?.is_owner} onInvite={() => openInvite("venue", "Venue")} onSave={saveVenueSection} saving={sectionSaving.venue} saved={sectionSaved.venue}>
          {isTechProductionAccount && !guest && canEditSection("venue") && (
            <div className="flex justify-end -mb-1">
              <LoadTemplateButton category="venue" label="Load Venue" onLoad={loadVenueTemplate} />
            </div>
          )}
          {myAccountType === "venue" && canEditSection("venue") && (
            <div className="flex justify-end -mb-1">
              <button onClick={loadOwnVenueTemplate} className="flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full border border-white/20 text-white/60 hover:text-white hover:border-white/40 transition-colors shrink-0">
                <FolderOpen className="w-3 h-3" /> Load My Template
              </button>
            </div>
          )}
          <Field label="Venue" value={gig.venue} onChange={(v) => update("venue", v)} editable={canEditSection("venue")} placeholder="Venue name" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" value={gig.city} onChange={(v) => update("city", v)} editable={canEditSection("venue")} placeholder="City" />
            <Field label="State" value={gig.state} onChange={(v) => update("state", v)} editable={canEditSection("venue")} placeholder="State" />
          </div>
          {!isLightingViewer && <div className="grid grid-cols-2 gap-3">
            <Field label="WiFi Network" value={gig.wifi_network} onChange={(v) => update("wifi_network", v)} editable={canEditSection("venue")} placeholder="Network name" />
            <Field label="WiFi Password" value={gig.wifi_password} onChange={(v) => update("wifi_password", v)} editable={canEditSection("venue")} placeholder="Password" />
          </div>}
          {!isLightingViewer && !(gig.venue_info?.house_gear && !canEditSection("venue")) && <Field label="Console" value={gig.console} onChange={(v) => update("console", v)} editable={canEditSection("venue")} placeholder="e.g. Yamaha CL5" />}
          {/* The LD (job 433): no venue provides (WiFi, console) or power notes. */}
          {!isLightingViewer && !(gig.venue_info?.house_gear && !canEditSection("venue")) && <div>
            <Label className="text-white/50 text-xs">Power Notes</Label>
            {canEditSection("venue") ? (
              <Textarea value={gig.power_notes || ""} onChange={(e) => update("power_notes", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white text-sm min-h-[60px]" placeholder="Power availability, circuits, etc." />
            ) : (
              <p className="mt-1 text-white/70 text-sm">{gig.power_notes || <span className="text-white/25">Not filled in yet</span>}</p>
            )}
          </div>}
          {/* The venue's House gear at a glance (job 544). */}
          {gig.venue_info?.house_gear && <HouseGear gig={gig} vi={gig.venue_info} editable={false} color={SECTION_COLORS.venue} token={resolvedToken} engineerCanEdit={canEditSection("engineer") || canEditSection("lighting")} />}
          <DocumentsUploader documents={gig.venue_documents} onChange={(docs) => update("venue_documents", docs)} uploadPathPrefix={`gig_docs/${gig.id}/venue`} editable={canEditSection("venue") && !guest} />
          {!techView && (
          <RequirementsList
            requirements={(gig.requirements || []).filter((r) => r.section === "venue")}
            editable={canEditSection("venue")}
            onAdd={(name, value) => addRequirement("venue", name, value)}
            onUpdateStatus={updateRequirementStatus}
            onDelete={deleteRequirement}
          />
          )}
        </GigSection>
        </div>
        )}

        {isSectionIncluded("manager") && (
        <div id="section-manager">
        <GigSection title={`${techPhone ? "Performer" : "Artist / MGMT"}${(permissions?.my_roles?.includes("manager") || permissions?.my_roles?.includes("band") || isMyOwnerSection("manager")) ? " (You)" : ""}`} icon={User} color={SECTION_COLORS.manager} locked={isLocked("manager")} editable={canEditSection("manager")} isOwner={permissions?.is_owner} onInvite={() => openInvite("manager", "Artist / MGMT")} onSave={saveManagerSection} saving={sectionSaving.manager} saved={sectionSaved.manager}>
          {myAccountType === "manager" && canEditSection("manager") && (
            <div className="flex justify-end -mb-1">
              <button onClick={loadOwnManagerTemplate} className="flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full border border-white/20 text-white/60 hover:text-white hover:border-white/40 transition-colors shrink-0">
                <FolderOpen className="w-3 h-3" /> Load My Template
              </button>
            </div>
          )}
          <Field label="Contact Name" value={managerInfo.contact_name} onChange={(v) => updateSection("manager_info", "contact_name", v)} editable={canEditSection("manager")} placeholder="Name" />
          <Field label="Title" value={managerInfo.contact_title} onChange={(v) => updateSection("manager_info", "contact_title", v)} editable={canEditSection("manager")} placeholder="e.g. Manager, Tour Manager" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" value={managerInfo.contact_phone} onChange={(v) => updateSection("manager_info", "contact_phone", v)} editable={canEditSection("manager")} placeholder="Phone" />
            <Field label="Email" value={managerInfo.contact_email} onChange={(v) => updateSection("manager_info", "contact_email", v)} editable={canEditSection("manager")} placeholder="Email" />
          </div>
          <div>
            <Label className="text-white/50 text-xs">Advancing Notes</Label>
            {canEditSection("manager") ? (
              <Textarea value={managerInfo.advancing_notes || ""} onChange={(e) => updateSection("manager_info", "advancing_notes", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white text-sm min-h-[60px]" placeholder="Load-in, soundcheck confirmed, etc." />
            ) : (
              <p className="mt-1 text-white/70 text-sm">{managerInfo.advancing_notes || <span className="text-white/25">Not filled in yet</span>}</p>
            )}
          </div>
          {!techView && <Field label="Guest List" value={managerInfo.guest_list} onChange={(v) => updateSection("manager_info", "guest_list", v)} editable={canEditSection("manager")} placeholder="Names for the door" />}
          <DocumentsUploader documents={managerInfo.documents} onChange={(docs) => updateSection("manager_info", "documents", docs)} uploadPathPrefix={`gig_docs/${gig.id}/manager`} editable={canEditSection("manager") && !guest} />
          {!techView && (
          <RequirementsList
            requirements={(gig.requirements || []).filter((r) => r.section === "manager")}
            editable={canEditSection("manager")}
            onAdd={(name, value) => addRequirement("manager", name, value)}
            onUpdateStatus={updateRequirementStatus}
            onDelete={deleteRequirement}
          />
          )}

          <div className="pt-2 border-t border-white/10">
            <div className="flex items-center justify-between mb-3 pt-2">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-white/40" />
                <p className="text-white font-semibold text-sm">Lineup</p>
              </div>
              <div className="flex items-center gap-1.5">
                {isTechProductionAccount && !guest && canEditLineup && (
                  <LoadTemplateButton category="artist" label="Load Artist" onLoad={loadArtistTemplateAsNewBand} />
                )}
                {myAccountType === "band" && canEditLineup && (
                  <button onClick={loadOwnBandAsNewAct} className="flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full border border-white/20 text-white/60 hover:text-white hover:border-white/40 transition-colors shrink-0">
                    <FolderOpen className="w-3 h-3" /> Load My Artist
                  </button>
                )}
                {canEditLineup && (
                  <button onClick={addBand} className="flex items-center gap-1 text-[#8CFF3D] text-xs font-semibold hover:bg-[#8CFF3D]/10 px-2 py-1 rounded-lg">
                    <Plus className="w-3.5 h-3.5" /> Add Act
                  </button>
                )}
              </div>
            </div>

            {(!gig.bands || gig.bands.length === 0) && !canEditLineup && (
              <p className="text-white/30 text-sm">No lineup info yet.</p>
            )}

            <div className="space-y-2">
            {(gig.bands || []).map((b, i) => {
              const colors = ROLE_COLORS[b.role] || ROLE_COLORS["N/A"];
              if (!canEditLineup) {
                if (!b.band_name) return null;
                const hasDetails = (b.band_members && b.band_members.length > 0) || b.stage_plot_url || (b.stage_plot_files && b.stage_plot_files.length > 0) || b.artist_fx_notes || b.general_notes || b.submitter_name || b.submitter_phone || b.submitter_email;
                const expanded = expandedBands.has(i);
                return (
                  <div key={i} className="bg-[#1a1a1a] rounded-xl overflow-hidden">
                    <div
                      onClick={() => hasDetails && toggleExpanded(i)}
                      className={`flex items-center justify-between px-3 py-2.5 ${hasDetails ? "cursor-pointer" : ""}`}
                    >
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="w-5 shrink-0 text-center text-white/45 text-xs font-semibold tabular-nums">{i + 1}</span>
                        {hasDetails && <ChevronDown className={`w-3.5 h-3.5 text-white/30 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />}
                        <div className="min-w-0">
                          <p className="text-white text-sm font-medium truncate">{b.band_name}</p>
                          {b.genre_tags && b.genre_tags.length > 0 && (
                            <p className="text-white/30 text-xs truncate">{b.genre_tags.join(", ")}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-2">
                        {b.requested_order && <span className="text-white/30 text-[10px]">#{b.requested_order}</span>}
                        {b.set_length_minutes && <span className="text-white/40 text-xs">{b.set_length_minutes} min</span>}
                        <ActNotesButton size="sm" act={b} onClick={() => { setFxTarget(i); setFxAct(i); setFxDirty({ acts: false, show: false }); setFxOpen(true); }} />
                        {/* The LD's cue sheet (job 435): theirs, or one to fill in. */}
                        {isLightingViewer && <CueSheetButton size="sm" act={b} onClick={() => openLdCues(i)} />}
                        <ActTracksButton size="sm" entry={tracksFor(b.band_name)} actName={b.band_name} onClick={() => setTracksAct(b.band_name)} />
                        {/* The LD gets the 3D stage under the act instead (job 431). */}
                        {!isLightingViewer && <ActStagePlotButton size="sm" act={b} always={!!editStage} onClick={() => setPlotAt(i)} />}
                        {!isLightingViewer && cueSheetHasAny(b.lighting_cues) && <ActCuesButton size="sm" act={b} onClick={() => setCuesAt(i)} />}
                        <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${colors.text} ${colors.bg}`}>
                          {b.role}
                        </span>
                      </div>
                    </div>
                    {/* The LD (job 431): the event's 3D stage with the act on it, not the tech details. */}
                    {isLightingViewer ? <div className="px-3 pb-3"><LdActStage act={b} rig={gig?.lighting_rig} onOpen={() => setPlotAt(i)} /></div>
                      : expanded && <BandDetails band={b} editable={false} onUpdate={() => {}} iemMonitorColors={iemMonitorColors} />}
                  </div>
                );
              }
              return (
                <div key={i} className="bg-[#1a1a1a] rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-center text-white/45 text-xs font-semibold tabular-nums" aria-label={`Position ${i + 1}`}>{i + 1}</span>
                    <Input value={b.band_name || ""} onChange={(e) => updateBand(i, "band_name", e.target.value)} placeholder="Artist / Group Name" className="flex-1 h-8 bg-[#111] border-[#222] text-white text-sm" />
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button type="button" onClick={() => moveBand(i, -1)} disabled={i === 0} aria-label="Move up in the lineup" className="w-7 h-7 rounded-md border border-[#2a2a2a] text-white/60 hover:text-white disabled:opacity-25 flex items-center justify-center"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => moveBand(i, 1)} disabled={i === (gig.bands || []).length - 1} aria-label="Move down in the lineup" className="w-7 h-7 rounded-md border border-[#2a2a2a] text-white/60 hover:text-white disabled:opacity-25 flex items-center justify-center"><ArrowDown className="w-3.5 h-3.5" /></button>
                    </div>
                    {b.requested_order && <span className="text-white/30 text-[10px] shrink-0" title="Requested lineup position">#{b.requested_order}</span>}
                    <button onClick={() => removeBand(i)} className="p-1.5 text-white/30 hover:text-red-400 shrink-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex gap-1 flex-wrap">
                      {ROLE_OPTIONS.map((r) => {
                        const c = ROLE_COLORS[r];
                        const active = (b.role || "N/A") === r;
                        return (
                          <button
                            key={r}
                            onClick={() => updateBand(i, "role", r)}
                            className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full border transition-all ${active ? `${c.text} ${c.bg} ${c.border}` : "text-white/30 border-transparent hover:text-white/50"}`}
                          >
                            {r}
                          </button>
                        );
                      })}
                    </div>
                    <Input
                      type="number"
                      value={b.set_length_minutes || ""}
                      onChange={(e) => updateBand(i, "set_length_minutes", e.target.value)}
                      placeholder="Set (min)"
                      className="h-7 w-24 bg-[#111] border-[#222] text-white text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <ActNotesButton size="sm" act={b} onClick={() => { setFxTarget(i); setFxAct(i); setFxDirty({ acts: false, show: false }); setFxOpen(true); }} />
                        {/* The LD's cue sheet (job 435): theirs, or one to fill in. */}
                        {isLightingViewer && <CueSheetButton size="sm" act={b} onClick={() => openLdCues(i)} />}
                        <ActTracksButton size="sm" entry={tracksFor(b.band_name)} actName={b.band_name} onClick={() => setTracksAct(b.band_name)} />
                        {/* The LD gets the 3D stage under the act instead (job 431). */}
                        {!isLightingViewer && <ActStagePlotButton size="sm" act={b} always={!!editStage} onClick={() => setPlotAt(i)} />}
                        {!isLightingViewer && cueSheetHasAny(b.lighting_cues) && <ActCuesButton size="sm" act={b} onClick={() => setCuesAt(i)} />}
                  </div>
                  {/* The LD (job 431): a picture of the event's 3D stage with the act
                      on it - tap to open the full stage. No tech details. */}
                  {isLightingViewer && <LdActStage act={b} rig={gig?.lighting_rig} onOpen={() => setPlotAt(i)} />}
                  {!isLightingViewer && ((b.band_members && b.band_members.length > 0) || b.stage_plot_url || (b.stage_plot_files && b.stage_plot_files.length > 0) || b.artist_fx_notes || b.general_notes) && (
                    <>
                      <button
                        onClick={() => toggleExpanded(i)}
                        className="flex items-center gap-1 text-[#8CFF3D] text-xs font-medium hover:underline"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expandedBands.has(i) ? "rotate-180" : ""}`} />
                        {expandedBands.has(i) ? "Hide" : "Show"} tech details
                      </button>
                      {expandedBands.has(i) && <BandDetails band={b} editable={true} canUpload={!guest} onUpdate={(field, val) => updateBand(i, field, val)} iemMonitorColors={iemMonitorColors} />}
                    </>
                  )}
                </div>
              );
            })}
            </div>
          </div>
        </GigSection>
        </div>
        )}

        {isSectionIncluded("engineer") && (
        <div id="section-engineer">
        <GigSection title={`Audio / Lighting${(permissions?.my_roles?.includes("engineer") || permissions?.my_roles?.includes("lighting") || isMyOwnerEngineerSection()) ? " (You)" : ""}`} icon={Headphones} color={SECTION_COLORS.engineer} locked={isEngineerLocked()} editable={canEditEngineerSection()} isOwner={permissions?.is_owner} onInvite={() => openInvite("engineer_lighting", "Audio / Lighting")} onSave={saveEngineerSection} saving={sectionSaving.engineer || sectionSaving.lighting} saved={sectionSaved.engineer || sectionSaved.lighting}>
          {["audio", "lighting"].map((role, i) => {
            const info = (gig.engineer_info || {})[role] || {};
            const cardInfo = info.card_user_id ? engineerCards[info.card_user_id] : null;
            const isMe = user && info.card_user_id === user.id;
            return (
              <div key={role} className={i > 0 ? "pt-3 mt-3 border-t border-white/10" : ""}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-white/50 text-[10px] font-bold uppercase tracking-widest">{role === "audio" ? "Audio Engineer" : "Lighting Tech"}</p>
                  {role === "lighting" && (canEditEngineerSection() || info.same_as_audio) && (
                    <SameAsAudioCheck checked={info.same_as_audio} disabled={!canEditEngineerSection()} onChange={(v) => updateEngineerRole("lighting", "same_as_audio", v)} />
                  )}
                </div>
                {role === "lighting" && info.same_as_audio ? (
                  <p className="text-white/45 text-sm">The audio engineer is running lights too.</p>
                ) : (<>
                <Field label="Contact Name" value={info.contact_name} onChange={(v) => updateEngineerRole(role, "contact_name", v)} editable={canEditEngineerSection()} placeholder="Name" />
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <Field label="Phone" value={info.contact_phone} onChange={(v) => updateEngineerRole(role, "contact_phone", v)} editable={canEditEngineerSection()} placeholder="Phone" />
                  <Field label="Email" value={info.contact_email} onChange={(v) => updateEngineerRole(role, "contact_email", v)} editable={canEditEngineerSection()} placeholder="Email" />
                </div>
                {canEditEngineerSection() && (
                  <button
                    type="button"
                    onClick={() => toggleConnectCard(role)}
                    className={`mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${isMe ? "border-[#8CFF3D]/50 bg-[#8CFF3D]/10 text-[#8CFF3D]" : "border-[#2a2a2a] text-white/50"}`}
                  >
                    <User className="w-3.5 h-3.5" />
                    {isMe ? "Digital card connected ✓" : "Connect digital card?"}
                  </button>
                )}
                {cardInfo?.card_share_token && (
                  <a href={`/pilot/${cardInfo.card_share_token}`} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center gap-1.5 text-[#8CFF3D] text-xs hover:underline">
                    <ExternalLink className="w-3 h-3" /> View {cardInfo.display_name || "their"} ShowPilot card
                  </a>
                )}
                </>)}
              </div>
            );
          })}
        </GigSection>
        </div>
        )}

        <p className="text-white/20 text-xs text-center pt-2">Powered by Klean Studios</p>
      </div>

      {tracksAct && <ActTracksSheet entry={tracksFor(tracksAct)} actName={tracksAct} onClose={() => setTracksAct(null)} />}
      {cuesAt !== null && (
        <CueSheetWindow acts={gig?.bands || []} start={cuesAt} onClose={() => setCuesAt(null)}
          eventLine={[gig?.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "", gig?.venue].filter(Boolean).join(" · ")}
          onChange={canEditCues ? (i, v) => { setCuesAt(i); setGig((g) => ({ ...g, bands: (g.bands || []).map((b, k) => (k === i ? { ...b, lighting_cues: v } : b)) })); } : null}
          onSave={canEditCues ? saveCues : null} saving={cuesSaving} />
      )}
      {plotAt !== null && isLightingViewer && <LdStageWindow acts={gig?.bands || []} start={plotAt} rig={gig?.lighting_rig} onClose={() => setPlotAt(null)} />}
      {plotAt !== null && !isLightingViewer && <StagePlotView rig={gig?.lighting_rig} event={gig} acts={gig?.bands || []} start={plotAt} onClose={() => setPlotAt(null)} token={resolvedToken} onActs={(bands) => setGig((g) => ({ ...g, bands }))} busColors={iemMonitorColors} onEditMembers={editStage} onOpenNotes={(i) => { setFxTarget(i); setFxAct(i); setFxDirty({ acts: false, show: false }); setFxOpen(true); }} />}
      {fxOpen && (
        <FxNotesWindow
          acts={gig.bands || []}
          target={fxTarget}
          onTarget={setFxTarget}
          showNotes={(gig.engineer_info || {}).show_notes || ""}
          onShowNotes={canEditEngineerSection() ? (v) => { updateSection("engineer_info", "show_notes", v); setFxDirty((d) => ({ ...d, show: true })); } : null}
          onActNotes={canEditLineup ? (i, v) => { const bands = [...(gig.bands || [])]; bands[i] = { ...bands[i], general_notes: v, artist_fx_notes: [] }; update("bands", bands); setFxDirty((d) => ({ ...d, acts: true })); } : null}
          actOnly={fxAct}
          onActPatch={canEditLineup ? (i, patch) => { setGig((g) => ({ ...g, bands: (g.bands || []).map((b, k) => (k === i ? { ...b, ...patch } : b)) })); setFxDirty((d) => ({ ...d, acts: true })); } : null}
          onSave={async () => {
            setFxSaving(true);
            if (fxDirty.acts && canEditLineup) await saveManagerSection();
            if (fxDirty.show && canEditEngineerSection()) await saveEngineerSection();
            setFxDirty({ acts: false, show: false });
            setFxSaving(false); setFxSaved(true); setTimeout(() => setFxSaved(false), 1800);
          }}
          saving={fxSaving}
          saved={fxSaved}
          onClose={() => setFxOpen(false)}
        />
      )}

      <InviteModal
        inviteFor={inviteFor}
        inviteRoleChoice={inviteRoleChoice}
        inviteUrl={inviteUrl}
        inviteCopied={inviteCopied}
        generatingInvite={generatingInvite}
        onClose={closeInvite}
        onChooseEngineerRole={chooseEngineerRole}
        onGenerate={generateInvite}
        onCopy={copyInviteUrl}
        onShare={shareInviteUrl}
      />

      {/* No app tabs for a guest: the link opens this one event only (job 528). */}
      {canEdit && !guest && (isTechProductionAccount ? <BottomTabs /> : <BandBottomTabs />)}
    </div>
  );
}
