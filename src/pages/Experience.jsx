import React, { useState, useEffect, useRef } from "react";
import { rebase } from "@/hooks/useGigAutoSave";
import { prefsChanges } from "@/lib/prefsChanges";
import { shareBanner } from "@/lib/profileBanner";
import StatusStrip from "@/components/showpilot/StatusStrip";
import useIsDesktop from "@/hooks/useIsDesktop";
import { SCENE_FONT, SCENE_MONO } from "@/lib/sceneStyle";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/api/supabaseClient";
import { signOutCurrent } from "@/lib/accounts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { User, Mail, Phone, Briefcase, Check, Star, LogOut, Users, Trash2, RotateCw, Share2, Wallet, Plus, Music, Building2, MapPin, CalendarDays, Pencil, ArrowLeft, Upload, X, ChevronLeft, ChevronRight, Eye, ExternalLink, Sparkles } from "lucide-react";
import BottomTabs from "@/components/showpilot/BottomTabs";
import BandBottomTabs from "@/components/showpilot/BandBottomTabs";
import ColorPicker from "@/components/showpilot/ColorPicker";
import ImageCropModal from "@/components/showpilot/ImageCropModal";
import Soundwave from "@/components/showpilot/Soundwave";
import { usePreferences } from "@/hooks/usePreferences";
import { hashColor, getConstellationLayout, ShowStamp } from "@/lib/constellation";
import StarSummary from "@/components/showpilot/StarSummary";
import { accountTypeOf } from "@/lib/accountTypeStyle";
import ActSwitcher from "@/components/showpilot/ActSwitcher";
import { useVenues, venueTypeLabel } from "@/lib/venues";
import CardBookingBack, { waveStyles, waveStyleKey, HorizonSwatch, SPACE_PAGE_BG, preloadPortal } from "@/components/showpilot/CardBookingBack";
import { useActs } from "@/lib/acts";
import { belongsTo, norm } from "@/lib/roster";
import { loadEntityCard, saveEntityCard } from "@/lib/entityCard";
import { shortenUrl, copyLater } from "@/lib/shortLink";
import { localISO } from "@/lib/needsMe";
import { showDayISO } from "@/lib/showDay";

const SOUNDWAVE_TEMPLATES = {
  black: { bg: "#000000", wave: "#FFFFFF", label: "Black / White" },
  white: { bg: "#FFFFFF", wave: "#000000", label: "White / Black" },
  green: { bg: "#8CFF3D", wave: "#000000", label: "Green / Black" },
};

const WALLET_ICONS = {
  wallet: Wallet,
  music: Music,
  briefcase: Briefcase,
  building: Building2,
  "map-pin": MapPin,
  star: Star,
  users: Users,
  calendar: CalendarDays,
};

const US_STATES = [
  "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut","Delaware",
  "Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa","Kansas","Kentucky",
  "Louisiana","Maine","Maryland","Massachusetts","Michigan","Minnesota","Mississippi",
  "Missouri","Montana","Nebraska","Nevada","New Hampshire","New Jersey","New Mexico",
  "New York","North Carolina","North Dakota","Ohio","Oklahoma","Oregon","Pennsylvania",
  "Rhode Island","South Carolina","South Dakota","Tennessee","Texas","Utah","Vermont",
  "Virginia","Washington","West Virginia","Wisconsin","Wyoming","District of Columbia",
];

const TABS = [
  { id: "pilot", label: "My Pilot", color: "#8CFF3D" },
  { id: "fellow", label: "Fellow Pilots", color: "#F472B6" },
  { id: "logbook", label: "Logbook", color: "#FF6A00" },
];

const NON_RAIL_TYPES = ["engineer", "lighting"];

const formatPhoneNumber = (value) => {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
};

// `embedded`: rendered inside the company phone's Me page (Profile |
// Cockpit, job 73): always the phone layout, no page wrapper or bottom bar
// of its own (the Me page has them).

// A saved Fellow Pilot as a mini version of their real ID card: their card
// colour or picture, their photo, name and job title in their own text colour.
function PilotBanner({ p, onOpen }) {
  const text = p.card_text_color || "#FFFFFF";
  const shadow = "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)";
  return (
    <button
      type="button"
      onClick={onOpen}
      title="View card"
      className="relative w-full text-left rounded-lg overflow-hidden border border-white/10 flex items-center gap-3 px-3.5 py-4 min-h-[88px]"
      style={{
        backgroundColor: p.card_bg_color || "#111111",
        backgroundImage: p.card_bg_image_url ? `url(${p.card_bg_image_url})` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <span className="w-14 h-14 rounded-full bg-white/10 border-2 flex items-center justify-center overflow-hidden shrink-0" style={{ borderColor: text }}>
        {p.profile_photo_url ? <img src={p.profile_photo_url} alt="" className="w-full h-full object-cover" /> : <User className="w-6 h-6" style={{ color: text }} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-lg tracking-wide truncate" style={{ color: text, textShadow: shadow }}>{p.display_name || "Pilot"}</span>
        {p.job_title && <span className="block text-sm font-medium tracking-wide truncate" style={{ color: text, textShadow: shadow }}>{p.job_title}</span>}
      </span>
    </button>
  );
}

export default function Cockpit({ embedded = false } = {}) {
  const { preferences, reload } = usePreferences();
  // "My Pilot" is the engineer/lighting framing; other profile types get a
  // more natural label for the same underlying digital-card feature.
  const PILOT_TAB_LABELS = { band: "My Artist", venue: "My Venue", manager: "My Manager" };
  const pilotTabLabel = PILOT_TAB_LABELS[accountTypeOf(preferences)] || "My Pilot";
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  // The venue / act the app is running as (job 518): the Cockpit's Logbook
  // shows only its nights. All of them (or one-venue / one-act accounts):
  // everything, as before.
  const viewVenues = useVenues();
  const viewActs = useActs();
  const viewType = accountTypeOf(preferences);
  const viewing = viewType === "venue" && viewVenues.multi && viewVenues.currentVenue ? { kind: "venue", name: viewVenues.currentVenue.name }
    : (viewType === "manager" || viewType === "band") && viewActs.multi && viewActs.current ? { kind: "act", name: viewActs.current } : null;
  const viewingKey = viewing ? `${viewing.kind}:${viewing.name}` : "";
  // The card follows the venue / act being viewed (job 530): its own card,
  // own share link. All together, or one-venue / one-act accounts: your own.
  const viewingEntityId = viewing?.kind === "venue" ? viewVenues.currentVenue?.id
    : viewing?.kind === "act" ? (viewActs.acts.find((a) => norm(a.name) === norm(viewing.name))?.id || "") : "";
  // Tech profiles (audio / lighting) use the tech rail; everyone else the
  // company rail. Both get the one-screen desktop layout (job 74).
  const isBandSide = !NON_RAIL_TYPES.includes(accountTypeOf(preferences) || "engineer");
  // The Logbook is for techs (job 546): a venue's or act's card back is a
  // booking link now (job 532), so their Cockpit is My card + Fellow Pilots.
  const tabs = isBandSide ? TABS.filter((t) => t.id !== "logbook") : TABS;
  const [activeTabRaw, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    return tab === "logbook" || tab === "fellow" ? tab : "pilot";
  });
  const activeTab = isBandSide && activeTabRaw === "logbook" ? "pilot" : activeTabRaw;
  const [draft, setDraft] = useState(null);
  const seenPrefs = useRef(null);
  const [user, setUser] = useState(null);
  const [saving, setSaving] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [fellowPilots, setFellowPilots] = useState([]);
  const [loadingFellows, setLoadingFellows] = useState(false);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [savedToast, setSavedToast] = useState("");
  const [showBack, setShowBack] = useState(false);
  const photoInputRef = useRef(null);
  const settingsPhotoInputRef = useRef(null);
  const bgInputRef = useRef(null);
  const pageBgInputRef = useRef(null);
  const walletIconInputRef = useRef(null);
  const [cropFile, setCropFile] = useState(null);
  const [cropTarget, setCropTarget] = useState(null);
  const [wallets, setWallets] = useState([]);
  const [activeWalletId, setActiveWalletId] = useState(null);
  const [openWalletId, setOpenWalletId] = useState(null);
  const [walletView, setWalletView] = useState("all");
  const [showStarredMenu, setShowStarredMenu] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [editingWalletId, setEditingWalletId] = useState(null);
  const [confirmDeleteWalletId, setConfirmDeleteWalletId] = useState(null);
  const [deletingWallet, setDeletingWallet] = useState(false);
  const [walletForm, setWalletForm] = useState({ name: "", color: "#8CFF3D", icon: "wallet", icon_image_url: "", city: "", state: "" });
  const [savingWallet, setSavingWallet] = useState(false);
  const [logbookMonths, setLogbookMonths] = useState([]);
  const [logbookAllMonths, setLogbookAllMonths] = useState([]);
  const [selectedLogbookMonth, setSelectedLogbookMonth] = useState("");
  const [monthSelectOpen, setMonthSelectOpen] = useState(false);
  const [monthSettings, setMonthSettings] = useState({ background_url: "", blur: 0, overlay_darkness: 0.5, text_color: "#ffffff" });
  const [loadingLogbookTab, setLoadingLogbookTab] = useState(false);
  const [savingMonthSettings, setSavingMonthSettings] = useState(false);
  const [logbookBio, setLogbookBio] = useState("");
  const [coverSettings, setCoverSettings] = useState({ background_url: "", blur: 0, overlay_darkness: 0.5, text_color: "#ffffff" });
  const [savingCover, setSavingCover] = useState(false);
  const [logbookCropFile, setLogbookCropFile] = useState(null);
  const [logbookCropTarget, setLogbookCropTarget] = useState(null);
  // Desktop Logbook preview: which page it shows, the full show rows behind
  // it, and the stamp a viewer clicked.
  const [logbookPreview, setLogbookPreview] = useState("cover");
  const [logbookShows, setLogbookShows] = useState([]);
  // Desktop month strip: shows still ahead, and every month page already saved.
  const [logbookBookedShows, setLogbookBookedShows] = useState([]);
  const [logbookSettingsMap, setLogbookSettingsMap] = useState({});
  const [previewShow, setPreviewShow] = useState(null);
  const [showAddIdModal, setShowAddIdModal] = useState(false);
  const [addIdLink, setAddIdLink] = useState("");
  const [addIdError, setAddIdError] = useState("");
  const [savingId, setSavingId] = useState(false);
  const [viewingCard, setViewingCard] = useState(null);
  const [viewingCardBack, setViewingCardBack] = useState(false);

  const openViewingCard = (p) => {
    setViewingCard(p);
    setViewingCardBack(false);
    if (p.pilot_user_id) {
      supabase
        .from("user_preferences")
        .select("custom_link_url")
        .eq("user_id", p.pilot_user_id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setViewingCard((prev) => (prev && prev.id === p.id ? { ...prev, custom_link_url: data.custom_link_url } : prev));
          }
        });
    }
  };

  const frontDrag = useRef({ dragging: false, startX: 0, moved: false, offset: 0 });
  const justActivatedRef = useRef(0);
  const [frontOffset, setFrontOffset] = useState(0);

  const showPill = (msg) => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast(""), 1000);
  };

  // Warm up the booking portal so flipping the card to its back is instant (job 542).
  useEffect(() => { preloadPortal(user?.id || "pilot"); }, [user?.id]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data?.user || null));
  }, []);

  useEffect(() => {
    if (!preferences) return undefined;
    if (!viewingEntityId) {
      // A newer copy (saved on the other device): keep the card edits made here on top.
      const seen = seenPrefs.current;
      setDraft((cur) => (cur && seen && cur !== seen && !cur.entity_id ? rebase(preferences, seen, cur) : preferences));
      seenPrefs.current = preferences;
      return undefined;
    }
    let off = false;
    setDraft(null);
    loadEntityCard(viewing.kind, viewingEntityId, preferences)
      .then((c) => { if (!off) setDraft(c || preferences); })
      .catch((e) => { console.error(e); if (!off) setDraft(preferences); });
    return () => { off = true; };
  }, [preferences, viewingEntityId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (activeTab === "fellow" && user) {
      setLoadingFellows(true);
      Promise.all([
        supabase.from("fellow_pilots").select("*").eq("owner_id", user.id).order("saved_at", { ascending: false }),
        supabase.from("wallets").select("*").eq("owner_id", user.id).order("created_at", { ascending: false }),
      ]).then(([fellowsRes, walletsRes]) => {
        if (fellowsRes.error) console.error(fellowsRes.error);
        else setFellowPilots(fellowsRes.data || []);
        if (walletsRes.error) console.error(walletsRes.error);
        else setWallets(walletsRes.data || []);
        setLoadingFellows(false);
      });
    }
  }, [activeTab, user]);

  // Scrolling past an expanded wallet returns to the main stacked view,
  // similar to Apple Wallet's scroll-to-deselect behavior.
  useEffect(() => {
    if (!activeWalletId) return;
    const handleScroll = () => setActiveWalletId(null);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [activeWalletId]);

  // Land fresh on the wallet stack every time this tab is entered, rather
  // than leaving a previously-opened wallet stuck expanded.
  useEffect(() => {
    if (activeTab === "fellow") {
      setOpenWalletId(null);
      setActiveWalletId(null);
    }
  }, [activeTab]);

  // Browser/phone back navigation doesn't trigger the tab click handler
  // above, so catch it separately here.
  useEffect(() => {
    const handlePopState = () => {
      setOpenWalletId(null);
      setActiveWalletId(null);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const openCreateWalletModal = () => {
    setEditingWalletId(null);
    setWalletForm({ name: "", color: "#8CFF3D", icon: "wallet", icon_image_url: "", city: "", state: "" });
    setShowWalletModal(true);
  };

  const openEditWalletModal = (w) => {
    setEditingWalletId(w.id);
    setWalletForm({ name: w.name, color: w.color, icon: w.icon || "wallet", icon_image_url: w.icon_image_url || "", city: w.city || "", state: w.state || "" });
    setShowWalletModal(true);
  };

  const saveWallet = async () => {
    if (!user || !walletForm.name.trim()) return;
    setSavingWallet(true);
    try {
      const payload = {
        name: walletForm.name.trim(),
        color: walletForm.color,
        icon: walletForm.icon,
        icon_image_url: walletForm.icon_image_url || null,
        city: walletForm.city || null,
        state: walletForm.state || null,
      };
      if (editingWalletId) {
        const { data, error } = await supabase.from("wallets").update(payload).eq("id", editingWalletId).select().single();
        if (error) throw error;
        setWallets((prev) => prev.map((w) => (w.id === editingWalletId ? data : w)));
      } else {
        const { data, error } = await supabase.from("wallets").insert({ owner_id: user.id, ...payload }).select().single();
        if (error) throw error;
        setWallets((prev) => [data, ...prev]);
        setActiveWalletId(data.id);
      }
      setShowWalletModal(false);
    } catch (e) {
      console.error(e);
      showPill("Error saving wallet");
    }
    setSavingWallet(false);
  };

  const deleteWallet = async () => {
    if (!confirmDeleteWalletId) return;
    setDeletingWallet(true);
    try {
      const { error } = await supabase.from("wallets").delete().eq("id", confirmDeleteWalletId);
      if (error) throw error;
      setWallets((prev) => prev.filter((w) => w.id !== confirmDeleteWalletId));
      setFellowPilots((prev) => prev.map((p) => (p.wallet_id === confirmDeleteWalletId ? { ...p, wallet_id: null } : p)));
      if (activeWalletId === confirmDeleteWalletId) setActiveWalletId(null);
      if (openWalletId === confirmDeleteWalletId) setOpenWalletId(null);
      setShowWalletModal(false);
      setConfirmDeleteWalletId(null);
    } catch (e) {
      console.error(e);
      showPill("Error deleting wallet");
    }
    setDeletingWallet(false);
  };

  useEffect(() => {
    if (activeTab === "logbook" && user) {
      setLoadingLogbookTab(true);
      Promise.all([
        // All owned shows: the Logbook itself only uses the done ones, but the
        // desktop month editor also lets you set up months that are still ahead.
        supabase.from("shows").select("*").eq("owner_id", user.id),
        // Linked gigs (shows someone else owns, shared with this account) also
        // belong in the logbook - important for account types whose logbook is
        // mostly or entirely gigs they were linked to rather than shows they
        // own outright.
        supabase.from("linked_gigs").select("share_token").eq("user_id", user.id).eq("archived", false),
        supabase.from("user_preferences").select("logbook_bio").eq("user_id", user.id).maybeSingle(),
        supabase.from("logbook_month_settings").select("*").eq("user_id", user.id).eq("month_key", "__cover__").maybeSingle(),
        supabase.from("logbook_month_settings").select("*").eq("user_id", user.id),
      ]).then(async ([showsRes, linkedRes, bioRes, coverRes, allSettingsRes]) => {
        if (showsRes.error) console.error(showsRes.error);
        if (linkedRes.error) console.error(linkedRes.error);
        const owned = showsRes.data || [];
        // Other people's shows come through the crew-link lookup, never
        // straight from the shows table.
        const linkedDetails = await Promise.all(
          (linkedRes.data || []).map(async (l) => {
            const { data } = await supabase.rpc("get_shared_gig", { p_token: l.share_token });
            return data ? { ...data, share_token: l.share_token, is_linked: true } : null;
          })
        );
        const mineOnly = (list) => (viewing ? list.filter((g) => belongsTo(g, viewing)) : list);
        const linked = mineOnly(linkedDetails.filter(Boolean));
        const ownedAll = owned;
        const doneShows = [...mineOnly(ownedAll), ...linked].filter((s) => s.done);
        const monthsOf = (list) => [...new Set(list.map((s) => s.date?.slice(0, 7)).filter(Boolean))].sort().reverse();
        // This month is always there (job 217), even before its first show is
        // done, so a new month's page can be set up (the "New month" reminder
        // on Home points here).
        const nowD = new Date();
        const thisMonth = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}`;
        const withThisMonth = (list) => (list.includes(thisMonth) ? list : [...list, thisMonth].sort().reverse());
        const months = withThisMonth(monthsOf(doneShows));
        // Desktop month editor: every month with a show, done or not, plus this month.
        const allMonths = withThisMonth(monthsOf([...mineOnly(ownedAll), ...linked]));
        setLogbookShows(doneShows);
        // Tonight's event stays with the booked ones even once it's marked done (job 569).
        const todayLocal = showDayISO();
        setLogbookBookedShows([...mineOnly(ownedAll), ...linked].filter((s) => !s.done || (s.date && s.date >= todayLocal)));
        const settingsMap = {};
        (allSettingsRes.data || []).forEach((m) => { if (m.month_key !== "__cover__") settingsMap[m.month_key] = m; });
        setLogbookSettingsMap(settingsMap);
        setLogbookMonths(months);
        setLogbookAllMonths(allMonths);
        setSelectedLogbookMonth((prev) => prev || months[0] || allMonths[0] || "");
        setLogbookBio(bioRes.data?.logbook_bio || "");
        setCoverSettings(coverRes.data || { background_url: "", blur: 0, overlay_darkness: 0.5, text_color: "#ffffff" });
        setLoadingLogbookTab(false);
      });
    }
  }, [activeTab, user, viewingKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedLogbookMonth || !user) return;
    supabase
      .from("logbook_month_settings")
      .select("*")
      .eq("user_id", user.id)
      .eq("month_key", selectedLogbookMonth)
      .maybeSingle()
      .then(({ data }) => {
        setMonthSettings(data || { background_url: "", blur: 0, overlay_darkness: 0.5, text_color: "#ffffff" });
      });
  }, [selectedLogbookMonth, user]);

  const handleLogbookFileSelected = (e, target) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setLogbookCropFile(file);
    setLogbookCropTarget(target);
  };

  const handleLogbookCropped = async (blob) => {
    const target = logbookCropTarget;
    setLogbookCropFile(null);
    setLogbookCropTarget(null);
    if (!user) return;
    try {
      const filePath = `${user.id}/${target}_${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage.from("logbook-backgrounds").upload(filePath, blob, { contentType: "image/jpeg" });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from("logbook-backgrounds").getPublicUrl(filePath);
      if (target === "cover") setCoverSettings((s) => ({ ...s, background_url: urlData.publicUrl }));
      else setMonthSettings((s) => ({ ...s, background_url: urlData.publicUrl }));
    } catch (err) {
      console.error(err);
      showPill("Error uploading background");
    }
  };

  const saveMonthSettings = async () => {
    if (!user || !selectedLogbookMonth) return;
    setSavingMonthSettings(true);
    try {
      const { error } = await supabase.from("logbook_month_settings").upsert(
        {
          user_id: user.id,
          month_key: selectedLogbookMonth,
          background_url: monthSettings.background_url || null,
          blur: monthSettings.blur ?? 0,
          overlay_darkness: monthSettings.overlay_darkness ?? 0.5,
          text_color: monthSettings.text_color || "#ffffff",
        },
        { onConflict: "user_id,month_key" }
      );
      if (error) throw error;
      setLogbookSettingsMap((m) => ({ ...m, [selectedLogbookMonth]: { ...monthSettings, month_key: selectedLogbookMonth } }));
      showPill("Saved");
    } catch (err) {
      console.error(err);
      showPill("Error saving");
    }
    setSavingMonthSettings(false);
  };

  const saveCoverSettings = async () => {
    if (!user) return;
    setSavingCover(true);
    try {
      const { error: bioError } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, logbook_bio: logbookBio }, { onConflict: "user_id" });
      if (bioError) throw bioError;

      const { error: coverError } = await supabase.from("logbook_month_settings").upsert(
        {
          user_id: user.id,
          month_key: "__cover__",
          background_url: coverSettings.background_url || null,
          blur: coverSettings.blur ?? 0,
          overlay_darkness: coverSettings.overlay_darkness ?? 0.5,
          text_color: coverSettings.text_color || "#ffffff",
        },
        { onConflict: "user_id,month_key" }
      );
      if (coverError) throw coverError;
      showPill("Saved");
    } catch (err) {
      console.error(err);
      showPill("Error saving");
    }
    setSavingCover(false);
  };

  const toggleStarWallet = async (w) => {
    const newVal = !w.starred;
    setWallets((prev) => prev.map((x) => (x.id === w.id ? { ...x, starred: newVal } : x)));
    const { error } = await supabase.from("wallets").update({ starred: newVal }).eq("id", w.id);
    if (error) console.error(error);
  };

  const visibleWallets = walletView === "starred_wallets" ? wallets.filter((w) => w.starred) : wallets;
  const starredPilots = fellowPilots.filter((p) => p.starred);

  const { stackedWallets, stackHeight } = (() => {
    let runningTop = 0;
    const preFlip = visibleWallets.map((w, i) => {
      const isActive = w.id === activeWalletId;
      const item = { ...w, top: runningTop, isActive, z: isActive ? 999 : visibleWallets.length - i };
      runningTop += isActive ? 200 : 60;
      return item;
    });
    const lastItem = preFlip[preFlip.length - 1];
    const totalHeight = lastItem ? lastItem.top + (lastItem.isActive ? 170 : 72) : 0;
    const flipped = preFlip.map((item) => ({
      ...item,
      top: totalHeight - item.top - (item.isActive ? 170 : 72),
    }));
    return { stackedWallets: flipped, stackHeight: totalHeight };
  })();

  const onFrontPointerDown = (e) => {
    if (e.target.closest("button")) return;
    frontDrag.current.dragging = true;
    frontDrag.current.startX = e.clientX;
    frontDrag.current.moved = false;
    frontDrag.current.offset = 0;
  };
  const onFrontPointerMove = (e) => {
    if (!frontDrag.current.dragging) return;
    const delta = e.clientX - frontDrag.current.startX;
    if (Math.abs(delta) > 12) frontDrag.current.moved = true;
    const clamped = Math.min(0, delta);
    frontDrag.current.offset = clamped;
    setFrontOffset(clamped);
  };
  const onFrontPointerUp = (e, w) => {
    if (e?.target?.closest("button")) return;
    frontDrag.current.dragging = false;
    if (Date.now() - justActivatedRef.current < 350) {
      frontDrag.current.offset = 0;
      setFrontOffset(0);
      return;
    }
    if (frontDrag.current.offset < -70) {
      setOpenWalletId(w.id);
    } else if (!frontDrag.current.moved) {
      setActiveWalletId(null);
    }
    frontDrag.current.offset = 0;
    setFrontOffset(0);
  };

  const openedWallet = wallets.find((w) => w.id === openWalletId);
  const openedWalletPilots = openWalletId ? fellowPilots.filter((p) => p.wallet_id === openWalletId) : [];

  const openAddIdModal = () => {
    setAddIdLink("");
    setAddIdError("");
    setShowAddIdModal(true);
  };

  const addIdFromLink = async () => {
    if (!user || !openWalletId || !addIdLink.trim()) return;
    setSavingId(true);
    setAddIdError("");
    try {
      let token = addIdLink.trim();
      const match = token.match(/\/pilot\/([a-zA-Z0-9-]+)/);
      if (match) token = match[1];

      const { data: cardRows, error: cardError } = await supabase.rpc("get_pilot_card_by_token", { p_token: token });
      if (cardError || !cardRows || cardRows.length === 0) {
        setAddIdError("Couldn't find a Pilot ID at that link.");
        setSavingId(false);
        return;
      }
      const card = cardRows[0];

      const { data, error } = await supabase
        .from("fellow_pilots")
        .insert({
          owner_id: user.id,
          pilot_user_id: card.user_id,
          wallet_id: openWalletId,
          display_name: card.display_name,
          job_title: card.job_title,
          contact_email: card.contact_email,
          contact_phone: card.contact_phone,
          profile_photo_url: card.profile_photo_url,
          card_bg_color: card.card_bg_color,
          card_bg_image_url: card.card_bg_image_url,
          card_text_color: card.card_text_color,
          soundwave_template: card.soundwave_template,
          card_share_token: token,
          custom_link_url: card.custom_link_url,
        })
        .select()
        .single();
      if (error) throw error;
      setFellowPilots((prev) => [data, ...prev]);
      setShowAddIdModal(false);
    } catch (e) {
      console.error(e);
      showPill("Error adding ID");
    }
    setSavingId(false);
  };

  const update = (field, val) => setDraft((d) => ({ ...d, [field]: val }));

  const savePilotCard = async () => {
    if (!user || !draft) return;
    setSaving(true);
    if (draft.entity_id) {
      try {
        await saveEntityCard(draft);
        showPill("Card saved ✓");
      } catch (e) {
        console.error(e);
        showPill("Error saving");
      }
      setSaving(false);
      return;
    }
    try {
      // Only what changed here (cross-device audit).
      const rest = prefsChanges(preferences, draft);
      const { error } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, ...rest }, { onConflict: "user_id" });
      if (error) throw error;
      // A new background is the profile's banner everywhere (job 517).
      if ("card_bg_image_url" in rest) {
        shareBanner(rest.card_bg_image_url || null, { from: "card" }).catch((e) => console.error(e));
      }
      await reload();
      showPill("Pilot card saved ✓");
    } catch (e) {
      console.error(e);
      showPill("Error saving");
    }
    setSaving(false);
  };

  const uploadBackgroundDirectly = async (file) => {
    if (!user) return;
    try {
      const filePath = `${user.id}/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage.from("card-backgrounds").upload(filePath, file, { contentType: "image/gif" });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from("card-backgrounds").getPublicUrl(filePath);
      update("card_bg_image_url", urlData.publicUrl);
    } catch (e) {
      console.error(e);
      showPill("Error uploading GIF");
    }
  };

  const uploadPageBackground = async (file) => {
    if (!user) return;
    try {
      const filePath = `${user.id}/${Date.now()}_page_${file.name}`;
      const { error: uploadError } = await supabase.storage.from("card-backgrounds").upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from("card-backgrounds").getPublicUrl(filePath);
      update("page_bg_image_url", urlData.publicUrl);
    } catch (e) {
      console.error(e);
      showPill("Error uploading page background");
    }
  };

  const handleFileSelected = (e, target) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    // GIFs skip the crop tool entirely — cropping draws to a canvas, which
    // only captures a single static frame and would strip the animation.
    if (target === "background" && file.type === "image/gif") {
      uploadBackgroundDirectly(file);
      return;
    }
    setCropFile(file);
    setCropTarget(target);
  };

  const handleCropped = async (blob) => {
    const target = cropTarget;
    setCropFile(null);
    setCropTarget(null);
    if (!user) return;

    if (target === "wallet-icon") {
      try {
        const filePath = `${user.id}/${Date.now()}_wallet_icon.jpg`;
        const { error: uploadError } = await supabase.storage.from("wallet-icons").upload(filePath, blob, { contentType: "image/jpeg" });
        if (uploadError) throw uploadError;
        const { data: urlData } = supabase.storage.from("wallet-icons").getPublicUrl(filePath);
        setWalletForm((f) => ({ ...f, icon_image_url: urlData.publicUrl }));
      } catch (e) {
        console.error(e);
        showPill("Error uploading icon");
      }
      return;
    }

    const bucket = target === "photo" ? "profile-photos" : "card-backgrounds";
    const field = target === "photo" ? "profile_photo_url" : "card_bg_image_url";
    try {
      const filePath = `${user.id}/${Date.now()}_cropped.jpg`;
      const { error: uploadError } = await supabase.storage.from(bucket).upload(filePath, blob, { contentType: "image/jpeg" });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(filePath);
      update(field, urlData.publicUrl);
    } catch (e) {
      console.error(e);
      showPill(target === "photo" ? "Error uploading photo" : "Error uploading background");
    }
  };

  const [showShareMenu, setShowShareMenu] = useState(false);

  const copyShareLink = () => {
    if (!draft?.card_share_token) return;
    copyLater(shortenUrl(`/pilot/${draft.card_share_token}`));
    setShareCopied(true);
    setShowShareMenu(false);
    setTimeout(() => setShareCopied(false), 1500);
  };

  const shareViaSheet = async () => {
    if (!draft?.card_share_token) return;
    const url = await shortenUrl(`/pilot/${draft.card_share_token}`);
    setShowShareMenu(false);
    if (navigator.share) {
      try {
        await navigator.share({ title: draft.entity_id ? `${draft.display_name} card` : `${draft.display_name || "My"} Pilot ID`, url });
      } catch (e) {
        // user cancelled the native share sheet — nothing to do
      }
    }
  };

  const removeFellowPilot = async (id) => {
    const { error } = await supabase.from("fellow_pilots").delete().eq("id", id);
    if (error) {
      console.error(error);
      return;
    }
    setFellowPilots((prev) => prev.filter((p) => p.id !== id));
  };

  const toggleStarPilot = async (p) => {
    const newVal = !p.starred;
    setFellowPilots((prev) => prev.map((x) => (x.id === p.id ? { ...x, starred: newVal } : x)));
    const { error } = await supabase.from("fellow_pilots").update({ starred: newVal }).eq("id", p.id);
    if (error) console.error(error);
  };

  const handleLogout = async () => {
    await signOutCurrent();
  };

  const lastRatingDate = draft?.last_rating_date ? new Date(draft.last_rating_date) : null;
  const daysSinceRating = lastRatingDate ? (Date.now() - lastRatingDate.getTime()) / (1000 * 60 * 60 * 24) : 999;
  const canRate = daysSinceRating >= 30;

  const submitRating = async () => {
    if (!user || !draft) return;
    setRatingSubmitting(true);
    try {
      const { error: ratingError } = await supabase.from("app_ratings").insert({
        rating,
        comment: ratingComment,
        user_email: user.email || "",
        submitted_at: new Date().toISOString(),
      });
      if (ratingError) throw ratingError;

      const now = new Date().toISOString();
      const rest = draft.entity_id ? {} : prefsChanges(preferences, draft);
      const { data: updated, error: prefsError } = await supabase
        .from("user_preferences")
        .upsert({ user_id: user.id, ...rest, last_rating_date: now }, { onConflict: "user_id" })
        .select()
        .single();
      if (prefsError) throw prefsError;

      if (!draft.entity_id) setDraft(updated);
      setRating(0);
      setRatingComment("");
      showPill("Thanks for your feedback! ⭐");
    } catch (e) {
      console.error(e);
      showPill("Error saving feedback");
    }
    setRatingSubmitting(false);
  };

  if (!draft) {
    return (
      <div className={embedded ? "py-20 flex items-center justify-center" : "min-h-screen bg-[#0d0d0d] flex items-center justify-center"}>
        <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
      </div>
    );
  }

  const textColor = draft.card_text_color || "#FFFFFF";

  // Pieces shared by the phone layout and the desktop layout below.
  // The back of a venue's or an act's card is a booking link (job 532): your
  // preview shows it as others will see it. Techs keep the logbook.
  const ownKind = draft?.entity_kind === "venue" ? "venue" : draft?.entity_kind === "artist" ? "act"
    : viewType === "venue" ? "venue" : viewType === "manager" || viewType === "band" ? "act" : "tech";
  const ownVenue = (viewVenues.currentVenue || viewVenues.venues[0])?.data || {};
  const ownVenueLine = [venueTypeLabel(ownVenue), ownVenue.capacity ? `cap ${ownVenue.capacity}` : "", [ownVenue.city, ownVenue.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const cardFace = (
            showBack && ownKind !== "tech" ? (
              <CardBookingBack
                kind={ownKind}
                style={draft.soundwave_template}
                seed={user?.id || "pilot"}
                name={draft.display_name || "Your name"}
                title={ownKind === "act" ? "Others tap this to book a date with you" : "Others tap this to book a date at your venue"}
                shadow="shadow-xl"
              />
            ) : showBack ? (
              <div
                onClick={() => navigate("/logbook")}
                className="w-full rounded-3xl overflow-hidden shadow-xl border border-[#222] aspect-[16/10] flex items-center justify-center cursor-pointer p-8"
                style={{ backgroundColor: (SOUNDWAVE_TEMPLATES[draft.soundwave_template] || SOUNDWAVE_TEMPLATES.black).bg }}
                title="Open Logbook"
              >
                <div className="w-2/3 max-w-[220px] h-14">
                  <Soundwave
                    seed={user?.id || "pilot"}
                    color={(SOUNDWAVE_TEMPLATES[draft.soundwave_template] || SOUNDWAVE_TEMPLATES.black).wave}
                  />
                </div>
              </div>
            ) : (
              <div
                onClick={() => bgInputRef.current?.click()}
                className="w-full rounded-3xl overflow-hidden shadow-xl border border-[#222] aspect-[16/10] relative flex flex-col justify-end p-6 cursor-pointer"
                style={{
                  backgroundColor: draft.card_bg_color || "#111111",
                  backgroundImage: draft.card_bg_image_url ? `url(${draft.card_bg_image_url})` : undefined,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
                {draft.card_bg_image_url ? (
                  <button
                    onClick={(e) => { e.stopPropagation(); update("card_bg_image_url", ""); }}
                    className="absolute top-3 right-3 z-20 w-6 h-6 rounded-full bg-black/50 text-white/80 hover:text-white hover:bg-black/70 flex items-center justify-center text-xs"
                    title="Remove background image, use solid color"
                  >
                    ✕
                  </button>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-12 h-12 rounded-full bg-white/10 border-2 border-white/30 active:border-[#8CFF3D] active:bg-[#8CFF3D]/10 flex items-center justify-center transition-colors">
                      <Plus className="w-6 h-6 text-white/50 active:text-[#8CFF3D]" />
                    </div>
                  </div>
                )}
                <div className="relative z-10 flex items-center gap-3 mb-3">
                  <div
                    onClick={(e) => { e.stopPropagation(); photoInputRef.current?.click(); }}
                    className="w-14 h-14 rounded-full bg-white/10 border-2 flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                    style={{ borderColor: textColor }}
                  >
                    {draft.profile_photo_url ? (
                      <img src={draft.profile_photo_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-6 h-6" style={{ color: textColor }} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-xl tracking-wide truncate" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>{draft.display_name || "Your Name"}</p>
                    {draft.job_title && (
                      <p className="text-base font-medium tracking-wide truncate flex items-center gap-2" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                        <Briefcase className="w-4 h-4 shrink-0" /> {draft.job_title}
                      </p>
                    )}
                  </div>
                </div>
                <div className="relative z-10 space-y-1.5">
                  {draft.contact_email && (
                    <p className="text-sm font-medium tracking-wide flex items-center gap-2" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                      <Mail className="w-4 h-4 shrink-0" /> {draft.contact_email}
                    </p>
                  )}
                  {draft.contact_phone && (
                    <p className="text-sm font-medium tracking-wide flex items-center gap-2" style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                      <Phone className="w-4 h-4 shrink-0" /> {draft.contact_phone}
                    </p>
                  )}
                  {draft.custom_link_url && (
                    <a
                      href={draft.custom_link_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-sm font-medium tracking-wide flex items-center gap-2 hover:underline"
                      style={{ color: textColor, textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" /> Visit Link
                    </a>
                  )}
                </div>
              </div>
            )
  );

  const cardInputs = (
<>
            <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFileSelected(e, "photo")} />
            <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFileSelected(e, "background")} />
</>
  );

  const flipButton = (
            <Button onClick={() => setShowBack(!showBack)} variant="outline" size="sm" className="w-full bg-[#8CFF3D]/10 border-[#8CFF3D]/40 text-[#8CFF3D] hover:bg-[#8CFF3D]/20 hover:text-[#8CFF3D] rounded-lg font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
              <RotateCw className="w-3.5 h-3.5 mr-2" /> Flip Card
            </Button>
  );

  const shareButton = (
            <Button
              onClick={() => setShowShareMenu(true)}
              className={`w-full transition-colors ${shareCopied ? "bg-[#8CFF3D] text-black hover:bg-[#7ae62e]" : "bg-transparent border bg-[#8CFF3D]/10 border-[#8CFF3D]/40 text-[#8CFF3D] hover:bg-[#8CFF3D]/20 hover:text-[#8CFF3D] rounded-lg font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]"}`}
            >
              {shareCopied ? <Check className="w-4 h-4 mr-2" /> : <Share2 className="w-4 h-4 mr-2" />}
              {shareCopied ? "Link Copied!" : draft.entity_id ? `Share ${draft.display_name || "this"}\u2019s card` : "Share ID"}
            </Button>
  );

  const cardSettings = (
            showBack ? (
              <div className="bg-[#111111] rounded-xl border border-[#1f1f1f] p-4 space-y-3">
                <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace] block mb-1">{ownKind === "tech" ? "Soundwave Style" : "Portal Style"}</Label>
                {/* Venues and acts: their own colour, black, white, green (jobs 536, 537). */}
                <div className={`grid ${ownKind === "tech" ? "grid-cols-3" : "grid-cols-4"} gap-2`}>
                  {Object.entries(waveStyles(ownKind)).map(([key, tpl]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => update("soundwave_template", key)}
                      aria-label={`${tpl.label} soundwave style`}
                      aria-pressed={waveStyleKey(ownKind, draft.soundwave_template) === key}
                      className={`rounded-xl border-2 overflow-hidden aspect-[4/3] flex items-center justify-center p-2 transition-all ${waveStyleKey(ownKind, draft.soundwave_template) === key ? "border-white" : "border-[#2a2a2a]"}`}
                      style={{ background: tpl.bg }}
                    >
                      {ownKind === "tech" ? <Soundwave seed={user?.id || "pilot"} color={tpl.wave} bars={16} /> : <HorizonSwatch color={tpl.wave} />}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-white/30 pt-1">{ownKind === "tech" ? "Tap the soundwave to view your work history, grouped by state and city." : ownKind === "act" ? "The back of your card is your booking portal: people tap it to book a date with you." : "The back of your card is your booking portal: acts tap it to book a date at your venue."}</p>
              </div>
            ) : (
              <div className="bg-[#111111] rounded-xl border border-[#1f1f1f] p-4 space-y-3">
                {draft.entity_id && (
                  <p className="text-[11px] leading-relaxed text-white/45 font-['IBM_Plex_Mono',monospace]">
                    <span style={{ color: draft.entity_kind === "venue" ? "#60A5FA" : "#F87171" }}>{draft.entity_kind === "venue" ? "This venue\u2019s card." : "This act\u2019s card."}</span>{" "}
                    Logo and banner are its own (tap the card to change them). Switch in Viewing as for another; All together shows your own card.
                  </p>
                )}
                <div>
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">{draft.entity_id ? "Name" : "Display Name"}</Label>
                  <Input value={draft.display_name || ""} onChange={(e) => update("display_name", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white" />
                </div>
                <div>
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">{draft.entity_id ? "Line under the name" : "Job Title"}</Label>
                  <Input value={draft.job_title || ""} onChange={(e) => update("job_title", e.target.value)} placeholder={draft.entity_id ? "e.g. Venue \u00b7 Bookings" : "e.g. FOH Engineer"} className="mt-1 bg-[#111] border-[#222] text-white" />
                </div>
                <div>
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Contact Email</Label>
                  <Input value={draft.contact_email || ""} onChange={(e) => update("contact_email", e.target.value)} className="mt-1 bg-[#111] border-[#222] text-white" />
                </div>
                <div>
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Contact Phone</Label>
                  <Input value={draft.contact_phone || ""} onChange={(e) => update("contact_phone", formatPhoneNumber(e.target.value))} className="mt-1 bg-[#111] border-[#222] text-white" />
                </div>
                <div>
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Link URL</Label>
                  <Input value={draft.custom_link_url || ""} onChange={(e) => update("custom_link_url", e.target.value)} placeholder="https://... (website, Spotify, Instagram, etc)" className="mt-1 bg-[#111] border-[#222] text-white" />
                </div>
                <div className="flex items-center gap-2">
                  <ColorPicker value={draft.card_bg_color || "#111111"} onChange={(c) => update("card_bg_color", c)} label="Background" />
                </div>
                <div className="flex items-center gap-2">
                  <ColorPicker value={draft.card_text_color || "#FFFFFF"} onChange={(c) => update("card_text_color", c)} label="Text Color" />
                </div>
                {!draft.entity_id && (
                <div className="pt-2 border-t border-[#222]">
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace] block mb-2">Page Background (behind your shared card)</Label>
                  <div className="flex items-center gap-2 mb-2">
                    <ColorPicker value={draft.page_bg_color || "#0d0d0d"} onChange={(c) => update("page_bg_color", c)} label="Color" />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Space (job 542): the Showpilot sky with drifting and shooting stars. */}
                    <button
                      type="button"
                      onClick={() => update("page_bg_image_url", draft.page_bg_image_url === SPACE_PAGE_BG ? "" : SPACE_PAGE_BG)}
                      aria-pressed={draft.page_bg_image_url === SPACE_PAGE_BG}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg border flex items-center gap-1.5 ${draft.page_bg_image_url === SPACE_PAGE_BG ? "bg-white text-black border-white" : "text-white/80 border-white/25 hover:bg-white/10"}`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />Space
                    </button>
                    <button
                      type="button"
                      onClick={() => pageBgInputRef.current?.click()}
                      className="text-xs font-semibold text-[#8CFF3D] hover:bg-[#8CFF3D]/10 px-3 py-1.5 rounded-lg border border-[#8CFF3D]/30"
                    >
                      {draft.page_bg_image_url && draft.page_bg_image_url !== SPACE_PAGE_BG ? "Change Image" : "Upload Image"}
                    </button>
                    {draft.page_bg_image_url && draft.page_bg_image_url !== SPACE_PAGE_BG && (
                      <button
                        type="button"
                        onClick={() => update("page_bg_image_url", "")}
                        className="text-xs text-white/40 hover:text-red-400"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    ref={pageBgInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) uploadPageBackground(file);
                    }}
                  />
                </div>
                )}
              </div>
            )
  );

  const saveCardButton = (
            <Button onClick={savePilotCard} disabled={saving} className="w-full bg-[#8CFF3D] text-black font-semibold hover:bg-[#9dff5c] rounded-lg shadow-[0_0_14px_#8CFF3D44] font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
              {saving ? "Saving..." : draft.entity_id ? "Save card" : "Save Pilot Card"}
            </Button>
  );

  const coverSection = (
                <div>
                  <h3 className="text-white text-[12px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace] mb-1">Cover Page</h3>
                  <p className="text-white/30 text-xs mb-3">The first thing people see when they open your Logbook</p>

                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Bio</Label>
                  <Textarea
                    value={logbookBio}
                    onChange={(e) => setLogbookBio(e.target.value)}
                    placeholder="A short bio about you and what you do..."
                    className="mt-1 bg-[#111] border-[#222] text-white min-h-[90px] mb-3"
                  />

                  <div
                    className="relative rounded-2xl overflow-hidden aspect-video border border-[#222] flex items-center justify-center bg-[#111]"
                    style={{
                      backgroundImage: coverSettings.background_url ? `url(${coverSettings.background_url})` : undefined,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                      filter: coverSettings.background_url ? `blur(${coverSettings.blur || 0}px)` : undefined,
                    }}
                  >
                    {coverSettings.background_url && (
                      <div className="absolute inset-0" style={{ backgroundColor: `rgba(0,0,0,${coverSettings.overlay_darkness ?? 0.5})` }} />
                    )}
                  </div>
                  {!coverSettings.background_url && (
                    <p className="text-white/30 text-xs text-center mt-2">No cover background set yet</p>
                  )}

                  <label className="flex items-center justify-center gap-2 py-3 mt-3 border-2 border-dashed border-[#222] rounded-xl cursor-pointer hover:border-[#8CFF3D]/30 transition-colors">
                    <Upload className="w-4 h-4 text-white/40" />
                    <span className="text-sm text-white/40">Upload Cover Photo</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogbookFileSelected(e, "cover")} />
                  </label>
                  {coverSettings.background_url && (
                    <button
                      onClick={() => setCoverSettings((s) => ({ ...s, background_url: "" }))}
                      className="w-full text-center mt-2 text-red-400/70 hover:text-red-400 text-xs font-medium"
                    >
                      Remove Cover Background
                    </button>
                  )}

                  <div className="mt-3">
                    <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Blur ({coverSettings.blur || 0}px)</Label>
                    <input
                      type="range"
                      min="0"
                      max="20"
                      value={coverSettings.blur || 0}
                      onChange={(e) => setCoverSettings((s) => ({ ...s, blur: parseInt(e.target.value) }))}
                      className="w-full mt-2 accent-[#8CFF3D]"
                    />
                  </div>
                  <div className="mt-3">
                    <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Overlay Darkness ({Math.round((coverSettings.overlay_darkness ?? 0.5) * 100)}%)</Label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={Math.round((coverSettings.overlay_darkness ?? 0.5) * 100)}
                      onChange={(e) => setCoverSettings((s) => ({ ...s, overlay_darkness: parseInt(e.target.value) / 100 }))}
                      className="w-full mt-2 accent-[#8CFF3D]"
                    />
                  </div>
                  <div className="mt-3">
                    <ColorPicker value={coverSettings.text_color || "#ffffff"} onChange={(c) => setCoverSettings((s) => ({ ...s, text_color: c }))} label="Text Color" />
                  </div>

                  <Button onClick={saveCoverSettings} disabled={savingCover} className="w-full mt-3 bg-[#8CFF3D] text-black font-semibold hover:bg-[#9dff5c] rounded-lg shadow-[0_0_14px_#8CFF3D44] font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                    {savingCover ? "Saving..." : "Save Cover Page"}
                  </Button>
                </div>
  );

  const monthSection = (
                <div className="border-t border-[#222] pt-6">
                  <h3 className="text-white text-[12px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace] mb-3">Month Pages</h3>
                  {logbookMonths.length === 0 ? (
                    <p className="text-center text-white/40 py-10 text-sm">Mark a show as Done to start customizing month pages</p>
                  ) : (
                    <>
                      <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Month</Label>
                      <Select value={selectedLogbookMonth} onValueChange={setSelectedLogbookMonth} open={monthSelectOpen} onOpenChange={setMonthSelectOpen}>
                        <SelectTrigger
                          className="mt-1 h-10 bg-[#111] border-[#222] text-white"
                          onPointerDown={(e) => {
                            if (monthSelectOpen) {
                              e.preventDefault();
                              setMonthSelectOpen(false);
                            }
                          }}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a]">
                          {logbookMonths.map((m) => (
                            <SelectItem key={m} value={m}>
                              {new Date(m + "-01T00:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <div
                        className="relative rounded-2xl overflow-hidden aspect-video border border-[#222] flex items-center justify-center bg-[#111] mt-3"
                        style={{
                          backgroundImage: monthSettings.background_url ? `url(${monthSettings.background_url})` : undefined,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                          filter: monthSettings.background_url ? `blur(${monthSettings.blur || 0}px)` : undefined,
                        }}
                      >
                        {monthSettings.background_url && (
                          <div className="absolute inset-0" style={{ backgroundColor: `rgba(0,0,0,${monthSettings.overlay_darkness ?? 0.5})` }} />
                        )}
                      </div>
                      {!monthSettings.background_url && (
                        <p className="text-white/30 text-xs text-center mt-2">No background set for this month yet</p>
                      )}

                      <label className="flex items-center justify-center gap-2 py-3 mt-3 border-2 border-dashed border-[#222] rounded-xl cursor-pointer hover:border-[#8CFF3D]/30 transition-colors">
                        <Upload className="w-4 h-4 text-white/40" />
                        <span className="text-sm text-white/40">Upload Background Photo</span>
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogbookFileSelected(e, "month")} />
                      </label>
                      {monthSettings.background_url && (
                        <button
                          onClick={() => setMonthSettings((s) => ({ ...s, background_url: "" }))}
                          className="w-full text-center mt-2 text-red-400/70 hover:text-red-400 text-xs font-medium"
                        >
                          Remove Month Background
                        </button>
                      )}

                      <div className="mt-3">
                        <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Blur ({monthSettings.blur || 0}px)</Label>
                        <input
                          type="range"
                          min="0"
                          max="20"
                          value={monthSettings.blur || 0}
                          onChange={(e) => setMonthSettings((s) => ({ ...s, blur: parseInt(e.target.value) }))}
                          className="w-full mt-2 accent-[#8CFF3D]"
                        />
                      </div>
                      <div className="mt-3">
                        <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Overlay Darkness ({Math.round((monthSettings.overlay_darkness ?? 0.5) * 100)}%)</Label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={Math.round((monthSettings.overlay_darkness ?? 0.5) * 100)}
                          onChange={(e) => setMonthSettings((s) => ({ ...s, overlay_darkness: parseInt(e.target.value) / 100 }))}
                          className="w-full mt-2 accent-[#8CFF3D]"
                        />
                      </div>
                      <div className="mt-3">
                        <ColorPicker value={monthSettings.text_color || "#ffffff"} onChange={(c) => setMonthSettings((s) => ({ ...s, text_color: c }))} label="Text Color" />
                      </div>

                      <Button onClick={saveMonthSettings} disabled={savingMonthSettings} className="w-full mt-3 bg-[#8CFF3D] text-black font-semibold hover:bg-[#9dff5c] rounded-lg shadow-[0_0_14px_#8CFF3D44] font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                        {savingMonthSettings ? "Saving..." : "Save Month Page"}
                      </Button>
                    </>
                  )}
                </div>
  );

  const overlays = (
<>
      {logbookCropFile && (
        <ImageCropModal
          file={logbookCropFile}
          shape="rect"
          aspectW={3}
          aspectH={4}
          onCancel={() => { setLogbookCropFile(null); setLogbookCropTarget(null); }}
          onCropped={handleLogbookCropped}
        />
      )}

      {showShareMenu && (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/70 px-4 pb-4 sm:pb-0" onClick={() => setShowShareMenu(false)}>
          <div className="bg-[#0d0d0d] border border-[#1f1f1f] rounded-xl p-2 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <button onClick={copyShareLink} className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-white/5 text-left">
              <Share2 className="w-4 h-4 text-[#8CFF3D]" />
              <span className="text-white text-sm font-medium">Copy Link</span>
            </button>
            {typeof navigator !== "undefined" && navigator.share && (
              <button onClick={shareViaSheet} className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl hover:bg-white/5 text-left">
                <Share2 className="w-4 h-4 text-white/60" />
                <span className="text-white text-sm font-medium">More Options...</span>
              </button>
            )}
            <button onClick={() => setShowShareMenu(false)} className="w-full text-center py-3 mt-1 text-white/40 hover:text-white text-sm border-t border-[#2a2a2a]">
              Cancel
            </button>
          </div>
        </div>
      )}

      {showWalletModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 px-4" onClick={() => setShowWalletModal(false)}>
          <div className="bg-[#0d0d0d] border border-[#1f1f1f] rounded-xl p-5 w-full max-w-sm max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-white text-[12px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace] mb-4">{editingWalletId ? "Edit Wallet" : "New Wallet"}</h3>
            <div className="space-y-3">
              <div>
                <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">Name</Label>
                <Input value={walletForm.name} onChange={(e) => setWalletForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Coachella" className="mt-1 bg-[#111] border-[#222] text-white" />
              </div>
              <div>
                <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace] mb-2 block">Photo</Label>
                {walletForm.icon_image_url ? (
                  <div className="flex items-center gap-3">
                    <img src={walletForm.icon_image_url} alt="" className="w-24 h-12 rounded-lg object-cover border border-[#2a2a2a]" />
                    <button onClick={() => setWalletForm((f) => ({ ...f, icon_image_url: "" }))} className="text-xs text-red-400 hover:underline flex items-center gap-1">
                      <X className="w-3 h-3" /> Remove
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-5 gap-2">
                    {Object.entries(WALLET_ICONS).map(([key, Icon]) => (
                      <button
                        key={key}
                        onClick={() => setWalletForm((f) => ({ ...f, icon: key }))}
                        className={`aspect-square rounded-xl flex items-center justify-center border-2 transition-all ${walletForm.icon === key ? "border-[#8CFF3D] bg-[#8CFF3D]/10" : "border-[#2a2a2a] bg-[#111]"}`}
                      >
                        <Icon className={`w-5 h-5 ${walletForm.icon === key ? "text-[#8CFF3D]" : "text-white/40"}`} />
                      </button>
                    ))}
                    <button
                      onClick={() => walletIconInputRef.current?.click()}
                      className="aspect-square rounded-xl flex items-center justify-center border-2 border-dashed border-[#2a2a2a] hover:border-[#8CFF3D]/40 text-white/30 hover:text-[#8CFF3D]"
                    >
                      <Upload className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <input ref={walletIconInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFileSelected(e, "wallet-icon")} />
              </div>
              <div className="flex items-center gap-2">
                <ColorPicker value={walletForm.color} onChange={(c) => setWalletForm((f) => ({ ...f, color: c }))} label="Color" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">City</Label>
                  <Input value={walletForm.city} onChange={(e) => setWalletForm((f) => ({ ...f, city: e.target.value }))} className="mt-1 bg-[#111] border-[#222] text-white" />
                </div>
                <div>
                  <Label className="text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]">State</Label>
                  <Select value={walletForm.state} onValueChange={(v) => setWalletForm((f) => ({ ...f, state: v }))}>
                    <SelectTrigger className="mt-1 h-10 bg-[#111] border-[#222] text-white">
                      <SelectValue placeholder="State" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#1a1a1a] border-[#2a2a2a] max-h-64 z-[10000]">
                      {US_STATES.map((s) => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <Button variant="outline" onClick={() => setShowWalletModal(false)} className="flex-1 border-[#1f1f1f] text-white/60 hover:bg-white/5 rounded-lg font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                Cancel
              </Button>
              <Button onClick={saveWallet} disabled={savingWallet || !walletForm.name.trim()} className="flex-1 bg-[#8CFF3D] text-black hover:bg-[#9dff5c] font-semibold rounded-lg shadow-[0_0_14px_#8CFF3D44] font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                {savingWallet ? "Saving..." : editingWalletId ? "Save Changes" : "Create Wallet"}
              </Button>
            </div>
            {editingWalletId && (
              <button onClick={() => setConfirmDeleteWalletId(editingWalletId)} className="w-full text-center mt-3 text-red-400/70 hover:text-red-400 text-xs font-medium">
                Delete Wallet
              </button>
            )}
          </div>
        </div>
      )}

      {confirmDeleteWalletId && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 px-4" onClick={() => setConfirmDeleteWalletId(null)}>
          <div className="bg-[#0d0d0d] border border-[#1f1f1f] rounded-xl p-5 w-full max-w-xs text-center" onClick={(e) => e.stopPropagation()}>
            <p className="text-white font-semibold text-base mb-1">Delete this wallet?</p>
            <p className="text-white/40 text-sm mb-4">Any saved IDs inside it won't be deleted — they'll just no longer be assigned to a wallet.</p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setConfirmDeleteWalletId(null)} className="flex-1 border-[#1f1f1f] text-white/60 hover:bg-white/5 rounded-lg font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                Cancel
              </Button>
              <Button onClick={deleteWallet} disabled={deletingWallet} className="flex-1 bg-red-500 text-white hover:bg-red-600">
                {deletingWallet ? "Deleting..." : "Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showAddIdModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 px-4" onClick={() => setShowAddIdModal(false)}>
          <div className="bg-[#0d0d0d] border border-[#1f1f1f] rounded-xl p-5 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-white text-[12px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace] mb-2">Add ID</h3>
            <p className="text-white/40 text-xs mb-3">Paste the Pilot ID link they shared with you.</p>
            <Input
              value={addIdLink}
              onChange={(e) => setAddIdLink(e.target.value)}
              placeholder="https://showpilot.space/pilot/..."
              className="bg-[#111] border-[#222] text-white"
            />
            {addIdError && <p className="text-red-400 text-xs mt-2">{addIdError}</p>}
            <div className="flex gap-2 mt-4">
              <Button variant="outline" onClick={() => setShowAddIdModal(false)} className="flex-1 border-[#1f1f1f] text-white/60 hover:bg-white/5 rounded-lg font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                Cancel
              </Button>
              <Button onClick={addIdFromLink} disabled={savingId || !addIdLink.trim()} className="flex-1 bg-[#8CFF3D] text-black hover:bg-[#9dff5c] font-semibold rounded-lg shadow-[0_0_14px_#8CFF3D44] font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                {savingId ? "Adding..." : "Add"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {viewingCard && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 px-4" onClick={() => setViewingCard(null)}>
          <div className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            {viewingCardBack ? (
              <div
                onClick={() => viewingCard.card_share_token && navigate(`/logbook/public?token=${viewingCard.card_share_token}`)}
                className="w-full rounded-3xl overflow-hidden shadow-2xl border border-[#222] aspect-[16/10] flex items-center justify-center p-8 cursor-pointer"
                style={{ backgroundColor: (SOUNDWAVE_TEMPLATES[viewingCard.soundwave_template] || SOUNDWAVE_TEMPLATES.black).bg }}
                title={viewingCard.card_share_token ? "View Logbook" : ""}
              >
                <div className="w-2/3 max-w-[220px] h-14">
                  <Soundwave
                    seed={viewingCard.pilot_user_id || viewingCard.id || "pilot"}
                    color={(SOUNDWAVE_TEMPLATES[viewingCard.soundwave_template] || SOUNDWAVE_TEMPLATES.black).wave}
                  />
                </div>
              </div>
            ) : (
              <div
                className="w-full rounded-3xl overflow-hidden shadow-2xl border border-[#222] aspect-[16/10] relative flex flex-col justify-end p-6"
                style={{
                  backgroundColor: viewingCard.card_bg_color || "#111111",
                  backgroundImage: viewingCard.card_bg_image_url ? `url(${viewingCard.card_bg_image_url})` : undefined,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
                <div className="relative z-10 flex items-center gap-3 mb-3">
                  <div className="w-14 h-14 rounded-full bg-white/10 border-2 flex items-center justify-center overflow-hidden shrink-0" style={{ borderColor: viewingCard.card_text_color || "#FFFFFF" }}>
                    {viewingCard.profile_photo_url ? (
                      <img src={viewingCard.profile_photo_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-6 h-6" style={{ color: viewingCard.card_text_color || "#FFFFFF" }} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-xl tracking-wide truncate" style={{ color: viewingCard.card_text_color || "#FFFFFF", textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>{viewingCard.display_name || "Pilot"}</p>
                    {viewingCard.job_title && (
                      <p className="text-base font-medium tracking-wide truncate flex items-center gap-2" style={{ color: viewingCard.card_text_color || "#FFFFFF", textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                        <Briefcase className="w-4 h-4 shrink-0" /> {viewingCard.job_title}
                      </p>
                    )}
                  </div>
                </div>
                <div className="relative z-10 space-y-1.5">
                  {viewingCard.contact_email && (
                    <p className="text-sm font-medium tracking-wide flex items-center gap-2" style={{ color: viewingCard.card_text_color || "#FFFFFF", textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                      <Mail className="w-4 h-4 shrink-0" /> {viewingCard.contact_email}
                    </p>
                  )}
                  {viewingCard.contact_phone && (
                    <p className="text-sm font-medium tracking-wide flex items-center gap-2" style={{ color: viewingCard.card_text_color || "#FFFFFF", textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}>
                      <Phone className="w-4 h-4 shrink-0" /> {viewingCard.contact_phone}
                    </p>
                  )}
                  {viewingCard.custom_link_url && (
                    <a
                      href={viewingCard.custom_link_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-sm font-medium tracking-wide flex items-center gap-2 hover:underline"
                      style={{ color: viewingCard.card_text_color || "#FFFFFF", textShadow: "0 1px 3px rgba(0,0,0,0.85), 0 0 10px rgba(0,0,0,0.45)" }}
                    >
                      <ExternalLink className="w-4 h-4 shrink-0" /> Visit Link
                    </a>
                  )}
                </div>
              </div>
            )}
            <button onClick={() => setViewingCardBack(!viewingCardBack)} className="w-full mt-3 py-2.5 rounded-xl border border-[#2a2a2a] text-white/60 hover:bg-[#161616] text-sm flex items-center justify-center gap-2">
              <RotateCw className="w-3.5 h-3.5" /> Flip Card
            </button>
            <button onClick={() => setViewingCard(null)} className="w-full mt-2 py-2.5 rounded-xl border border-[#2a2a2a] text-white/60 hover:bg-[#161616] text-sm">
              Close
            </button>
          </div>
        </div>
      )}

      {cropFile && (
        <div className="fixed inset-0 z-[999999]">
          <ImageCropModal
            file={cropFile}
            shape={cropTarget === "background" || cropTarget === "wallet-icon" ? "rect" : "circle"}
            aspectW={cropTarget === "background" ? 16 : cropTarget === "wallet-icon" ? 2 : 1}
            aspectH={cropTarget === "background" ? 10 : cropTarget === "wallet-icon" ? 1 : 1}
            onCancel={() => { setCropFile(null); setCropTarget(null); }}
            onCropped={handleCropped}
          />
        </div>
      )}
</>
  );


  // Desktop (1024px+, band side with the left rail): one screen, the same
  // three tabs across the top, each laid out in side-by-side panels instead
  // of one long scroll. Phones keep the layout below.
  if (isDesktop && !embedded) {
    const tabColor = (tabs.find((t) => t.id === activeTab) || tabs[0]).color;
    const board = { backgroundColor: "#0f0f0f", backgroundImage: "radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1.3px)", backgroundSize: "22px 22px", boxShadow: "inset 0 0 60px rgba(0,0,0,0.6)" };
    const panel = "min-h-0 flex flex-col bg-[#151515] border border-[#262626] rounded-md";
    const panelShadow = { boxShadow: "0 16px 36px rgba(0,0,0,0.6)" };
    const panelLabel = (text, sub) => (
      <div className="px-[18px] pt-4 pb-3 shrink-0 border-b border-dashed border-[#2a2a2a]">
        <div className="text-[11px] tracking-[0.12em] text-white/45 uppercase" style={{ fontFamily: SCENE_MONO }}>{text}</div>
        {sub && <div className="text-sm text-white/40 mt-1">{sub}</div>}
      </div>
    );
    const spinner = (
      <div className="flex-1 flex items-center justify-center py-16">
        <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
      </div>
    );
    const pilotTile = (p) => (
      <div key={p.id} className="bg-[#1a1a1a] rounded-lg border border-[#262626] p-2.5 min-w-0">
        <PilotBanner p={p} onOpen={() => openViewingCard(p)} />
        <div className="flex items-center justify-end gap-1 pt-1.5">
          <button onClick={() => toggleStarPilot(p)} className="p-1.5 shrink-0" style={{ color: p.starred ? "#8CFF3D" : "rgba(255,255,255,0.25)" }} title={p.starred ? "Unstar" : "Star"}>
            <Star className="w-4 h-4" fill={p.starred ? "#8CFF3D" : "none"} />
          </button>
          <button onClick={() => openViewingCard(p)} className="p-1.5 text-white/25 hover:text-[#8CFF3D] shrink-0" title="View card">
            <Eye className="w-4 h-4" />
          </button>
          <button onClick={() => removeFellowPilot(p.id)} className="p-1.5 text-white/25 hover:text-red-400 shrink-0" title="Remove">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );

    // Fellow Pilots: wallets down the left, the chosen wallet's IDs on the
    // right. Nothing chosen shows every saved ID; "Starred ID cards" shows
    // the starred ones.
    const rightPilots = openWalletId ? openedWalletPilots : walletView === "starred_pilots" ? starredPilots : fellowPilots;
    const rightTitle = openWalletId ? (openedWallet?.name || "Wallet") : walletView === "starred_pilots" ? "Starred ID cards" : "All saved IDs";
    const pickWallet = (id) => { setOpenWalletId(id); setActiveWalletId(null); };

    return (
      <div className="h-screen flex flex-col bg-[#0d0d0d] overflow-hidden" style={{ fontFamily: SCENE_FONT }}>
        {savedToast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#8CFF3D] text-black text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg animate-in fade-in slide-in-from-top-2 duration-200">
            {savedToast}
          </div>
        )}

        <div className="flex items-center gap-4 px-6 h-[84px] border-b border-[#1a1a1a] shrink-0">
          <h1 className="text-white font-bold text-3xl tracking-wide shrink-0">Cockpit</h1>
          <div className="flex items-center gap-2 ml-3">
            {tabs.map((t) => {
              const on = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setActiveTab(t.id);
                    if (t.id === "fellow") { setOpenWalletId(null); setActiveWalletId(null); }
                  }}
                  className="h-10 px-4 rounded-[20px] text-lg font-bold tracking-[0.04em] flex items-center transition-colors"
                  style={{ color: on ? "#0d0d0d" : t.color, background: on ? t.color : t.color + "20", border: `1.5px solid ${on ? t.color : t.color + "55"}`, boxShadow: on ? `0 0 14px ${t.color}55` : undefined }}
                >
                  {t.id === "pilot" ? pilotTabLabel : t.label}
                </button>
              );
            })}
          </div>
          {activeTab === "fellow" && (
            <div className="flex-1 max-w-[440px] ml-auto min-w-[300px]">
              <StatusStrip
                cells={[
                  { label: "FELLOW PILOTS", value: String(fellowPilots.length), color: "#F472B6" },
                  { label: "STARRED", value: String(fellowPilots.filter((x) => x.starred).length), color: "#FF6A00" },
                  { label: "WALLETS", value: String(wallets.length), color: "#60A5FA" },
                ]}
              />
            </div>
          )}
          {activeTab === "logbook" && (
            <p className="ml-auto text-sm text-[#FF6A00]/80" style={{ fontFamily: SCENE_MONO }}>Logbook opens from the soundwave on the back of your card</p>
          )}
          {/* Which venue / act the Cockpit follows (job 518). */}
          <ActSwitcher compact className={`shrink-0 ${activeTab === "pilot" ? "ml-auto" : "ml-3"}`} />
        </div>

        <div className="flex-1 min-h-0 mx-5 mt-3.5 mb-[18px] p-4 flex gap-5 rounded-2xl border border-[#1d1d1d] overflow-hidden" style={board}>
          {activeTab === "pilot" && (
            <>
              <div className="flex-1 min-w-0 min-h-0 overflow-y-auto flex flex-col items-center justify-center gap-4 py-2">
                <div className="w-full max-w-[640px] space-y-4">
                  {cardFace}
                  {cardInputs}
                  <div className="grid grid-cols-2 gap-3 [&>button]:h-10">
                    {flipButton}
                    {shareButton}
                  </div>
                  <p className="text-center text-xs text-white/35" style={{ fontFamily: SCENE_MONO }}>
                    {showBack ? (ownKind === "tech" ? "CLICK THE SOUNDWAVE TO OPEN YOUR LOGBOOK" : "THE BACK IS YOUR BOOKING PORTAL · PICK ITS STYLE UNDER PORTAL STYLE") : "CLICK THE CARD TO CHANGE ITS BACKGROUND · CLICK THE PHOTO TO CHANGE IT"}
                  </p>
                </div>
              </div>
              <div className={`w-[400px] shrink-0 ${panel}`} style={panelShadow}>
                {panelLabel(showBack ? "Card back" : "Card details")}
                <div className="flex-1 min-h-0 overflow-y-auto p-3.5">{cardSettings}</div>
                <div className="px-[18px] pt-3 pb-4 shrink-0 border-t border-dashed border-[#2a2a2a]">{saveCardButton}</div>
              </div>
            </>
          )}

          {activeTab === "fellow" && (
            <>
              <div className={`w-[340px] shrink-0 ${panel}`} style={panelShadow}>
                <div className="px-3.5 pt-3.5 pb-3 shrink-0 flex items-center justify-between gap-2 border-b border-dashed border-[#2a2a2a]">
                  <div className="flex gap-1 bg-[#111] rounded-lg p-1">
                    <button onClick={() => { setWalletView("all"); setOpenWalletId(null); }} className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${walletView !== "starred_wallets" ? "bg-[#8CFF3D] text-black" : "text-white/45 hover:text-white/70"}`}>All</button>
                    <button onClick={() => setWalletView("starred_wallets")} className={`px-3 py-1.5 rounded text-xs font-medium transition-all flex items-center gap-1 ${walletView === "starred_wallets" ? "bg-[#8CFF3D] text-black" : "text-white/45 hover:text-white/70"}`}>
                      <Star className="w-3 h-3" fill={walletView === "starred_wallets" ? "currentColor" : "none"} /> Starred
                    </button>
                  </div>
                  <button onClick={openCreateWalletModal} className="h-9 px-3 rounded-lg bg-[#8CFF3D]/15 text-[#8CFF3D] text-sm font-semibold flex items-center gap-1.5 hover:bg-[#8CFF3D]/25 transition-colors" title="New wallet">
                    <Plus className="w-4 h-4" /> Wallet
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                  <button
                    onClick={() => { setOpenWalletId(null); setWalletView(walletView === "starred_pilots" ? "all" : walletView); }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-colors"
                    style={{ borderColor: !openWalletId && walletView !== "starred_pilots" ? "#F472B6" : "#262626", background: !openWalletId && walletView !== "starred_pilots" ? "#F472B61f" : "#1a1a1a" }}
                  >
                    <span className="text-white font-semibold text-sm flex items-center gap-2"><Users className="w-4 h-4 text-[#F472B6]" /> All saved IDs</span>
                    <span className="text-xs text-white/50" style={{ fontFamily: SCENE_MONO }}>{fellowPilots.length}</span>
                  </button>
                  <button
                    onClick={() => { setOpenWalletId(null); setWalletView("starred_pilots"); }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-colors"
                    style={{ borderColor: !openWalletId && walletView === "starred_pilots" ? "#FF6A00" : "#262626", background: !openWalletId && walletView === "starred_pilots" ? "#FF6A001f" : "#1a1a1a" }}
                  >
                    <span className="text-white font-semibold text-sm flex items-center gap-2"><Star className="w-4 h-4 text-[#FF6A00]" /> Starred ID cards</span>
                    <span className="text-xs text-white/50" style={{ fontFamily: SCENE_MONO }}>{starredPilots.length}</span>
                  </button>
                  <div className="text-[10px] tracking-[0.12em] text-white/40 pt-2 pb-0.5 px-1" style={{ fontFamily: SCENE_MONO }}>WALLETS</div>
                  {loadingFellows ? spinner : visibleWallets.length === 0 ? (
                    <div className="text-center py-10">
                      <Wallet className="w-8 h-8 text-white/15 mx-auto mb-2" />
                      <p className="text-white/40 text-sm">{walletView === "starred_wallets" ? "No starred wallets" : "No wallets yet"}</p>
                    </div>
                  ) : visibleWallets.map((w) => {
                    const Icon = WALLET_ICONS[w.icon] || Wallet;
                    const hasPhoto = !!w.icon_image_url;
                    const idCount = fellowPilots.filter((p) => p.wallet_id === w.id).length;
                    const on = openWalletId === w.id;
                    return (
                      <div
                        key={w.id}
                        onClick={() => pickWallet(w.id)}
                        className="relative rounded-xl px-4 py-3 cursor-pointer overflow-hidden transition-all"
                        style={{
                          height: 92,
                          background: hasPhoto ? `#111 url(${w.icon_image_url}) center / cover no-repeat` : `linear-gradient(135deg, ${w.color}, ${w.color}99)`,
                          outline: on ? "2px solid #fff" : "none",
                          outlineOffset: 2,
                          boxShadow: on ? `0 0 18px ${w.color}88` : "0 6px 16px rgba(0,0,0,0.4)",
                        }}
                      >
                        {hasPhoto && <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.15), rgba(0,0,0,0.7))" }} />}
                        <div className="relative z-10 flex items-start justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-2">
                            {!hasPhoto && <Icon className="w-5 h-5 text-black shrink-0" />}
                            <p className={`font-bold text-base truncate ${hasPhoto ? "text-white" : "text-black"}`}>{w.name}</p>
                          </div>
                          <div className="flex items-center shrink-0 -mr-1.5 -mt-1">
                            <button onClick={(e) => { e.stopPropagation(); openEditWalletModal(w); }} className={`p-1.5 ${hasPhoto ? "text-white/70 hover:text-white" : "text-black/50 hover:text-black"}`} title="Edit wallet">
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); toggleStarWallet(w); }} className={`p-1.5 ${hasPhoto ? "text-white/70 hover:text-white" : "text-black/50 hover:text-black"}`} title={w.starred ? "Unstar" : "Star"}>
                              <Star className="w-4 h-4" fill={w.starred ? (hasPhoto ? "#fff" : "#000") : "none"} />
                            </button>
                          </div>
                        </div>
                        {(w.city || w.state) && <p className={`relative z-10 text-xs truncate mt-0.5 ${hasPhoto ? "text-white/80" : "text-black/70"}`}>{[w.city, w.state].filter(Boolean).join(", ")}</p>}
                        <p className={`relative z-10 text-xs mt-0.5 ${hasPhoto ? "text-white/70" : "text-black/60"}`}>{idCount} ID{idCount !== 1 ? "s" : ""}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className={`flex-1 min-w-0 ${panel}`} style={panelShadow}>
                <div className="px-[18px] pt-4 pb-3 shrink-0 border-b border-dashed border-[#2a2a2a] flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[11px] tracking-[0.12em] text-white/45" style={{ fontFamily: SCENE_MONO }}>{openWalletId ? "WALLET" : "FELLOW PILOTS"}</div>
                    <div className="text-[28px] font-bold leading-[1.1] mt-0.5 text-white truncate">{rightTitle}</div>
                    <div className="text-[11px] text-white/50 mt-[3px]" style={{ fontFamily: SCENE_MONO }}>
                      {openWalletId && (openedWallet?.city || openedWallet?.state) ? `${[openedWallet.city, openedWallet.state].filter(Boolean).join(", ").toUpperCase()} · ` : ""}
                      {rightPilots.length} ID{rightPilots.length !== 1 ? "S" : ""}
                    </div>
                  </div>
                  {openWalletId && (
                    <Button onClick={openAddIdModal} variant="outline" className="shrink-0 bg-[#8CFF3D]/10 border-[#8CFF3D]/40 text-[#8CFF3D] hover:bg-[#8CFF3D]/20 hover:text-[#8CFF3D] rounded-lg font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                      <Plus className="w-4 h-4 mr-2" /> Add ID
                    </Button>
                  )}
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
                  {loadingFellows ? spinner : rightPilots.length === 0 ? (
                    <p className="text-center text-white/40 py-16 text-base">
                      {openWalletId ? "No pilots saved in this wallet yet" : walletView === "starred_pilots" ? "No starred ID cards yet" : "No saved IDs yet. Open a wallet and use Add ID to save one."}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-2.5">{rightPilots.map(pilotTile)}</div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === "logbook" && (
            loadingLogbookTab ? spinner : (() => {
              const lbLabel = "text-white/45 text-[9px] tracking-[0.14em] uppercase font-['IBM_Plex_Mono',monospace]";
              const slider = (label, value, max, onChange) => (
                <div>
                  <div className={lbLabel}>{label}</div>
                  <input type="range" min="0" max={max} value={value} onChange={(e) => onChange(parseInt(e.target.value))} className="w-full mt-1.5 accent-[#8CFF3D]" />
                </div>
              );
              const photoRow = (settings, setSettings, target, label) => (
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-center gap-2 h-10 border border-dashed border-[#2a2a2a] rounded-lg cursor-pointer hover:border-[#8CFF3D]/40 transition-colors">
                    <Upload className="w-4 h-4 text-white/40" />
                    <span className="text-sm text-white/55">{settings.background_url ? "Change photo" : label}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleLogbookFileSelected(e, target)} />
                  </label>
                  {settings.background_url && (
                    <button onClick={() => setSettings((s) => ({ ...s, background_url: "" }))} className="h-10 px-3 rounded-lg text-sm text-red-400/80 hover:text-red-400 hover:bg-red-500/10">Remove</button>
                  )}
                </div>
              );
              const lookControls = (settings, setSettings) => (
                <>
                  {slider(`Blur (${settings.blur || 0}px)`, settings.blur || 0, 20, (v) => setSettings((s) => ({ ...s, blur: v })))}
                  {slider(`Overlay darkness (${Math.round((settings.overlay_darkness ?? 0.5) * 100)}%)`, Math.round((settings.overlay_darkness ?? 0.5) * 100), 100, (v) => setSettings((s) => ({ ...s, overlay_darkness: v / 100 })))}
                  <ColorPicker value={settings.text_color || "#ffffff"} onChange={(c) => setSettings((s) => ({ ...s, text_color: c }))} label="Text Color" />
                </>
              );
              const saveBtn = (onClick, busy, text) => (
                <Button onClick={onClick} disabled={busy} className="w-full bg-[#8CFF3D] text-black font-semibold hover:bg-[#9dff5c] rounded-lg shadow-[0_0_14px_#8CFF3D44] font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px]">
                  {busy ? "Saving..." : text}
                </Button>
              );
              const monthName = (key, withYear = true) => key ? new Date(key + "-01T00:00:00").toLocaleDateString("en-US", withYear ? { month: "long", year: "numeric" } : { month: "long" }) : "";

              // The middle panel draws the logbook the way visitors see it,
              // from the settings being edited (saved or not).
              const showingMonth = logbookPreview === "month" && !!selectedLogbookMonth;
              const look = showingMonth ? monthSettings : coverSettings;
              const ink = look.text_color || "#ffffff";
              const monthShows = logbookShows.filter((s) => s.date?.startsWith(selectedLogbookMonth));
              const countBy = (list) => list.reduce((m, s) => { const k = s.date?.slice(0, 7); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
              const doneBy = countBy(logbookShows);
              const bookedBy = countBy(logbookBookedShows);
              const monthBooked = bookedBy[selectedLogbookMonth] || 0;
              const pickMonth = (key) => { setSelectedLogbookMonth(key); setPreviewShow(null); };
              const uniq = (f) => new Set(logbookShows.map(f).filter(Boolean)).size;
              const { positions } = getConstellationLayout(monthShows);
              const peek = previewShow && monthShows.find((s) => s === previewShow);

              return (
                <>
                  <div className={`flex-1 min-w-0 ${panel}`} style={panelShadow}>
                    <div className="px-4 pt-3 pb-3 shrink-0 flex items-center gap-3 border-b border-dashed border-[#2a2a2a]">
                      <span className="text-[11px] tracking-[0.12em] text-white/45 shrink-0" style={{ fontFamily: SCENE_MONO }}>PREVIEW</span>
                      <div className="flex gap-1 bg-[#111] border border-[#222] rounded-[10px] p-1">
                        {[["cover", "Cover"], ["month", "Month"]].map(([id, label]) => {
                          const on = id === "month" ? showingMonth : !showingMonth;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => { setLogbookPreview(id); setPreviewShow(null); }}
                              className={`h-8 px-4 rounded-md text-sm font-semibold transition-all ${on ? "bg-[#FF6A00] text-black shadow-[0_0_12px_#FF6A0055]" : "text-white/55 hover:text-white hover:bg-white/5"}`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {showingMonth && (() => {
                      const year = Number(selectedLogbookMonth.slice(0, 4));
                      const mm = selectedLogbookMonth.slice(5, 7);
                      const thisMonth = localISO().slice(0, 7);
                      const step = "w-8 h-8 rounded-md flex items-center justify-center text-white/60 hover:text-white hover:bg-white/5";
                      return (
                        <div className="px-4 py-2.5 shrink-0 flex items-center gap-3 border-b border-dashed border-[#2a2a2a]">
                          <div className="flex items-center shrink-0">
                            <button type="button" onClick={() => pickMonth(`${year - 1}-${mm}`)} className={step} aria-label="Previous year"><ChevronLeft className="w-4 h-4" /></button>
                            <span className="w-[52px] text-center text-white text-base font-bold" style={{ fontFamily: SCENE_MONO }}>{year}</span>
                            <button type="button" onClick={() => pickMonth(`${year + 1}-${mm}`)} className={step} aria-label="Next year"><ChevronRight className="w-4 h-4" /></button>
                          </div>
                          <div className="flex-1 min-w-0 grid grid-cols-12 gap-1">
                            {["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"].map((label, i) => {
                              const key = `${year}-${String(i + 1).padStart(2, "0")}`;
                              const done = doneBy[key] || 0;
                              const booked = bookedBy[key] || 0;
                              const designed = !!logbookSettingsMap[key];
                              const on = key === selectedLogbookMonth;
                              const tip = [monthName(key), done && `${done} finished`, booked && `${booked} booked`, designed && "page saved"].filter(Boolean).join(" · ");
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  title={tip}
                                  onClick={() => pickMonth(key)}
                                  className="h-11 min-w-0 rounded-md flex flex-col items-center justify-center gap-1 transition-colors hover:brightness-125"
                                  style={{
                                    background: on ? "#FF6A00" : "#141414",
                                    border: `1px solid ${on ? "#FF6A00" : key === thisMonth ? "#FF6A0088" : "#262626"}`,
                                    color: on ? "#0d0d0d" : "rgba(255,255,255,0.75)",
                                  }}
                                >
                                  <span className="text-[11px] font-bold tracking-[0.06em]" style={{ fontFamily: SCENE_MONO }}>{label}</span>
                                  <span className="flex items-center gap-[3px] h-[6px]">
                                    {done > 0 && <span className="w-[6px] h-[6px] rounded-full" style={{ background: on ? "#0d0d0d" : "#8CFF3D" }} />}
                                    {booked > 0 && <span className="w-[6px] h-[6px] rounded-full border" style={{ borderColor: on ? "#0d0d0d" : "#60A5FA" }} />}
                                    {designed && <span className="w-[6px] h-[6px] rounded-[1px]" style={{ background: on ? "#0d0d0d" : "#FF6A00" }} />}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="flex-1 min-h-0 p-3.5">
                      <div className="relative w-full h-full rounded-xl overflow-hidden border border-[#222] bg-[#0a0a0a]" onClick={() => setPreviewShow(null)}>
                        {look.background_url && (
                          <>
                            <div className="absolute -inset-6" style={{ backgroundImage: `url("${look.background_url}")`, backgroundSize: "cover", backgroundPosition: "center", filter: `blur(${look.blur || 0}px)` }} />
                            <div className="absolute inset-0" style={{ backgroundColor: `rgba(0,0,0,${look.overlay_darkness ?? 0.5})` }} />
                          </>
                        )}
                        {!showingMonth ? (
                          <div className="relative h-full flex flex-col items-center justify-center text-center px-8">
                            <div className="max-w-md w-full">
                              <h2 className="font-bold text-4xl tracking-tight mb-3" style={{ color: ink }}>Logbook</h2>
                              {logbookBio && <p className="text-base leading-relaxed whitespace-pre-wrap mb-8 opacity-80 line-clamp-5" style={{ color: ink }}>{logbookBio}</p>}
                              <div className="grid grid-cols-4 gap-2 mb-9">
                                {[["Shows", logbookShows.length], ["Venues", uniq((s) => s.venue)], ["Artists", uniq((s) => s.band_name)], ["Cities", uniq((s) => s.city)]].map(([k, v]) => (
                                  <div key={k} className="text-center">
                                    <p className="text-2xl font-bold" style={{ color: ink }}>{v}</p>
                                    <p className="text-white/40 text-[10px] uppercase tracking-wide">{k}</p>
                                  </div>
                                ))}
                              </div>
                              {logbookShows.length === 0 ? (
                                <p className="text-white/30 text-sm">Mark a show as Done to start your Logbook</p>
                              ) : (
                                <button onClick={(e) => { e.stopPropagation(); setLogbookPreview("month"); }} className="px-6 py-3 rounded-full bg-[#8CFF3D] text-black font-semibold text-sm hover:bg-[#7ae62e] transition-colors">Enter Logbook</button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="relative h-full flex flex-col">
                            <div className="pt-6 pb-2 text-center shrink-0">
                              <p className="font-bold text-3xl" style={{ color: ink }}>{monthName(selectedLogbookMonth)}</p>
                              <p className="text-xs mt-1" style={{ color: ink, opacity: 0.5, fontFamily: SCENE_MONO }}>{monthShows.length} SHOW{monthShows.length !== 1 ? "S" : ""}</p>
                            </div>
                            <div className="relative flex-1 min-h-0 mx-6 mb-6">
                              {monthShows.length === 0 && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                                  <p className="text-lg font-semibold" style={{ color: ink, opacity: 0.85 }}>
                                    {monthBooked > 0 ? `${monthBooked} booked show${monthBooked !== 1 ? "s" : ""} this month` : "No finished shows this month yet"}
                                  </p>
                                  <p className="text-sm mt-1.5 max-w-sm" style={{ color: ink, opacity: 0.55 }}>Each show you mark Done becomes a star on this page. You can set up the page now.</p>
                                </div>
                              )}
                              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                                {positions.slice(1).map((pos, i) => (
                                  <line key={i} x1={`${positions[i].xPct}%`} y1={`${positions[i].yPct}%`} x2={`${pos.xPct}%`} y2={`${pos.yPct}%`} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                                ))}
                              </svg>
                              {positions.map((pos, i) => (
                                <div key={pos.show.id || i} className="absolute z-10" style={{ left: `${pos.xPct}%`, top: `${pos.yPct}%`, transform: "translate(-50%, -50%)" }}>
                                  <ShowStamp
                                    color={pos.show.is_linked ? "#F472B6" : hashColor(pos.show.venue || pos.show.band_name || "show")}
                                    onClick={(e) => { e.stopPropagation(); setPreviewShow(peek === pos.show ? null : pos.show); }}
                                    isNewest={i === positions.length - 1}
                                    ariaLabel={pos.show.band_name || pos.show.venue}
                                  />
                                </div>
                              ))}
                            </div>
                            <StarSummary
                              show={peek}
                              color={peek ? (peek.is_linked ? "#F472B6" : hashColor(peek.venue || peek.band_name || "show")) : null}
                              onClose={() => setPreviewShow(null)}
                            >
                              {/* The whole event is always one tap away, done or not (job 570). */}
                              {peek?.share_token && (
                                <button
                                  onClick={() => navigate(`/gig/web?token=${peek.share_token}`)}
                                  className="w-full h-11 flex items-center justify-center gap-2 text-white text-[12px] tracking-[0.1em] bg-white/10 hover:bg-white/15 border border-white/20 rounded-[10px] transition-colors"
                                  style={{ fontFamily: SCENE_MONO }}
                                >
                                  OPEN EVENT
                                </button>
                              )}
                            </StarSummary>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* One editor, for whichever tab is selected above the preview. */}
                  <div className={`w-[360px] shrink-0 ${panel}`} style={panelShadow}>
                    {showingMonth
                      ? panelLabel("Month page", `Customize ${monthName(selectedLogbookMonth)}`)
                      : panelLabel("Cover page", "The first thing people see in your Logbook")}
                    {showingMonth ? (
                      <>
                        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
                          <div className="rounded-lg bg-[#111] border border-[#222] px-3.5 py-3">
                            <div className="text-white text-lg font-semibold leading-tight">{monthName(selectedLogbookMonth)}</div>
                            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-white/55" style={{ fontFamily: SCENE_MONO }}>
                              <span className="flex items-center gap-1.5"><span className="w-[7px] h-[7px] rounded-full bg-[#8CFF3D]" />{monthShows.length} FINISHED</span>
                              <span className="flex items-center gap-1.5"><span className="w-[7px] h-[7px] rounded-full border border-[#60A5FA]" />{monthBooked} BOOKED</span>
                              <span className="flex items-center gap-1.5"><span className="w-[7px] h-[7px] rounded-[1px] bg-[#FF6A00]" />{logbookSettingsMap[selectedLogbookMonth] ? "SAVED" : "NOT SAVED"}</span>
                            </div>
                            <p className="text-xs text-white/35 mt-2">Pick any month and year above the preview. Pages can be set up before the shows happen.</p>
                          </div>
                          {photoRow(monthSettings, setMonthSettings, "month", "Upload background photo")}
                          {lookControls(monthSettings, setMonthSettings)}
                        </div>
                        <div className="px-4 pt-3 pb-4 shrink-0 border-t border-dashed border-[#2a2a2a]">{saveBtn(saveMonthSettings, savingMonthSettings, "Save Month Page")}</div>
                      </>
                    ) : (
                      <>
                        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
                          <div>
                            <div className={lbLabel}>Bio</div>
                            <Textarea value={logbookBio} onChange={(e) => setLogbookBio(e.target.value)} placeholder="A short bio about you and what you do..." className="mt-1 bg-[#111] border-[#222] text-white h-[110px] min-h-0 resize-none" />
                          </div>
                          {photoRow(coverSettings, setCoverSettings, "cover", "Upload cover photo")}
                          {lookControls(coverSettings, setCoverSettings)}
                        </div>
                        <div className="px-4 pt-3 pb-4 shrink-0 border-t border-dashed border-[#2a2a2a]">{saveBtn(saveCoverSettings, savingCover, "Save Cover Page")}</div>
                      </>
                    )}
                  </div>
                </>
              );
            })()
          )}
        </div>

        {overlays}
        {isBandSide ? <BandBottomTabs /> : <BottomTabs />}
      </div>
    );
  }

  return (
    <div className={embedded ? "" : "min-h-screen bg-[#0d0d0d] pb-24"} style={{ fontFamily: SCENE_FONT }}>
      {savedToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#8CFF3D] text-black text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg animate-in fade-in slide-in-from-top-2 duration-200">
          {savedToast}
        </div>
      )}
      {!embedded && <ActSwitcher className="px-4 pt-[max(12px,env(safe-area-inset-top))] max-w-lg mx-auto" />}
      <div className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-lg border-b border-[#1a1a1a]">
        <div className="flex gap-1.5 px-4 pt-4 pb-3 max-w-lg mx-auto">
          {tabs.map((t) => {
            const on = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setActiveTab(t.id);
                  if (t.id === "fellow") {
                    setOpenWalletId(null);
                    setActiveWalletId(null);
                  }
                }}
                className="flex-1 py-2 rounded-lg text-[11px] font-semibold tracking-[0.1em] uppercase transition-all"
                style={{ fontFamily: SCENE_MONO, color: on ? "#0d0d0d" : t.color, background: on ? t.color : t.color + "1A", border: `1px solid ${on ? t.color : t.color + "44"}`, boxShadow: on ? `0 0 12px ${t.color}55` : undefined }}
              >
                {t.id === "pilot" ? pilotTabLabel : t.label}
              </button>
            );
          })}
        </div>
        {activeTab === "fellow" && !openWalletId && (
          <div className="px-4 pb-3 max-w-lg mx-auto">
            <StatusStrip
              cells={[
                { label: "FELLOW PILOTS", value: String(fellowPilots.length), color: "#F472B6" },
                { label: "STARRED", value: String(fellowPilots.filter((x) => x.starred).length), color: "#FF6A00" },
                { label: "WALLETS", value: String(wallets.length), color: "#60A5FA" },
              ]}
            />
          </div>
        )}
      </div>

      <div className="px-4 pt-4 max-w-lg mx-auto space-y-4">
        {activeTab === "pilot" && (
          <>
            {cardFace}
            {cardInputs}

            {flipButton}

            {shareButton}

            {cardSettings}

            {saveCardButton}
          </>
        )}

        {activeTab === "fellow" && (
          openWalletId ? (
            <div className="animate-in slide-in-from-right duration-300">
              <button onClick={() => { setOpenWalletId(null); setActiveWalletId(null); }} className="flex items-center gap-2 text-white/60 hover:text-white text-sm mb-4">
                <ArrowLeft className="w-4 h-4" /> Back to Wallets
              </button>
              {openedWallet && (
                <div
                  className="relative flex items-center gap-3 mb-4 rounded-2xl p-4 overflow-hidden"
                  style={{
                    background: openedWallet.icon_image_url ? "#111" : `linear-gradient(135deg, ${openedWallet.color}, ${openedWallet.color}bb)`,
                    backgroundImage: openedWallet.icon_image_url ? `url(${openedWallet.icon_image_url})` : undefined,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                >
                  {openedWallet.icon_image_url && (
                    <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.15), rgba(0,0,0,0.65))" }} />
                  )}
                  {!openedWallet.icon_image_url && (() => { const Icon = WALLET_ICONS[openedWallet.icon] || Wallet; return <Icon className="relative z-10 w-6 h-6 text-black shrink-0" />; })()}
                  <div className="relative z-10 min-w-0 flex-1">
                    <p className={`font-bold text-xl tracking-wide truncate ${openedWallet.icon_image_url ? "text-white" : "text-black"}`}>{openedWallet.name}</p>
                    {(openedWallet.city || openedWallet.state) && (
                      <p className={`text-xs truncate ${openedWallet.icon_image_url ? "text-white/80" : "text-black/70"}`}>{[openedWallet.city, openedWallet.state].filter(Boolean).join(", ")}</p>
                    )}
                    <p className={`text-xs ${openedWallet.icon_image_url ? "text-white/70" : "text-black/60"}`}>{openedWalletPilots.length} ID{openedWalletPilots.length !== 1 ? "s" : ""}</p>
                  </div>
                </div>
              )}

              <Button onClick={openAddIdModal} variant="outline" className="w-full bg-[#8CFF3D]/10 border-[#8CFF3D]/40 text-[#8CFF3D] hover:bg-[#8CFF3D]/20 hover:text-[#8CFF3D] rounded-lg font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px] mb-3">
                <Plus className="w-4 h-4 mr-2" /> Add ID
              </Button>

              {openedWalletPilots.length === 0 ? (
                <p className="text-center text-white/40 py-16 text-sm">No pilots saved in this wallet yet</p>
              ) : (
                <div className="space-y-3">
                  {openedWalletPilots.map((p) => (
                    <div key={p.id} className="bg-[#111111] rounded-xl border border-[#1f1f1f] p-3">
<PilotBanner p={p} onOpen={() => openViewingCard(p)} />
<div className="flex items-center justify-end gap-1 pt-1.5">
<button onClick={() => toggleStarPilot(p)} className="p-1.5 shrink-0" style={{ color: p.starred ? "#8CFF3D" : "rgba(255,255,255,0.2)" }}>
                        <Star className="w-4 h-4" fill={p.starred ? "#8CFF3D" : "none"} />
                      </button>
                      <button onClick={() => openViewingCard(p)} className="p-1.5 text-white/20 hover:text-[#8CFF3D] shrink-0">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => removeFellowPilot(p.id)} className="p-1.5 text-white/20 hover:text-red-400 shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </button>
</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex gap-1 bg-[#111] rounded-lg p-1">
                  <button onClick={() => setWalletView("all")} className={`px-3 py-1.5 rounded text-xs font-medium transition-all ${walletView === "all" ? "bg-[#8CFF3D] text-black" : "text-white/40 hover:text-white/60"}`}>
                    All
                  </button>
                  <div className="relative">
                    <button
                      onClick={() => setShowStarredMenu((v) => !v)}
                      className={`px-3 py-1.5 rounded text-xs font-medium transition-all flex items-center gap-1 ${walletView !== "all" ? "bg-[#8CFF3D] text-black" : "text-white/40 hover:text-white/60"}`}
                    >
                      <Star className="w-3 h-3" fill={walletView !== "all" ? "currentColor" : "none"} /> Starred
                    </button>
                    {showStarredMenu && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowStarredMenu(false)} />
                        <div className="absolute left-0 top-full mt-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl overflow-hidden z-50 w-44 shadow-xl">
                          <button
                            onClick={() => { setWalletView("starred_wallets"); setShowStarredMenu(false); }}
                            className="w-full text-left px-3 py-2.5 text-xs text-white/70 hover:bg-white/5"
                          >
                            Starred Wallets
                          </button>
                          <button
                            onClick={() => { setWalletView("starred_pilots"); setShowStarredMenu(false); }}
                            className="w-full text-left px-3 py-2.5 text-xs text-white/70 hover:bg-white/5"
                          >
                            Starred ID Cards
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                <button onClick={openCreateWalletModal} className="w-9 h-9 rounded-full bg-[#8CFF3D]/15 text-[#8CFF3D] flex items-center justify-center hover:bg-[#8CFF3D]/25 transition-colors">
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {walletView === "starred_pilots" ? (
                loadingFellows ? (
                  <div className="flex justify-center py-20">
                    <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
                  </div>
                ) : starredPilots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24">
                    <Star className="w-10 h-10 text-white/15 mb-3" />
                    <p className="text-white/40 text-sm">No starred ID cards yet</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {starredPilots.map((p) => (
                      <div key={p.id} className="bg-[#111111] rounded-xl border border-[#1f1f1f] p-3">
<PilotBanner p={p} onOpen={() => openViewingCard(p)} />
<div className="flex items-center justify-end gap-1 pt-1.5">
<button onClick={() => toggleStarPilot(p)} className="p-1.5 shrink-0" style={{ color: p.starred ? "#8CFF3D" : "rgba(255,255,255,0.2)" }}>
                          <Star className="w-4 h-4" fill={p.starred ? "#8CFF3D" : "none"} />
                        </button>
                        <button onClick={() => { setViewingCard(p); setViewingCardBack(false); }} className="p-1.5 text-white/20 hover:text-[#8CFF3D] shrink-0">
                          <Eye className="w-4 h-4" />
                        </button>
                        <button onClick={() => removeFellowPilot(p.id)} className="p-1.5 text-white/20 hover:text-red-400 shrink-0">
                          <Trash2 className="w-4 h-4" />
                        </button>
</div>
                      </div>
                    ))}
                  </div>
                )
              ) : loadingFellows ? (
                <div className="flex justify-center py-20">
                  <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
                </div>
              ) : stackedWallets.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24">
                  <Wallet className="w-10 h-10 text-white/15 mb-3" />
                  <p className="text-white/40 text-sm mb-4">{walletView === "starred_wallets" ? "No starred wallets" : "No wallets yet"}</p>
                  {walletView === "all" && (
                    <Button onClick={openCreateWalletModal} className="bg-[#8CFF3D] text-black hover:bg-[#9dff5c] font-semibold rounded-lg shadow-[0_0_14px_#8CFF3D44] font-['IBM_Plex_Mono',monospace] tracking-[0.12em] uppercase text-[12px] rounded-full px-6">
                      <Plus className="w-4 h-4 mr-2" /> New Wallet
                    </Button>
                  )}
                </div>
              ) : (
                <div className="relative" style={{ height: stackHeight }}>
                  {stackedWallets.map((w) => {
                    const Icon = WALLET_ICONS[w.icon] || Wallet;
                    const idCount = fellowPilots.filter((p) => p.wallet_id === w.id).length;

                    if (w.isActive) {
                      const hasPhoto = !!w.icon_image_url;
                      return (
                        <div
                          key={w.id}
                          onPointerDown={onFrontPointerDown}
                          onPointerMove={onFrontPointerMove}
                          onPointerUp={(e) => onFrontPointerUp(e, w)}
                          onPointerLeave={(e) => onFrontPointerUp(e, w)}
                          className="absolute left-0 right-0 rounded-2xl px-5 py-4 cursor-pointer overflow-hidden select-none"
                          style={{
                            top: w.top,
                            zIndex: w.z,
                            height: 170,
                            // Longhands only (job 351): mixing "background" with an
                            // empty backgroundImage wiped the gradient.
                            backgroundColor: hasPhoto ? "#111" : w.color,
                            backgroundImage: hasPhoto ? `url(${w.icon_image_url})` : `linear-gradient(135deg, ${w.color}, ${w.color}99)`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                            transform: `translateX(${frontOffset}px)`,
                            transition: frontDrag.current.dragging ? "none" : "transform 0.25s ease-out, top 0.3s",
                            boxShadow: "inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -1px 0 rgba(0,0,0,0.2), 0 14px 30px rgba(0,0,0,0.5), 0 2px 8px rgba(0,0,0,0.35)",
                            touchAction: "none",
                          }}
                        >
                          {hasPhoto ? (
                            <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.15), rgba(0,0,0,0.7))" }} />
                          ) : (
                            <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(circle at 15% -10%, rgba(255,255,255,0.3), transparent 55%)" }} />
                          )}
                          <div className="relative z-10 flex items-start justify-between">
                            {hasPhoto ? <div /> : <Icon className="w-7 h-7 text-black" />}
                            <div className="flex items-center gap-1.5">
                              <button
                                onPointerDown={(e) => e.stopPropagation()}
                                onPointerUp={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); openEditWalletModal(w); }}
                                className={`p-1.5 ${hasPhoto ? "text-white/70 hover:text-white" : "text-black/50 hover:text-black"}`}
                              >
                                <Pencil className="w-5 h-5" />
                              </button>
                              <button
                                onPointerDown={(e) => e.stopPropagation()}
                                onPointerUp={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); toggleStarWallet(w); }}
                                className={`p-1.5 ${hasPhoto ? "text-white/70 hover:text-white" : "text-black/50 hover:text-black"}`}
                              >
                                <Star className="w-5 h-5" fill={w.starred ? (hasPhoto ? "#fff" : "#000") : "none"} />
                              </button>
                            </div>
                          </div>
                          <p className={`relative z-10 font-bold text-lg mt-2 truncate ${hasPhoto ? "text-white" : "text-black"}`}>{w.name}</p>
                          {(w.city || w.state) && <p className={`relative z-10 text-xs truncate ${hasPhoto ? "text-white/80" : "text-black/70"}`}>{[w.city, w.state].filter(Boolean).join(", ")}</p>}
                          <p className={`relative z-10 text-xs mt-1 ${hasPhoto ? "text-white/70" : "text-black/60"}`}>{idCount} ID{idCount !== 1 ? "s" : ""}</p>
                          <div className={`absolute bottom-3 right-4 flex items-center gap-1 ${hasPhoto ? "text-white/50" : "text-black/40"}`}>
                            <ChevronLeft className="w-3.5 h-3.5" />
                            <span className="text-[9px] font-medium">swipe to open</span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={w.id}
                        onClick={() => { justActivatedRef.current = Date.now(); setActiveWalletId(w.id); }}
                        className="absolute left-0 right-0 rounded-2xl px-4 pt-2.5 flex items-start cursor-pointer transition-all duration-300 overflow-hidden border-b"
                        style={{
                          top: w.top,
                          zIndex: w.z,
                          height: 72,
                          // Longhands only (job 351): mixing "background" with an
                          // empty backgroundImage left these cards blank.
                          backgroundColor: w.icon_image_url ? "#111" : w.color,
                          backgroundImage: w.icon_image_url ? `url(${w.icon_image_url})` : `linear-gradient(135deg, ${w.color}, ${w.color}cc)`,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                          borderBottomColor: "rgba(0,0,0,0.25)",
                          boxShadow: "0 6px 16px rgba(0,0,0,0.4), 0 2px 4px rgba(0,0,0,0.25)",
                        }}
                      >
                        {w.icon_image_url && (
                          <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.1), rgba(0,0,0,0.65))" }} />
                        )}
                        <div className="absolute inset-x-3 bottom-2 h-px bg-black/10 pointer-events-none" />
                        <span className={`relative font-semibold text-sm truncate ${w.icon_image_url ? "text-white" : "text-black"}`}>{w.name}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )
        )}

        {activeTab === "logbook" && (
          <div className="space-y-8">
            {loadingLogbookTab ? (
              <div className="flex justify-center py-20">
                <div className="w-6 h-6 border-2 border-[#8CFF3D]/30 border-t-[#8CFF3D] rounded-full animate-spin" />
              </div>
            ) : (
              <>
                <div className="bg-[#8CFF3D]/5 border border-[#8CFF3D]/20 rounded-xl px-3 py-2.5">
                  <p className="text-[#8CFF3D]/80 text-xs">
                    Logbook visible via sound wave on digital card
                  </p>
                </div>

                {coverSection}

                {monthSection}
              </>
            )}
          </div>
        )}

      </div>

      {overlays}

      {!embedded && (["engineer", "lighting"].includes(accountTypeOf(preferences) || "engineer") ? <BottomTabs /> : <BandBottomTabs />)}
    </div>
  );
}
