import useAccountType from "@/hooks/useAccountType";
import BottomTabs from "@/components/showpilot/BottomTabs";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useGoBack } from "@/lib/navHistory";
import { supabase } from "@/api/supabaseClient";
import { ArrowLeft, Copy, Check, Plus, Trash2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MultitrackChip, ServiceChips } from "@/components/showpilot/MultitrackQuestion";
import { TracksChip } from "@/components/showpilot/IntakeTracks";
import { BacklineOfferEditor } from "@/components/showpilot/BacklinePicker";
import { mainUrl, openerUrl } from "@/components/showpilot/EventLinksSheet";
import { normalizeOffer, sameOffer } from "@/lib/backline";
import { siteOrigin } from "@/lib/siteUrl";

export default function ManagerLinksPage() {
  const navigate = useNavigate(); const goBack = useGoBack();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [shareMenuLink, setShareMenuLink] = useState(null);
  const [copied, setCopied] = useState(false);
  // Copy a link straight from its row (job 475).
  const [copiedId, setCopiedId] = useState(null);
  const copyRow = async (id, url) => {
    try { await navigator.clipboard.writeText(url); } catch { window.prompt("Copy the link:", url); return; }
    setCopiedId(id);
    setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1600);
  };
  const [generatingFor, setGeneratingFor] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [showCleanupMenu, setShowCleanupMenu] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // "Include additional services?" before making an opener link: { request, include }
  const [servicesAsk, setServicesAsk] = useState(null);
  // An LD's links (job 400): no services / tracks questions.
  const isLD = useAccountType() === "lighting";

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      if (!user) { setLoading(false); return; }
      const { data: reqs, error } = await supabase
        .from("tour_manager_requests")
        .select("*")
        .eq("engineer_user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) { console.error(error); setLoading(false); return; }

      const ids = (reqs || []).map((r) => r.id);
      let openersByRequest = {};
      if (ids.length > 0) {
        const { data: openers, error: openerError } = await supabase
          .from("opener_requests")
          .select("*")
          .in("tour_manager_request_id", ids)
          .order("order_index", { ascending: true });
        if (openerError) console.error(openerError);
        else {
          (openers || []).forEach((o) => {
            if (!openersByRequest[o.tour_manager_request_id]) openersByRequest[o.tour_manager_request_id] = [];
            openersByRequest[o.tour_manager_request_id].push(o);
          });
        }
      }

      setRequests((reqs || []).map((r) => ({ ...r, openers: openersByRequest[r.id] || [] })));
      setLoading(false);
    };
    init();
  }, []);

  // A link's date, fixed after it went out (job 471): the same link keeps
  // working; the event it's for (or made) moves to the new date with it.
  const [dateEdit, setDateEdit] = useState(null); // { id, value }
  const [savingDate, setSavingDate] = useState(false);
  const saveDate = async (r, value) => {
    if (!value) return;
    setSavingDate(true);
    try {
      const { error } = await supabase.from("tour_manager_requests").update({ date: value }).eq("id", r.id);
      if (error) throw error;
      const showIds = [...new Set([r.target_show_id, r.created_show_id].filter(Boolean))];
      if (showIds.length) {
        const { error: sErr } = await supabase.from("shows").update({ date: value, updated_at: new Date().toISOString() }).in("id", showIds).eq("owner_id", user.id);
        if (sErr) throw sErr;
      }
      setRequests((list) => list.map((x) => (x.id === r.id ? { ...x, date: value } : x)));
      setDateEdit(null);
    } catch (e) {
      console.error(e);
      window.alert("Couldn't change the date. Try again.");
    }
    setSavingDate(false);
  };
  const generateOpenerLink = async (request, includeServices = false, askTracks = false, backline = undefined) => {
    if (!user) return;
    setServicesAsk(null);
    setGeneratingFor(request.id);
    try {
      const nextOrder = (request.openers?.length || 0) + 1;
      const { data, error } = await supabase
        .from("opener_requests")
        .insert({
          tour_manager_request_id: request.id,
          engineer_user_id: user.id,
          order_index: nextOrder,
          include_services: !isLD && !!includeServices,
          ...(!isLD && askTracks ? { ask_tracks: true } : {}),
          // Its own backline only when it differs from the main link's (job 470).
          ...(!isLD && normalizeOffer(backline) && !sameOffer(backline, request.backline_offer) ? { backline_offer: normalizeOffer(backline) } : {}),
        })
        .select()
        .single();
      if (error) throw error;

      setRequests((prev) => prev.map((r) => (r.id === request.id ? { ...r, openers: [...r.openers, data] } : r)));

      // Short link (showpilot.space/intake/7KQ2XM); the long one if the code is missing.
      const url = data.short_code
        ? `${siteOrigin()}/intake/${data.short_code}`
        : `${siteOrigin()}/opener-intake?token=${data.invite_token}`;
      setShareMenuLink({ url, label: `Opener ${nextOrder} Link` });
    } catch (e) {
      console.error(e);
    }
    setGeneratingFor(null);
  };

  const handleConfirmedDelete = async () => {
    if (!confirmAction) return;
    setDeleting(true);
    try {
      if (confirmAction.type === "manager") {
        const { error } = await supabase.from("tour_manager_requests").delete().eq("id", confirmAction.target.id);
        if (error) throw error;
        setRequests((prev) => prev.filter((r) => r.id !== confirmAction.target.id));
      } else if (confirmAction.type === "opener") {
        const { error } = await supabase.from("opener_requests").delete().eq("id", confirmAction.target.opener.id);
        if (error) throw error;
        setRequests((prev) =>
          prev.map((r) =>
            r.id === confirmAction.target.requestId
              ? { ...r, openers: r.openers.filter((o) => o.id !== confirmAction.target.opener.id) }
              : r
          )
        );
      } else if (confirmAction.type === "all") {
        const ids = requests.map((r) => r.id);
        const { error } = await supabase.from("tour_manager_requests").delete().in("id", ids);
        if (error) throw error;
        setRequests([]);
      } else if (confirmAction.type === "cleanup") {
        const submittedIds = requests.filter((r) => r.status === "submitted").map((r) => r.id);
        if (submittedIds.length > 0) {
          const { error } = await supabase.from("tour_manager_requests").delete().in("id", submittedIds);
          if (error) throw error;
          setRequests((prev) => prev.filter((r) => r.status !== "submitted"));
        }
      }
      setConfirmAction(null);
    } catch (e) {
      console.error(e);
    }
    setDeleting(false);
  };

  const handleCopy = () => {
    if (!shareMenuLink) return;
    navigator.clipboard.writeText(shareMenuLink.url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleShareMore = async () => {
    if (!shareMenuLink) return;
    const url = shareMenuLink.url;
    setShareMenuLink(null);
    if (navigator.share) {
      try {
        await navigator.share({ title: "Import Link", url });
      } catch (e) {
        // user cancelled — nothing to do
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-10">
      {confirmAction && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 px-4" onClick={() => setConfirmAction(null)}>
          <div className="bg-[#161616] border border-[#2a2a2a] rounded-2xl p-5 w-full max-w-xs text-center" onClick={(e) => e.stopPropagation()}>
            <p className="text-white font-semibold text-base mb-1">
              {confirmAction.type === "all"
                ? "Delete all manager links?"
                : confirmAction.type === "cleanup"
                ? "Clean up submitted links?"
                : confirmAction.type === "opener"
                ? "Delete this opener link?"
                : "Delete this manager link?"}
            </p>
            <p className="text-white/40 text-sm mb-4">
              {confirmAction.type === "all"
                ? "This removes every manager link and their opener links. No one will be able to access those URLs anymore."
                : confirmAction.type === "cleanup"
                ? "This removes every link already marked Submitted, along with their opener links. Pending links are untouched, and the gigs they created stay exactly as they are."
                : confirmAction.type === "manager"
                ? "This also removes any opener links tied to it. No one will be able to access these URLs anymore. The gig itself stays untouched."
                : "The other openers keep working — only this one loses access."}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setConfirmAction(null)} className="flex-1 border-[#2a2a2a] text-white/60 hover:bg-white/5">
                Cancel
              </Button>
              <Button onClick={handleConfirmedDelete} disabled={deleting} className="flex-1 bg-red-500 text-white hover:bg-red-600">
                {deleting ? "Deleting..." : "Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {servicesAsk && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 px-4" onClick={() => setServicesAsk(null)}>
          <div className="bg-[#161616] border border-[#2a2a2a] rounded-2xl p-4 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-white font-bold text-base mb-1">Additional Link</h3>
            <p className="text-white/40 text-xs mb-3">For another act on {servicesAsk.request.event_name || servicesAsk.request.band_name || "this event"}.</p>
            <label className="text-white/50 text-xs">Include additional services?</label>
            <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Include additional services">
              {[[true, "Yes"], [false, "No"]].map(([v, text]) => (
                <button
                  key={text}
                  type="button"
                  role="radio"
                  aria-checked={servicesAsk.include === v}
                  onClick={() => setServicesAsk((a) => ({ ...a, include: v }))}
                  className={`h-11 rounded-xl border text-sm font-semibold transition-colors ${servicesAsk.include === v ? "border-[#8CFF3D]/60 bg-[#8CFF3D]/10 text-[#8CFF3D]" : "border-[#2a2a2a] text-white/50 hover:text-white"}`}
                >
                  {text}
                </button>
              ))}
            </div>
            <p className="text-white/35 text-[11px] mt-1.5">Asks the act if they're interested in getting their set multi-track recorded.</p>
            <label className="block text-white/50 text-xs mt-3">Ask for tracks?</label>
            <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Ask for tracks">
              {[[true, "Yes"], [false, "No"]].map(([v, text]) => (
                <button
                  key={text}
                  type="button"
                  role="radio"
                  aria-checked={!!servicesAsk.tracks === v}
                  onClick={() => setServicesAsk((a) => ({ ...a, tracks: v }))}
                  className={`h-11 rounded-xl border text-sm font-semibold transition-colors ${!!servicesAsk.tracks === v ? "border-[#FDE047]/60 bg-[#FDE047]/10 text-[#FDE047]" : "border-[#2a2a2a] text-white/50 hover:text-white"}`}
                >
                  {text}
                </button>
              ))}
            </div>
            <p className="text-white/35 text-[11px] mt-1.5">Acts with backing tracks or a DJ set can send them to your Google Drive.</p>
            {/* The venue's backline (job 470): the main link's unless changed. */}
            <label className="block text-white/50 text-xs mt-3">Backline?</label>
            <div className="mt-1"><BacklineOfferEditor value={servicesAsk.backline === undefined ? normalizeOffer(servicesAsk.request.backline_offer) : servicesAsk.backline} onChange={(v) => setServicesAsk((a) => ({ ...a, backline: v }))} /></div>
            <Button onClick={() => generateOpenerLink(servicesAsk.request, servicesAsk.include, servicesAsk.tracks, servicesAsk.backline)} className="w-full bg-[#8CFF3D] text-black hover:bg-[#7ae62e] font-semibold rounded-xl mt-4">
              Generate Link
            </Button>
            <button onClick={() => setServicesAsk(null)} className="w-full text-center py-2.5 mt-1 text-white/40 hover:text-white text-sm">
              Cancel
            </button>
          </div>
        </div>
      )}

      {shareMenuLink && (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/70 px-4 pb-4 sm:pb-0" onClick={() => setShareMenuLink(null)}>
          <div className="bg-[#161616] border border-[#2a2a2a] rounded-2xl p-2 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="px-3 pt-3 pb-2">
              <h3 className="text-white font-bold text-base">{shareMenuLink.label}</h3>
              <p className="text-white/40 text-xs mt-0.5">Share this with the opener. Their set info will be added to this gig once submitted.</p>
            </div>
            <button onClick={handleCopy} className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-white/5 text-left">
              {copied ? <Check className="w-4 h-4 text-[#8CFF3D]" /> : <Copy className="w-4 h-4 text-[#8CFF3D]" />}
              <span className="text-white text-sm font-medium">{copied ? "Copied!" : "Copy Link"}</span>
            </button>
            {typeof navigator !== "undefined" && navigator.share && (
              <button onClick={handleShareMore} className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-white/5 text-left">
                <Copy className="w-4 h-4 text-white/60" />
                <span className="text-white text-sm font-medium">More Options...</span>
              </button>
            )}
            <button onClick={() => setShareMenuLink(null)} className="w-full text-center py-3 mt-1 text-white/40 hover:text-white text-sm border-t border-[#2a2a2a]">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-b border-[#1a1a1a]">
        {/* A computer (job 428): the full window beside the rail, the links
            in columns; a phone keeps the single column. */}
        <div className="flex items-center justify-between gap-3 px-4 py-4 max-w-lg mx-auto lg:max-w-6xl lg:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => goBack()} className="p-1 -ml-1 text-white/60 hover:text-white">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-white">Manage Links</h1>
          </div>
          {requests.length > 0 && (
            <div className="relative">
              <button onClick={() => setShowCleanupMenu((v) => !v)} className="text-white/40 hover:text-white text-xs font-medium">
                Clean Up
              </button>
              {showCleanupMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowCleanupMenu(false)} />
                  <div className="absolute right-0 top-full mt-2 bg-[#161616] border border-[#2a2a2a] rounded-xl overflow-hidden z-50 w-48 shadow-xl">
                    {requests.some((r) => r.status === "submitted") && (
                      <button
                        onClick={() => { setShowCleanupMenu(false); setConfirmAction({ type: "cleanup" }); }}
                        className="w-full text-left px-3 py-2.5 text-xs text-white/70 hover:bg-white/5"
                      >
                        Clean Up Submitted
                      </button>
                    )}
                    <button
                      onClick={() => { setShowCleanupMenu(false); setConfirmAction({ type: "all" }); }}
                      className="w-full text-left px-3 py-2.5 text-xs text-red-400 hover:bg-red-500/10"
                    >
                      Delete All
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="px-4 pt-4 pb-24 lg:pb-8 max-w-lg mx-auto lg:max-w-6xl lg:px-6 space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:gap-3 lg:items-start">
        {requests.length === 0 ? (
          <p className="text-center text-white/40 py-16 text-sm lg:col-span-full">No manager links sent yet</p>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="bg-[#161616] rounded-2xl border border-[#222] p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="min-w-0">
                  <p className="text-white font-semibold text-sm truncate">{r.event_name || r.band_name || "Pending"}</p>
                  {dateEdit?.id === r.id ? (
                    <div className="mt-1 flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <input type="date" value={dateEdit.value} onChange={(e) => setDateEdit((d) => ({ ...d, value: e.target.value }))} aria-label="The event's date"
                          className="h-9 rounded-lg bg-[#0e0e0e] border border-[#2c2c2c] px-2 text-[13px] text-white [color-scheme:dark] focus:outline-none" />
                        <button type="button" onClick={() => saveDate(r, dateEdit.value)} disabled={savingDate || !dateEdit.value || dateEdit.value === r.date}
                          className="h-9 px-3 rounded-lg bg-[#8CFF3D] text-black text-[12.5px] font-bold disabled:opacity-40">{savingDate ? "Saving…" : "Save"}</button>
                        <button type="button" onClick={() => setDateEdit(null)} className="h-9 px-2 text-[12.5px] text-white/45 hover:text-white">Cancel</button>
                      </div>
                      <p className="text-white/40 text-[11px] leading-snug">
                        The link stays the same{r.target_show_id || r.created_show_id ? "; the event moves to this date too" : ""}.
                      </p>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setDateEdit({ id: r.id, value: r.date || "" })} title="Change the date" aria-label={r.date ? "Change the date" : "Set the date"}
                      className="text-white/40 text-xs flex items-center gap-1 hover:text-white group">
                      {r.date
                        ? new Date(r.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })
                        : `Sent ${new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · set a date`}
                      <Pencil className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                    </button>
                  )}
                  {r.include_services && r.status === "submitted" && <div className="mt-1.5 flex flex-wrap gap-1"><MultitrackChip value={r.multitrack_interest} /><ServiceChips answers={r.service_answers} /></div>}
                  {r.ask_tracks && r.status === "submitted" && <TracksChip value={r.has_tracks} />}
                  {/* The act sent an update from the same link (job 472). */}
                  {r.resubmitted_at && <p className="mt-1 text-[11.5px] font-semibold text-[#8CFF3D]/85">Act updated {new Date(r.resubmitted_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => copyRow(r.id, mainUrl(r, user?.id))} aria-label={copiedId === r.id ? "Link copied" : "Copy link"} title="Copy link"
                    className="w-9 h-9 -my-1 rounded-lg flex items-center justify-center text-white/50 hover:text-[#8CFF3D] hover:bg-white/5">
                    {copiedId === r.id ? <Check className="w-4 h-4 text-[#8CFF3D]" /> : <Copy className="w-4 h-4" />}
                  </button>
                  <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full ${r.status === "submitted" ? "bg-[#8CFF3D]/15 text-[#8CFF3D]" : "bg-white/10 text-white/40"}`}>
                    {r.status === "submitted" ? "Submitted" : "Pending"}
                  </span>
                  <button onClick={() => setConfirmAction({ type: "manager", target: r })} className="p-1 text-white/20 hover:text-red-400">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {r.openers.length > 0 && (
                <div className="space-y-1.5 mt-2 mb-2">
                  {r.openers.map((o) => (
                    <div key={o.id} className="w-full flex items-center gap-2 bg-[#111] rounded-lg px-3 py-2">
                      <div className="flex-1 flex items-center justify-between min-w-0">
                        <div className="min-w-0">
                          <span className="block text-white/70 text-xs truncate">Opener {o.order_index}{o.band_name ? ` — ${o.band_name}` : ""}</span>
                          {o.include_services && o.status === "submitted" && <div className="mt-1 flex flex-wrap gap-1"><MultitrackChip value={o.multitrack_interest} small /><ServiceChips answers={o.service_answers} small /></div>}
                          {o.ask_tracks && o.status === "submitted" && <TracksChip value={o.has_tracks} small />}
                    {o.resubmitted_at && <p className="mt-1 text-[10.5px] font-semibold text-[#8CFF3D]/85">Act updated {new Date(o.resubmitted_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>}
                        </div>
                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full shrink-0 ml-2 ${o.status === "submitted" ? "bg-[#8CFF3D]/15 text-[#8CFF3D]" : "bg-white/10 text-white/40"}`}>
                          {o.status === "submitted" ? "Submitted" : "Pending"}
                        </span>
                      </div>
                      <button type="button" onClick={() => copyRow(o.id, openerUrl(o))} aria-label={copiedId === o.id ? "Link copied" : "Copy link"} title="Copy link"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white/45 hover:text-[#8CFF3D] hover:bg-white/5 shrink-0">
                        {copiedId === o.id ? <Check className="w-3.5 h-3.5 text-[#8CFF3D]" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button onClick={() => setConfirmAction({ type: "opener", target: { opener: o, requestId: r.id } })} className="p-1 text-white/20 hover:text-red-400 shrink-0">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <Button
                onClick={() => (isLD ? generateOpenerLink(r, false, false) : setServicesAsk({ request: r, include: !!r.include_services, tracks: !!r.ask_tracks }))}
                disabled={generatingFor === r.id}
                variant="outline"
                size="sm"
                className="w-full border-[#8CFF3D]/30 text-[#8CFF3D]/80 hover:bg-[#8CFF3D]/10 hover:text-[#8CFF3D] mt-1"
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                {generatingFor === r.id ? "Generating..." : "Generate Additional Link"}
              </Button>
            </div>
          ))
        )}
      </div>
      <BottomTabs railOnly />
    </div>
  );
}
