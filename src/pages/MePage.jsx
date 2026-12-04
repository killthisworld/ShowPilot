import React from "react";
import AlertsCard from "@/components/showpilot/AlertsCard";
import { useSearchParams, Navigate } from "react-router-dom";
import BandSettingsDrawer from "@/components/showpilot/BandSettingsDrawer";
import BandBottomTabs from "@/components/showpilot/BandBottomTabs";
import { usePreferences } from "@/hooks/usePreferences";
import { getAccountTypeStyle, accountTypeOf } from "@/lib/accountTypeStyle";
import { SCENE_FONT } from "@/lib/sceneStyle";
import PartyPanel from "@/components/showpilot/PartyPanel";
import HomeScreenCard from "@/components/showpilot/HomeScreenCard";
import RosterWeb from "@/components/showpilot/RosterWeb";

// The company "Me" page (phone tab and computer rail): your Roster and your
// own account and settings.
//   Profile - Roster (the venues or acts you run, one card each with its own
//             picture and banner; jobs 514, 518) and your account settings.
//   Party   - artist / manager accounts (job 73, On the road): the people
//             you tour with, who get the day sheet. /me?section=party.
// The Cockpit is its own tab and follows the venue / act you're viewing
// (job 518); /me?section=cockpit still lands there.
const SECTIONS = [
  { id: "profile", label: "Profile" },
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

  // Old links to Me > Cockpit go to the Cockpit tab (job 518).
  if (asked === "cockpit") {
    const tab = params.get("tab");
    return <Navigate to={`/experience${tab ? `?tab=${encodeURIComponent(tab)}` : ""}`} replace />;
  }

  const pick = (id) => {
    if (id === section) return;
    setParams(id === "profile" ? {} : { section: id }, { replace: true });
    window.scrollTo(0, 0);
  };

  return (
    // A computer (job 428): wider, the profile's cards beside its settings.
    <div className="min-h-screen bg-[#0d0d0d] pb-32 lg:pb-10">
      <div className="max-w-lg mx-auto lg:max-w-6xl lg:px-8">
        <div className="px-5 lg:px-0 pt-[22px] lg:pt-8 lg:flex lg:items-end lg:gap-8">
          <div>
          <h1 className="m-0 text-[34px] font-bold tracking-[0.04em] leading-none text-white" style={{ fontFamily: SCENE_FONT }}>ME</h1>
          <div className="flex items-center gap-1.5 mt-1 text-[13px] text-white/60" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
            <span className="w-2 h-2 rounded-full" style={{ background: accent }} />
            <span>{style.label}</span>
          </div>
          </div>
        {sections.length > 1 && (
        <div role="tablist" aria-label="Me sections" className="mx-5 lg:mx-0 mt-4 lg:mt-0 lg:w-[320px] grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#161616] border border-[#262626]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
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
        )}
        </div>
      </div>

      {section === "party" ? (
        <div className="max-w-lg mx-auto lg:max-w-6xl lg:px-8">
          <PartyPanel accent={accent} />
        </div>
      ) : (
        // A computer (job 518): Roster takes the wide left side, your own
        // account and settings the right.
        <div className="max-w-lg mx-auto lg:max-w-6xl lg:px-8 lg:mt-2 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)] lg:gap-8 lg:items-start">
          <div>
            {accountTypeOf(preferences) === "venue" ? <RosterWeb kind="venue" color={accent} /> : TOURING.has(accountTypeOf(preferences)) ? <RosterWeb kind="act" color={accent} /> : null}
            <HomeScreenCard accent={accent} /><AlertsCard accent={accent} />
          </div>
          <div>{preferences && <BandSettingsDrawer page preferences={preferences} onPreferencesUpdate={reload} />}</div>
        </div>
      )}
      <BandBottomTabs />
    </div>
  );
}
