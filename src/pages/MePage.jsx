import React from "react";
import AlertsCard from "@/components/showpilot/AlertsCard";
import { useSearchParams } from "react-router-dom";
import BandSettingsDrawer from "@/components/showpilot/BandSettingsDrawer";
import BandBottomTabs from "@/components/showpilot/BandBottomTabs";
import Cockpit from "@/pages/Experience";
import { usePreferences } from "@/hooks/usePreferences";
import { getAccountTypeStyle, accountTypeOf } from "@/lib/accountTypeStyle";
import { SCENE_FONT } from "@/lib/sceneStyle";
import PartyPanel from "@/components/showpilot/PartyPanel";
import HomeScreenCard from "@/components/showpilot/HomeScreenCard";
import VenuesCard, { ActsRosterCard } from "@/components/showpilot/VenuesCard";

// The company phone's "Me" tab: a full page (it used to slide over from the
// left) with two sections:
//   Profile - your profile and settings, the same panel as the desktop
//             rail's settings drawer, so both stay in step.
//   Cockpit - the Cockpit's phone screens: digital card, Fellow Pilots
//             wallets and Logbook (desktop keeps its own Cockpit tab).
// /me?section=cockpit opens straight on the Cockpit (add &tab=logbook or
// &tab=fellow for those).
//   Party   - artist / manager accounts (job 73, On the road): the people
//             you tour with, who get the day sheet. /me?section=party.
const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "cockpit", label: "Cockpit" },
  { id: "party", label: "Party", tours: true },
];
const TOURING = new Set(["band", "manager"]);

export default function MePage() {
  const { preferences, reload } = usePreferences();
  const [params, setParams] = useSearchParams();
  const touring = TOURING.has(accountTypeOf(preferences));
  const sections = SECTIONS.filter((s) => !s.tours || touring);
  const asked = params.get("section");
  const section = sections.some((s) => s.id === asked) ? asked : "profile";
  const style = getAccountTypeStyle(accountTypeOf(preferences));
  const accent = style.color;

  const pick = (id) => {
    if (id === section) return;
    setParams(id === "profile" ? {} : { section: id }, { replace: true });
    window.scrollTo(0, 0);
  };

  return (
    // A computer (job 428): wider, the profile's cards beside its settings.
    <div className="min-h-screen bg-[#0d0d0d] pb-32 lg:pb-10">
      <div className="max-w-lg mx-auto lg:max-w-5xl lg:px-6">
        <div className="px-5 pt-[22px]">
          <h1 className="m-0 text-[34px] font-bold tracking-[0.04em] leading-none text-white" style={{ fontFamily: SCENE_FONT }}>ME</h1>
          <div className="flex items-center gap-1.5 mt-1 text-[13px] text-white/60" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
            <span className="w-2 h-2 rounded-full" style={{ background: accent }} />
            <span>{style.label}</span>
          </div>
        </div>

        <div role="tablist" aria-label="Me sections" className={`mx-5 mt-4 lg:max-w-md grid ${sections.length === 3 ? "grid-cols-3" : "grid-cols-2"} gap-1 p-1 rounded-xl bg-[#161616] border border-[#262626]`} style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
          {sections.map((s) => {
            const on = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => pick(s.id)}
                className="h-11 rounded-[9px] text-[15px] transition-colors"
                style={on ? { background: accent, color: "#0d0d0d", fontWeight: 700 } : { color: "rgba(255,255,255,0.65)", fontWeight: 600 }}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {section === "party" ? (
        <div className="max-w-lg mx-auto lg:max-w-5xl lg:px-6">
          <PartyPanel accent={accent} />
        </div>
      ) : section === "cockpit" ? (
        <div className="mt-1">
          <Cockpit embedded />
        </div>
      ) : (
        <div className="max-w-lg mx-auto lg:max-w-5xl lg:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-6 lg:items-start">
          {/* The venues a venue runs (type, capacity, add one), or a manager's
              acts and the way to the Roster (jobs 508-510). */}
          <div>{accountTypeOf(preferences) === "venue" ? <VenuesCard accent={accent} /> : TOURING.has(accountTypeOf(preferences)) ? <ActsRosterCard accent={accent} /> : null}<HomeScreenCard accent={accent} /><AlertsCard accent={accent} /></div>
          <div>{preferences && <BandSettingsDrawer page preferences={preferences} onPreferencesUpdate={reload} />}</div>
        </div>
      )}
      <BandBottomTabs />
    </div>
  );
}
