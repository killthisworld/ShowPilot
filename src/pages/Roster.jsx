import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { usePreferences } from "@/hooks/usePreferences";
import { accountTypeOf, getAccountTypeStyle } from "@/lib/accountTypeStyle";
import { SCENE_FONT } from "@/lib/sceneStyle";
import RosterWeb from "@/components/showpilot/RosterWeb";
import BandBottomTabs from "@/components/showpilot/BandBottomTabs";

// Roster (jobs 510, 514): the venues a venue owner runs, or the acts a
// manager runs, full page: the web on the left, the picked one's panel on
// the right (stacked on a phone). The same web sits on Me > Profile.
export default function Roster() {
  const navigate = useNavigate();
  const { preferences } = usePreferences();
  const isVenue = accountTypeOf(preferences) === "venue";
  const color = getAccountTypeStyle(isVenue ? "venue" : "band").color;
  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white pb-32 lg:pb-10" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="max-w-lg mx-auto lg:max-w-6xl px-5 lg:px-8">
        <div className="flex items-center gap-2 pt-[max(14px,env(safe-area-inset-top))]">
          <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="w-11 h-11 -ml-2 flex items-center justify-center"><ArrowLeft className="w-[22px] h-[22px]" /></button>
        </div>
        <h1 className="m-0 mb-5 text-[40px] leading-none tracking-[0.04em] font-bold" style={{ fontFamily: SCENE_FONT }}>{isVenue ? "YOUR VENUES" : "YOUR ACTS"}</h1>
        {preferences && <RosterWeb kind={isVenue ? "venue" : "act"} color={color} full />}
        {preferences && !isVenue && (
          <p className="mt-6 text-[14px] text-white/50">Add or change acts in My Templates.</p>
        )}
      </div>
      <BandBottomTabs />
    </div>
  );
}
