import React, { useEffect, useState } from "react";
import { Star, Check, X, Bookmark } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import { goalSentence, showMetric } from "@/lib/keepsakeIdeas";

// Records > Achievements (job 496): nights kept from "How it went" and the
// goals set from them, newest first. Private to the account.
const GREEN = "#8CFF3D", BLUE = "#60A5FA", RED = "#EF4444";
const day = (d) => (d ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const PILL = { met: [GREEN, "MET", Check], exceeded: [BLUE, "BEAT IT", Star], missed: [RED, "MISSED", X], open: ["#a1a1aa", "OPEN", null] };

export default function Achievements() {
  const [rows, setRows] = useState(null);
  const [goals, setGoals] = useState([]);
  useEffect(() => {
    let off = false;
    (async () => {
      const [n, g] = await Promise.all([
        supabase.from("saved_nights").select("*").order("event_date", { ascending: false }),
        supabase.from("keepsake_goals").select("*").neq("status", "retired").order("created_at", { ascending: false }),
      ]);
      if (off) return;
      if (n.error || g.error) console.error(n.error || g.error);
      setRows(n.data || []);
      setGoals(g.data || []);
    })();
    return () => { off = true; };
  }, []);
  if (rows === null) return <div className="py-10 flex justify-center"><div className="w-6 h-6 border-2 border-white/20 border-t-white/70 rounded-full animate-spin" /></div>;
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <div className="text-[11px] font-extrabold tracking-[0.14em] text-white/45">GOALS</div>
        {goals.length === 0 ? <p className="m-0 text-[14px] text-white/50">No goals yet. Pick one from the ideas page of a night's "How it went".</p> : goals.map((g) => {
          const [c, word, Icon] = PILL[g.status] || PILL.open;
          return (
            <div key={g.id} className="rounded-[12px] border border-[#1f1f1f] bg-[#111] px-3.5 py-3 flex items-center gap-3">
              <span className="flex flex-col flex-1 min-w-0">
                <span className="text-[15px] font-semibold text-white">{goalSentence(g)}</span>
                <span className="text-[12.5px] text-white/50">Set {day(g.source_date || g.created_at)}{g.status !== "open" && g.result != null ? ` · got ${showMetric(g.metric, Number(g.result))}` : ""}</span>
              </span>
              <span className="flex items-center gap-1 text-[10.5px] font-extrabold tracking-[0.08em] rounded-full px-2 py-1" style={{ background: c + "22", color: c }}>{Icon && <Icon className="w-3 h-3" />}{word}</span>
            </div>
          );
        })}
      </section>
      <section className="flex flex-col gap-2">
        <div className="text-[11px] font-extrabold tracking-[0.14em] text-white/45">KEPT NIGHTS</div>
        {rows.length === 0 ? <p className="m-0 text-[14px] text-white/50">Nothing kept yet. At the end of "How it went" you can keep a night.</p> : rows.map((r) => {
          const nums = r.snapshot?.numbers || {};
          const bits = [nums.fill != null && `${Math.round(nums.fill)}% full`, nums.people != null && `${nums.people} people`, nums.pay != null && `$${Math.round(nums.pay).toLocaleString("en-US")} pay`, nums.house != null && `$${Math.round(nums.house).toLocaleString("en-US")} house`].filter(Boolean);
          return (
            <div key={r.id} className="rounded-[12px] border border-[#1f1f1f] bg-[#111] px-3.5 py-3 flex flex-col gap-1">
              <div className="flex items-center gap-2"><Bookmark className="w-4 h-4 shrink-0" style={{ color: BLUE }} /><span className="flex-1 min-w-0 truncate text-[16px] font-semibold text-white">{r.title || "Night"}</span><span className="text-[12.5px] text-white/50">{day(r.event_date)}</span></div>
              {bits.length > 0 && <div className="text-[13.5px] text-white/70">{bits.join(" · ")}</div>}
              {(r.snapshot?.wins || []).length > 0 && <div className="text-[12.5px]" style={{ color: GREEN }}>{r.snapshot.wins.join(" · ")}</div>}
              {r.snapshot?.goal && <div className="text-[12.5px] text-white/55">Goal: {r.snapshot.goal.sentence}</div>}
            </div>
          );
        })}
      </section>
    </div>
  );
}
