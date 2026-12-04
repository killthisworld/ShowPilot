import React, { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, CalendarDays, PlaneTakeoff, Zap, MessageCircle, Plus, User, Handshake, Disc3 } from "lucide-react";
import { djNow } from "@/lib/djMode";
import { DJ_COLOR } from "@/lib/djTools";
import { useNewRequestCount, useRequestChatUnread } from "@/lib/djKit";
import useBookings from "@/lib/useBookings";
import BandSettingsDrawer from "@/components/showpilot/BandSettingsDrawer";
import QuickAddSheet from "@/components/showpilot/QuickAddSheet";
import { usePreferences } from "@/hooks/usePreferences";
import useIsDesktop from "@/hooks/useIsDesktop";
import useNeedsMe from "@/hooks/useNeedsMe";
import { getAccountTypeStyle } from "@/lib/accountTypeStyle";
import { SCENE_FONT } from "@/lib/sceneStyle";
import { openQuickAdd, visibleChats } from "@/lib/needsMe";
import { CalendarConnect } from "@/components/showpilot/CalendarSyncCard";

// Desktop rail destinations. Chats (job 129) sits between Calendar and
// Cockpit and opens Home's ?view=chats, the desktop Chats page.
const TABS = [
  { path: "/", label: "Home", icon: Home },
  { path: "/band/calendar", label: "Calendar", icon: CalendarDays },
  { path: "/?view=chats", label: "Chats", icon: MessageCircle, chats: true },
  // Booking packages (job 246): Incoming / Dates offered / Booked.
  { path: "/bookings", label: "Bookings", icon: Handshake, bookings: true },
  { path: "/experience", label: "Cockpit", icon: PlaneTakeoff },
];

// DJ view (job 353): Sets (the DJ home, and DJ Tools under it), Chats,
// Bookings. No Calendar or Cockpit.
const DJ_TABS = [
  { path: "/", label: "Sets", icon: Disc3, sets: true },
  { path: "/?view=chats", label: "Chats", icon: MessageCircle, chats: true },
  // DJs get their own Bookings: the gigs they're booked for (job 362).
  { path: "/dj/gigs", label: "Bookings", icon: Handshake, bookings: true },
  // The DJ's press kit (job 457); settings sit under its gear.
  { path: "/dj/profile", label: "Profile", icon: User, profile: true },
];

// Phones: the company phone layout's bottom bar - Needs me / Calendar / + /
// Chats / Me (the app opens on Calendar; Needs me is /?view=needs), with "+" (quick-add a task) in the middle on every screen.
// Calendar opens the banner calendar; an event's web opens from there. Me is
// your profile and settings, as its own full page (/me, job 73).
// Desktop (1024px+): a slim left rail with Home / Calendar / Cockpit plus
// settings, and <body> is tagged so the page shifts over to make room (see
// index.css).
export default function BandBottomTabs() {
  const { pathname, search } = useLocation();
  const { preferences, reload } = usePreferences();
  const isDesktop = useIsDesktop();
  const onChats = pathname === "/" && new URLSearchParams(search).get("view") === "chats";
  // While the account loads, the last answer on this device (job 372), so
  // a DJ never sees the Artist tabs flash between pages.
  const dj = djNow(preferences);
  const isActive = (tab) => (tab.chats ? onChats : tab.profile ? pathname.startsWith("/dj/profile") || pathname.startsWith("/me") : tab.sets ? (pathname === "/" && !onChats) || (pathname.startsWith("/dj") && !pathname.startsWith("/dj/gigs") && !pathname.startsWith("/dj/event") && !pathname.startsWith("/dj/profile")) : tab.path === "/dj/gigs" ? pathname.startsWith("/dj/gigs") || pathname.startsWith("/dj/event") : tab.path === "/" ? pathname === "/" && !onChats : pathname.startsWith(tab.path));

  useEffect(() => {
    document.body.classList.add("has-rail");
    return () => document.body.classList.remove("has-rail");
  }, []);

  return (
    <>
      {!isDesktop && (dj ? <DjPhoneBar preferences={preferences} pathname={pathname} search={search} /> : <CompanyPhoneBar preferences={preferences} pathname={pathname} search={search} />)}

      <nav className="hidden lg:flex fixed left-0 top-0 bottom-0 w-[84px] z-50 flex-col items-center py-[18px] gap-1.5 bg-[#0d0d0d] border-r border-[#1a1a1a]" style={{ fontFamily: SCENE_FONT }}>
        {/* Settings, shown as the person's own profile photo. */}
        <div className="mb-3.5 flex flex-col items-center gap-1">
          <BandSettingsDrawer preferences={preferences} onPreferencesUpdate={reload} avatar />
        </div>
        {(dj ? DJ_TABS : TABS).map((tab) => {
          const active = isActive(tab);
          return (
            <Link
              key={tab.path}
              to={tab.path}
              className={`w-16 pt-2.5 pb-2 rounded-[10px] flex flex-col items-center gap-1 transition-colors ${
                active ? (dj ? "bg-[#FDE047]/10" : "text-[#8CFF3D] bg-[#8CFF3D]/10") : "text-white/50 hover:text-white/80 hover:bg-white/5"
              }`}
              style={active && dj ? { color: DJ_COLOR } : undefined}
            >
              <span className="relative">
                <tab.icon className="w-5 h-5" />
                {tab.chats && <RailUnread dj={dj} />}
                {tab.bookings && <RailBookings dj={dj} />}
              </span>
              <span className="text-xs font-semibold tracking-[0.04em]">{tab.label}</span>
            </Link>
          );
        })}
        {/* The Show Pilot logo (same art as the app icon) opens About. */}
        {pathname.startsWith("/band/calendar") && <div className="mt-auto mb-2"><CalendarConnect placement="rail" accent={dj ? DJ_COLOR : "#8CFF3D"} /></div>}
        <Link to="/about" aria-label="About Show Pilot" className={`${pathname.startsWith("/band/calendar") ? "" : "mt-auto "}w-11 h-11 rounded-[11px] overflow-hidden shrink-0 ring-1 ring-[#8CFF3D]/40 hover:ring-[#8CFF3D] transition-shadow`}>
          <img src="/icon-192.png?v=4" alt="Show Pilot" width={44} height={44} className="w-full h-full object-cover" />
        </Link>
      </nav>
    </>
  );
}

// Unread count on the rail's Chats tab (desktop only, so the phone bar's own
// count isn't fetched twice).
function RailUnread({ dj = false }) {
  const { data } = useNeedsMe();
  const requestChats = useRequestChatUnread(dj);
  const n = visibleChats(data?.chats).reduce((sum, c) => sum + Number(c.unread || 0), 0) + (dj ? requestChats : 0);
  if (!n) return null;
  return (
    <span className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-[5px] rounded-full bg-[#8CFF3D] text-[#0d0d0d] text-[10px] font-bold flex items-center justify-center">
      {n > 99 ? "99+" : n}
    </span>
  );
}

// Bookings waiting on you, on the rail's Bookings tab.
function RailBookings({ dj }) {
  const { data } = useBookings();
  const requests = useNewRequestCount(!!dj);
  const n = (data?.needs || []).length + (dj ? requests : 0);
  if (!n) return null;
  return (
    <span className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-[5px] rounded-full bg-[#F87171] text-[#0d0d0d] text-[10px] font-bold flex items-center justify-center">
      {n > 99 ? "99+" : n}
    </span>
  );
}

function CompanyPhoneBar({ preferences, pathname, search }) {
  const accent = getAccountTypeStyle(preferences?.account_type).color;
  const { data } = useNeedsMe();
  const unread = visibleChats(data?.chats).reduce((n, c) => n + Number(c.unread || 0), 0);
  const v = pathname === "/" ? new URLSearchParams(search).get("view") || "needs" : null;
  const view = v === "events" ? "events" : v;
  const activeKey =
    view ||
    (pathname.startsWith("/band/calendar") ? "events" : pathname.startsWith("/gig/rooms") || pathname.startsWith("/gig/messages") ? "chats" : pathname.startsWith("/me") || pathname.startsWith("/experience") ? "me" : null);

  // Open tasks that are yours, across your events, on Needs me (job 210).
  const myTaskTotal = (data?.tasks || []).length;
  // Plus booking packages waiting on you (job 246), which sit on Needs me too.
  const { data: bookings } = useBookings();
  const needsTotal = myTaskTotal + (bookings?.needs || []).length;
  const tab = (key, to, label, Icon, badge, badgeColor = "#8CFF3D") => {
    const active = activeKey === key;
    return (
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className="relative w-16 h-[52px] flex flex-col items-center justify-center gap-[3px] text-[11px] font-semibold transition-colors"
        style={{ color: active ? accent : "rgba(255,255,255,0.55)" }}
      >
        <Icon className="w-[22px] h-[22px]" strokeWidth={2} />
        <span>{label}</span>
        {badge > 0 && (
          <span className="absolute top-0.5 right-3 min-w-[18px] h-[18px] px-[5px] rounded-full text-[#0d0d0d] text-[11px] font-bold flex items-center justify-center" style={{ background: badgeColor }}>
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed bottom-0 left-0 right-0 z-50 bg-[#0d0d0d]/95 backdrop-blur-lg border-t border-[#1e1e1e]"
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))", fontFamily: "Inter, system-ui, sans-serif" }}
      >
        <div className="flex items-center justify-around max-w-lg mx-auto h-[68px] px-2">
          {tab("needs", "/?view=needs", "Needs me", Zap, needsTotal, "#FF6A00")}
          {tab("events", "/band/calendar", "Calendar", CalendarDays)}
          <button
            onClick={openQuickAdd}
            aria-label="Quick-add a task"
            className="w-[60px] h-[60px] -mt-[26px] rounded-full flex items-center justify-center shrink-0"
            style={{ background: accent, color: "#0d0d0d", boxShadow: `0 6px 20px ${accent}59` }}
          >
            <Plus className="w-7 h-7" strokeWidth={3} />
          </button>
          {tab("chats", "/?view=chats", "Chats", MessageCircle, unread)}
          {/* Me opens a full page (/me), not a slide-over. */}
          <Link
            to="/me"
            aria-label="Me: profile and settings"
            aria-current={activeKey === "me" ? "page" : undefined}
            className="relative w-16 h-[52px] flex flex-col items-center justify-center gap-[3px] text-[11px] font-semibold transition-colors"
            style={{ color: activeKey === "me" ? accent : "rgba(255,255,255,0.55)" }}
          >
            <span className="w-6 h-6 rounded-full overflow-hidden bg-[#262626] flex items-center justify-center" style={{ boxShadow: `0 0 0 2px ${accent}` }}>
              {preferences?.profile_photo_url
                ? <img src={preferences.profile_photo_url} alt="" className="w-full h-full object-cover" />
                : <User className="w-3.5 h-3.5 text-white/60" />}
            </span>
            <span>Me</span>
          </Link>
        </div>
      </nav>
      <QuickAddSheet preferences={preferences} accent={accent} />
    </>
  );
}

// The DJ view's phone bar (job 353): Sets / Bookings / Chats / Profile
// (job 457: was Me; settings are under the Profile page's gear). No
// quick-add: a DJ's work is the sets.
function DjPhoneBar({ preferences, pathname, search }) {
  const { data } = useNeedsMe();
  // Plus date-request chats with a new message from a promoter (job 466).
  const requestChats = useRequestChatUnread();
  const unread = visibleChats(data?.chats).reduce((n, c) => n + Number(c.unread || 0), 0) + requestChats;
  const { data: bookings } = useBookings();
  // Plus date requests from the press kit (job 459).
  const newRequests = useNewRequestCount();
  const needBookings = (bookings?.needs || []).length + newRequests;
  const view = pathname === "/" ? new URLSearchParams(search).get("view") : null;
  const activeKey = view === "chats" || pathname.startsWith("/gig/rooms") || pathname.startsWith("/gig/messages") ? "chats"
    : pathname.startsWith("/dj/gigs") || pathname.startsWith("/dj/event") || pathname.startsWith("/bookings") ? "bookings"
    : pathname.startsWith("/dj/profile") || pathname.startsWith("/me") ? "profile"
    : (pathname === "/" && !view) || pathname.startsWith("/dj") ? "sets" : null;
  const tab = (key, to, label, Icon, badge = 0, badgeColor = "#8CFF3D") => {
    const active = activeKey === key;
    return (
      <Link
        key={key}
        to={to}
        aria-current={active ? "page" : undefined}
        className="relative w-[72px] h-[52px] flex flex-col items-center justify-center gap-[3px] text-[11px] font-semibold transition-colors"
        style={{ color: active ? DJ_COLOR : "rgba(255,255,255,0.55)" }}
      >
        {Icon === "me" ? (
          <span className="w-6 h-6 rounded-full overflow-hidden bg-[#262626] flex items-center justify-center" style={{ boxShadow: `0 0 0 2px ${active ? DJ_COLOR : "#F87171"}` }}>
            {preferences?.profile_photo_url ? <img src={preferences.profile_photo_url} alt="" className="w-full h-full object-cover" /> : <User className="w-3.5 h-3.5 text-white/60" />}
          </span>
        ) : <Icon className="w-[22px] h-[22px]" strokeWidth={2} />}
        <span>{label}</span>
        {badge > 0 && (
          <span className="absolute top-0.5 right-3 min-w-[18px] h-[18px] px-[5px] rounded-full text-[#0d0d0d] text-[11px] font-bold flex items-center justify-center" style={{ background: badgeColor }}>
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </Link>
    );
  };
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-0 left-0 right-0 z-50 bg-[#0d0d0d]/95 backdrop-blur-lg border-t border-[#1e1e1e]"
      style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))", fontFamily: "Inter, system-ui, sans-serif" }}
    >
      <div className="flex items-center justify-around max-w-lg mx-auto h-[68px] px-2">
        {tab("sets", "/", "Sets", Disc3)}
        {tab("bookings", "/dj/gigs", "Bookings", Handshake, needBookings, "#F87171")}
        {tab("chats", "/?view=chats", "Chats", MessageCircle, unread)}
        {tab("profile", "/dj/profile", "Profile", "me")}
      </div>
    </nav>
  );
}
