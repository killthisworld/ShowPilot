import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight, Receipt, BarChart3, Trophy, Shirt, Wallet } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { usePreferences } from "@/hooks/usePreferences";
import { accountTypeOf } from "@/lib/accountTypeStyle";
import { SCENE_FONT } from "@/lib/sceneStyle";
import { localISO } from "@/lib/needsMe";
import { usd } from "@/lib/settlement";
import { nightNumbers, artistNumbers } from "@/lib/keepsakeMath";
import SettlementSheet from "@/components/showpilot/SettlementSheet";
import MerchSheet from "@/components/showpilot/MerchSheet";
import KeepsakeSheet from "@/components/showpilot/KeepsakeSheet";

// "After the show" (job 496, Jay 2026-12-04, canvas board 24): one box for what
// happens once the doors close. Venue: Settlement (head count, tickets, door
// cash, costs), How it went, Achievements. Artist and manager: their pay,
// merch, How it went, Achievements. It shows what each profile is already
// allowed to see; before the venue shares the settlement the box still opens
// and says so.
const BLUE = "#60A5FA", RED = "#F87171";

export default function AfterTheShowSheet({ gig, onClose }) {
  const { user } = useAuth();
  const { preferences } = usePreferences();
  const navigate = useNavigate();
  const type = accountTypeOf(preferences);
  const venue = type === "venue";
  const color = venue ? BLUE : RED;
  const [open, setOpen] = useState(null); // "settlement" | "merch" | "keepsake"
  const [state, setState] = useState(null); // settlement state (null while loading)
  const [merchUnits, setMerchUnits] = useState(null);
  const past = !!gig?.date && gig.date < localISO();

  useEffect(() => {
    if (!gig?.id) return undefined;
    let off = false;
    (async () => {
      const s = await supabase.rpc("get_event_settlement", { p_show: gig.id });
      if (!off) setState(s.data || { can_view: false });
      if (!venue && user) {
        const m = await supabase.from("merch_counts").select("count_in, count_out").eq("show_id", gig.id);
        if (!off && !m.error) {
          const sold = (m.data || []).reduce((t, c) => t + Math.max(0, (parseInt(c.count_in, 10) || 0) - (parseInt(c.count_out, 10) || 0)), 0);
          setMerchUnits(sold);
        }
      }
    })();
    return () => { off = true; };
  }, [gig?.id, venue, user]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !open) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  const shared = !!state?.can_view;
  const fig = state?.settlement?.figures;
  let settleChip = "";
  if (shared) {
    if (venue) {
      const n = nightNumbers(fig, null);
      settleChip = [n.people != null ? `${n.people} people` : "", n.gross != null ? usd(n.gross) : ""].filter(Boolean).join(" · ");
    } else {
      const n = artistNumbers(fig, state?.settlement?.owed, null);
      settleChip = n.pay != null ? usd(n.pay) : "";
    }
  }

  const Row = ({ Icon, title, sub, chip, onClick, disabled }) => (
    <button type="button" disabled={disabled} onClick={onClick} className="w-full flex items-center gap-3 px-4 py-3.5 text-left border-t border-[#26262a] disabled:opacity-55 enabled:hover:bg-white/[0.03]">
      <span className="w-[38px] h-[38px] rounded-[11px] flex items-center justify-center shrink-0" style={{ background: color + "22", border: `1px solid ${color}66`, color }}><Icon className="w-[18px] h-[18px]" /></span>
      <span className="flex flex-col flex-1 min-w-0"><span className="text-[16px] font-bold text-white">{title}</span><span className="text-[12.5px] text-white/55 leading-snug">{sub}</span></span>
      {chip ? <span className="text-[12px] font-extrabold rounded-full px-2.5 py-1 whitespace-nowrap" style={{ color, background: color + "1a" }}>{chip}</span> : null}
      {!disabled && <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />}
    </button>
  );

  return createPortal(
    <div className="fixed inset-0 z-[62] bg-[#0d0d0d] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="After the show" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="max-w-lg mx-auto pb-16">
        <div className="flex items-center px-3 pt-[max(14px,env(safe-area-inset-top))]">
          <button type="button" onClick={onClose} aria-label="Back" className="w-11 h-11 flex items-center justify-center text-white"><ArrowLeft className="w-[22px] h-[22px]" /></button>
        </div>
        <div className="px-6 pt-1 pb-4">
          <h1 className="m-0 text-[36px] leading-none tracking-[0.04em] font-bold text-white" style={{ fontFamily: SCENE_FONT }}>AFTER THE SHOW</h1>
          <p className="m-0 mt-1 text-[15px] text-white/60">{gig?.event_name || gig?.band_name || "This event"}</p>
        </div>
        <div className="mx-4 rounded-[18px] overflow-hidden" style={{ border: `1.5px solid ${color}`, background: "#0f0f11" }}>
          <div className="flex items-center gap-2 px-4 py-3" style={{ background: color + "14" }}>
            <span className="w-[9px] h-[9px] rounded-full" style={{ background: color }} />
            <span className="text-[12px] font-extrabold tracking-[0.12em]" style={{ color }}>{venue ? "SETTLEMENT AND RESULTS" : "YOUR PAY AND RESULTS"}</span>
          </div>
          {state === null ? (
            <div className="flex justify-center py-8"><div className="w-6 h-6 border-2 rounded-full animate-spin" style={{ borderColor: color + "40", borderTopColor: color }} /></div>
          ) : (
            <>
              {venue ? (
                <Row Icon={Receipt} title="Settlement" sub="Head count, online tickets, door cash, costs, who is paid" chip={settleChip} onClick={() => setOpen("settlement")} />
              ) : (
                <Row Icon={Wallet} title="My pay" disabled={!shared} chip={settleChip}
                  sub={shared ? "Your line on the night's settlement" : "The venue hasn't shared the settlement yet. It shows here once they do."}
                  onClick={() => setOpen("settlement")} />
              )}
              {!venue && <Row Icon={Shirt} title="Merch" sub="Counts out and in, what sold, best seller" chip={merchUnits ? `${merchUnits} sold` : ""} onClick={() => setOpen("merch")} />}
              <Row Icon={BarChart3} title="How it went" disabled={!past} sub={past ? "Recap, the night, wins and slips, goals, ideas" : "Opens once the night is over"} onClick={() => setOpen("keepsake")} />
              <Row Icon={Trophy} title="Achievements" sub="Goals you set and nights you kept" onClick={() => navigate(venue ? "/records?tab=ach" : "/achievements")} />
            </>
          )}
        </div>
      </div>
      {open === "settlement" && <SettlementSheet gig={gig} accent={color} onClose={() => setOpen(null)} />}
      {open === "merch" && <MerchSheet gig={gig} accent={color} onClose={() => setOpen(null)} />}
      {open === "keepsake" && <KeepsakeSheet gig={gig} onClose={() => setOpen(null)} onOpenSettlement={() => setOpen("settlement")} />}
    </div>,
    document.body
  );
}
