import React, { useState } from "react";
import { cropImage } from "@/lib/cropImage";
import { useNavigate, useLocation } from "react-router-dom";
import { useGoBack } from "@/lib/navHistory";
import { supabase } from "@/api/supabaseClient";
import { ArrowLeft, Ticket, Globe } from "lucide-react";
import { normalizeLink, isTruncatedLink } from "@/lib/links";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePreferences } from "@/hooks/usePreferences";
import { buildEventTypeOptions, addCustomEventType, ADD_NEW_VALUE } from "@/lib/eventTypes";
import { uploadIconImage } from "@/lib/eventIcons";
import { autoFillNewEvent } from "@/lib/templatePage";
import EventTypeIcon, { EventTypeChip } from "@/components/showpilot/EventTypeIcon";
import EventTypePicker from "@/components/showpilot/EventTypePicker";
import { metaFor } from "@/lib/eventTypeCatalog";
import NewEventWeb from "@/pages/NewEventWeb";
import { accountTypeOf } from "@/lib/accountTypeStyle";


// Maps each account type to the section it always owns on any event it
// creates - that section is locked in (can't be unchecked) since it
// belongs to the creator by definition.
const ACCOUNT_TYPE_TO_SECTION = {
  band: "manager",
  venue: "venue",
  manager: "manager",
};

// Manager / artist accounts make events as a web (job 321), venues too from
// their side (job 323). This form is left for any other account type.
export default function NewEventForNonTech() {
  const { preferences, loading } = usePreferences();
  // With the type remembered on this device it opens straight away (job 412).
  if (loading && !accountTypeOf(preferences)) {
    return <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center"><div className="w-6 h-6 border-2 border-white/20 border-t-white/70 rounded-full animate-spin" /></div>;
  }
  if (["manager", "band"].includes(accountTypeOf(preferences))) return <NewEventWeb />;
  if (accountTypeOf(preferences) === "venue") return <NewEventWeb side="venue" />;
  return <NewEventForm />;
}

function NewEventForm() {
  const navigate = useNavigate(); const goBack = useGoBack();
  const location = useLocation();
  const { preferences, reload } = usePreferences();
  const mySection = ACCOUNT_TYPE_TO_SECTION[accountTypeOf(preferences)] || "manager";
  const [eventName, setEventName] = useState("");
  const [eventType, setEventType] = useState("");
  const [eventSubtype, setEventSubtype] = useState("");
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState(location.state?.prefillDate || "");
  // Optional links under the event icon (job 73): the ticket link (the fan
  // page's Get Tickets, promoter_info) and the venue website (venue_info).
  const [ticketLink, setTicketLink] = useState("");
  const [venueSite, setVenueSite] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  // Built-in + the user's custom types (shared with the home filters and the
  // event page), "Other" last.
  const eventTypeOptions = [...buildEventTypeOptions([], preferences?.custom_event_types, preferences?.hidden_event_types), "Other"];
  const handleEventTypeChange = async (v) => {
    if (v !== ADD_NEW_VALUE) { setEventType(v); return; }
    const input = window.prompt("Add a new event type:");
    if (!input || !input.trim()) return;
    try {
      const saved = await addCustomEventType(preferences, input);
      if (saved) { await reload(); setEventType(saved); }
    } catch (e) {
      console.error(e);
      setError("Couldn't save the new event type. Please try again.");
    }
  };

  // Optional icon picked up front: previewed locally, uploaded on Create.
  const [iconFile, setIconFile] = useState(null);
  const [iconPreview, setIconPreview] = useState("");
  const pickIcon = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    const f = await cropImage(picked, { aspectW: 1, aspectH: 1 });
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { setError("Icon image must be under 2 MB."); return; }
    setError("");
    setIconFile(f);
    setIconPreview(URL.createObjectURL(f));
  };
  const clearIcon = () => { setIconFile(null); setIconPreview(""); };

  const handleCreate = async () => {
    if (!eventName.trim()) {
      setError("Event name is required.");
      return;
    }
    if (!date) {
      setError("Date is required.");
      return;
    }
    const link = (raw, what, example) => {
      const t = raw.trim();
      if (!t) return "";
      const ok = normalizeLink(t);
      if (!ok) setError(isTruncatedLink(t) ? `That ${what} is cut off (it has "…" in it). Copy the full address and paste it again.` : `The ${what} doesn't look like a web address, e.g. ${example}.`);
      return ok;
    };
    const ticket = link(ticketLink, "ticket link", "eventbrite.com/e/your-show");
    if (ticket === null) return;
    const site = link(venueSite, "venue website", "thebasement.com");
    if (site === null) return;
    setError("");
    setCreating(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");
      // Every event has all three profiles; empty ones just stay unlit on the web.
      const includedSections = ["venue", "manager", "engineer"];
      // A failed image upload shouldn't block creating the event - it just
      // starts without one and can be added from Gig Web's Overview.
      let iconUrl = null;
      if (iconFile) {
        try { iconUrl = await uploadIconImage(iconFile); } catch (upErr) { console.error(upErr); }
      }
      const { data, error: insertError } = await supabase
        .from("shows")
        .insert({
          owner_id: user.id,
          event_name: eventName.trim(),
          band_name: "",
          event_type: eventType || null,
          ...(eventType ? { event_subtype: eventSubtype || null, event_type_meta: metaFor(eventType, eventSubtype, preferences) } : {}),
          ...(iconUrl ? { icon_url: iconUrl } : {}),
          ...(ticket ? { promoter_info: { ticket_link: ticket } } : {}),
          ...(site ? { venue_info: { website: site } } : {}),
          date,
          included_sections: includedSections,
          status: "not_started",
        })
        .select()
        .single();
      if (insertError) throw insertError;
      // Their template's "fill it in" sections go on right away (job 297).
      await autoFillNewEvent(supabase, user.id, preferences?.account_type, data);
      navigate(`/gig/web?token=${data.share_token}`);
    } catch (e) {
      console.error(e);
      setError("Something went wrong. Please try again.");
    }
    setCreating(false);
  };

  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-16">
      <div className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-b border-[#1a1a1a]">
        <div className="flex items-center gap-3 px-4 py-4 max-w-lg mx-auto">
          <button onClick={() => goBack()} className="p-1 -ml-1 text-white/60 hover:text-white">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold text-white">New Event</h1>
        </div>
      </div>

      <div className="px-4 pt-4 max-w-lg mx-auto space-y-3">
        <div className="bg-[#111] rounded-2xl p-4 space-y-3">
          <div>
            <Label className="text-white/50 text-xs">Event Name *</Label>
            <Input value={eventName} onChange={(e) => setEventName(e.target.value)} placeholder="e.g. Friday Night Showcase" className="mt-1 bg-[#0d0d0d] border-[#222] text-white" />
          </div>
          <div>
            <Label className="text-white/50 text-xs">Event Type</Label>
            {/* The full picker (job 481): type, optional subcategory, or your own. */}
            <button type="button" onClick={() => setPicking(true)} className="mt-1 w-full h-10 bg-[#0d0d0d] border border-[#222] rounded-md text-left px-2 flex items-center">
              {eventType ? <EventTypeChip type={eventType} subtype={eventSubtype} size="sm" /> : <span className="text-white/60 text-sm px-1">Select type</span>}
            </button>
            {picking && (
              <EventTypePicker variant="sheet" eyebrow="NEW EVENT" title="What kind of event?" nextLabel="Done"
                value={{ type: eventType, subtype: eventSubtype }} onChange={(v) => { setEventType(v.type); setEventSubtype(v.subtype || ""); }}
                onNext={() => setPicking(false)} onCancel={() => setPicking(false)} />
            )}
          </div>
          <div>
            <Label className="text-white/50 text-xs">Event Icon (optional)</Label>
            <div className="mt-1 flex items-center gap-3">
              <EventTypeIcon type={eventType && eventType !== ADD_NEW_VALUE ? eventType : "Other"} imageUrl={iconPreview} size={44} />
              <label className="text-xs font-semibold px-3 py-2 rounded-lg border border-white/15 text-white/70 hover:text-white hover:border-white/30 cursor-pointer">
                {iconPreview ? "Change image" : "Upload image"}
                <input type="file" accept="image/*" className="hidden" onChange={pickIcon} />
              </label>
              {iconPreview && <button type="button" onClick={clearIcon} className="text-xs text-white/40 hover:text-red-400">Remove</button>}
            </div>
            <p className="text-white/25 text-[10px] mt-1">Without one, the event type's icon is used.</p>
          </div>
          <div>
            <Label className="text-white/50 text-xs">Ticket link (optional)</Label>
            <label className="mt-1 flex items-center gap-2 h-10 px-3 rounded-md bg-[#0d0d0d] border border-[#222] focus-within:border-white/30">
              <Ticket className="w-4 h-4 shrink-0 text-white/40" aria-hidden />
              <input value={ticketLink} onChange={(e) => { setTicketLink(e.target.value); setError(""); }} placeholder="Where fans buy tickets" aria-label="Ticket link" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent text-white text-base md:text-sm placeholder:text-white/30 outline-none" />
            </label>
          </div>
          <div>
            <Label className="text-white/50 text-xs">Venue website (optional)</Label>
            <label className="mt-1 flex items-center gap-2 h-10 px-3 rounded-md bg-[#0d0d0d] border border-[#222] focus-within:border-white/30">
              <Globe className="w-4 h-4 shrink-0 text-white/40" aria-hidden />
              <input value={venueSite} onChange={(e) => { setVenueSite(e.target.value); setError(""); }} placeholder="The venue's website" aria-label="Venue website" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent text-white text-base md:text-sm placeholder:text-white/30 outline-none" />
            </label>
            <p className="text-white/25 text-[10px] mt-1">Saved with the venue info. You can add or change both later.</p>
          </div>
          <div>
            <Label className="text-white/50 text-xs">Date *</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 bg-[#0d0d0d] border-[#222] text-white [color-scheme:dark] w-44" />
          </div>
        </div>

        {error && <p className="text-red-400 text-sm px-1">{error}</p>}

        <Button onClick={handleCreate} disabled={creating} className="w-full bg-[#8CFF3D] text-black font-semibold hover:bg-[#7ae62e] h-12 rounded-xl">
          {creating ? "Creating..." : "Create Event"}
        </Button>
      </div>
    </div>
  );
}
