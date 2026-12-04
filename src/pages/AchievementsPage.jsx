import React from "react";
import { ArrowLeft } from "lucide-react";
import BottomTabs from "@/components/showpilot/BottomTabs";
import Achievements from "@/components/showpilot/Achievements";
import useIsDesktop from "@/hooks/useIsDesktop";
import { useGoBack } from "@/lib/navHistory";
import { SCENE_FONT } from "@/lib/sceneStyle";

// Artist and manager home for goals and kept nights from "How it went" (job 496).
export default function AchievementsPage() {
  const goBack = useGoBack("/");
  const desktop = useIsDesktop();
  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white pb-20" style={{ fontFamily: SCENE_FONT }}>
      <div className="sticky top-0 z-30 bg-[#0d0d0d]/95 backdrop-blur border-b border-[#1a1a1a]">
        <div className={`mx-auto px-4 py-3 flex items-center gap-3 ${desktop ? "max-w-[1180px]" : "max-w-lg"}`}>
          <button type="button" onClick={() => goBack()} aria-label="Back" className="p-1 -ml-1 text-white/60 hover:text-white"><ArrowLeft className="w-5 h-5" /></button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-bold leading-none">Achievements</h1>
            <p className="mt-1 text-[14px] text-white/50 truncate">Goals you set and nights you kept.</p>
          </div>
        </div>
      </div>
      <div className={`mx-auto px-4 pt-4 ${desktop ? "max-w-[1180px]" : "max-w-lg"}`}><Achievements /></div>
      <BottomTabs railOnly />
    </div>
  );
}
