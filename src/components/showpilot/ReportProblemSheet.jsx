import React, { useState } from "react";
import { createPortal } from "react-dom";
import { X, Check } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { SCENE_FONT } from "@/lib/sceneStyle";

// "Report a problem": one box, one button. The page they were on, their account
// type and their device are added for us, so they never have to explain them.
export default function ReportProblemSheet({ user, accountType, onClose }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const ok = text.trim().length >= 3;

  const send = async () => {
    if (!ok || busy) return;
    setBusy(true); setErr("");
    const { error } = await supabase.from("problem_reports").insert({
      message: text.trim(),
      email: user?.email || null,
      account_type: accountType || null,
      page: `${window.location.pathname}${window.location.search}`.slice(0, 300),
      device: navigator.userAgent.slice(0, 300),
    });
    setBusy(false);
    if (error) { console.error(error); setErr("That didn't send. Check your connection and try again."); return; }
    setSent(true);
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Report a problem" onClick={onClose}>
      <div className="w-full sm:max-w-md bg-[#0d0d0d] border border-[#26262a] rounded-t-[20px] sm:rounded-[20px] p-5 flex flex-col gap-4" style={{ fontFamily: "Inter, system-ui, sans-serif" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-[24px] tracking-[0.04em] font-bold text-white" style={{ fontFamily: SCENE_FONT }}>REPORT A PROBLEM</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 flex items-center justify-center text-white/60 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        {sent ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "#8CFF3D", color: "#0d0d0d" }}><Check className="w-6 h-6" /></span>
            <p className="m-0 text-[17px] font-bold text-white">Thank you. We got it.</p>
            <p className="m-0 text-[14px] text-white/55">We read every report and will look into it.</p>
            <button type="button" onClick={onClose} className="mt-2 h-11 px-6 rounded-full text-[15px] font-bold" style={{ background: "#8CFF3D", color: "#0d0d0d" }}>Done</button>
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-2">
              <span className="text-[14px] text-white/70">What went wrong?</span>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={4000}
                rows={6}
                autoFocus
                placeholder="Tell us what you were doing and what happened instead."
                className="w-full rounded-[12px] bg-[#111] border border-[#26262a] text-white text-[15px] p-3 resize-none outline-none focus:border-[#8CFF3D]"
              />
            </label>
            {err && <p className="m-0 text-[13px] text-red-400">{err}</p>}
            <button type="button" disabled={!ok || busy} onClick={send} className="h-12 rounded-full text-[15px] font-bold disabled:opacity-40" style={{ background: "#8CFF3D", color: "#0d0d0d" }}>{busy ? "Sending..." : "Send report"}</button>
            <p className="m-0 text-[12px] text-white/40 text-center">We also receive the page you were on and your device, to help us find it.</p>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
