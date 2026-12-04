import React from "react";
import { Check, Star, X, Bookmark } from "lucide-react";
import { SCENE_FONT } from "@/lib/sceneStyle";
import { goalSentence, showMetric, metricLabel } from "@/lib/keepsakeIdeas";

// The goal, ideas and keep pages of "How it went" (job 496).
const GREEN = "#8CFF3D", BLUE = "#60A5FA", RED = "#EF4444", AMBER = "#F5B84B";

// How the goal page looks follows the result (Jay): missed red, met green,
// beat it blue with a few stars.
const LOOK = {
  missed: { c: RED, bg: "linear-gradient(180deg, #2a1010 0%, #141416 100%)", word: "Not this time", sub: "You did not get there on this one." },
  met: { c: GREEN, bg: "linear-gradient(180deg, #14260a 0%, #141416 100%)", word: "Goal met", sub: "You did what you set out to do." },
  exceeded: { c: BLUE, bg: "linear-gradient(180deg, #112340 0%, #141416 100%)", word: "You beat it", sub: "Past the goal, by a clear margin." },
};

export function GoalPage({ goal, result, onAgain, onRaise, onPick, busy }) {
  const look = LOOK[result.status];
  const lte = goal.comparator === "lte";
  const best = Math.max(Number(goal.target) || 0, result.value, 1);
  const pct = (v) => `${Math.max(3, Math.min(100, (v / best) * 100))}%`;
  const canRaise = !lte && result.status !== "missed" && Number(goal.target) > 0;
  const btn = "h-12 rounded-full text-[15px] font-bold px-5";
  return (
    <div className="flex flex-col gap-4">
      <div className="relative rounded-[20px] border px-4 py-5 flex flex-col items-center gap-2 text-center overflow-hidden" style={{ background: look.bg, borderColor: look.c + "66" }}>
        {result.status === "exceeded" && [[8, 10], [86, 14], [14, 70], [90, 66], [50, 6]].map(([l, t], i) => <Star key={i} className="absolute w-4 h-4" style={{ left: `${l}%`, top: `${t}%`, color: BLUE, opacity: 0.7 }} fill={BLUE} />)}
        <span className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: look.c, color: "#0b0b0c" }}>
          {result.status === "missed" ? <X className="w-7 h-7" strokeWidth={3} /> : result.status === "met" ? <Check className="w-7 h-7" strokeWidth={3} /> : <Star className="w-7 h-7" fill="#0b0b0c" />}
        </span>
        <div className="text-[32px] leading-none font-extrabold" style={{ color: look.c, fontFamily: SCENE_FONT }}>{look.word}</div>
        <p className="m-0 text-[13.5px] text-white/60">{look.sub}</p>
      </div>
      <div className="rounded-[14px] border px-3.5 py-3" style={{ borderColor: look.c + "88", background: "#141416" }}>
        <div className="text-[10.5px] font-extrabold tracking-[0.12em] text-white/45">YOUR GOAL</div>
        <div className="text-[17px] font-bold text-white leading-snug">{goalSentence(goal)}</div>
      </div>
      <div className="flex flex-col gap-2">
        {[["Goal", Number(goal.target), "#a1a1aa"], ["This night", result.value, look.c]].map(([k, v, c]) => (
          <div key={k} className="flex items-center gap-2.5">
            <span className="w-[74px] text-[12px] font-bold text-white/60">{k}</span>
            <span className="flex-1 h-3 rounded-full bg-[#1f1f23] overflow-hidden"><span className="block h-full rounded-full" style={{ width: pct(v), background: c }} /></span>
            <span className="w-[58px] text-right text-[13px] font-extrabold" style={{ color: c }}>{showMetric(goal.metric, v)}</span>
          </div>
        ))}
        <p className="m-0 text-[12px] text-white/40">Measured as {metricLabel(goal.metric)}.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {result.status === "missed" ? (
          <>
            <button type="button" disabled={busy} onClick={onAgain} className={btn} style={{ background: RED, color: "#0d0d0d" }}>Try it again</button>
            <button type="button" onClick={onPick} className={btn + " border border-[#444] text-white"}>Pick a different goal</button>
          </>
        ) : (
          <>
            {canRaise && <button type="button" disabled={busy} onClick={onRaise} className={btn} style={{ background: look.c, color: "#0d0d0d" }}>Raise it</button>}
            <button type="button" disabled={busy} onClick={onAgain} className={canRaise ? btn + " border border-[#444] text-white" : btn} style={canRaise ? undefined : { background: look.c, color: "#0d0d0d" }}>Keep this goal</button>
            <button type="button" onClick={onPick} className={btn + " border border-[#444] text-white"}>Pick a different goal</button>
          </>
        )}
      </div>
    </div>
  );
}

export function IdeasPage({ ideas, pickedKeys, onPick, accent = BLUE }) {
  if (!ideas.length) return <p className="m-0 text-[14px] text-white/60">No ideas yet. They show up once this night has numbers to work from.</p>;
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[14px] text-white/70">Pick one thing to aim for next time. It is checked on your next night with numbers.</p>
      {ideas.map((i) => {
        const done = pickedKeys.has(i.key);
        return (
          <div key={i.key} className="rounded-[16px] border border-[#26262a] bg-[#141416] p-3.5 flex flex-col gap-2">
            <div className="flex items-start gap-2">
              <span className="flex-1 text-[16px] font-bold text-white leading-snug">{i.title}</span>
              <span className="text-[10px] font-extrabold tracking-[0.08em] rounded-full px-2 py-1 whitespace-nowrap" style={{ background: "#142108", color: GREEN }}>{i.effort}</span>
            </div>
            <p className="m-0 text-[13.5px] text-white/75 leading-snug">{i.idea}</p>
            <p className="m-0 text-[12px] text-white/45"><span className="font-extrabold tracking-[0.08em]">SUGGESTED BECAUSE</span> {i.because}</p>
            <div className="text-[13px] font-bold" style={{ color: accent }}>Goal: {goalSentence(i)}</div>
            <button type="button" disabled={done} onClick={() => onPick(i)} className="h-11 rounded-full text-[14px] font-bold disabled:opacity-60" style={done ? { background: "#142108", color: GREEN } : { background: accent, color: "#0d0d0d" }}>{done ? "Set as your goal" : "Make it my goal"}</button>
          </div>
        );
      })}
    </div>
  );
}

export function KeepPage({ saved, suggested, onKeep, busy, accent = BLUE }) {
  return (
    <div className="flex flex-col gap-4 items-start">
      <span className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: saved ? GREEN : "#1f1f23", color: saved ? "#0b0b0c" : accent }}>{saved ? <Check className="w-7 h-7" strokeWidth={3} /> : <Bookmark className="w-7 h-7" />}</span>
      <div className="text-[24px] leading-tight font-extrabold text-white" style={{ fontFamily: SCENE_FONT }}>{saved ? "Kept in your Achievements." : suggested ? "A night worth keeping." : "Keep this night?"}</div>
      <p className="m-0 text-[14px] text-white/65 leading-snug">{saved ? "It stays with its numbers, so you can look back on it any time." : "Save it with its numbers and the goal you set. It goes in your Achievements."}</p>
      {!saved && <button type="button" disabled={busy} onClick={onKeep} className="h-12 rounded-full px-6 text-[15px] font-bold" style={{ background: accent, color: "#0d0d0d" }}>Yes, keep it</button>}
    </div>
  );
}
