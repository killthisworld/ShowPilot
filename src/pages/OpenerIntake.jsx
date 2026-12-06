import React, { useState, useEffect } from "react";
import useIntakeDraft from "@/hooks/useIntakeDraft";
import { setMemberVocals } from "@/components/showpilot/VocalsQuestion";
import { usePersistedState, clearPersistedState } from "@/hooks/usePersistedState";
import { supabase } from "@/api/supabaseClient";
import { useResumeStageSave } from "@/components/showpilot/SaveStageTemplate";

import IntakeRating from "@/components/showpilot/IntakeRating";
import IntakeKeyWeb, { IntakeSent } from "@/components/showpilot/IntakeKeyWeb";
import { actToForm, sentWhen, SEEN_ALL } from "@/lib/intakeUpdate";
import { useAsksTracks, intakeCorners, IntakeTracksAfter, rememberNoTracks } from "@/components/showpilot/IntakeTracks";
import EventOverviewCard from "@/components/showpilot/EventOverviewCard";
import { normalizeRig, rigHasItems } from "@/lib/lightingRig";
import { intakeCircles } from "@/components/showpilot/IntakeFields";
import { Disc3, Music } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";


// `link` comes from a short /intake/<code> link (IntakeShortLink); the long
// /opener-intake?token=... link uses the URL instead.
export default function OpenerIntake({ link } = {}) {
  const params = new URLSearchParams(window.location.search);
  const token = link?.token || params.get("token");
  // "Ask for tracks?" on this link (job 74, Nov 5).
  const asksTracks = useAsksTracks(token, "opener");

  const [context, setContext] = useState(null);
  const [loadingView, setLoadingView] = useState(true);
  const [form, setForm] = usePersistedState(`opener_intake_draft_${token}`, {
    role: "Opener",
    band_name: "",
    genre_tags: [],
    band_members: [],
    set_length_minutes: "",
    general_notes: "",
    stage_plot_url: "",
    stage_plot_files: [],
    submitter_name: "",
    submitter_phone: "",
    submitter_email: "",
    submitter_card_user_id: "",
    requested_order: "",
    multitrack_interest: null,
    lighting_cues: null, // an LD's link (job 377)
    backline_use: [], // the house backline they'll use (job 470)
    stage_gear: [], // their gear on the venue's 3D stage (job 505)
    brings_lighting: null, // bringing their own lighting? (job 511)
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [engineerCard, setEngineerCard] = useState(null);
  const [shareMyCard, setShareMyCard] = useState(false);
  const [genreInput, setGenreInput] = useState("");
  // Which circles the act has saved on their web (job 195).
  const [seen, setSeen] = usePersistedState(`opener_intake_seen_${token}`, {});
  const { toast } = useToast();
  // Saved their stage to a template before signing up / logging in (job 257).
  useResumeStageSave(form, (r) => toast(r === "error" ? { title: "Couldn't save your template", description: "Tap Save to template to try again.", variant: "destructive" } : r === "limit" ? { title: "Your act templates are full", description: "Host more acts in My Templates.", variant: "destructive" } : { title: r === "updated" ? "Updated your template" : "Saved your stage to My Templates" }));

  // Upload template (job 282): one of their artist templates fills the form.
  const applyTemplate = (fields, name) => {
    setForm((prev) => ({ ...prev, ...fields }));
    toast({ title: `Loaded ${name || "your template"}` });
  };

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Unsent answers follow the link to any device (cross-device audit).
  useIntakeDraft("opener", token, form, setForm, { off: submitted });
  // Sent before (job 472): the act reopened their link to change things.
  const [editing, setEditing] = useState(false);
  const [sentOff, setSentOff] = useState(false); // the send-off animation has played (job 200)
  const [error, setError] = useState(null);

  useEffect(() => {
    const init = async () => {
      if (!token) { setLoadingView(false); return; }
      try {
        // Token lookup: this opener's status plus the show they're joining.
        const { data } = await supabase.rpc("get_opener_request", { p_token: token });
        if (data) setContext(data);
      } catch (e) {
        console.error(e);
      }
      setLoadingView(false);
    };
    init();
    supabase.auth.getUser().then(({ data }) => {
      const u = data?.user || null;
      setCurrentUser(u);
    });
  }, [token]);

  useEffect(() => {
    const engineerUserId = context?.tour_manager_requests?.engineer_user_id;
    if (!engineerUserId) return;
    supabase
      .from("user_preferences")
      .select("display_name, job_title, profile_photo_url, card_bg_color, card_bg_image_url, card_text_color, card_share_token, stage_plot_colors")
      .eq("user_id", engineerUserId)
      .maybeSingle()
      .then(({ data }) => setEngineerCard(data));
  }, [context]);

  useEffect(() => {
    if (currentUser && shareMyCard) {
      setForm((f) => ({ ...f, submitter_card_user_id: currentUser.id }));
    } else if (!shareMyCard) {
      setForm((f) => ({ ...f, submitter_card_user_id: "" }));
    }
  }, [shareMyCard, currentUser]);

  const update = (field, val) => setForm((s) => ({ ...s, [field]: val }));
  const uploadFileToBucket = async (file, bucket) => {
    const filePath = `intake_${token}/${Date.now()}_${file.name}`;
    const { error } = await supabase.storage.from(bucket).upload(filePath, file);
    if (error) throw error;
    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(filePath);
    return urlData.publicUrl;
  };

  const handleStagePlotUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      try {
        const file_url = await uploadFileToBucket(file, "stage-plots");
        const isImage = file.type.startsWith("image/");
        setForm((prev) => ({
          ...prev,
          stage_plot_url: isImage && !prev.stage_plot_url ? file_url : prev.stage_plot_url,
          stage_plot_files: [...(prev.stage_plot_files || []), { url: file_url, name: file.name, type: file.type }],
        }));
      } catch (err) {
        console.error(err);
      }
    }
    e.target.value = "";
  };

  const removeStagePlotFile = (i) => {
    setForm((prev) => ({
      ...prev,
      stage_plot_files: (prev.stage_plot_files || []).filter((_, idx) => idx !== i),
    }));
  };

  const addMember = () => update("band_members", [...form.band_members, { name: "", instrument: "", bus_type: "", notes: "" }]);
  const updateMember = (i, f, v) => { const m = [...form.band_members]; m[i] = { ...m[i], [f]: v }; update("band_members", m); };
  const removeMember = (i) => {
    update("band_members", form.band_members.filter((_, idx) => idx !== i));
    setNotesTarget("__general__");
  };
  const [notesTarget, setNotesTarget] = useState("__general__");
  const getActiveNotes = () => notesTarget === "__general__" ? form.general_notes : (form.band_members[notesTarget]?.notes || "");
  const setActiveNotes = (val) => notesTarget === "__general__" ? update("general_notes", val) : updateMember(notesTarget, "notes", val);

  const getInstruments = (m) => {
    if (m.instruments) return m.instruments;
    if (m.instrument) return [{ name: m.instrument, phantom_power: !!m.phantom_power, mic_di: "Mic" }];
    return [];
  };
  const addInstrument = (i) => {
    const members = [...form.band_members];
    const current = getInstruments(members[i]);
    members[i] = { ...members[i], instruments: [...current, { name: "", phantom_power: false, mic_di: "" }] };
    update("band_members", members);
  };
  const updateInstrument = (i, ii, f, v) => {
    const members = [...form.band_members];
    const instruments = [...getInstruments(members[i])];
    instruments[ii] = { ...instruments[ii], [f]: v };
    members[i] = { ...members[i], instruments };
    update("band_members", members);
  };
  // Vocals? Yes / No per member (job 152).
  const setVocals = (i, yes) => {
    const members = [...form.band_members];
    members[i] = setMemberVocals(members[i], getInstruments(members[i]), yes);
    update("band_members", members);
  };
  const removeInstrument = (i, ii) => {
    const members = [...form.band_members];
    const instruments = getInstruments(members[i]).filter((_, idx) => idx !== ii);
    members[i] = { ...members[i], instruments };
    update("band_members", members);
  };

  const removeGenreTag = (tag) => update("genre_tags", form.genre_tags.filter((t) => t !== tag));

  const handleSubmit = async () => {
    if (!form.band_name) {
      setError("Artist / group name is required.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const { error: rpcError } = await supabase.rpc("submit_opener_request", {
        p_token: token,
        p_form: form.brings_lighting === false ? { ...form, stage_gear: [] } : form, // No: none of their lighting (job 511)
      });
      if (rpcError) throw rpcError;
      clearPersistedState(`opener_intake_draft_${token}`);
      if (asksTracks && form.has_tracks === false) rememberNoTracks(token, "opener");
      setSubmitted(true);
    } catch (e) {
      console.error(e);
      setError("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  };

  if (loadingView) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
      </div>
    );
  }

  if (!token || !context) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center px-4">
        <div className="text-center">
          <p className="text-white/50 text-lg mb-2">Invalid link</p>
          <p className="text-white/30 text-sm">This intake link is not valid.</p>
        </div>
      </div>
    );
  }

  const parent = context.tour_manager_requests;
  // No event name: the venue (job 214), then the act, then "Your show".
  const showTitle = parent?.event_name || parent?.venue || parent?.band_name || "Your show";
  const dayLine = [parent?.date ? new Date(parent.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }) : "", showTitle === parent?.venue ? "" : parent?.venue].filter(Boolean).join(" · ");
  // The sender's card: read directly when allowed, else from the form's own
  // lookup, so a signed-out recipient still sees their picture (job 202).
  const ec = engineerCard || parent?.engineer || null;
  // A link from an LD (job 377): lighting questions over their rig.
  const isLD = (context.sender_type || parent?.engineer?.account_type) === "lighting";
  const ldRig = isLD ? normalizeRig(context.lighting_rig) : null;
  const engineerName = ec?.display_name || (isLD ? "Your LD" : "Your audio engineer");

  // Sent before (job 472): offer to update it, with their answers filled in.
  const startEditing = () => { setForm((f) => ({ ...f, ...actToForm(context.act) })); setEditing(true); };
  if (context.status === "submitted" && !editing && !submitted) {
    const when = sentWhen(context.resubmitted_at);
    return (
      <IntakeSent seed={token} title="Already sent" line={`${engineerName.charAt(0).toUpperCase()}${engineerName.slice(1)} has your set info${when ? ` (last updated ${when})` : ""}.`}>
      <button type="button" onClick={startEditing} className="mt-6 w-full min-h-[52px] rounded-[12px] font-bold text-[16px]" style={{ background: "#8CFF3D", color: "#0d0d0d" }}>Update my info</button>
      <p className="mt-3 text-white/45 text-[13px] leading-snug">Change your stage plot, members, notes or anything else. Your changes go straight onto the event.</p>
      </IntakeSent>
    );
  }

  if (submitted && sentOff) {
    const sentScreen = (
      <IntakeSent seed={token} title={editing ? "Updated!" : "Sent!"} line={editing ? "Your changes are on the event." : `Your set info is on the event${parent?.band_name ? ` with ${parent.band_name}` : ""}.`}>
        {submitted && <IntakeRating token={token} />}
      </IntakeSent>
    );
    // Said they have tracks: straight into their set form (job 74, Nov 5).
    if (submitted && asksTracks && form.has_tracks === true) {
      return <IntakeTracksAfter token={token} kind="opener" sentLine="Your set info is on the event." fallback={sentScreen} afterSent={<IntakeRating token={token} />} />;
    }
    return sentScreen;
  }

  // The Opener Set Info form as an access key and web (job 195).
  const h = {
    form, update, genreInput, setGenreInput, removeGenreTag,
    getInstruments, addMember, updateMember, removeMember, addInstrument, updateInstrument, removeInstrument, setVocals,
    handleStagePlotUpload, removeStagePlotFile,
    stageColors: ec?.stage_plot_colors || null, // the engineer's stage plot colors (job 249)
    backlineOffer: isLD ? null : context.backline_offer || null, // the venue's backline (job 470)
    // The venue's 3D stage (job 505), or the LD's (job 511), when the link
    // asks about the act's own lighting.
    venueStage: context?.ask_lighting === false ? null : isLD ? (rigHasItems(ldRig) ? ldRig : null) : context?.venue_stage || null,
    venueName: context.tour_manager_requests?.venue || "",
    notesTarget, setNotesTarget, getActiveNotes, setActiveNotes,
    applyTemplate: applyTemplate,
    uploadFile: (file) => uploadFileToBucket(file, "stage-plots"),
  };
  const onCard = () => {
    if (!currentUser) {
      const path = window.location.pathname + window.location.search;
      try { sessionStorage.setItem("post_auth_redirect", path); } catch {}
      window.location.href = "/login?redirect=" + encodeURIComponent(path);
      return;
    }
    setShareMyCard((v) => !v);
  };
  const circles = intakeCircles(h, { seen: editing ? SEEN_ALL : seen, card: { onCard, cardOn: shareMyCard, showCard: true }, lighting: isLD ? { rig: ldRig } : null });
  return (
    <IntakeKeyWeb
      seed={token}
      image={ec?.profile_photo_url || ""}
      keyCode={link?.code ? String(link.code).toUpperCase() : ""}
      fromLine={`${ec?.display_name || (isLD ? "Your LD" : "Your audio engineer")} sent you a key to`}
      title={showTitle}
      dateLine={dayLine}
      actName={form.band_name}
      center={{
        name: engineerName, photo: ec?.profile_photo_url || "", label: isLD ? "Lighting" : "Audio",
        href: ec?.card_share_token ? `/pilot/${ec.card_share_token}` : "",
      }}
      circles={circles}
      onSave={(key) => setSeen((v) => ({ ...(v || {}), [key]: true }))}
      {...intakeCorners({ services: !isLD && !!context.include_services, extraServices: context.extra_services || [], asksTracks: asksTracks && !isLD, form, update, icons: { services: Disc3, tracks: Music } })}
      show={() => (
        <div className="flex flex-col gap-3 text-center">
          <EventOverviewCard ov={{ image: parent?.image || "", event_type: parent?.event_type }} title={showTitle} date={parent?.date} venue={showTitle === parent?.venue ? "" : parent?.venue} color="#8CFF3D" />
          {parent?.band_name && <div className="text-[14px] text-white/75">You're joining {parent.band_name}</div>}
        </div>
      )}
      needLine={!form.band_name ? "Your artist name is needed to send." : ""}
      canSend={!!form.band_name}
      onSend={handleSubmit}
      sending={submitting}
      sendLabel={editing ? "Send update" : "Submit"}
      sent={submitted}
      onSentOff={() => setSentOff(true)}
      error={error || ""}
    />
  );
}
