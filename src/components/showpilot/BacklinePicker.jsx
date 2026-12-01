import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Check, Plus, X, Drum } from "lucide-react";
import { BACKLINE_SUGGESTIONS, normalizeOffer, normalizeUse, offerSummary, itemsFromText } from "@/lib/backline";

const G = "#8CFF3D";

// The engineer's side (job 470): what backline goes with an intake link.
//   value: null (don't ask) | { none: true } | { items: [{ name }] }
//   venueText: the event's Venue info backline, to start the list from
export function BacklineOfferEditor({ value, onChange, venueText = "", color = G }) {
  const o = normalizeOffer(value);
  const mode = !o && !(value && Array.isArray(value.items)) ? "off" : o?.none ? "none" : "list";
  const items = (value && Array.isArray(value.items) ? value.items : []).map((i) => i.name);
  const [draft, setDraft] = useState("");
  const setItems = (list) => onChange({ items: list.map((name) => ({ name })) });
  const add = (name) => {
    const n = String(name || "").trim().slice(0, 80);
    if (!n || items.some((x) => x.toLowerCase() === n.toLowerCase())) return;
    setItems([...items, n]);
  };
  const fromVenue = itemsFromText(venueText).filter((n) => !items.some((x) => x.toLowerCase() === n.toLowerCase()));
  const chip = (on) => (on ? { borderColor: color, color, background: color + "1a" } : { borderColor: "#333", color: "rgba(255,255,255,0.6)" });
  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Backline on this link">
        {[["off", "Don't ask"], ["none", "No backline"], ["list", "Backline available"]].map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={mode === k}
            onClick={() => onChange(k === "off" ? null : k === "none" ? { none: true } : { items: items.map((name) => ({ name })) })}
            className="min-h-[40px] px-2 rounded-lg border text-[12.5px] font-semibold leading-tight" style={chip(mode === k)}>{label}</button>
        ))}
      </div>
      {mode === "none" && <p className="text-white/50 text-[12.5px] leading-snug">The act is told there's no backline, so they bring everything they play.</p>}
      {mode === "list" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {items.map((n) => (
              <span key={n} className="h-8 pl-2.5 pr-1 rounded-full border text-[12.5px] flex items-center gap-1" style={{ borderColor: color + "66", color: "#fff", background: color + "12" }}>
                {n}
                <button type="button" onClick={() => setItems(items.filter((x) => x !== n))} aria-label={`Remove ${n}`} className="w-6 h-6 flex items-center justify-center text-white/50 hover:text-white"><X className="w-3.5 h-3.5" /></button>
              </span>
            ))}
            {!items.length && <span className="text-white/40 text-[12.5px]">Add what the venue has for the acts to use.</span>}
          </div>
          <div className="flex gap-1.5">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. Drum kit" aria-label="Add backline" maxLength={80}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(draft); setDraft(""); } }}
              className="flex-1 min-w-0 h-10 rounded-lg bg-[#0e0e0e] border border-[#2c2c2c] px-3 text-[14px] text-white placeholder:text-white/30 focus:outline-none" />
            <button type="button" onClick={() => { add(draft); setDraft(""); }} disabled={!draft.trim()} aria-label="Add"
              className="h-10 w-10 rounded-lg flex items-center justify-center disabled:opacity-40" style={{ background: color, color: "#111" }}><Plus className="w-4 h-4" /></button>
          </div>
          {fromVenue.length > 0 && (
            <button type="button" onClick={() => setItems([...items, ...fromVenue])} className="self-start text-[12.5px] font-semibold" style={{ color }}>
              + Add from Venue info: {fromVenue.slice(0, 3).join(", ")}{fromVenue.length > 3 ? "…" : ""}
            </button>
          )}
          <div className="flex flex-wrap gap-1">
            {BACKLINE_SUGGESTIONS.filter((s) => !items.some((x) => x.toLowerCase() === s.toLowerCase())).map((s) => (
              <button key={s} type="button" onClick={() => add(s)} className="h-7 px-2 rounded-full border border-[#2c2c2c] text-[11.5px] text-white/55 hover:text-white hover:border-[#444]">+ {s}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// A small "Backline: …" key that opens the editor in a window (job 470):
// beside Include additional services, and on links already sent.
//   onSave(offer) may be async; inherited: the main link's, for an opener
export function BacklineOfferButton({ value, onSave, venueText = "", inherited = undefined, small = false, color = G, label = "Backline" }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const own = normalizeOffer(value);
  const shown = own || (inherited !== undefined ? normalizeOffer(inherited) : null);
  const text = own ? offerSummary(own) : inherited !== undefined && shown ? `${offerSummary(shown)} (main link)` : "Not asked";
  const save = async () => {
    setBusy(true);
    try { await onSave(normalizeOffer(draft)); setOpen(false); } catch { /* the caller says why */ }
    setBusy(false);
  };
  return (
    <>
      <button type="button" onClick={() => { setDraft(own || shown || null); setOpen(true); }} title="Backline for this link" aria-label={`Backline: ${text}`}
        className={`${small ? "h-7 px-2 text-[11.5px]" : "h-9 px-2.5 text-[13px]"} rounded-lg border flex items-center gap-1.5 max-w-full min-w-0`}
        style={shown ? { borderColor: color + "55", color: "#fff", background: color + "10" } : { borderColor: "#333", color: "rgba(255,255,255,0.6)" }}>
        <Drum className={small ? "w-3 h-3 shrink-0" : "w-3.5 h-3.5 shrink-0"} style={{ color: shown ? color : undefined }} />
        {/* Small (on a link's row): the icon says backline, the value fits (job 475). */}
        {!small && <span className="shrink-0 text-white/55">{label}:</span>}
        <span className="truncate font-semibold">{small && !shown ? "Backline" : text}</span>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[95] bg-black/70 flex items-end sm:items-center justify-center p-3" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Backline for this link" onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] max-h-[86dvh] overflow-y-auto rounded-2xl border border-[#2a2a2a] bg-[#141414] p-4 flex flex-col gap-3">
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <div className="text-white text-[17px] font-semibold">Backline</div>
                <p className="text-white/50 text-[13px] leading-snug">What the venue has. The act picks what they'll use in Members &amp; inputs.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-9 h-9 -mr-1 flex items-center justify-center text-white/50"><X className="w-5 h-5" /></button>
            </div>
            <BacklineOfferEditor value={draft} onChange={setDraft} venueText={venueText} color={color} />
            <button type="button" onClick={save} disabled={busy} className="h-11 rounded-xl font-bold text-[14px] disabled:opacity-50" style={{ background: color, color: "#111" }}>{busy ? "Saving…" : "Save"}</button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

// The act's side (job 470), in Members & inputs: the venue's backline, tap
// what you'll use (with a note, e.g. "bringing our own snare").
export function BacklineUse({ offer, value, onChange, color = G }) {
  const o = normalizeOffer(offer);
  if (!o) return null;
  const use = normalizeUse(value);
  const picked = (n) => use.find((u) => u.name.toLowerCase() === n.toLowerCase());
  const toggle = (n) => onChange(picked(n) ? use.filter((u) => u.name.toLowerCase() !== n.toLowerCase()) : [...use, { name: n }]);
  const setNote = (n, note) => onChange(use.map((u) => (u.name.toLowerCase() === n.toLowerCase() ? { ...u, note } : u)));
  return (
    <div className="rounded-[12px] border border-[#262626] bg-[#111] p-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Drum className="w-4 h-4" style={{ color }} />
        <div className="text-white text-[14.5px] font-semibold">House backline</div>
      </div>
      {o.none ? (
        <p className="text-white/60 text-[13px] leading-snug">There's no backline at this venue. Bring everything you play.</p>
      ) : (
        <>
          <p className="text-white/50 text-[12.5px] leading-snug">The venue has these. Tap what you'll use, if any.</p>
          <div className="flex flex-col gap-1.5">
            {o.items.map(({ name }) => {
              const p = picked(name);
              return (
                <div key={name} className="flex flex-col gap-1">
                  <button type="button" onClick={() => toggle(name)} aria-pressed={!!p}
                    className="min-h-[44px] px-3 rounded-lg border flex items-center gap-2.5 text-left text-[14px]"
                    style={p ? { borderColor: color, background: color + "14", color: "#fff" } : { borderColor: "#2c2c2c", color: "rgba(255,255,255,0.75)" }}>
                    <span className="w-5 h-5 rounded-[5px] border flex items-center justify-center shrink-0" style={p ? { background: color, borderColor: color } : { borderColor: "#444" }}>
                      {p && <Check className="w-3.5 h-3.5 text-black" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 min-w-0">{name}</span>
                    {p && <span className="text-[11px] font-bold" style={{ color }}>USING</span>}
                  </button>
                  {p && (
                    <input value={p.note || ""} onChange={(e) => setNote(name, e.target.value)} maxLength={200} placeholder="A note (optional), e.g. bringing our own snare"
                      aria-label={`Note about ${name}`} className="ml-8 h-9 rounded-lg bg-[#0c0c0c] border border-[#2a2a2a] px-2.5 text-[13px] text-white placeholder:text-white/30 focus:outline-none" />
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-white/40 text-[12px]">{use.length ? `Using ${use.length} of ${o.items.length}.` : "Bringing your own? Leave them all unticked."}</p>
        </>
      )}
    </div>
  );
}

// What an act said they'll use, for the engineer on the event (job 470).
export function BacklineUseLine({ use, color = G }) {
  const u = normalizeUse(use);
  if (!u.length) return null;
  return (
    <div className="rounded-[10px] border border-[#262626] bg-[#111] px-3 py-2 flex items-start gap-2">
      <Drum className="w-4 h-4 mt-0.5 shrink-0" style={{ color }} />
      <div className="min-w-0 text-[13px] leading-snug">
        <span className="text-white/50">Using house backline: </span>
        {u.map((x, i) => (
          <span key={x.name} className="text-white">{i ? ", " : ""}{x.name}{x.note ? <span className="text-white/50"> ({x.note})</span> : null}</span>
        ))}
      </div>
    </div>
  );
}
