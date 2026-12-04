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
//   Roster   - the venues or acts you run, as a web (jobs 514, 518, 523). On
//              a phone a venue's Roster is only on its own page (Settings >
//              Roster); a manager / artist sees it here once they have two acts.
//   Settings - Account | Customize, plus Party for artist / manager accounts
//              (job 523, was a Profile | Party switch at the top): the people
//              you tour with, who get the day sheet. /me?section=party opens it.
// The Cockpit is its own tab and follows the venue / act you're viewing
// (job 518); /me?section=cockpit still lands there.
const TOURING = new Set(["band", "manager"]);

export default function MePage() {
  const { preferences, reload } = usePreferences();
  const [params, setParams] = useSearchParams();
  const type = accountTypeOf(preferences);
  const touring = TOURING.has(type);
  const asked = params.get("section");
  const style = getAccountTypeStyle(accountTypeOf(preferences));
  const accent = style.color;

  // Old links to Me > Cockpit go to the Cockpit tab (job 518).
  if (asked === "cockpit") {
    const tab = params.get("tab");
    return <Navigate to={`/experience${tab ? `?tab=${encodeURIComponent(tab)}` : ""}`} replace />;
  }

  // Settings' Party tab keeps ?section=party in the address, so it reopens there.
  const onTab = (id) => setParams(id === "party" ? { section: "party" } : {}, { replace: true });
  const partyTab = touring ? [{ id: "party", label: "Party", content: <PartyPanel accent={accent} /> }] : undefined;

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
        </div>
      </div>

      {/* A computer (job 518): Roster takes the wide left side, your own
          account and settings the right. */}
      <div className="max-w-lg mx-auto lg:max-w-6xl lg:px-8 lg:mt-2 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)] lg:gap-8 lg:items-start">
        <div>
          {type === "venue" ? <div className="hidden lg:block"><RosterWeb kind="venue" color={accent} /></div> : touring ? <RosterWeb kind="act" color={accent} /> : null}
          <HomeScreenCard accent={accent} /><AlertsCard accent={accent} />
        </div>
        <div>{preferences && <BandSettingsDrawer page preferences={preferences} onPreferencesUpdate={reload} extraTabs={partyTab} initialTab={asked === "party" ? "party" : "account"} onTab={onTab} />}</div>
      </div>
      <BandBottomTabs />
    </div>
  );
}
