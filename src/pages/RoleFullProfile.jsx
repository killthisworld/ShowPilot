import React, { useState, useEffect, useRef } from "react";
import useGigAutoSave, { gigChanged, venueUpdates } from "@/hooks/useGigAutoSave";
import SameAsAudioCheck from "@/components/showpilot/SameAsAudioCheck";
import { eventTitle } from "@/lib/eventTitle";
import { useNavigate } from "react-router-dom";
import { useGoBack } from "@/lib/navHistory";
import { supabase } from "@/api/supabaseClient";
import { guestKeyFor } from "@/lib/guestKey";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, LogIn, UserPlus, Plus, Trash2, ChevronDown, ChevronRight } from "lucide-react";
import DocumentsUploader from "@/components/showpilot/DocumentsUploader";
import { usePreferences } from "@/hooks/usePreferences";
import { ACCOUNT_TYPE_STYLES } from "@/lib/accountTypeStyle";
import useIsDesktop from "@/hooks/useIsDesktop";
import RoleWorkspace from "@/components/showpilot/RoleWorkspace";
import { sectionPhotoSave } from "@/lib/sectionPhotos";
import { donePagesSave } from "@/lib/donePages";
import { Field, RequirementsList, BandDetails, ROLE_COLORS, ROLE_OPTIONS } from "@/pages/SharedGig";

// The real, full-page editor for one role's section on one gig - reached
// standalone at /gig/role, and also mounted (via the hook + body below)
// as the Profile tab inside Gig Web itself. Reuses the exact same data
// (get_shared_gig / get_gig_section_permissions) and save RPCs
// (update_gig_section, update_shared_gig) that SharedGig.jsx's inline
// accordion sections already use, so this works identically for the
// show's owner and for whichever invited manager/engineer
// actually holds that section.
export const ROLE_SECTION_LABELS = { venue: "Venue", manager: "Artist / MGMT", engineer: "Audio / Lighting" };

// All of the data-loading, editing and saving logic for one role's
// section, lifted out of the page component so it can be mounted twice
// independently - once by the standalone page below, once by Gig Web's
// Profile tab - each with its own fetch and its own state, the same way
// every other reused piece in this app works. `onChanged` lets whoever
// mounts this know a save/requirement-change happened, so a parent
// showing its own copy of this gig's progress (Gig Web's web + bulletin
// board) can refetch instead of going stale mid-session.
// Only the picture's key from a section object (keeps other unsaved edits).
function photoOnly(role, value) {
  if (role === "venue") return { photo_url: value.photo_url };
  if (role === "manager") return { photo_url: value.photo_url };
  if (role === "band") return { artist_photo_url: value.artist_photo_url };
  const k = role === "lighting" ? "lighting" : "audio";
  return { [k]: value[k] };
}

// share_token: get_shared_gig leaves it out; Create PDFs' Day-of package
// needs it (job 320).
const shapeGig = (data, token) => ({ ...data, share_token: token, bands: (data.bands || []).map((b, i) => ({ ...b, sort_order: i })) });

export function useRoleProfile({ role, token, onChanged }) {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [gig, setGig] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [savingNow, setSaving] = useState(false);
  const [savedNow, setSaved] = useState(false);
  const [expandedBands, setExpandedBands] = useState(new Set());
  const { preferences } = usePreferences();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user || null);
      setCheckingAuth(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user || null));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!token || !role) { setNotFound(true); setLoading(false); return; }
      try {
        const [gigRes, permsRes] = await Promise.all([
          supabase.rpc("get_shared_gig", { p_token: token }),
          supabase.rpc("get_gig_section_permissions", { p_token: token }),
        ]);
        if (gigRes.error || !gigRes.data) { setNotFound(true); setLoading(false); return; }
        // share_token: get_shared_gig leaves it out; Create PDFs' Day-of
        // package needs it (job 320).
        setGig(shapeGig(gigRes.data, token));
        setPermissions(permsRes.data || { is_owner: false, my_roles: [], claimed_roles: [], invited_roles: [], granted_sections: [] });
      } catch (e) {
        console.error(e);
        setNotFound(true);
      }
      setLoading(false);
    };
    load();
  }, [token, role]);

  const update = (field, val) => setGig((g) => ({ ...g, [field]: val }));
  const updateSection = (section, field, val) => setGig((g) => ({ ...g, [section]: { ...(g[section] || {}), [field]: val } }));
  const updateEngineerRole = (r, field, val) => setGig((g) => ({
    ...g,
    engineer_info: { ...(g.engineer_info || {}), [r]: { ...((g.engineer_info || {})[r] || {}), [field]: val } },
  }));

  const updateBand = (i, field, val) => {
    const bands = [...(gig.bands || [])];
    bands[i] = { ...bands[i], [field]: val };
    update("bands", bands);
  };
  const addBand = () => update("bands", [...(gig.bands || []), { role: "N/A", band_name: "", genre_tags: [], set_length_minutes: "", sort_order: (gig.bands || []).length }]);
  const removeBand = (i) => update("bands", (gig.bands || []).filter((_, idx) => idx !== i));
  // One act's members from elsewhere (the stage plot page saved them; job 278).
  const setActMembers = (i, list) => setGig((g) => ({ ...g, bands: (g.bands || []).map((b, k) => (k === i ? { ...b, band_members: list } : b)) }));
  const toggleExpanded = (i) => setExpandedBands((prev) => {
    const next = new Set(prev);
    if (next.has(i)) next.delete(i); else next.add(i);
    return next;
  });

  // An invite's guest key (job 528) edits like the account holding that role.
  const guest = !user && !!guestKeyFor(token);
  const canEdit = !!user || guest;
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
    if (permissions?.granted_sections?.includes(section)) return true;
    // A pending invite doesn't open the section to everyone (job 143).
    return false;
  };
  const canEditEngineerSection = () => {
    if (!canEdit) return false;
    if (permissions?.is_owner) return true;
    if (permissions?.my_roles?.includes("engineer") || permissions?.my_roles?.includes("lighting")) return true;
    if (permissions?.granted_sections?.includes("engineer") || permissions?.granted_sections?.includes("lighting")) return true;
    return false;
  };
  const myEngineerRole = () => (permissions?.my_roles?.includes("lighting") && !permissions?.my_roles?.includes("engineer") ? "lighting" : "engineer");
  const editable = role === "engineer" ? canEditEngineerSection() : canEditSection(role);

  const markLinkedAndAccepted = async () => {
    if (!user || !gig?.id || permissions?.is_owner) return;
    // ON CONFLICT DO NOTHING: linked_gigs has no UPDATE policy, so a plain
    // upsert fails once you're already linked (job 109).
    const { error } = await supabase.from("linked_gigs").upsert({ user_id: user.id, show_id: gig.id, share_token: token }, { onConflict: "user_id,show_id", ignoreDuplicates: true });
    if (error) console.error(error);
  };

  // What this profile saves (only its own section, only what changed).
  const saveRole = async (before, now) => {
    const jobs = [];
    if (role === "venue" && gigChanged.venue(before, now)) {
      jobs.push(supabase.rpc("update_gig_section", { p_token: token, p_section: "venue", p_updates: venueUpdates(now) }));
    } else if (role === "manager") {
      if (gigChanged.manager(before, now)) jobs.push(supabase.rpc("update_gig_section", { p_token: token, p_section: "manager", p_updates: now.manager_info || {} }));
      if (gigChanged.bands(before, now)) jobs.push(supabase.rpc("update_shared_gig", { p_token: token, p_updates: { bands: now.bands || [], _bands_loaded: now._bands_loaded } }));
    } else if (role === "engineer" && gigChanged.engineer(before, now)) {
      jobs.push(supabase.rpc("update_gig_section", { p_token: token, p_section: myEngineerRole(), p_updates: now.engineer_info || {} }));
    }
    if (!jobs.length) return;
    const res = await Promise.all(jobs);
    const bad = res.find((r) => r.error);
    if (bad) throw bad.error;
    await markLinkedAndAccepted();
    onChanged?.();
  };
  const roleDirty = (a, b) => (role === "venue" ? gigChanged.venue(a, b)
    : role === "manager" ? gigChanged.manager(a, b) || gigChanged.bands(a, b)
    : role === "engineer" ? gigChanged.engineer(a, b) : false);
  // Every edit saves by itself and the page keeps up with the other device
  // (cross-device audit): SAVE just saves now.
  const auto = useGigAutoSave({
    value: gig,
    setValue: setGig,
    fetchFresh: async () => {
      const { data, error } = await supabase.rpc("get_shared_gig", { p_token: token });
      if (error || !data) return null;
      return shapeGig(data, token);
    },
    save: saveRole,
    dirtyOf: roleDirty,
    enabled: !loading && !!gig && !!editable,
  });
  const saving = savingNow || auto.saving;
  const saved = savedNow || auto.saved;
  const handleSave = async () => {
    setSaving(true);
    const ok = await auto.flush();
    setSaving(false);
    if (ok !== false) { setSaved(true); setTimeout(() => setSaved(false), 2000); }
  };

  const addRequirement = async (section, name, value) => {
    const { data, error } = await supabase.rpc("add_show_requirement", { p_token: token, p_section: section, p_name: name, p_value: value || null });
    if (error) { console.error(error); throw error; }
    setGig((g) => ({ ...g, requirements: [...(g.requirements || []), data] }));
    onChanged?.();
  };
  const updateRequirementStatus = async (id, status) => {
    try {
      const { data, error } = await supabase.rpc("update_show_requirement", { p_token: token, p_requirement_id: id, p_status: status });
      if (error) throw error;
      setGig((g) => ({ ...g, requirements: (g.requirements || []).map((r) => (r.id === id ? data : r)) }));
      onChanged?.();
    } catch (e) {
      console.error(e);
    }
  };
  const deleteRequirement = async (id) => {
    try {
      const { error } = await supabase.rpc("delete_show_requirement", { p_token: token, p_requirement_id: id });
      if (error) throw error;
      setGig((g) => ({ ...g, requirements: (g.requirements || []).filter((r) => r.id !== id) }));
      onChanged?.();
    } catch (e) {
      console.error(e);
    }
  };

  // Marks one of the owner's tasks for a section done (or reopens it) -
  // same RPC and permission check Gig Web's Tasks tab uses.
  // Task RPCs return the bare row, so merge it over what we have to keep the
  // names (who added / claimed it) that get_shared_gig adds.
  const mergeTask = (taskId, data) => setGig((g) => ({
    ...g,
    tasks: (g.tasks || []).map((t) => (t.id === taskId
      ? { ...t, ...data, claimed_by_name: data.claimed_by && data.claimed_by === t.claimed_by ? t.claimed_by_name : null }
      : t)),
  }));
  const taskRpc = async (fn, args, taskId) => {
    const { data, error } = await supabase.rpc(fn, { p_token: token, p_task_id: taskId, ...args });
    if (error) throw error;
    mergeTask(taskId, data);
    onChanged?.();
    return data;
  };
  const setTaskDone = async (taskId, done = true) => {
    try { await taskRpc("set_gig_task_status", { p_done: done }, taskId); } catch (e) { console.error(e); }
  };
  // These throw, so the task summary can show what went wrong.
  const markTaskDone = (taskId, done = true) => taskRpc("set_gig_task_status", { p_done: done }, taskId);
  const claimTask = (taskId, claim = true) => taskRpc("claim_gig_task", { p_claim: claim }, taskId);
  const setTaskDetails = (taskId, details) => taskRpc("set_gig_task_details", { p_details: details }, taskId);
  const setTaskDueDate = (taskId, dueDate) => taskRpc("set_gig_task_due_date", { p_due_date: dueDate || null }, taskId);

  // A profile's picture on this event (job 147) saves straight away, on its
  // own, so the web's circles pick it up without waiting for SAVE.
  const savePhoto = async (forRole, url) => {
    const [section, updates, local] = sectionPhotoSave(forRole, gig, url, myEngineerRole());
    const { error } = await supabase.rpc("update_gig_section", { p_token: token, p_section: section, p_updates: updates });
    if (error) throw error;
    setGig((g) => ({ ...g, [local.field]: { ...(g[local.field] || {}), ...photoOnly(forRole, local.value) } }));
    await markLinkedAndAccepted();
    onChanged?.();
  };

  // "Mark as done" on one page (job 148), saved straight away like the picture.
  const markPage = async (forRole, key, done) => {
    const [section, updates, field, patch] = donePagesSave(forRole, gig, key, done, myEngineerRole());
    const { error } = await supabase.rpc("update_gig_section", { p_token: token, p_section: section, p_updates: updates });
    if (error) throw error;
    setGig((g) => ({ ...g, [field]: { ...(g[field] || {}), ...patch } }));
    await markLinkedAndAccepted();
    onChanged?.();
  };

  // One field saved straight away (job 319): pins and PDFs added to
  // Documents used to wait for SAVE, so they were lost if nobody tapped it.
  // Reads the latest copy first and changes only that field, so it never
  // writes back someone else's older info. where: "venue_info",
  // "manager_info" or "venue_documents" (key ignored).
  // value can be a function of the field's latest saved value (pins: toggle
  // one against the fresh list), and saves run one at a time, so pinning
  // several sheets quickly never writes back an older list (job 73,
  // 2026-11-13: not everything stayed pinned).
  const saveQueue = useRef(Promise.resolve());
  const saveField = (where, key, value) => {
    const run = saveQueue.current.then(() => saveFieldNow(where, key, value));
    saveQueue.current = run.catch(() => {});
    return run;
  };
  const saveFieldNow = async (where, key, valueOrFn) => {
    const { data: fresh, error: readErr } = await supabase.rpc("get_shared_gig", { p_token: token });
    if (readErr || !fresh) throw readErr || new Error("couldn't read the event");
    const value = typeof valueOrFn === "function"
      ? valueOrFn(where === "venue_documents" ? fresh.venue_documents : (fresh[where] || {})[key])
      : valueOrFn;
    let section, updates, local;
    if (where === "venue_documents") { section = "venue"; updates = { venue_documents: value }; local = (g) => ({ ...g, venue_documents: value }); }
    else if (where === "venue_info") { section = "venue"; updates = { venue_info: { ...(fresh.venue_info || {}), [key]: value } }; local = (g) => ({ ...g, venue_info: { ...(g.venue_info || {}), [key]: value } }); }
    else { section = "manager"; updates = { ...(fresh.manager_info || {}), [key]: value }; local = (g) => ({ ...g, manager_info: { ...(g.manager_info || {}), [key]: value } }); }
    const { error } = await supabase.rpc("update_gig_section", { p_token: token, p_section: section, p_updates: updates });
    if (error) throw error;
    setGig(local);
    await markLinkedAndAccepted();
    onChanged?.();
  };

  return {
    savePhoto, markPage, saveField,
    user, guest, checkingAuth, gig, permissions, loading, notFound, saving, saved,
    expandedBands, toggleExpanded, canEdit, editable, canEditSection,
    update, updateSection, updateEngineerRole, updateBand, addBand, removeBand, setActMembers,
    handleSave, addRequirement, updateRequirementStatus, deleteRequirement, setTaskDone,
    markTaskDone, claimTask, setTaskDetails, setTaskDueDate,
    // For the task window (TaskSheet): it submits / sets up tasks itself.
    token, mergeTask,
    iemMonitorColors,
  };
}

// The fields/documents/requirements body for one role - no page chrome
// (no header, no back button, no fixed save bar), so it can be dropped
// into the standalone page below or into a tab panel inside Gig Web.
export function RoleProfileBody({
  role, token, gig, permissions, user, editable, canEdit,
  update, updateSection, updateEngineerRole, updateBand, addBand, removeBand,
  expandedBands, toggleExpanded, addRequirement, updateRequirementStatus, deleteRequirement,
  iemMonitorColors, onSignIn, showVenueLink = true,
}) {
  const title = ROLE_SECTION_LABELS[role];
  const managerInfo = gig.manager_info || {};
  // The lineup: the owner or the Artist / MGMT side only, as on the phone
  // and the server (job 167). Being signed in isn't enough.
  const lineupEd = !!canEdit && !!(permissions?.is_owner || permissions?.my_roles?.includes("manager") || permissions?.my_roles?.includes("band") || permissions?.granted_sections?.includes("manager"));

  return (
    <div className="space-y-4">
      {!canEdit && (
        <div className="bg-[#111] border border-[#222] rounded-2xl p-4 flex items-center justify-between gap-3">
          <p className="text-white/50 text-xs">Sign in to edit this section</p>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => onSignIn?.(false)} className="flex items-center gap-1.5 text-xs font-semibold text-white bg-[#1a1a1a] border border-[#2a2a2a] px-3 py-1.5 rounded-lg hover:bg-[#222]">
              <LogIn className="w-3.5 h-3.5" /> Sign In
            </button>
            <button onClick={() => onSignIn?.(true)} className="flex items-center gap-1.5 text-xs font-semibold text-black bg-[#8CFF3D] px-3 py-1.5 rounded-lg hover:bg-[#7ae62e]">
              <UserPlus className="w-3.5 h-3.5" /> Create Account
            </button>
          </div>
        </div>
      )}

      {!editable && user && !permissions?.is_owner && (
        <div className="bg-[#111] border border-[#222] rounded-2xl p-3.5">
          <p className="text-white/40 text-xs">This section is locked to whoever holds the {title} role on this gig. Ask the owner for an invite from the Gig page.</p>
        </div>
      )}

      {role === "venue" && (
        <>
          <Field label="Venue" value={gig.venue} onChange={(v) => update("venue", v)} editable={editable} placeholder="Venue name" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" value={gig.city} onChange={(v) => update("city", v)} editable={editable} placeholder="City" />
            <Field label="State" value={gig.state} onChange={(v) => update("state", v)} editable={editable} placeholder="State" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="WiFi Network" value={gig.wifi_network} onChange={(v) => update("wifi_network", v)} editable={editable} placeholder="Network name" />
            <Field label="WiFi Password" value={gig.wifi_password} onChange={(v) => update("wifi_password", v)} editable={editable} placeholder="Password" />
          </div>
          <Field label="Console" value={gig.console} onChange={(v) => update("console", v)} editable={editable} placeholder="e.g. Yamaha CL5" />
          <div>
            <Label className="text-white/50 text-xs">Power Notes</Label>
            {editable ? (
              <Textarea value={gig.power_notes || ""} onChange={(e) => update("power_notes", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white text-sm min-h-[60px]" placeholder="Power availability, circuits, etc." />
            ) : (
              <p className="mt-1 text-white/70 text-sm">{gig.power_notes || <span className="text-white/25">Not filled in yet</span>}</p>
            )}
          </div>
          <DocumentsUploader documents={gig.venue_documents} onChange={(docs) => update("venue_documents", docs)} uploadPathPrefix={`gig_docs/${gig.id}/venue`} editable={editable} />
          <RequirementsList requirements={(gig.requirements || []).filter((r) => r.section === "venue")} editable={editable} onAdd={(name, value) => addRequirement("venue", name, value)} onUpdateStatus={updateRequirementStatus} onDelete={deleteRequirement} />

          {showVenueLink && (
            <a href={`/gig/venue?token=${token}`} className="flex items-center justify-between gap-2 bg-[#161616] border border-[#222222] rounded-[14px] px-4 py-3.5 text-white text-sm font-medium hover:bg-[#1a1a1a]">
              Other events at this venue
              <ChevronRight className="w-4 h-4 text-white/30 shrink-0" />
            </a>
          )}
        </>
      )}

      {role === "manager" && (
        <>
          <Field label="Contact Name" value={managerInfo.contact_name} onChange={(v) => updateSection("manager_info", "contact_name", v)} editable={editable} placeholder="Name" />
          <Field label="Title" value={managerInfo.contact_title} onChange={(v) => updateSection("manager_info", "contact_title", v)} editable={editable} placeholder="e.g. Manager, Tour Manager" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" value={managerInfo.contact_phone} onChange={(v) => updateSection("manager_info", "contact_phone", v)} editable={editable} placeholder="Phone" />
            <Field label="Email" value={managerInfo.contact_email} onChange={(v) => updateSection("manager_info", "contact_email", v)} editable={editable} placeholder="Email" />
          </div>
          <div>
            <Label className="text-white/50 text-xs">Advancing Notes</Label>
            {editable ? (
              <Textarea value={managerInfo.advancing_notes || ""} onChange={(e) => updateSection("manager_info", "advancing_notes", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white text-sm min-h-[60px]" placeholder="Load-in, soundcheck confirmed, etc." />
            ) : (
              <p className="mt-1 text-white/70 text-sm">{managerInfo.advancing_notes || <span className="text-white/25">Not filled in yet</span>}</p>
            )}
          </div>
          <Field label="Guest List" value={managerInfo.guest_list} onChange={(v) => updateSection("manager_info", "guest_list", v)} editable={editable} placeholder="Names for the door" />
          <DocumentsUploader documents={managerInfo.documents} onChange={(docs) => updateSection("manager_info", "documents", docs)} uploadPathPrefix={`gig_docs/${gig.id}/manager`} editable={editable} />
          <RequirementsList requirements={(gig.requirements || []).filter((r) => r.section === "manager")} editable={editable} onAdd={(name, value) => addRequirement("manager", name, value)} onUpdateStatus={updateRequirementStatus} onDelete={deleteRequirement} />

          <div className="pt-2 border-t border-white/10">
            <div className="flex items-center justify-between mb-3 pt-2">
              <p className="text-white font-semibold text-sm">Lineup</p>
              {lineupEd && (
                <button onClick={addBand} className="flex items-center gap-1 text-[#8CFF3D] text-xs font-semibold hover:bg-[#8CFF3D]/10 px-2 py-1 rounded-lg">
                  <Plus className="w-3.5 h-3.5" /> Add Act
                </button>
              )}
            </div>
            {(!gig.bands || gig.bands.length === 0) && !lineupEd && <p className="text-white/30 text-sm">No lineup info yet.</p>}
            <div className="space-y-2">
              {(gig.bands || []).map((b, i) => {
                const colors = ROLE_COLORS[b.role] || ROLE_COLORS["N/A"];
                if (!lineupEd) {
                  if (!b.band_name) return null;
                  const hasDetails = (b.band_members && b.band_members.length > 0) || b.stage_plot_url || (b.stage_plot_files && b.stage_plot_files.length > 0) || b.artist_fx_notes || b.general_notes || b.submitter_name || b.submitter_phone || b.submitter_email;
                  const expanded = expandedBands.has(i);
                  return (
                    <div key={i} className="bg-[#1a1a1a] rounded-xl overflow-hidden">
                      <div onClick={() => hasDetails && toggleExpanded(i)} className={`flex items-center justify-between px-3 py-2.5 ${hasDetails ? "cursor-pointer" : ""}`}>
                        <div className="min-w-0 flex items-center gap-1.5">
                          {hasDetails && <ChevronDown className={`w-3.5 h-3.5 text-white/30 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />}
                          <div className="min-w-0">
                            <p className="text-white text-sm font-medium truncate">{b.band_name}</p>
                            {b.genre_tags && b.genre_tags.length > 0 && <p className="text-white/30 text-xs truncate">{b.genre_tags.join(", ")}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          {b.set_length_minutes && <span className="text-white/40 text-xs">{b.set_length_minutes} min</span>}
                          <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${colors.text} ${colors.bg}`}>{b.role}</span>
                        </div>
                      </div>
                      {expanded && <BandDetails band={b} editable={false} onUpdate={() => {}} iemMonitorColors={iemMonitorColors} />}
                    </div>
                  );
                }
                return (
                  <div key={i} className="bg-[#1a1a1a] rounded-xl p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <Input value={b.band_name || ""} onChange={(e) => updateBand(i, "band_name", e.target.value)} placeholder="Artist / Group Name" className="flex-1 h-8 bg-[#111] border-[#222] text-white text-sm" />
                      <button onClick={() => removeBand(i)} className="p-1.5 text-white/30 hover:text-red-400 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex gap-1 flex-wrap">
                        {ROLE_OPTIONS.map((r) => {
                          const c = ROLE_COLORS[r];
                          const active = (b.role || "N/A") === r;
                          return (
                            <button key={r} onClick={() => updateBand(i, "role", r)} className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full border transition-all ${active ? `${c.text} ${c.bg} ${c.border}` : "text-white/30 border-transparent hover:text-white/50"}`}>
                              {r}
                            </button>
                          );
                        })}
                      </div>
                      <Input type="number" value={b.set_length_minutes || ""} onChange={(e) => updateBand(i, "set_length_minutes", e.target.value)} placeholder="Set (min)" className="h-7 w-24 bg-[#111] border-[#222] text-white text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" />
                    </div>
                    <button onClick={() => toggleExpanded(i)} className="flex items-center gap-1 text-[#8CFF3D] text-xs font-medium hover:underline">
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expandedBands.has(i) ? "rotate-180" : ""}`} />
                      {expandedBands.has(i) ? "Hide" : "Show"} tech details
                    </button>
                    {expandedBands.has(i) && <BandDetails band={b} editable={true} onUpdate={(field, val) => updateBand(i, field, val)} iemMonitorColors={iemMonitorColors} />}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {role === "engineer" && (
        <>
          {["audio", "lighting"].map((r, i) => {
            const info = (gig.engineer_info || {})[r] || {};
            return (
              <div key={r} className={i > 0 ? "pt-3 mt-3 border-t border-white/10" : ""}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-white/50 text-[10px] font-bold uppercase tracking-widest">{r === "audio" ? "Audio Engineer" : "Lighting Tech"}</p>
                  {r === "lighting" && (editable || info.same_as_audio) && (
                    <SameAsAudioCheck checked={info.same_as_audio} disabled={!editable} onChange={(v) => updateEngineerRole("lighting", "same_as_audio", v)} />
                  )}
                </div>
                {r === "lighting" && info.same_as_audio ? (
                  <p className="text-white/45 text-sm">The audio engineer is running lights too.</p>
                ) : (<>
                <Field label="Contact Name" value={info.contact_name} onChange={(v) => updateEngineerRole(r, "contact_name", v)} editable={editable} placeholder="Name" />
                <div className="grid grid-cols-2 gap-3 mt-3">
                  <Field label="Phone" value={info.contact_phone} onChange={(v) => updateEngineerRole(r, "contact_phone", v)} editable={editable} placeholder="Phone" />
                  <Field label="Email" value={info.contact_email} onChange={(v) => updateEngineerRole(r, "contact_email", v)} editable={editable} placeholder="Email" />
                </div>
                </>)}
              </div>
            );
          })}
          <RequirementsList requirements={(gig.requirements || []).filter((r) => r.section === "engineer")} editable={editable} onAdd={(name, value) => addRequirement("engineer", name, value)} onUpdateStatus={updateRequirementStatus} onDelete={deleteRequirement} />
        </>
      )}
    </div>
  );
}

export default function RoleFullProfile() {
  const navigate = useNavigate(); const goBack = useGoBack();
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");
  const role = params.get("role");
  const currentPath = window.location.pathname + window.location.search;

  // Opened from Gig Web in its own window: tell the board to refresh
  // after a save here so its progress never sits stale.
  const notifyOpener = () => {
    try { window.opener?.postMessage({ type: "showpilot:gig-changed", token }, window.location.origin); } catch {}
  };
  const p = useRoleProfile({ role, token, onChanged: notifyOpener });
  const isDesktop = useIsDesktop();

  const goSignIn = (toRegister) => {
    try { sessionStorage.setItem("post_auth_redirect", currentPath); } catch {}
    window.location.href = `${toRegister ? "/register" : "/login"}?redirect=${encodeURIComponent(currentPath)}`;
  };

  if (p.loading || p.checkingAuth) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
      </div>
    );
  }

  if (p.notFound || !p.gig || !ROLE_SECTION_LABELS[role]) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-white/50 text-lg mb-2">Not found</p>
          <p className="text-white/30 text-sm">This link may be invalid.</p>
        </div>
      </div>
    );
  }

  // Company roles get the desktop workspace (their section of the event
  // as tabs, editor and a role-specific summary). Audio / lighting is a
  // tech profile and stays on the phone layout below.
  if (isDesktop && role !== "engineer") {
    const backToBoard = () => {
      if (window.opener && !window.opener.closed) { window.close(); return; }
      goBack(`/gig/web?token=${token}`);
    };
    return (
      <RoleWorkspace
        role={role}
        p={p}
        onClose={backToBoard}
        onOpenRole={(r) => navigate(`/gig/role?token=${token}&role=${r}`)}
      />
    );
  }

  const style = ACCOUNT_TYPE_STYLES[role] || ACCOUNT_TYPE_STYLES.engineer;
  const Icon = style.icon;
  const title = ROLE_SECTION_LABELS[role];

  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-24">
      <div className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-b border-[#1a1a1a]">
        <div className="px-4 py-4 max-w-lg mx-auto flex items-center gap-3">
          <button onClick={() => goBack(`/gig/web?token=${token}`)} className="p-1 text-white/60 hover:text-white shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: style.color + "18", color: style.color }}>
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-white font-bold text-lg leading-tight truncate">{title}</h1>
            <p className="text-white/40 text-xs mt-0.5 truncate">{eventTitle(p.gig)}</p>
          </div>
        </div>
      </div>

      <div className="px-4 pt-5 max-w-lg mx-auto">
        <RoleProfileBody
          role={role}
          token={token}
          gig={p.gig}
          permissions={p.permissions}
          user={p.user}
          editable={p.editable}
          canEdit={p.canEdit}
          update={p.update}
          updateSection={p.updateSection}
          updateEngineerRole={p.updateEngineerRole}
          updateBand={p.updateBand}
          addBand={p.addBand}
          removeBand={p.removeBand}
          expandedBands={p.expandedBands}
          toggleExpanded={p.toggleExpanded}
          addRequirement={p.addRequirement}
          updateRequirementStatus={p.updateRequirementStatus}
          deleteRequirement={p.deleteRequirement}
          iemMonitorColors={p.iemMonitorColors}
          onSignIn={goSignIn}
        />
      </div>

      {p.editable && (
        <div className="fixed left-0 right-0 bottom-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-t border-[#1a1a1a] px-4 py-3">
          <div className="max-w-lg mx-auto">
            <button onClick={p.handleSave} disabled={p.saving} className="w-full font-bold text-sm rounded-2xl px-4 py-3.5 disabled:opacity-50" style={{ background: style.color, color: "#0d0d0d" }}>
              {p.saved ? "Saved ✓" : p.saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
