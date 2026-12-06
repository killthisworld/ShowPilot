import { useEffect, useRef } from "react";
import { supabase } from "@/api/supabaseClient";
import useFlushOnLeave from "@/hooks/useFlushOnLeave";

// A tour manager's / opener's intake form keeps its unsent answers on the
// link (cross-device audit, 2026-12-06): start on the phone, finish on the
// laptop. The form still keeps its own copy on the device (usePersistedState),
// so it works with no signal; this sends that copy to the link a moment after
// each change and, when the form opens, takes the link's copy if it's newer.
// kind: "tm" | "opener". Off once the form has been sent.
export default function useIntakeDraft(kind, token, form, setForm, { off = false } = {}) {
  const atKey = `${kind}_intake_draft_at_${token}`;
  const ready = useRef(false); // the link's copy has been checked
  const waiting = useRef(false);
  const timer = useRef(null);
  const latest = useRef(form);
  latest.current = form;
  const first = useRef(true);
  const taken = useRef(false);

  const localAt = () => { try { return Number(localStorage.getItem(atKey) || 0); } catch { return 0; } };

  // Opening: the link's copy wins when it's newer than this device's.
  useEffect(() => {
    if (!token) return undefined;
    let live = true;
    supabase.rpc("get_intake_draft", { p_kind: kind, p_token: token }).then(({ data, error }) => {
      if (!live) return;
      ready.current = true;
      if (error || !data || data.status === "submitted" || !data.draft) return;
      const theirs = data.draft_at ? new Date(data.draft_at).getTime() : 0;
      if (theirs > localAt()) {
        taken.current = true;
        setForm((f) => ({ ...f, ...data.draft }));
        try { localStorage.setItem(atKey, String(theirs)); } catch { /* full */ }
      }
    }).catch(() => { ready.current = true; });
    return () => { live = false; };
  }, [kind, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    clearTimeout(timer.current);
    if (!waiting.current || !token || off) return;
    waiting.current = false;
    const at = localAt() || Date.now();
    const { error } = await supabase.rpc("save_intake_draft", { p_kind: kind, p_token: token, p_form: latest.current, p_at: new Date(at).toISOString() });
    if (error && error.code !== "PGRST202") { console.error(error); waiting.current = true; }
  };

  // Each change: remember when, and send it a moment later.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // Until the link's copy is checked, a change is the form setting itself up, not an edit.
    if (!token || off || !ready.current) return;
    if (taken.current) { taken.current = false; return; } // the link's copy just came in
    try { localStorage.setItem(atKey, String(Date.now())); } catch { /* full */ }
    waiting.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (ready.current) send(); }, 1500);
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps

  useFlushOnLeave(() => send());
}
