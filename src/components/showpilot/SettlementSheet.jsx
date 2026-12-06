import React, { useEffect, useMemo, useRef, useState } from "react";
import useFlushOnLeave from "@/hooks/useFlushOnLeave";
import { createPortal } from "react-dom";
import { ArrowLeft, Camera, Check, Download, Plus, X } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { eventTitle } from "@/lib/eventTitle";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { dealSummary, fileRecord, DEAL_TYPES } from "@/lib/eventBusiness";
import { usePreferences } from "@/hooks/usePreferences";
import { num, has, usd, owedFrom, isLineup, namedActs, nightMath, syncActs, settlementCsvRows } from "@/lib/settlement";
import { downloadCsv, fileSlug } from "@/lib/csv";
import { cleanCount } from "@/lib/keyFields";

// Settlement on the night (job 73, "On the road" stage 7). The deal comes
// from the event's Deal (desktop); here you put in the night's numbers and
// see what's owed, mark it paid, and snap the signed sheet into the event's
// Paperwork. Only the owner, the venue side and the manager / artist side
// can open it (get_event_settlement).
//
// Several acts (job 493): money in by source, show costs, one line per act
// with its own deal, other payouts (promoters, engineer, security), what's
// left for the house, paid per line, and a CSV export. The owner and the
// venue side settle it; each act sees only its own line.

export { usd, owedFrom }; // kept for anything that imported them from here

const FIELDS = [
  { k: "gross_door", label: "Gross door", hint: "Ticket and door money in", door: true },
  { k: "door_costs", label: "Show costs", hint: "Taken off before the split", door: true },
  { k: "buyout", label: "Buyout", hint: "Food or drink money, added" },
  { k: "deposit_paid", label: "Deposit already paid", hint: "Taken off" },
  { k: "merch_cut", label: "Venue merch cut", hint: "Taken off" },
  { k: "other", label: "Other", hint: "Add or take off (use − to take off)" },
];

const MONEY_IN = [
  { k: "online", label: "Online tickets", hint: "Opendate or the venue's site" },
  { k: "door", label: "Door cash", hint: "Tickets and cover sold at the door" },
  { k: "other", label: "Other money in", hint: "Presale, sponsorship..." },
];
const ACT_FIELDS = [
  { k: "buyout", label: "Buyout", hint: "Added" },
  { k: "other", label: "Other", hint: "+ or −" },
  { k: "deposit_paid", label: "Deposit paid", hint: "Taken off" },
  { k: "merch_cut", label: "Venue merch cut", hint: "Taken off" },
];
const PAYOUT_NAMES = ["Promoters", "Sound / lights", "Security", "Door staff", "Other"];
const GREEN = "#8CFF3D";

// A $ (or %) amount box.
function Amount({ value, onChange, label, pct = false, wide = false, disabled = false }) {
  return (
    <span className={`flex items-center h-11 ${wide ? "w-[132px]" : "w-full"} px-3 rounded-[10px] bg-[#151515] border border-[#2a2a2a] focus-within:border-white/30 ${disabled ? "opacity-60" : ""}`}>
      {!pct && <span className="text-white/40 text-[15px]">$</span>}
      <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} inputMode="decimal" placeholder="0" aria-label={label} disabled={disabled}
        className="w-full min-w-0 bg-transparent text-right text-white text-[16px] outline-none placeholder:text-white/25" style={{ fontFamily: SCENE_MONO }} />
      {pct && <span className="text-white/40 text-[15px] pl-1">%</span>}
    </span>
  );
}

// A whole-number box (a head count, not money).
function Count({ value, onChange, label }) {
  return (
    <span className="flex items-center h-11 w-[132px] px-3 rounded-[10px] bg-[#151515] border border-[#2a2a2a] focus-within:border-white/30">
      <input value={value ?? ""} onChange={(e) => onChange(cleanCount(e.target.value))} inputMode="numeric" placeholder="0" aria-label={label}
        className="w-full min-w-0 bg-transparent text-right text-white text-[16px] outline-none placeholder:text-white/25" style={{ fontFamily: SCENE_MONO }} />
    </span>
  );
}

const Head = ({ children, right = null }) => (
  <div className="flex items-end justify-between gap-3 pt-8 pb-2">
    <span className="text-[12px] tracking-[0.14em] text-white/50" style={{ fontFamily: SCENE_MONO }}>{children}</span>
    {right}
  </div>
);

const Row = ({ label, value, strong = false, color }) => (
  <div className={`flex items-center justify-between gap-3 min-h-[40px] ${strong ? "text-[16px] font-bold text-white" : "text-[14px] text-white/65"}`}>
    <span>{label}</span><span style={{ fontFamily: SCENE_MONO, color }}>{value}</span>
  </div>
);

export default function SettlementSheet({ gig, accent = "#F87171", onClose }) {
  const { preferences } = usePreferences();
  const myName = preferences?.display_name || "";
  const [state, setState] = useState(null); // { can_view, full, settlement }
  const [terms, setTerms] = useState(null);
  const [f, setF] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState("");
  const [snapping, setSnapping] = useState(false);
  const [snapped, setSnapped] = useState(false);
  const fileRef = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    let off = false;
    (async () => {
      const [s, b] = await Promise.all([
        supabase.rpc("get_event_settlement", { p_show: gig.id }),
        supabase.rpc("get_event_business", { p_show: gig.id }),
      ]);
      if (off) return;
      if (s.error) console.error(s.error);
      setState(s.data || { can_view: false });
      setF(s.data?.settlement?.figures || {});
      setTerms(b.data?.deal?.terms || {});
    })();
    return () => { off = true; };
  }, [gig.id]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; clearTimeout(timer.current); };
  }, [onClose]);

  const t = terms || {};
  // Before the server said who's looking, assume the full view (the owner);
  // an older server without "full" means the venue / owner rules of job 73.
  const full = state?.full !== false;
  const acts = namedActs(gig);
  // Per act when the venue side looks at a night with several acts, or the
  // night is already settled per act.
  const lineup = full && (isLineup(f) || acts.length >= 2);
  const actView = !full && isLineup(f);
  const fig = useMemo(() => (lineup ? { ...f, acts: syncActs(gig.bands, f.acts) } : f), [lineup, f, gig.bands]);
  const m = useMemo(() => nightMath(fig), [fig]);
  const calc = useMemo(() => owedFrom(t, f), [t, f]);
  const row = state?.settlement || null;
  const paid = row?.status === "paid";

  // Saves a moment after you stop typing.
  const waiting = useRef(null);
  useFlushOnLeave(() => { if (waiting.current) { clearTimeout(timer.current); const n = waiting.current; waiting.current = null; return saveFigures(n); } return undefined; });
  const save = (next) => {
    setF(next); setSaved(false); setErr("");
    clearTimeout(timer.current);
    waiting.current = next;
    timer.current = setTimeout(() => { waiting.current = null; saveFigures(next); }, 700);
  };
  const saveFigures = async (next) => {
    {
      setSaving(true);
      const owed = isLineup(next) ? nightMath(next).toPay : owedFrom(t, next).total;
      const { data, error } = await supabase.rpc("save_event_settlement", { p_show: gig.id, p_figures: next, p_owed: owed });
      setSaving(false);
      if (error) { console.error(error); setErr(/several acts/.test(error.message || "") ? "Only the venue settles a night with several acts." : "Couldn't save. Check your signal."); return; }
      setState((s) => ({ ...s, settlement: data }));
      setSaved(true);
    }
  };
  const change = (k, v) => save({ ...f, [k]: v });
  // Per act: always save the synced lines so the lineup's order sticks.
  const setFig = (patch) => save({ ...fig, ...patch });
  const setIn = (k, v) => setFig({ money_in: { ...(fig.money_in || {}), [k]: v } });
  const setAct = (i, patch) => setFig({ acts: fig.acts.map((a, k) => (k === i ? { ...a, ...patch } : a)) });
  const setPayout = (i, patch) => setFig({ payouts: (fig.payouts || []).map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const paidPatch = (on) => (on ? { paid: true, paid_at: new Date().toISOString(), paid_by: myName } : { paid: false, paid_at: null, paid_by: null });

  const markPaid = async () => {
    setErr("");
    const { data, error } = await supabase.rpc("set_settlement_paid", { p_show: gig.id, p_paid: !paid });
    if (error) { console.error(error); setErr("Couldn't update. Try again."); return; }
    setState((s) => ({ ...s, settlement: data }));
  };

  const snap = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setSnapping(true); setErr("");
    try {
      const snapshot = lineup ? { settlement: fig, to_pay: m.toPay, house: m.house } : { settlement: f, owed: calc.total, deal: t };
      await fileRecord(gig.id, { kind: "other", title: "Signed settlement", file, signed: true, snapshot });
      setSnapped(true);
    } catch (x) {
      console.error(x); setErr("Couldn't file the photo. Try again.");
    }
    setSnapping(false);
  };

  const title = eventTitle(gig);
  const exportCsv = () => {
    const rows = settlementCsvRows({ gig, figures: lineup ? fig : f, terms: t, title });
    downloadCsv(`settlement-${fileSlug(title) || "event"}-${gig.date || "night"}`, rows);
  };

  const date = gig.date ? new Date(gig.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "";
  const deal = dealSummary(t);
  const usesDoor = t.deal_type === "door" || t.deal_type === "vs";
  const ready = state && state.can_view;

  const exportBtn = ready && !actView && (
    <button type="button" onClick={exportCsv} className="h-10 px-3 rounded-[10px] border border-[#333] text-white/80 text-[13px] font-semibold flex items-center gap-1.5 hover:text-white">
      <Download className="w-4 h-4" />Export CSV
    </button>
  );

  const footer = (
    <div className="flex flex-col gap-2.5 pt-6">
      {!actView && (
        <button type="button" onClick={markPaid} className="h-[54px] rounded-xl text-[16px] font-bold flex items-center justify-center gap-2"
          style={paid ? { border: "1px solid rgba(140,255,61,0.4)", color: GREEN } : { background: accent, color: "#0d0d0d" }}>
          {paid ? <><Check className="w-5 h-5" /> {lineup ? "Night settled" : "Paid"} · tap to undo</> : lineup ? "Mark the night settled" : "Mark paid"}
        </button>
      )}
      {!actView && (
        <>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" capture="environment" className="hidden" onChange={snap} />
          <button type="button" onClick={() => fileRef.current?.click()} disabled={snapping} className="h-[52px] rounded-xl border border-[#444] text-white text-[15px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
            {snapped ? <><Check className="w-5 h-5 text-[#8CFF3D]" /> Filed in Paperwork</> : <><Camera className="w-5 h-5" /> {snapping ? "Filing…" : "Snap the signed sheet"}</>}
          </button>
        </>
      )}
      {paid && row?.paid_by_name && <span className="text-[13px] text-center" style={{ color: GREEN }}>Marked {lineup ? "settled" : "paid"} by {row.paid_by_name}</span>}
      {row?.updated_by_name && <span className="pt-1 text-[12px] text-white/40 text-center">Last changed by {row.updated_by_name}</span>}
    </div>
  );

  // ---- One act (as before) ----
  const single = (
    <div className="max-w-lg mx-auto px-6">
      <div className="pt-8 flex flex-col gap-1">
        <span className="text-[14px] text-white/55">{paid ? "Paid" : "Owed tonight"}</span>
        <span className="text-[56px] leading-none font-bold" style={{ fontFamily: SCENE_FONT, color: paid ? GREEN : accent }}>{usd(calc.total)}</span>
        <span className="text-[13px] text-white/50">
          {deal ? `Deal: ${deal}` : "No deal on this event yet. Add one on desktop under Paperwork, or put the agreed amount in Other."}
          {usesDoor && (num(f.gross_door) > 0) ? ` · net door ${usd(calc.net)}` : ""}
        </span>
      </div>
      <div className="pt-6">
        {FIELDS.filter((x) => !x.door || usesDoor).map((x) => (
          <label key={x.k} className="flex items-center gap-3 min-h-[60px] border-b border-[#1f1f1f]">
            <span className="flex-1 min-w-0 flex flex-col">
              <span className="text-[16px] text-white">{x.label}</span>
              <span className="text-[12px] text-white/40">{x.hint}</span>
            </span>
            <Amount value={f[x.k]} onChange={(v) => change(x.k, v)} label={x.label} wide />
          </label>
        ))}
        <label className="flex items-center gap-3 min-h-[60px] border-b border-[#1f1f1f]">
          <span className="flex-1 min-w-0 flex flex-col"><span className="text-[16px] text-white">People through the door</span><span className="text-[12px] text-white/40">Head count, so your coach can show how full the room got</span></span>
          <Count value={f.people} onChange={(v) => change("people", v)} label="People through the door" />
        </label>
        {has(t.guarantee) && <Row label="Guarantee from the deal" value={usd(num(t.guarantee))} />}
      </div>
      {err && <p className="m-0 pt-3 text-[13px] text-red-400">{err}</p>}
      {footer}
    </div>
  );

  // ---- Several acts: the venue side ----
  const actCard = (a, i) => {
    const showG = a.deal_type === "flat" || a.deal_type === "vs" || !a.deal_type;
    const showP = a.deal_type === "door" || a.deal_type === "vs";
    return (
      <div key={a.key} className="rounded-[14px] border bg-[#111] p-4 flex flex-col gap-3" style={{ borderColor: a.paid ? "rgba(140,255,61,0.35)" : "#262626" }}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex flex-col">
            <span className="text-[17px] font-bold text-white truncate">{a.name}</span>
            <span className="text-[12px] text-white/45">{[a.billing, a.gone ? "off the lineup" : "", !a.user_id ? "not linked to an account" : ""].filter(Boolean).join(" · ") || " "}</span>
          </div>
          <div className="shrink-0 flex flex-col items-end">
            <span className="text-[26px] leading-none font-bold" style={{ fontFamily: SCENE_FONT, color: a.paid ? GREEN : accent }}>{usd(a.owed)}</span>
            <span className="text-[11px] text-white/45">{a.paid ? "paid" : "owed tonight"}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${a.name} deal`}>
          {[...DEAL_TYPES, { key: "", label: "No deal" }].map((d) => {
            const on = (a.deal_type || "") === d.key;
            return (
              <button key={d.key || "none"} type="button" onClick={() => setAct(i, { deal_type: d.key })} aria-pressed={on}
                className="h-9 px-3 rounded-full border text-[13px] font-semibold"
                style={on ? { borderColor: accent, color: accent, background: accent + "1a" } : { borderColor: "#333", color: "rgba(255,255,255,0.6)" }}>
                {d.label}
              </button>
            );
          })}
          {t.deal_type && !a.deal_type && !has(a.guarantee) && (
            <button type="button" onClick={() => setAct(i, { deal_type: t.deal_type, guarantee: t.guarantee || "", door_percent: t.door_percent || "" })}
              className="h-9 px-3 rounded-full border border-dashed border-[#444] text-[13px] text-white/70">Use the event's deal</button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-2.5">
          {showG && <label className="flex flex-col gap-1"><span className="text-[12px] text-white/50">{a.deal_type === "vs" ? "Guarantee" : a.deal_type ? "Guarantee" : "Agreed amount"}</span><Amount value={a.guarantee} onChange={(v) => setAct(i, { guarantee: v })} label={`${a.name} guarantee`} /></label>}
          {showP && <label className="flex flex-col gap-1"><span className="text-[12px] text-white/50">Of the net door</span><Amount pct value={a.door_percent} onChange={(v) => setAct(i, { door_percent: v })} label={`${a.name} door percent`} /></label>}
          {ACT_FIELDS.map((x) => (
            <label key={x.k} className="flex flex-col gap-1"><span className="text-[12px] text-white/50">{x.label} <span className="text-white/30">· {x.hint}</span></span><Amount value={a[x.k]} onChange={(v) => setAct(i, { [x.k]: v })} label={`${a.name} ${x.label}`} /></label>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[12.5px] text-white/50">{[dealSummary(a), a.base ? `from the deal ${usd(a.base)}` : "", a.earned !== a.base ? `earned ${usd(a.earned)}` : ""].filter(Boolean).join(" · ") || "Pick the deal, or put the agreed amount in."}</span>
          <button type="button" onClick={() => setAct(i, paidPatch(!a.paid))} className="h-10 px-4 rounded-[10px] text-[14px] font-bold flex items-center gap-1.5"
            style={a.paid ? { border: "1px solid rgba(140,255,61,0.4)", color: GREEN } : { border: `1px solid ${accent}`, color: accent }}>
            {a.paid ? <><Check className="w-4 h-4" />Paid</> : "Mark paid"}
          </button>
        </div>
        {a.paid && a.paid_by && <span className="-mt-1 text-[12px] text-white/45">Paid by {a.paid_by}{a.paid_at ? ` · ${new Date(a.paid_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : ""}</span>}
      </div>
    );
  };

  const payouts = fig.payouts || [];
  const lineupView = (
    <div className="max-w-lg lg:max-w-6xl mx-auto px-6 lg:grid lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-10 lg:items-start">
      {/* The night: money in, costs, totals. */}
      <div className="lg:sticky lg:top-4">
        <div className="pt-8 flex flex-col gap-1">
          <span className="text-[14px] text-white/55">{m.allPaid ? "Everyone's paid" : "Still to pay out tonight"}</span>
          <span className="text-[56px] leading-none font-bold" style={{ fontFamily: SCENE_FONT, color: m.allPaid ? GREEN : accent }}>{usd(m.allPaid ? m.toPay : m.unpaid)}</span>
          <span className="text-[13px] text-white/50">{m.acts.length} act{m.acts.length === 1 ? "" : "s"}{payouts.length ? ` · ${payouts.length} other payout${payouts.length === 1 ? "" : "s"}` : ""} · left for the house {usd(m.house)}</span>
        </div>
        <Head>MONEY IN</Head>
        {MONEY_IN.map((x) => (
          <label key={x.k} className="flex items-center gap-3 min-h-[60px] border-b border-[#1f1f1f]">
            <span className="flex-1 min-w-0 flex flex-col"><span className="text-[16px] text-white">{x.label}</span><span className="text-[12px] text-white/40">{x.hint}</span></span>
            <Amount value={(fig.money_in || {})[x.k]} onChange={(v) => setIn(x.k, v)} label={x.label} wide />
          </label>
        ))}
        <label className="flex items-center gap-3 min-h-[60px] border-b border-[#1f1f1f]">
          <span className="flex-1 min-w-0 flex flex-col"><span className="text-[16px] text-white">People through the door</span><span className="text-[12px] text-white/40">Head count, so your coach can show how full the room got</span></span>
          <Count value={fig.people} onChange={(v) => setFig({ people: v })} label="People through the door" />
        </label>
        <label className="flex items-center gap-3 min-h-[60px] border-b border-[#1f1f1f]">
          <span className="flex-1 min-w-0 flex flex-col"><span className="text-[16px] text-white">Show costs</span><span className="text-[12px] text-white/40">Taken off before any door split</span></span>
          <Amount value={fig.door_costs} onChange={(v) => setFig({ door_costs: v })} label="Show costs" wide />
        </label>
        <div className="pt-3">
          <Row label="Gross" value={usd(m.gross)} />
          <Row label="Net door (for door splits)" value={usd(m.net)} />
          <Row label="Acts earned" value={`− ${usd(m.actsEarned)}`} />
          <Row label="Other payouts" value={`− ${usd(m.payoutsTotal)}`} />
          {m.merchIn > 0 && <Row label="Venue merch cut" value={`+ ${usd(m.merchIn)}`} />}
          <Row label="Left for the house" value={usd(m.house)} strong color={m.house < 0 ? "#F87171" : undefined} />
          {m.deposits > 0 && <p className="m-0 pt-1 text-[12px] text-white/40">{usd(m.deposits)} in deposits was paid before the night, so tonight's payouts are lower than what the acts earned.</p>}
        </div>
        <div className="hidden lg:block">{err && <p className="m-0 pt-3 text-[13px] text-red-400">{err}</p>}{footer}</div>
      </div>

      {/* The acts and other payouts. */}
      <div>
        <Head right={exportBtn}>ACTS</Head>
        {deal && <p className="m-0 pb-3 text-[13px] text-white/50">The event's deal: {deal}. Use it on an act, or give each act its own.</p>}
        <div className="grid gap-3 xl:grid-cols-2">{m.acts.map(actCard)}</div>
        {m.acts.length === 0 && <p className="m-0 text-[14px] text-white/45">No acts on the lineup yet.</p>}

        <Head>OTHER PAYOUTS</Head>
        <div className="flex flex-col gap-2">
          {payouts.map((p, i) => (
            <div key={p.id || i} className="flex items-center gap-2">
              <input value={p.name || ""} onChange={(e) => setPayout(i, { name: e.target.value })} placeholder="Who" aria-label="Payout to"
                className="flex-1 min-w-0 h-11 px-3 rounded-[10px] bg-[#151515] border border-[#2a2a2a] text-white text-[16px] outline-none focus:border-white/30 placeholder:text-white/25" />
              <span className="w-[120px] shrink-0"><Amount value={p.amount} onChange={(v) => setPayout(i, { amount: v })} label={`${p.name || "Payout"} amount`} /></span>
              <button type="button" onClick={() => setPayout(i, paidPatch(!p.paid))} aria-pressed={!!p.paid} className="shrink-0 h-11 px-3 rounded-[10px] text-[13px] font-bold"
                style={p.paid ? { border: "1px solid rgba(140,255,61,0.4)", color: GREEN } : { border: "1px solid #444", color: "rgba(255,255,255,0.75)" }}>{p.paid ? "Paid" : "Mark paid"}</button>
              <button type="button" onClick={() => setFig({ payouts: payouts.filter((_, k) => k !== i) })} aria-label={`Remove ${p.name || "payout"}`} className="shrink-0 w-10 h-11 flex items-center justify-center text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
          ))}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {PAYOUT_NAMES.map((nm) => (
              <button key={nm} type="button" onClick={() => setFig({ payouts: [...payouts, { id: Math.random().toString(36).slice(2, 9), name: nm === "Other" ? "" : nm, amount: "" }] })}
                className="h-9 px-3 rounded-full border border-dashed border-[#444] text-[13px] text-white/70 flex items-center gap-1"><Plus className="w-3.5 h-3.5" />{nm}</button>
            ))}
          </div>
        </div>
        <div className="lg:hidden">{err && <p className="m-0 pt-3 text-[13px] text-red-400">{err}</p>}{footer}</div>
      </div>
    </div>
  );

  // ---- Several acts: an act looking ----
  const mine = m.acts;
  const actOnly = (
    <div className="max-w-lg mx-auto px-6">
      {mine.length === 0 ? (
        <p className="m-0 pt-8 text-[15px] text-white/60">The venue settles this night act by act. Your line shows here once the venue's lineup has your act linked to your account (send your details through the event link while signed in).</p>
      ) : mine.map((a) => (
        <div key={a.key} className="pt-8">
          <span className="text-[14px] text-white/55">{a.name} · {a.paid ? "paid" : "owed tonight"}</span>
          <div className="text-[56px] leading-none font-bold" style={{ fontFamily: SCENE_FONT, color: a.paid ? GREEN : accent }}>{usd(a.owed)}</div>
          <p className="m-0 pt-1 text-[13px] text-white/50">{dealSummary(a) || "No deal set yet"}</p>
          <div className="pt-4">
            {(a.deal_type === "door" || a.deal_type === "vs") && <><Row label="Gross" value={usd(m.gross)} /><Row label="Show costs" value={`− ${usd(m.costs)}`} /><Row label="Net door" value={usd(m.net)} /></>}
            <Row label="From the deal" value={usd(a.base)} />
            {num(a.buyout) !== 0 && <Row label="Buyout" value={usd(num(a.buyout))} />}
            {num(a.other) !== 0 && <Row label="Other" value={usd(num(a.other))} />}
            {num(a.deposit_paid) !== 0 && <Row label="Deposit already paid" value={`− ${usd(num(a.deposit_paid))}`} />}
            {num(a.merch_cut) !== 0 && <Row label="Venue merch cut" value={`− ${usd(num(a.merch_cut))}`} />}
            <Row label="Owed tonight" value={usd(a.owed)} strong />
            {a.paid && <p className="m-0 pt-1 text-[13px]" style={{ color: GREEN }}>Paid{a.paid_by ? ` by ${a.paid_by}` : ""}{a.paid_at ? ` · ${new Date(a.paid_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}</p>}
          </div>
        </div>
      ))}
      <p className="m-0 pt-6 text-[12.5px] text-white/40">Only the venue can change the settlement for a night with several acts. Each act sees only its own line.</p>
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-[65] bg-[#0d0d0d] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="Settlement" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="pb-16">
        <div className={`${lineup ? "max-w-lg lg:max-w-6xl" : "max-w-lg"} mx-auto`}>
          <div className="flex items-center px-3 pt-[max(14px,env(safe-area-inset-top))] gap-2">
            <button type="button" onClick={onClose} aria-label="Back" className="w-11 h-11 flex items-center justify-center text-white"><ArrowLeft className="w-[22px] h-[22px]" /></button>
            <span className="flex-1" />
            <span className="text-[12px] text-white/45">{saving ? "Saving…" : saved ? "Saved" : ""}</span>
            {!lineup && exportBtn}
          </div>
          <div className="px-6 pt-2 flex flex-col gap-1">
            <h1 className="m-0 text-[40px] leading-none tracking-[0.04em] font-bold text-white" style={{ fontFamily: SCENE_FONT }}>SETTLEMENT</h1>
            <p className="m-0 text-[15px] text-white/60">{[date, title].filter(Boolean).join(" · ")}</p>
          </div>
        </div>

        {state === null ? (
          <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: accent + "40", borderTopColor: accent }} /></div>
        ) : !state.can_view ? (
          <p className="m-0 px-6 pt-8 text-[15px] text-white/55 max-w-lg mx-auto">Only the venue and the manager / artist can see the money for this event.</p>
        ) : actView ? actOnly : lineup ? lineupView : single}
      </div>
    </div>,
    document.body
  );
}
