import React, { useState, useEffect, useMemo, useRef } from "react";
import ActSwitcher from "@/components/showpilot/ActSwitcher";
import { useActGigs } from "@/lib/acts";
import { eventTitle } from "@/lib/eventTitle";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/api/supabaseClient";
import { CalendarDays, Plus, Search, MapPin, Link2, SlidersHorizontal, X, ChevronDown, ChevronLeft, ChevronRight, PlaneTakeoff, ClipboardList } from "lucide-react";
import MonthDropdown, { jumpMonthOptions, nearestMonthKey, calendarMonthOptions } from "@/components/showpilot/MonthDropdown";
import BandBottomTabs from "@/components/showpilot/BandBottomTabs";
import BandSettingsDrawer from "@/components/showpilot/BandSettingsDrawer";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePreferences } from "@/hooks/usePreferences";
import { getAccountTypeStyle, accountTypeOf } from "@/lib/accountTypeStyle";
import GigWeb from "@/pages/GigWeb";
import GigWrapCelebration from "@/components/showpilot/GigWrapCelebration";
import StatusStrip from "@/components/showpilot/StatusStrip";
import { buildStatusStrip, getRoleBanks } from "@/lib/homeStats";
import { SCENE_MONO, SCENE_FONT } from "@/lib/sceneStyle";
import useIsDesktop from "@/hooks/useIsDesktop";
import EventBarPhoto from "@/components/showpilot/EventBarPhoto";
import FanPageButton from "@/components/showpilot/FanPageButton";
import TicketCard from "@/components/showpilot/TicketCard";
import MyTasksPanel from "@/components/showpilot/MyTasksPanel";
import useNeedsMe from "@/hooks/useNeedsMe";
import NeedsMeHome from "@/components/showpilot/NeedsMeHome";
import CompanyChats from "@/components/showpilot/CompanyChats";
import CompanyChatsDesk from "@/components/showpilot/CompanyChatsDesk";
import DjChatsShell from "@/components/showpilot/DjChatsShell";
import { isDjMode } from "@/lib/djMode";
import { fetchMyIcons } from "@/lib/eventIcons";
import { eventTypeColor, typeBarBackground, buildEventTypeOptions, matchesEventType, buildGenreOptions, matchesGenre, addCustomEventType, addGenreTag, ADD_NEW_VALUE } from "@/lib/eventTypes";

// The home screen for every account type except engineer/lighting (those
// keep the card-list Home.jsx). This used to be a starfield constellation -
// a nice hero, but feedback from an actual venue owner made the problem
// obvious: a venue running hundreds of shows a year can't find anything in
// an unlabeled field of dots. The star idea itself wasn't wrong, it was
// just in the wrong place - it's kept exactly as before over in Logbook,
// which is a "look back on what happened" view where a loose field of
// stamps is the point. Here, where the job is "find and open a specific
// upcoming show," that's a search box and a labeled, month-grouped list.
// Tapping a row doesn't navigate away, it brings the Gig Web hub forward
// as a layer over this screen, same as always.
//
// On a phone this is the company phone layout (jobs 61, 67): Needs me is the
// default view and Chats is ?view=chats. The bar's Events tab opens the
// banner calendar (/band/calendar); ?view=events still shows the old list.
// Desktop keeps its one-screen board.
export default function BandHome() {
  const navigate = useNavigate();
  const location = useLocation();
  const phoneView = new URLSearchParams(location.search).get("view") || "needs";
  const { preferences, reload } = usePreferences();
  const accountStyle = getAccountTypeStyle(accountTypeOf(preferences));
  const isDesktop = useIsDesktop();
  const [allGigs, setGigs] = useState([]);
  // Accounts with more than one act see the picked act's events (job 73).
  const gigs = useActGigs(allGigs);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [webToken, setWebToken] = useState(null);
  const [webVisible, setWebVisible] = useState(false);
  const [search, setSearch] = useState("");
  // Desktop MY TASKS (job 144): every open task that's yours, across your
  // events, in a side panel; tickets just get a dot.
  const { data: needs } = useNeedsMe();
  // ?tasks=1 opens it (the Roster's Tasks tile, job 514).
  const [tasksOpen, setTasksOpen] = useState(() => new URLSearchParams(location.search).get("tasks") === "1");
  // With an act or a venue picked in the switcher, only its events' tasks
  // (job 514); the phone's Needs me already narrows through `gigs`.
  const myTasks = useMemo(() => {
    const all = needs?.tasks || [];
    if (gigs === allGigs) return all;
    const tokens = new Set(gigs.map((g) => g.share_token));
    return all.filter((t) => tokens.has(t.share_token));
  }, [needs, gigs, allGigs]);
  const myTasksByToken = useMemo(() => {
    const m = {};
    myTasks.forEach((t) => { m[t.share_token] = (m[t.share_token] || 0) + 1; });
    return m;
  }, [needs]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showPast, setShowPast] = useState(false);
  // Desktop: four months at a time; 0 = starting this month, each step is
  // four months (job 113). "No date" events get their own view.
  // Months from this month to the first of the four on screen (job 132:
  // the month picker can start the four anywhere; arrows step four).
  const [monthPage, setMonthPage] = useState(0);
  const [showUndated, setShowUndated] = useState(false);
  // Same search + filter panel, in the same spot, as the tech Home: a
  // search box with a sliders toggle in the sticky header, and a
  // Year / Month / Genre / Event Type / Venue / City / State panel under it.
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeBank, setActiveBank] = useState(null); // null = every event
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [yearFilter, setYearFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [genreFilter, setGenreFilter] = useState("all");
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [venueFilter, setVenueFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const searchRef = useRef(null);
  // show_id -> { confirmed_roles, total_roles, open_tasks }, from
  // get_gigs_home_progress - best-effort like the wrap queue below, a
  // failed/slow fetch just means rows render without their progress
  // ring rather than blocking the list.
  const [progressByShow, setProgressByShow] = useState({});
  // The post-show "web comes together into a star" celebration - queued
  // shows the viewer hasn't seen their wrap-up for yet (get_unseen_gig_wraps),
  // played one at a time; get_unseen_gig_wraps already only returns shows
  // not yet in gig_wrap_views for this viewer, so nothing else needs to
  // track "already seen" client-side.
  const [wrapQueue, setWrapQueue] = useState([]);

  // Pulled out of the mount effect so it can be re-run after Gig Web
  // reports an owned show got archived or deleted there - otherwise that
  // row would keep sitting in the list, stale, until the next full page
  // load.
  const loadGigs = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    setCurrentUserId(user.id);

    const { data: owned } = await supabase
      .from("shows")
      .select("*")
      .eq("owner_id", user.id)
      .eq("archived", false)
      .order("date", { ascending: true });

    const { data: links } = await supabase
      .from("linked_gigs")
      .select("share_token, linked_at, starred")
      .eq("user_id", user.id)
      .eq("archived", false)
      .order("linked_at", { ascending: false });

    // Which of this account's own events have been shared with anyone
    // else - these belong in "Linked" too, since sharing is a two-way
    // relationship, not just something that happens to other people's
    // events.
    const { data: sentInvites } = await supabase
      .from("gig_invites")
      .select("show_id")
      .eq("created_by", user.id);
    const sharedShowIds = new Set((sentInvites || []).map((i) => i.show_id));

    let linkedGigs = [];
    if (links) {
      const details = await Promise.all(
        links.map(async (link) => {
          const { data } = await supabase.rpc("get_shared_gig", { p_token: link.share_token });
          return data ? { ...data, share_token: link.share_token, is_owned: false, starred: link.starred } : null;
        })
      );
      const myIcons = await fetchMyIcons();
      linkedGigs = details.filter(Boolean).map((g) => ({ ...g, icon_url: myIcons[g.id] || g.icon_url }));
    }

    const ownedGigs = (owned || []).map((s) => ({ ...s, is_owned: true, is_shared_by_me: sharedShowIds.has(s.id) }));
    const allGigs = [...ownedGigs, ...linkedGigs];
    setGigs(allGigs);
    setLoading(false);

    // Best-effort, same as the rest of this load - a stale/missing RPC
    // just means no celebration plays this visit, never something that
    // should block the list itself from loading.
    const { data: unseen, error: unseenError } = await supabase.rpc("get_unseen_gig_wraps");
    if (!unseenError && unseen?.length) setWrapQueue(unseen);

    // One bulk call for every visible show's progress - both owned and
    // linked, same "just needs the id" shape get_shared_gig already
    // returns for linked gigs - rather than a query per row.
    const progressIds = allGigs.map((g) => g.id).filter(Boolean);
    if (progressIds.length > 0) {
      const { data: progressRows, error: progressError } = await supabase.rpc("get_gigs_home_progress", { p_show_ids: progressIds });
      if (!progressError && progressRows) {
        const map = {};
        progressRows.forEach((row) => { map[row.show_id] = row; });
        setProgressByShow(map);
      }
    }
  };
  useEffect(() => { loadGigs(); }, []);

  const openGig = (g) => {
    setWebToken(g.share_token);
    // Mounts with the layer already positioned off-screen, then flips to
    // its resting position next frame - a plain Tailwind transition, no
    // animation config to add, but still reads as "brought to the front"
    // rather than a hard cut.
    requestAnimationFrame(() => requestAnimationFrame(() => setWebVisible(true)));
  };
  const closeGig = () => {
    setWebVisible(false);
    setTimeout(() => setWebToken(null), 250);
  };

  // Called once the celebration finishes (the formed star rises and
  // fades) - a show that's wrapped is a show that's over, so this is also
  // the moment it actually becomes a Logbook entry: mark it done (only
  // the owner can - a claimed-but-not-owned show's Logbook copy doesn't
  // key off `done` at all, see Logbook.jsx), record that this viewer has
  // seen the wrap-up, then take them straight there to see it land.
  const finishWrap = async (wrap) => {
    setWrapQueue((q) => q.slice(1));
    const matchedGig = gigs.find((g) => g.id === wrap.id || g.share_token === wrap.share_token);
    if (matchedGig?.is_owned) {
      try {
        const { error } = await supabase.from("shows").update({ done: true }).eq("id", wrap.id);
        if (error) throw error;
      } catch (e) {
        console.error(e);
      }
    }
    try {
      await supabase.rpc("mark_gig_wrap_seen", { p_show_id: wrap.id });
    } catch (e) {
      console.error(e);
    }
    navigate("/logbook", { state: { landOnShowId: wrap.id, landOnDate: wrap.date } });
  };

  const handleCreateEvent = () => navigate("/event/new");

  const gigKey = (g) => (g.is_owned ? g.id : g.share_token);

  const sortedGigs = useMemo(() => {
    return [...gigs].sort((a, b) => {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(a.date) - new Date(b.date);
    });
  }, [gigs]);

  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  const years = useMemo(
    () => [...new Set(sortedGigs.map((g) => g.date?.slice(0, 4)).filter(Boolean))].sort().reverse(),
    [sortedGigs]
  );
  const genres = useMemo(() => buildGenreOptions(sortedGigs, preferences?.genre_tags), [sortedGigs, preferences?.genre_tags]);
  // Built-ins + custom types the user added + any type already on an event.
  const eventTypes = useMemo(
    () => buildEventTypeOptions(sortedGigs, preferences?.custom_event_types, preferences?.hidden_event_types),
    [sortedGigs, preferences?.custom_event_types, preferences?.hidden_event_types]
  );
  const venues = useMemo(() => [...new Set(sortedGigs.map((g) => g.venue).filter(Boolean))].sort(), [sortedGigs]);
  const cities = useMemo(() => [...new Set(sortedGigs.map((g) => g.city?.trim()).filter(Boolean))].sort(), [sortedGigs]);
  const states = useMemo(() => [...new Set(sortedGigs.map((g) => g.state?.trim()).filter(Boolean))].sort(), [sortedGigs]);

  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const candidates = new Set();
    sortedGigs.forEach((g) => {
      const title = g.event_name || g.band_name;
      if (title?.toLowerCase().includes(q)) candidates.add(title);
      if (g.venue?.toLowerCase().includes(q)) candidates.add(g.venue);
      if (g.city?.toLowerCase().includes(q)) candidates.add(g.city);
    });
    return [...candidates].slice(0, 6);
  }, [search, sortedGigs]);

  const roleBanks = useMemo(() => getRoleBanks(accountTypeOf(preferences), accountStyle.color), [accountTypeOf(preferences), accountStyle.color]);
  const bankCounts = useMemo(() => {
    const counts = {};
    roleBanks.forEach((b) => { counts[b.id] = b.id === "all" ? sortedGigs.length : sortedGigs.filter(b.test).length; });
    return counts;
  }, [roleBanks, sortedGigs]);
  const activeBankDef = roleBanks.find((b) => b.id === activeBank) || null;
  // Press a bank to narrow to it, press it again to show everything.
  const toggleBank = (id) => setActiveBank((cur) => (cur === id ? null : id));

  const filteredGigs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedGigs.filter((g) => {
      if (q) {
        const hit =
          (g.event_name || "").toLowerCase().includes(q) ||
          (g.band_name || "").toLowerCase().includes(q) ||
          g.venue?.toLowerCase().includes(q) ||
          g.city?.toLowerCase().includes(q) ||
          g.state?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      // The selected bank narrows the list unless the user is searching (search spans everything, like the tech Home).
      if (!q && activeBankDef && !activeBankDef.test(g)) return false;
      if (yearFilter !== "all" && !g.date?.startsWith(yearFilter)) return false;
      if (monthFilter !== "all") {
        if (!g.date || new Date(g.date + "T00:00:00").getMonth() !== parseInt(monthFilter)) return false;
      }
      if (!matchesGenre(g, genreFilter)) return false;
      if (!matchesEventType(g, eventTypeFilter)) return false;
      if (venueFilter !== "all" && g.venue !== venueFilter) return false;
      if (cityFilter !== "all" && g.city?.trim() !== cityFilter) return false;
      if (stateFilter !== "all" && g.state?.trim() !== stateFilter) return false;
      return true;
    });
  }, [sortedGigs, search, activeBankDef, yearFilter, monthFilter, genreFilter, eventTypeFilter, venueFilter, cityFilter, stateFilter]);

  // "Add new..." at the bottom of the Genre / Event Type dropdowns. Saves to
  // the user's preferences (the same lists the event forms use) and
  // reloads them, so the new entry appears everywhere those lists do.
  const handleAddNew = async (kind) => {
    const label = kind === "genre" ? "genre" : "event type";
    const input = window.prompt(`Add a new ${label}:`);
    if (!input || !input.trim()) return;
    try {
      const saved = kind === "genre" ? await addGenreTag(preferences, input) : await addCustomEventType(preferences, input);
      if (saved) await reload();
    } catch (e) {
      console.error(e);
      window.alert(`Couldn't save the new ${label}. Please try again.`);
    }
  };
  const onGenreChange = (v) => (v === ADD_NEW_VALUE ? handleAddNew("genre") : setGenreFilter(v));
  const onEventTypeChange = (v) => (v === ADD_NEW_VALUE ? handleAddNew("eventType") : setEventTypeFilter(v));

  const hasActiveFilters = yearFilter !== "all" || monthFilter !== "all" || genreFilter !== "all" || eventTypeFilter !== "all" || venueFilter !== "all" || cityFilter !== "all" || stateFilter !== "all";
  const clearFilters = () => {
    setYearFilter("all"); setMonthFilter("all"); setGenreFilter("all"); setEventTypeFilter("all");
    setVenueFilter("all"); setCityFilter("all"); setStateFilter("all");
  };

  // Grouped by month, soonest first - the same organizing idea Logbook
  // already uses for looking back, just running forward instead. This is
  // what actually scales to hundreds of shows: a venue can jump straight
  // to "October" instead of hunting through an undifferentiated field.
  const monthGroups = useMemo(() => {
    const groups = {};
    const undated = [];
    const past = [];
    const now = new Date();
    const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    filteredGigs.forEach((g) => {
      if (!g.date) { undated.push(g); return; }
      if (g.date < todayISO) { past.push(g); return; }
      const key = g.date.slice(0, 7);
      if (!groups[key]) groups[key] = [];
      groups[key].push(g);
    });
    const entries = Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
    if (undated.length > 0) entries.push(["undated", undated]);
    // Shows already behind you get their own "Past" group at the bottom (newest first) instead of mixing in with what is coming up.
    if (past.length > 0) entries.push(["past", past.sort((a, b) => b.date.localeCompare(a.date))]);
    return entries;
  }, [filteredGigs]);

  const monthLabel = (key) =>
    key === "undated" ? "No Date" : key === "past" ? "Past" : new Date(key + "-01T00:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });

  // Past stays collapsed unless asked for - or while searching/filtering, when you are plainly looking for something old.
  const pastOpen = showPast || search.trim() !== "" || hasActiveFilters;

  // Desktop: while searching or filtering, land on the four months holding
  // the first match (soonest upcoming, else the latest past one).
  const wasLooking = useRef(false);
  useEffect(() => {
    const looking = !!search.trim() || hasActiveFilters;
    // Cleared the search / filters: back to this month.
    if (!looking) { if (wasLooking.current) { setMonthPage(0); setShowUndated(false); } wasLooking.current = false; return; }
    wasLooking.current = true;
    if (!isDesktop) return;
    const now = new Date();
    const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const dated = filteredGigs.filter((g) => g.date).map((g) => g.date).sort();
    if (!dated.length) { if (filteredGigs.length) setShowUndated(true); return; }
    const target = dated.find((d) => d >= todayISO) || dated[dated.length - 1];
    const diff = Number(target.slice(0, 4)) * 12 + Number(target.slice(5, 7)) - 1 - (now.getFullYear() * 12 + now.getMonth());
    setShowUndated(false);
    setMonthPage(diff);
  }, [isDesktop, search, hasActiveFilters, filteredGigs]);

  // Each month heading is a dropdown of every month group; picking one jumps
  // to it (scrolls the month columns on desktop, the list on phones).
  // Every month is listed, not just the ones with shows; an empty month
  // jumps to the next month that has some.
  const monthJumpOptions = jumpMonthOptions(monthGroups.map(([k, list]) => ({ key: k, label: monthLabel(k), count: list.length })));
  const jumpToMonth = (picked) => {
    const key = nearestMonthKey(picked, monthGroups.map(([k]) => k));
    if (key === "past" && !pastOpen) setShowPast(true);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector(`[data-home-month="${key}"]`);
      if (!el) return;
      // Phones: land the month just below the sticky search/filter header.
      const head = document.querySelector("[data-home-header]");
      if (head) el.style.scrollMarginTop = `${Math.round(head.getBoundingClientRect().height) + 12}px`;
      el.scrollIntoView({ behavior: "smooth", block: "start", inline: "start" });
    }));
  };

  const stripCells = useMemo(
    () => buildStatusStrip(accountTypeOf(preferences), gigs, progressByShow),
    [accountTypeOf(preferences), gigs, progressByShow]
  );

  const thisWeekGigs = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    return gigs
      .filter((g) => {
        if (!g.date) return false;
        const d = new Date(g.date + "T00:00:00");
        return d >= today && d <= sunday;
      })
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [gigs]);

  const weekLabel = useMemo(() => {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const fmt = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${fmt(monday)} – ${fmt(sunday)}`;
  }, []);

  const filterSelects = (
            <div className="flex gap-2 mt-2 flex-wrap">
              <Select value={yearFilter} onValueChange={setYearFilter}>
                <SelectTrigger className="h-8 bg-[#1a1a1a] border-[#2a2a2a] text-white text-xs w-auto min-w-[80px] rounded-lg">
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                  <SelectItem value="all">All Years</SelectItem>
                  {years.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={monthFilter} onValueChange={setMonthFilter}>
                <SelectTrigger className="h-8 bg-[#1a1a1a] border-[#2a2a2a] text-white text-xs w-auto min-w-[80px] rounded-lg">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                  <SelectItem value="all">All Months</SelectItem>
                  {MONTHS.map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={genreFilter} onValueChange={onGenreChange}>
                <SelectTrigger className="h-8 bg-[#1a1a1a] border-[#2a2a2a] text-white text-xs w-auto min-w-[80px] rounded-lg">
                  <SelectValue placeholder="Genre" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                  <SelectItem value="all">All Genres</SelectItem>
                  {genres.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                  <SelectItem value={ADD_NEW_VALUE} className="text-[#8CFF3D]">+ Add new…</SelectItem>
                </SelectContent>
              </Select>
              <Select value={eventTypeFilter} onValueChange={onEventTypeChange}>
                <SelectTrigger className="h-8 bg-[#1a1a1a] border-[#2a2a2a] text-white text-xs w-auto min-w-[90px] rounded-lg">
                  <SelectValue placeholder="Event Type" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                  <SelectItem value="all">All Event Types</SelectItem>
                  {eventTypes.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  <SelectItem value={ADD_NEW_VALUE} className="text-[#8CFF3D]">+ Add new…</SelectItem>
                </SelectContent>
              </Select>
              <Select value={venueFilter} onValueChange={setVenueFilter}>
                <SelectTrigger className="h-8 bg-[#1a1a1a] border-[#2a2a2a] text-white text-xs w-auto min-w-[90px] rounded-lg">
                  <SelectValue placeholder="Venue" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                  <SelectItem value="all">All Venues</SelectItem>
                  {venues.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={cityFilter} onValueChange={setCityFilter}>
                <SelectTrigger className="h-8 bg-[#1a1a1a] border-[#2a2a2a] text-white text-xs w-auto min-w-[80px] rounded-lg">
                  <SelectValue placeholder="City" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                  <SelectItem value="all">All Cities</SelectItem>
                  {cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={stateFilter} onValueChange={setStateFilter}>
                <SelectTrigger className="h-8 bg-[#1a1a1a] border-[#2a2a2a] text-white text-xs w-auto min-w-[80px] rounded-lg">
                  <SelectValue placeholder="State" />
                </SelectTrigger>
                <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                  <SelectItem value="all">All States</SelectItem>
                  {states.map((st) => <SelectItem key={st} value={st}>{st}</SelectItem>)}
                </SelectContent>
              </Select>
              {hasActiveFilters && (
                <Button size="sm" variant="ghost" className="h-8 text-white/40 hover:text-white px-2" onClick={clearFilters}>
                  <X className="w-3 h-3 mr-1" /> Clear
                </Button>
              )}
            </div>
  );

  const overlays = (
    <>
      {webToken && (
        // The transform (translate-y, for the slide-up entrance) lives on
        // this outer layer only - never combined with overflow-y-auto on
        // the same element. A transform makes its box the containing
        // block for any position:fixed descendant, so pairing it with
        // overflow here would drag Gig Web's own fixed bottom tab bar
        // along with the scroll instead of leaving it pinned to the
        // viewport. The inner div below owns the scrolling instead, and
        // has no transform of its own, so it doesn't hijack anything.
        <div
          className={`fixed inset-0 z-[60] bg-[#0d0d0d] transition-all duration-300 ease-out ${webVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"}`}
        >
          <div className="h-full overflow-y-auto">
            <GigWeb token={webToken} onClose={closeGig} onGigChanged={loadGigs} />
          </div>
        </div>
      )}

      {/* The post-show celebration, one at a time from the queue. Sits
          above the Gig Web overlay (z-80 vs z-60) since it should never
          be possible for both to be visible at once in practice, but if
          it ever were, the celebration is the one that should win. */}
      {wrapQueue.length > 0 && (
        <GigWrapCelebration
          key={wrapQueue[0].id}
          wrap={wrapQueue[0]}
          onDone={() => finishWrap(wrapQueue[0])}
        />
      )}

      <BandBottomTabs />
    </>
  );

  // Desktop Chats (job 129): the rail's Chats tab, the phone Chats laid out wide.
  if (isDesktop && phoneView === "chats") {
    return (
      <>
        {/* DJs: Event chats plus their date-request chats (job 466). */}
        {isDjMode(preferences) ? (
          <DjChatsShell><CompanyChatsDesk preferences={preferences} gigs={gigs} gigsLoading={loading} /></DjChatsShell>
        ) : <CompanyChatsDesk preferences={preferences} gigs={gigs} gigsLoading={loading} />}
        <BandBottomTabs />
        {overlays}
      </>
    );
  }

  if (isDesktop) {
    // Month banks like the tech desktop console: heading = month name (year
    // only when it isn't this year), a divider between banks, and the
    // profile's color alternating with white so neighbouring banks read apart.
    const thisYear = String(new Date().getFullYear());
    const bankLabel = (key) =>
      key === "undated" ? "NO DATE" : key === "past" ? "PAST" :
      new Date(key + "-01T00:00:00").toLocaleDateString("en-US", key.startsWith(thisYear) ? { month: "long" } : { month: "long", year: "numeric" }).toUpperCase();
    // Four months on the page, stepped four at a time with the arrows.
    const nowD = new Date();
    const nowIdx = nowD.getFullYear() * 12 + nowD.getMonth();
    const todayISO = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}-${String(nowD.getDate()).padStart(2, "0")}`;
    const keyOf = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
    const idxOf = (key) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
    const byMonth = {};
    const undatedGigs = [];
    [...filteredGigs].sort((a, b) => (a.date || "").localeCompare(b.date || "")).forEach((g) => {
      if (!g.date) { undatedGigs.push(g); return; }
      (byMonth[g.date.slice(0, 7)] ||= []).push(g);
    });
    const startIdx = nowIdx + monthPage;
    const windowKeys = [0, 1, 2, 3].map((i) => keyOf(startIdx + i));
    const columns = showUndated ? [["undated", undatedGigs]] : windowKeys.map((k) => [k, byMonth[k] || []]);
    const shortMonth = (key) => new Date(key + "-01T00:00:00").toLocaleDateString("en-US", { month: "short" }).toUpperCase();
    const rangeLabel = `${shortMonth(windowKeys[0])}${windowKeys[0].slice(0, 4) !== windowKeys[3].slice(0, 4) ? ` ${windowKeys[0].slice(0, 4)}` : ""} – ${shortMonth(windowKeys[3])} ${windowKeys[3].slice(0, 4)}`;
    const deskMonthOptions = [
      ...calendarMonthOptions({ dates: Object.keys(byMonth).map((k) => `${k}-01`), counts: Object.fromEntries(Object.entries(byMonth).map(([k, v]) => [k, v.length])), before: 12, after: 18 }),
      ...(undatedGigs.length ? [{ key: "undated", label: "No date", group: "Other", count: undatedGigs.length }] : []),
    ];
    const jumpDesk = (key) => {
      if (key === "undated") { setShowUndated(true); return; }
      setShowUndated(false);
      setMonthPage(idxOf(key) - nowIdx);
    };
    const step = (n) => { setShowUndated(false); setMonthPage((p) => p + 4 * n); };
    const pagerBtn = "w-10 h-10 rounded-[10px] bg-[#111] border border-[#262626] flex items-center justify-center text-white/70 hover:text-white";
    return (
      <div className="h-screen flex flex-col bg-[#0d0d0d] overflow-hidden" style={{ fontFamily: SCENE_FONT }}>
        <div className="flex items-center gap-3 px-6 py-3 border-b border-[#1a1a1a] shrink-0">
          <h1 className="text-white font-bold text-3xl tracking-wide shrink-0">
            Show<span style={{ color: accountStyle.color }}>Pilot</span>
          </h1>
          <div className="relative w-[300px] min-w-[150px] shrink ml-1" ref={searchRef}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setShowSuggestions(true); }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              placeholder="Search events, venues, artists"
              className="pl-9 h-10 bg-[#111] border-[#222] text-white text-base placeholder:text-white/30 rounded-xl"
            />
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-xl z-50 overflow-hidden">
                {suggestions.map((sg, i) => (
                  <button key={i} onMouseDown={() => { setSearch(sg); setShowSuggestions(false); }} className="w-full text-left px-4 py-2.5 text-sm text-white/80 hover:bg-[#222] flex items-center gap-2">
                    <Search className="w-3 h-3 text-white/30" /><span>{sg}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={() => setFilterOpen(!filterOpen)} className={`h-10 px-3 gap-2 rounded-xl border-[#222] ${filterOpen ? "bg-[#8CFF3D] text-black border-[#8CFF3D]" : "bg-[#111] text-white/60"}`}>
            <SlidersHorizontal className="w-4 h-4" /> Filters
          </Button>
          {/* Status banks sit up top beside search and filters. */}
          {roleBanks.length > 1 && (
            <div className="flex items-center gap-1.5 shrink-0">
              {roleBanks.map((bank) => {
                const active = activeBankDef?.id === bank.id;
                return (
                  <button
                    key={bank.id}
                    onClick={() => toggleBank(bank.id)} aria-pressed={active}
                    className="h-10 px-3.5 rounded-[20px] text-base font-bold tracking-[0.04em] flex items-center gap-1.5 shrink-0 transition-colors"
                    style={{ background: active ? bank.color : bank.color + "20", border: `1.5px solid ${active ? bank.color : bank.color + "55"}`, color: active ? "#0d0d0d" : bank.color }}
                  >
                    {bank.label}
                    <span className="text-xs" style={{ fontFamily: SCENE_MONO, opacity: 0.75 }}>{bankCounts[bank.id] || 0}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex-1" />
          {/* Which venue / act the app is running as (job 518). */}
          <ActSwitcher compact className="shrink-0" />
          <button
            type="button"
            onClick={() => setTasksOpen((v) => !v)}
            aria-expanded={tasksOpen}
            aria-label={myTasks.length ? `My tasks, ${myTasks.length} open` : "My tasks"}
            className="h-11 px-3.5 rounded-[10px] flex items-center gap-2 text-lg font-bold tracking-[0.04em] shrink-0 whitespace-nowrap"
            style={tasksOpen || myTasks.length ? { background: "#341c0b", border: "1.5px solid #FF6A00", color: "#FF6A00" } : { background: "#111", border: "1px solid #262626", color: "#b5b5b5" }}
          >
            <ClipboardList className="w-[18px] h-[18px]" />
            <span className="hidden xl:inline">MY TASKS</span>
            {myTasks.length > 0 && <span className="min-w-[20px] h-5 px-1 rounded-full bg-[#FF6A00] text-[#0d0d0d] text-[12px] flex items-center justify-center" style={{ fontFamily: "Inter, sans-serif" }}>{myTasks.length}</span>}
          </button>
          <button onClick={handleCreateEvent} aria-label="New event" className="flex items-center gap-2 h-11 px-3.5 xl:px-[18px] rounded-[10px] bg-[#8CFF3D] hover:bg-[#7ae62e] text-[#0d0d0d] text-lg font-bold shrink-0 transition-colors">
            <Plus className="w-[18px] h-[18px]" strokeWidth={2.6} /><span className="hidden xl:inline">New event</span>
          </button>
        </div>

        <div className="px-6 pt-3 flex items-center gap-2 flex-wrap shrink-0">
          {/* Four months at a time, centered (job 132): back / forward four, the
              month picker in the middle (starts the four at the month you pick),
              back to now. */}
          <div className="mx-auto flex items-center gap-1.5">
            {(monthPage !== 0 || showUndated) && (
              <button type="button" onClick={() => { setShowUndated(false); setMonthPage(0); }} className="h-10 px-3 rounded-[10px] bg-[#111] border border-[#262626] text-[14px] font-semibold text-white/75 hover:text-white">This month</button>
            )}
            {undatedGigs.length > 0 && (
              <button type="button" onClick={() => setShowUndated((v) => !v)} aria-pressed={showUndated} className="h-10 px-3 rounded-[10px] text-[14px] font-semibold"
                style={showUndated ? { background: "#fff", color: "#0d0d0d", border: "1px solid #fff" } : { background: "#111", color: "rgba(255,255,255,0.75)", border: "1px solid #262626" }}>
                No date · {undatedGigs.length}
              </button>
            )}
            <button type="button" onClick={() => step(-1)} aria-label="Previous four months" className={pagerBtn}><ChevronLeft className="w-5 h-5" /></button>
            <MonthDropdown
              label={showUndated ? "NO DATE" : rangeLabel}
              value={showUndated ? "undated" : windowKeys[0]}
              options={deskMonthOptions}
              onSelect={jumpDesk}
              accent={accountStyle.color}
              align="center"
              ariaLabel="Pick the first month to show"
              className="min-w-[170px] justify-center h-10 px-3 rounded-[10px] text-[15px] font-bold tracking-[0.08em] text-white/85 hover:text-white"
              style={{ fontFamily: SCENE_MONO }}
            />
            <button type="button" onClick={() => step(1)} aria-label="Next four months" className={pagerBtn}><ChevronRight className="w-5 h-5" /></button>
          </div>
        </div>
        {filterOpen && <div className="px-6 pt-2 shrink-0">{filterSelects}</div>}

        <div className="flex-1 min-h-0 mx-5 mt-3 mb-[18px] rounded-2xl border border-[#1d1d1d] overflow-hidden" style={{ backgroundColor: "#0f0f0f", backgroundImage: "radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1.3px)", backgroundSize: "22px 22px", boxShadow: "inset 0 0 60px rgba(0,0,0,0.6)" }}>
          {loading ? (
            <div className="h-full flex items-center justify-center"><div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" /></div>
          ) : sortedGigs.length > 0 && filteredGigs.length === 0 ? (
            <p className="h-full flex items-center justify-center text-white/30 text-lg">No shows match your search or filters</p>
          ) : (
            <div className="h-full flex p-[18px] pb-3.5">
              {columns.map(([monthKey, monthGigs], ci) => {
                const accent = monthKey === "undated" ? "#9A9A9A" : ci % 2 ? "#FFFFFF" : accountStyle.color;
                const last = ci === columns.length - 1;
                return (
                  <div key={monthKey} data-home-month={monthKey} className="flex-1 min-w-0 min-h-0 flex flex-col" style={{ maxWidth: showUndated ? 420 : undefined, ...(last ? {} : { paddingRight: 14, marginRight: 14, borderRight: "1px solid #222" }) }}>
                    <div className="h-[34px] flex items-center gap-2 pb-2 shrink-0">
                      {/* Plain heading; months are picked in the bar above (job 132). */}
                      <span className="h-[28px] flex items-center text-[20px] font-bold tracking-[0.08em] truncate" style={{ fontFamily: SCENE_FONT, color: accent }}>{bankLabel(monthKey)}</span>
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2.5 pr-1">
                      {/* Job 538: the month columns show even before the first show (a
                          newly added venue or act), with the add button in the first month. */}
                      {monthGigs.length === 0 && (sortedGigs.length === 0 && ci === 0 ? (
                        <button type="button" onClick={handleCreateEvent} className="mx-1 mt-1 rounded-xl border border-dashed border-[#2a2a2a] hover:border-[#8CFF3D]/50 py-6 flex flex-col items-center gap-2 text-white/40 hover:text-white transition-colors">
                          <Plus className="w-6 h-6" style={{ color: accountStyle.color }} />
                          <span className="text-[15px]">No shows yet · add the first one</span>
                        </button>
                      ) : <p className="px-1 pt-1 text-[14px] text-white/30">No events</p>)}
                      {monthGigs.map((g) => {
                        const typeColor = eventTypeColor(g.event_type);
                        const color = typeColor || (g.is_owned ? "#8CFF3D" : "#F472B6");
                        const d = g.date ? new Date(g.date + "T00:00:00") : null;
                        const pr = progressByShow[g.id];
                        const pct = pr && pr.total_roles ? Math.round((pr.confirmed_roles / pr.total_roles) * 100) : null;
                        const mine = Number(myTasksByToken[g.share_token] || 0);
                        return (
                          <TicketCard
                            key={gigKey(g)}
                            color={color}
                            date={g.date}
                            photo={g.icon_url}
                            dim={!!g.date && g.date < todayISO}
                            onClick={() => openGig(g)}
                            ariaLabel={`Open ${g.event_name || g.band_name || "event"}${mine ? `, ${mine} task${mine === 1 ? "" : "s"} for you` : ""}`}
                            stubWidth={84}
                            centered
                            // Job 127: fan page under the date.
                            stubFooter={<FanPageButton show={g} className="!px-1.5" />}
                            // Job 144: a dot when you have tasks here; the list lives in MY TASKS.
                            corner={mine > 0 ? (
                              <span className="block w-3 h-3 rounded-full" style={{ background: "#FF6A00", boxShadow: "0 0 0 2px #0d0d0d, 0 0 8px #FF6A00aa" }} title={`${mine} task${mine === 1 ? "" : "s"} for you`} />
                            ) : null}
                          >
                            {/* Centered: name, where, progress. The ticket's photo is the picture. */}
                            <div className="min-h-[74px] flex flex-col items-center justify-center gap-1 text-center min-w-0 px-7">
                              <div className="w-full text-[19px] font-semibold leading-[1.1] text-white line-clamp-2 break-words" style={{ textShadow: g.icon_url ? "0 1px 4px rgba(0,0,0,0.8)" : undefined }}>{eventTitle(g)}</div>
                              <div className="w-full text-[10.5px] tracking-[0.04em] text-white/60 truncate uppercase" style={{ fontFamily: SCENE_MONO }}>
                                {[g.venue, [g.city, g.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "No venue yet"}
                                {!g.is_owned && <span className="text-pink-400/80"> · LINKED</span>}
                              </div>
                              {pct != null && (
                                <span className="mt-1 relative w-[110px] h-1 rounded-sm bg-[#222] overflow-hidden" title={`${pct}% of roles confirmed`}><span className="absolute left-0 top-0 bottom-0" style={{ width: `${pct}%`, background: color }} /></span>
                              )}
                            </div>
                          </TicketCard>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <BandBottomTabs />
        {tasksOpen && <MyTasksPanel tasks={myTasks} onClose={() => setTasksOpen(false)} top={69} />}
        {overlays}
      </div>
    );
  }

  if (phoneView === "needs") {
    return (
      <div className="min-h-screen bg-[#0d0d0d] pb-28">
        <ActSwitcher className="px-4 pt-[max(12px,env(safe-area-inset-top))] max-w-lg mx-auto" />
        <NeedsMeHome
          preferences={preferences}
          onPreferencesUpdate={reload}
          gigs={gigs}
          progressByShow={progressByShow}
          gigsLoading={loading}
          onOpenGig={openGig}
        />
        {overlays}
      </div>
    );
  }

  if (phoneView === "chats") {
    return (
      <div className="min-h-screen bg-[#0d0d0d] pb-28">
        {isDjMode(preferences) ? (
          <DjChatsShell><CompanyChats preferences={preferences} gigs={gigs} gigsLoading={loading} /></DjChatsShell>
        ) : <CompanyChats preferences={preferences} gigs={gigs} gigsLoading={loading} />}
        {overlays}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0d0d0d] pb-28">
      <div data-home-header className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-b border-[#1a1a1a]">
        <div className="flex items-center justify-between px-4 py-4 max-w-lg mx-auto">
          <BandSettingsDrawer preferences={preferences} onPreferencesUpdate={reload} />
          <h1 className="text-white font-bold text-lg">
            Show<span style={{ color: accountStyle.color }}>Pilot</span>
          </h1>
          <div className="flex items-center gap-1">
            {/* Calendar and Cockpit moved off the phone tab bar; they live here now. */}
            <button onClick={() => navigate("/band/calendar")} aria-label="Calendar" className="w-10 h-10 rounded-full text-white/60 hover:text-white flex items-center justify-center">
              <CalendarDays className="w-5 h-5" />
            </button>
            <button onClick={() => navigate("/experience")} aria-label="Cockpit" className="w-10 h-10 rounded-full text-white/60 hover:text-white flex items-center justify-center">
              <PlaneTakeoff className="w-5 h-5" />
            </button>
            <button onClick={handleCreateEvent} aria-label="New event" className="w-9 h-9 rounded-full bg-[#8CFF3D] text-black flex items-center justify-center hover:bg-[#7ae62e] transition-colors">
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search row - same as the tech Home */}
        <div className="px-4 pb-3 max-w-lg mx-auto">
          <div className="flex gap-2">
            <div className="relative flex-1" ref={searchRef}>
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setShowSuggestions(true); }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                placeholder="Search shows, venues..."
                className="pl-9 h-10 bg-[#161616] border-[#222] text-white placeholder:text-white/25 rounded-xl"
              />
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl shadow-xl z-50 overflow-hidden">
                  {suggestions.map((sg, i) => (
                    <button key={i} onMouseDown={() => { setSearch(sg); setShowSuggestions(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm text-white/80 hover:bg-[#222] flex items-center gap-2">
                      <Search className="w-3 h-3 text-white/30" />
                      <span>{sg}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFilterOpen(!filterOpen)}
              className={`h-10 w-10 p-0 rounded-xl border-[#222] ${filterOpen ? "bg-[#8CFF3D] text-black border-[#8CFF3D]" : "bg-[#161616] text-white/50"}`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </Button>
          </div>

          {filterOpen && filterSelects}
        </div>

        {/* Role banks - colored buttons for the buckets this profile works through */}
        <div className="px-4 pb-3 max-w-lg mx-auto">
          <div className="flex gap-1.5">
            {roleBanks.map((bank) => {
              const active = activeBankDef?.id === bank.id;
              return (
                <button
                  key={bank.id}
                  onClick={() => toggleBank(bank.id)} aria-pressed={active}
                  className="flex-1 min-w-0 flex flex-col items-center gap-1.5 pt-2 pb-1.5 rounded-lg transition-all"
                  style={{
                    background: active ? bank.color : bank.color + "24",
                    border: `1px solid ${active ? bank.color : bank.color + "66"}`,
                    boxShadow: active ? `0 0 14px ${bank.color}66` : "none",
                  }}
                >
                  <span className="w-[22px] h-1 rounded-sm" style={{ background: active ? "#0d0d0d" : bank.color }} />
                  <span className="text-xs font-bold tracking-[0.06em]" style={{ color: active ? "#0d0d0d" : bank.color }}>{bank.label}</span>
                  <span className="text-[10px]" style={{ fontFamily: SCENE_MONO, color: active ? "rgba(13,13,13,0.7)" : "rgba(255,255,255,0.55)" }}>{bankCounts[bank.id] || 0}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {!loading && gigs.length > 0 && (
        <div className="px-4 pt-3 max-w-lg mx-auto">
          <StatusStrip cells={stripCells} />
        </div>
      )}

      <div className="px-4 pt-3 max-w-lg mx-auto">
        <div className="bg-[#111] border border-white/25 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <CalendarDays className="w-3.5 h-3.5 text-white/40" />
            <p className="text-xs text-white/40 uppercase tracking-wider font-semibold">This Week</p>
            <span className="ml-auto text-[10px] text-white/25">{weekLabel}</span>
          </div>
          {thisWeekGigs.length === 0 ? (
            <p className="text-white/30 text-sm">No shows scheduled this week — enjoy the break.</p>
          ) : (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {thisWeekGigs.map((g) => {
                const d = new Date(g.date + "T00:00:00");
                const title = eventTitle(g);
                const color = eventTypeColor(g.event_type) || (g.is_owned ? "#8CFF3D" : "#F472B6");
                return (
                  <button
                    key={gigKey(g)}
                    onClick={() => openGig(g)}
                    className="flex flex-col items-start gap-0.5 rounded-md px-2 py-1.5 hover:brightness-110 transition-all shrink-0 text-left"
                    style={{ backgroundColor: color + "1a", borderLeft: `2px solid ${color}` }}
                  >
                    <span className="text-xs font-semibold truncate max-w-[90px]" style={{ color }}>{title}</span>
                    <span className="text-[9px] text-white/40">{d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="px-4 pt-5 max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="text-white font-semibold text-sm">Your Shows</h2>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-[10px] text-white/35"><span className="w-1.5 h-1.5 rounded-full bg-[#8CFF3D]" /> Owned</span>
            <span className="flex items-center gap-1 text-[10px] text-white/35"><span className="w-1.5 h-1.5 rounded-full bg-[#F472B6]" /> Linked</span>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
          </div>
        ) : sortedGigs.length === 0 ? (
          <div className="text-center py-16 bg-[#111] rounded-2xl border border-[#222]">
            <button
              onClick={handleCreateEvent}
              className="w-16 h-16 rounded-2xl bg-[#161616] hover:bg-[#1e1e1e] border border-[#222] hover:border-[#8CFF3D]/40 flex items-center justify-center mx-auto mb-4 transition-all group"
            >
              <Plus className="w-7 h-7 text-white/20 group-hover:text-[#8CFF3D] transition-colors" />
            </button>
            <p className="text-white/40 text-sm">No shows yet</p>
          </div>
        ) : monthGroups.length === 0 ? (
          <p className="text-center text-white/30 text-sm py-12">No shows match your search or filters</p>
        ) : (
          <div className="space-y-4">
            {monthGroups.map(([monthKey, monthGigs]) => (
              <div key={monthKey} data-home-month={monthKey}>
                {monthKey === "past" ? (
                  <button
                    type="button"
                    onClick={() => setShowPast((v) => !v)}
                    className="w-full flex items-center justify-between mb-1.5 px-1 text-white/50 hover:text-white/80 font-bold text-xs uppercase tracking-wide"
                  >
                    <span>Past · {monthGigs.length}</span>
                    <ChevronDown className={`w-4 h-4 transition-transform ${pastOpen ? "rotate-180" : ""}`} />
                  </button>
                ) : (
                  <div className="mb-1.5">
                    <MonthDropdown
                      label={monthLabel(monthKey)}
                      value={monthKey}
                      options={monthJumpOptions}
                      onSelect={jumpToMonth}
                      ariaLabel="Jump to a month"
                      className="px-1 py-1 text-[#8CFF3D]/80 font-bold text-xs uppercase tracking-wide"
                    />
                  </div>
                )}
                {(monthKey !== "past" || pastOpen) && (
                <div className="flex flex-col gap-2">
                  {monthGigs.map((g) => {
                    const typeColor = eventTypeColor(g.event_type);
                    const color = typeColor || (g.is_owned ? "#8CFF3D" : "#F472B6");
                    return (
                      <TicketCard
                        key={gigKey(g)}
                        color={color}
                        date={g.date}
                        photo={g.icon_url}
                        dim={monthKey === "past"}
                        stubWidth={58}
                        onClick={() => openGig(g)}
                        ariaLabel={`Open ${g.event_name || g.band_name || "event"}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="min-w-0 flex-1">
                            <p className="text-white text-[15px] font-semibold truncate">{eventTitle(g)}</p>
                            <div className="flex items-center gap-1 text-white/50 text-xs mt-0.5 min-w-0">
                              {g.venue && (
                                <span className="flex items-center gap-0.5 min-w-0">
                                  <MapPin className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{[g.venue, g.city].filter(Boolean).join(", ")}</span>
                                </span>
                              )}
                              {!g.is_owned && (
                                <span className="flex items-center gap-0.5 text-pink-400/80 shrink-0 ml-1">
                                  <Link2 className="w-3 h-3" /> Linked
                                </span>
                              )}
                            </div>
                            {typeColor && (
                              <span className="inline-block mt-1 text-[9px] font-semibold tracking-wide px-1.5 py-px rounded" style={{ color: typeColor, background: typeColor + "1f" }}>
                                {g.event_type.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <FanPageButton show={g} />
                        </div>
                      </TicketCard>
                    );
                  })}
                </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {overlays}
    </div>
  );
}
