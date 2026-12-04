import React from "react";
import StatusStrip from "@/components/showpilot/StatusStrip";
import MonthDropdown from "@/components/showpilot/MonthDropdown";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { eventTypeColor } from "@/lib/eventTypes";
import { CalendarConnect } from "@/components/showpilot/CalendarSyncCard";

// Console-style header shared by the tech and non-tech calendars: month
// title (tap it for a month dropdown; no arrow keys), a readout
// strip for the month, and a legend of the event types that actually appear
// in it (same colors as the home bars).
export default function CalendarHeader({ monthLabel, onPrev, onNext, cells, types = [], monthKey, monthOptions, onPickMonth }) {
  return (
    <div className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-b border-[#1a1a1a]">
      <div className="relative flex items-center justify-center px-4 py-3 max-w-lg mx-auto">
        <div className="lg:hidden absolute right-4 top-1/2 -translate-y-1/2"><CalendarConnect placement="header" /></div>
        {monthOptions && onPickMonth ? (
          <MonthDropdown
            label={monthLabel}
            value={monthKey}
            options={monthOptions}
            onSelect={onPickMonth}
            align="center"
            className="px-2 py-1 text-white text-2xl font-semibold tracking-[0.08em] uppercase min-w-0"
            style={{ fontFamily: SCENE_FONT }}
          />
        ) : (
          <h2 className="text-white text-2xl font-semibold tracking-[0.08em] uppercase" style={{ fontFamily: SCENE_FONT }}>{monthLabel}</h2>
        )}
      </div>
      <div className="px-4 pb-2 max-w-lg mx-auto"><StatusStrip cells={cells} /></div>
      {types.length > 0 && (
        <div className="flex items-center gap-1.5 px-4 pb-2.5 max-w-lg mx-auto flex-wrap">
          {types.map((t) => {
            const c = eventTypeColor(t);
            return (
              <span key={t} className="text-[8.5px] tracking-[0.08em] px-[6px] py-[2px] rounded-[3px]" style={{ fontFamily: SCENE_MONO, color: c, background: c + "1f" }}>
                {t.toUpperCase()}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
