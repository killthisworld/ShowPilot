import { useState, useEffect, useRef } from "react";
import { supabase } from "@/api/supabaseClient";
import { readPendingAccountType, clearPendingAccountType } from "@/lib/pendingAccountType";
import { readPendingDj, clearPendingDj, rememberDj, isDjMode } from "@/lib/djMode";
import { setMyEventTypeColors, setMyEventTypeSettings, EVENT_COLORS_EVENT, EVENT_TYPES_EVENT } from "@/lib/eventTypes";
import { rememberProfile } from "@/lib/accounts";
import { rememberAccountType } from "@/lib/accountTypeStyle";
import { guestKeyHere, guestAccountType } from "@/lib/guestKey";

// Several components load preferences at once; only one of them needs to
// copy a Google sign-up's role onto the account.
let accountTypeSynced = false;

const DEFAULT_GENRE_TAGS = [
  { name: "Rock", color: "#EF4444" },
  { name: "Indie", color: "#3B82F6" },
  { name: "Pop", color: "#EC4899" },
  { name: "Jazz", color: "#EAB308" },
  { name: "Electronic", color: "#8B5CF6" },
];

const DEFAULT_MIX_BUS_PRESETS = [
  { bus_type: "IEM", color: "#EAB308" },
  { bus_type: "Monitor", color: "#F97316" },
];

// Many screens load preferences at once: one request serves them all.
let inflight = null;
function fetchRow(uid) {
  if (inflight && inflight.uid === uid && Date.now() - inflight.at < 3000) return inflight.p;
  const p = supabase.from("user_preferences").select("*").eq("user_id", uid).maybeSingle();
  inflight = { uid, at: Date.now(), p };
  return p;
}

export function usePreferences() {
  const [preferences, setPreferences] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setMyEventTypeColors({});
        rememberDj(false);
        // On an invite's guest key (job 528) the page is laid out for the
        // invited role, the same as an account holding it would see.
        const guest = guestKeyHere();
        if (guest) {
          const type = guestAccountType(guest.role);
          rememberAccountType(type);
          setPreferences({ account_type: type, guest: true, mix_bus_presets: DEFAULT_MIX_BUS_PRESETS });
        } else {
          rememberAccountType(null);
          setPreferences(null);
        }
        setLoading(false);
        return;
      }

      const { data: existing, error: fetchError } = await fetchRow(user.id);

      if (fetchError) throw fetchError;

      if (existing) {
        // The account is set up; a role remembered for a Google sign-up is
        // no longer needed (and never changes an existing account).
        clearPendingAccountType();
        // This person's own event-type colors, set before the state update so
        // everything that re-renders with it already uses them.
        setMyEventTypeColors(existing.event_type_colors);
        setMyEventTypeSettings(existing.event_type_settings);
        rememberProfile(user.id, existing);
        rememberAccountType(existing.account_type || "engineer");
        rememberDj(isDjMode(existing));
        setPreferences(existing);
      } else {
        // Email sign-up stores the role on the account; Google sign-up
        // can't, so fall back to the role picked on Create account.
        const pendingType = readPendingAccountType();
        const accountType = user.user_metadata?.account_type || pendingType || "engineer";
        const { data: created, error: upsertError } = await supabase
          .from("user_preferences")
          .upsert(
            {
              user_id: user.id,
              genre_tags: DEFAULT_GENRE_TAGS,
              mix_bus_presets: DEFAULT_MIX_BUS_PRESETS,
              display_name: "",
              username: null,
              account_type: accountType,
            },
            { onConflict: "user_id" }
          )
          .select()
          .single();

        if (upsertError) throw upsertError;
        // Keep the account's own record in step, so the role survives even if
        // this settings row were ever recreated.
        if (pendingType && !user.user_metadata?.account_type && !accountTypeSynced) {
          accountTypeSynced = true;
          supabase.auth.updateUser({ data: { account_type: accountType } }).then(({ error }) => { if (error) console.error(error); });
        }
        // "Are you a DJ?" said yes at sign-up (job 353): switch the DJ view
        // on. Set on its own, so a missing column can never stop the account
        // being made.
        let row = created;
        if (accountType === "band" && (user.user_metadata?.dj_mode === true || readPendingDj())) {
          const { error: djError } = await supabase.from("user_preferences").update({ dj_mode: true }).eq("user_id", user.id);
          if (djError) console.error(djError); else row = { ...created, dj_mode: true };
        }
        clearPendingDj();
        setMyEventTypeColors(row?.event_type_colors);
        setMyEventTypeSettings(row?.event_type_settings);
        rememberProfile(user.id, row);
        rememberAccountType(row?.account_type || accountType);
        setPreferences(row);
      }
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  // Coming back to the app shows what was changed on the other device
  // (cross-device audit). Editors keep their unsaved edits on top of it.
  const lastLoad = useRef(Date.now());
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastLoad.current < 20000) return;
      lastLoad.current = Date.now();
      load();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    return () => { document.removeEventListener("visibilitychange", again); window.removeEventListener("focus", again); };
  }, []);

  // Event colors saved anywhere (e.g. the drawer in the side rail) repaint
  // this screen too.
  useEffect(() => {
    const onColors = (e) => setPreferences((p) => (p ? { ...p, event_type_colors: e.detail } : p));
    window.addEventListener(EVENT_COLORS_EVENT, onColors);
    // A type added anywhere (e.g. Event colors in Settings) shows up in this
    // screen's type lists and filters without a reload.
    const onTypes = () => { load(); };
    window.addEventListener(EVENT_TYPES_EVENT, onTypes);
    return () => {
      window.removeEventListener(EVENT_COLORS_EVENT, onColors);
      window.removeEventListener(EVENT_TYPES_EVENT, onTypes);
    };
  }, []);

  return { preferences, loading, reload: load, setPreferences };
}
