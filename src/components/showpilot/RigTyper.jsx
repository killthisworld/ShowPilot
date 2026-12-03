import React, { useMemo, useState } from "react";
import { X, Wand2 } from "lucide-react";
import { FIXTURE_TYPES, isTruss, isLight } from "@/lib/lightingRig";
import FixtureIcon from "@/components/showpilot/FixtureIcon";
import { parseRigText, withAnswers, buildRigItems, rigTextSummary, rememberKind, trussSequence } from "@/lib/rigFromText";

const G = "#8CFF3D";
const mono = { fontFamily: '"JetBrains Mono", ui-monospace, monospace' };
const POS = { front: "front", back: "back", mid: "middle", left: "stage left", right: "stage right", sides: "sides" };
const TRUSS = { truss_straight: "Truss", truss_box: "Box truss", truss_circle: "Circle truss", truss_pipe: "Pipe" };
const kindLabel = (t) => FIXTURE_TYPES.find((f) => f.type === t)?.label || t;

// Type your rig (job 497): plain words in, the 3D stage built. Shows what it
// read as you type; a model it doesn't know asks what kind of light it is
// (and remembers). Add puts it on the stage; Replace swaps out the trusses
// and lights (people, instruments, risers and screens stay).
//   onBuild(items, replace)
export default function RigTyper({ rig, onBuild, onClose }) {
  const [text, setText] = useState("");
  const [answers, setAnswers] = useState({});
  const read = useMemo(() => parseRigText(text), [text]);
  const groups = useMemo(() => withAnswers(read, answers), [read, answers]);
  const hasRig = (rig?.items || []).some((i) => isTruss(i.type) || isLight(i.type));
  const hasTruss = (rig?.items || []).some((i) => isTruss(i.type));
  const sum = rigTextSummary(groups, hasTruss);
  const build = (replace) => {
    read.notes.forEach((n, i) => { if (answers[i]) rememberKind(n.name, answers[i]); });
    onBuild(buildRigItems(groups, replace ? { ...rig, items: (rig.items || []).filter((i) => !isTruss(i.type) && !isLight(i.type)) } : rig), replace);
  };
  return (
    <div className="rounded-[10px] border p-3 flex flex-col gap-2.5" style={{ borderColor: G + "55", background: "#0f120c" }}>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <div className="text-[10px] tracking-[0.18em]" style={{ ...mono, color: G }}>TYPE YOUR RIG</div>
          <p className="text-white/55 text-[12.5px] leading-snug">One line each: what's hung and how many. Model names or plain words.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 -mr-1 flex items-center justify-center text-white/50"><X className="w-4 h-4" /></button>
      </div>
      <textarea value={text} onChange={(e) => { setText(e.target.value); setAnswers({}); }} rows={4} aria-label="Your rig, in words"
        placeholder={hasTruss ? "add 4 pars to the truss\nput 2 spots on the back truss\nfront truss: par, wash, par, wash\n4 strobes on the floor" : "truss with 7 par lights\nfront truss: par, wash, par, wash, spot, wash, par\nback truss with (Sharpy, Robe Spiider) x 4\n2 side trusses with 4 LED bars each\n4 strobes on the floor"}
        className="w-full rounded-[8px] bg-[#0b0b0b] border border-[#2c2c2c] px-3 py-2 text-[14px] text-white placeholder:text-white/25 leading-snug focus:outline-none focus:border-[#8CFF3D]" />
      {groups.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {groups.map((g, i) => (
            <div key={i} className="rounded-[8px] bg-[#141414] border border-[#262626] px-2.5 py-2 text-[12.5px] leading-snug">
              <div className="text-white font-semibold">
                {g.onto && hasTruss ? `On your ${g.truss.pos ? `${POS[g.truss.pos]} ` : ""}truss` : g.truss ? `${g.truss.count > 1 ? `${g.truss.count} × ` : ""}${TRUSS[g.truss.kind]}${g.truss.pos ? ` · ${POS[g.truss.pos]}` : ""}${g.truss.lenFt ? ` · ${g.truss.lenFt} ft` : ""} · ${g.truss.hFt ?? 18} ft up` : `On the floor${g.pos === "back" ? " · back" : " · front"}`}
              </div>
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 mt-1">
                {g.lights.map((l, j) => (
                  <span key={j} className="inline-flex items-center gap-1 text-white/75">
                    <FixtureIcon type={l.type} size={18} />
                    {l.qty}{g.truss && l.each && g.truss.count > 1 ? " each" : ""} × {l.label || kindLabel(l.type)}{l.label ? <span className="text-white/40">({kindLabel(l.type)})</span> : null}
                  </span>
                ))}
                {!g.lights.length && <span className="text-white/40">No lights on it</span>}
              </div>
              {/* How they hang, stage left to right (job 499). */}
              {g.truss && !(g.onto && hasTruss) && trussSequence(g, 0).length > 1 && (
                <div className="mt-1.5 flex items-center gap-[3px] flex-wrap" aria-label="How they hang, left to right">
                  {trussSequence(g, 0).map((l, k) => <FixtureIcon key={k} type={l.type} size={18} title={kindLabel(l.type)} />)}
                  <span className="ml-1 text-[11px] text-white/40">{g.order === "seq" ? "in this order" : "mixed evenly"}{g.truss.count > 1 ? " · each truss" : ""}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {read.notes.map((n, i) => (
        <div key={`n${i}`} className="rounded-[8px] border px-2.5 py-2 flex flex-col gap-1.5" style={{ borderColor: answers[i] ? "#2c2c2c" : "#7a5a1a", background: answers[i] ? "#141414" : "#1a1408" }}>
          <div className="text-[12.5px] text-white/80">What kind of light is <b className="text-white">{n.name || n.text}</b>?</div>
          <div className="flex flex-wrap gap-1">
            {FIXTURE_TYPES.map((f) => (
              <button key={f.type} type="button" onClick={() => setAnswers((a) => ({ ...a, [i]: f.type }))} aria-pressed={answers[i] === f.type}
                className="h-8 px-2 rounded-[6px] border text-[12px] font-semibold flex items-center gap-1"
                style={answers[i] === f.type ? { borderColor: G, color: G, background: G + "14" } : { borderColor: "#333", color: "rgba(255,255,255,0.65)" }}>
                <FixtureIcon type={f.type} size={18} />{f.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {text.trim() && !groups.length && !read.notes.length && <p className="text-[12.5px] text-white/45">Say what's hung and how many, e.g. "truss with 7 pars".</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => build(false)} disabled={!sum.trusses && !sum.lights}
          className="flex-1 h-11 rounded-[8px] font-bold text-[14px] flex items-center justify-center gap-1.5 disabled:opacity-40" style={{ background: G, color: "#0d0d0d" }}>
          <Wand2 className="w-4 h-4" />{hasRig ? "Add to stage" : "Build it"}{sum.trusses || sum.lights ? ` · ${sum.trusses ? `${sum.trusses} truss${sum.trusses === 1 ? "" : "es"}` : ""}${sum.trusses && sum.lights ? ", " : ""}${sum.lights ? `${sum.lights} light${sum.lights === 1 ? "" : "s"}` : ""}` : ""}
        </button>
        {hasRig && (
          <button type="button" onClick={() => build(true)} disabled={!sum.trusses && !sum.lights}
            className="h-11 px-3 rounded-[8px] border text-[13px] font-semibold disabled:opacity-40" style={{ borderColor: "#3a3a3a", color: "rgba(255,255,255,0.8)" }}
            title="Swap the trusses and lights on the stage for these">Replace rig</button>
        )}
      </div>
    </div>
  );
}
