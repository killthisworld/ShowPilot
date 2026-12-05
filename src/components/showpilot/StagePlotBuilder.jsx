import React, { useState } from "react";
import { createPortal } from "react-dom";
import jsPDF from "jspdf";
import { Download, FileDown, Loader2, X } from "lucide-react";
import { SCENE_MONO } from "@/lib/sceneStyle";
import { positionOfMember, positionColor, positionLabel } from "@/lib/stagePositions";
import { stageIconSvg, stageIconPng } from "@/lib/stageIcons";
import { memberLook } from "@/lib/customPositions";
import { isVocalInput, memberSings } from "@/components/showpilot/VocalsQuestion";
import { instrumentRows, channelNumbers } from "@/lib/inputRouting";

// Make a stage plot right on the intake form (job 249): every member from
// "Members and inputs" is a token the act drags onto the stage (audience at
// the bottom), then "Make my stage plot" draws a simple PDF - the stage with
// everyone placed, plus who plays what - and adds it to their stage plot
// files like an upload. Positions live on each member (stage_x / stage_y,
// 0-1 across and down the stage), so nothing new is stored anywhere else.
// Black stage, each member colored by their position (drums, keys, guitar...);
// `colors` are the link's engineer's own colors from Settings, else defaults.
const G = "#8CFF3D";
const MADE_PREFIX = "Stage plot - ";

const placed = (m) => typeof m.stage_x === "number" && typeof m.stage_y === "number";

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// The PDF (jobs 290, 516): ONE portrait letter page on black, however many
// inputs. Across the top: the ShowPilot icon and the act's name in neon green
// (venue and date under it). Then the stage with everyone drawn as their
// instrument in their color, a crowd below the stage front, the INPUT LIST
// (whose routing it is, and the console), and a MONITORS / IEM box. The stage
// and the list shrink to fit the page.
//   inputRows: [{ input, mic, p48 }] (default: the act's own list);
//   routingLabel: "Jay's routing" / "Band's routing"; consoleName; buses: the
//   engineer's own monitor / IEM changes ({ [member name]: "IEM" | "Monitor" }).
const BUS_DEFAULT = { IEM: "#EAB308", Monitor: "#F97316" };
const NEON = [140, 255, 61];

const imgCache = {};
async function dataUrl(url) {
  if (imgCache[url]) return imgCache[url];
  const blob = await (await fetch(url)).blob();
  const out = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  imgCache[url] = out;
  return out;
}

export async function stagePlotPdf({ actName, members, getInstruments, colors, busColors = null, inputList = true, inputRows = null, routingLabel = "", consoleName = "", buses = null, venue = "", date = "" }) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 30;
  doc.setFillColor(0, 0, 0); doc.rect(0, 0, W, H, "F");
  const [logo, crowd, desk] = await Promise.all(["/app-icon-512.png", "/pdf/crowd.jpg", "/pdf/console.jpg"].map((u) => dataUrl(u).catch(() => null)));

  // Header: the icon centered in the corner, the name in neon green.
  const HEAD = 70;
  if (logo) doc.addImage(logo, "PNG", M + 2, M - 10, 70, 70, "sp-logo", "FAST");
  const title = String(actName || "Stage plot").toUpperCase();
  doc.setFont("courier", "bold");
  let ts = 25;
  doc.setFontSize(ts);
  while (ts > 14 && doc.getTextWidth(title) + title.length * 2.2 > W - 2 * (M + 80)) { ts -= 1; doc.setFontSize(ts); }
  const ty = M + (venue || date ? 22 : 30);
  // A soft glow: the same line a few times, faint and slightly offset, then the line itself.
  try {
    doc.setGState(new doc.GState({ opacity: 0.18 }));
    doc.setTextColor(...NEON);
    [[-0.9, 0], [0.9, 0], [0, -0.9], [0, 0.9]].forEach(([dx, dy]) => doc.text(title, W / 2 + dx, ty + dy, { align: "center", charSpace: 2.2 }));
    doc.setGState(new doc.GState({ opacity: 1 }));
  } catch { /* older jsPDF: no glow */ }
  doc.setTextColor(...NEON);
  doc.text(title, W / 2, ty, { align: "center", charSpace: 2.2 });
  const sub = [venue, date].filter(Boolean).join("  ·  ").toUpperCase();
  if (sub) {
    doc.setFont("courier", "normal"); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255);
    doc.text(sub, W / 2, ty + 15, { align: "center", charSpace: 1.4 });
  }

  // Everyone's look, and their instrument icons.
  const list = members.map((m, i) => {
    const { color, icon } = memberLook(m, getInstruments, colors);
    const insts = (getInstruments(m) || []).filter((x) => String(x?.name || "").trim());
    return { m, i, color, icon, insts, name: (m.name || "").trim() || `Member ${i + 1}` };
  });
  const icons = {};
  for (const { icon, color } of list) { const k = icon + color; if (!icons[k]) icons[k] = await stageIconPng(icon, color); }

  // The input list rows: given, else the act's own.
  let rows = inputRows;
  if (!rows) {
    rows = [];
    list.forEach(({ m, insts }) => {
      insts.forEach((x) => instrumentRows(x).forEach((r) => rows.push({ input: r.input, mic: r.mic, p48: r.p48 })));
      if (memberSings(m, insts) && !insts.some(isVocalInput)) rows.push({ input: "Vocals", mic: "Mic", p48: false });
    });
  }
  const showList = inputList && rows.length > 0;
  if (!routingLabel) routingLabel = "Band's routing";
  // Who hears what.
  const hear = (m, name) => { const own = buses?.[name]; return own === "IEM" || own === "Monitor" ? own : m.bus_type === "IEM" || m.bus_type === "Monitor" ? m.bus_type : null; };
  const wedges = list.filter(({ m, name }) => hear(m, name) === "Monitor");
  const iems = list.filter(({ m, name }) => hear(m, name) === "IEM");
  const showBox = wedges.length + iems.length > 0;

  // Fit it all on the page: the stage takes what's left, the list tightens first.
  const CROWD = crowd ? 58 : 18;
  const boxH = showBox ? 30 + Math.max(wedges.length, iems.length) * 13 : 0;
  let cols = 2, RH = 14, FS = 9.5;
  const listH = () => (showList ? 34 + Math.ceil(rows.length / cols) * RH : 0);
  const stageRoom = () => H - M - (M + HEAD) - CROWD - listH() - boxH - (showList ? 8 : 0) - (showBox ? 10 : 0) - 6;
  if (stageRoom() < 190) { cols = 3; RH = 13; FS = 8.6; }
  if (stageRoom() < 160) { RH = 11.5; FS = 8; }
  const sh = Math.max(140, Math.min(showList ? 420 : 470, stageRoom()));
  const sw = Math.min(W - 2 * M, sh * 4 / 3);
  const sx = (W - sw) / 2, sy = M + HEAD;

  // The stage.
  doc.setDrawColor(200); doc.setLineWidth(1.5);
  doc.roundedRect(sx, sy, sw, sh, 8, 8);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(140);
  doc.text("BACK OF STAGE", sx + sw / 2, sy + 15, { align: "center" });
  doc.setDrawColor(255, 255, 255); doc.setLineWidth(4);
  doc.line(sx + 2, sy + sh, sx + sw - 2, sy + sh);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(255, 255, 255);
  doc.text("STAGE FRONT", sx + sw / 2, sy + sh - 9, { align: "center" });
  const ic = Math.max(26, Math.min(46, (sh / 390) * 48));
  list.filter(({ m }) => placed(m)).forEach(({ m, icon, color, insts, name }) => {
    const cx = sx + m.stage_x * sw, cy = sy + m.stage_y * sh;
    doc.addImage(icons[icon + color], "PNG", cx - ic / 2, cy - ic / 2, ic, ic, icon + color, "FAST");
    doc.setFont("helvetica", "bold"); doc.setTextColor(255, 255, 255); doc.setFontSize(ic > 36 ? 10.5 : 9.5);
    doc.text(name, cx, cy + ic / 2 + 11, { align: "center" });
    const played = insts.filter((x) => !isVocalInput(x)).map((x) => x.name);
    const what = [...played, ...(memberSings(m, insts) ? ["Vocals"] : [])].join(", ");
    if (what) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(ic > 36 ? 9 : 8); doc.setTextColor(...rgb(color));
      // Close neighbours: the line stays inside its own space, a "…" when it's cut.
      const room = Math.min(120, sw * 0.18);
      let line = doc.splitTextToSize(what, room)[0];
      if (line.length < what.length) { while (line && doc.getTextWidth(line + "…") > room) line = line.slice(0, -1); line = line.replace(/[,\s]+$/, "") + "…"; }
      doc.text(line, cx, cy + ic / 2 + 22, { align: "center" });
    }
  });
  let y = sy + sh + 4;
  // The crowd, facing the stage.
  if (crowd) { const cw = W - 2 * M; doc.addImage(crowd, "JPEG", M, y, cw, cw / 9, "sp-crowd", "FAST"); y += cw / 9 + 4; }
  else y += 14;

  // INPUT LIST: whose routing, the console, then CH / INPUT / MIC-DI / 48V.
  if (showList) {
    y += 8;
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(255, 255, 255);
    doc.text("INPUT LIST:", M, y);
    if (routingLabel) { doc.setFontSize(9); doc.setTextColor(...NEON); doc.text(routingLabel, M + doc.getTextWidth("INPUT LIST:") * (11 / 9) + 14, y); }
    if (consoleName) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(210);
      const tw = doc.getTextWidth(consoleName);
      doc.text(consoleName, W - M, y, { align: "right" });
      if (desk) doc.addImage(desk, "JPEG", W - M - tw - 7 - 40, y - 15, 40, 19.5, "sp-desk", "FAST");
    }
    doc.setDrawColor(70); doc.setLineWidth(0.75); doc.line(M, y + 6, W - M, y + 6);
    y += 20;
    const gap = 16, cw = (W - 2 * M - gap * (cols - 1)) / cols;
    const at = (x) => ({ n: x + 2, input: x + 22, mic: x + cw * 0.58, p48: x + cw - 26 });
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(140);
    const per = Math.ceil(rows.length / cols);
    for (let c = 0; c < cols && c * per < rows.length; c++) { const k = at(M + c * (cw + gap)); doc.text("CH", k.n, y); doc.text("INPUT", k.input, y); doc.text("MIC/DI", k.mic, y); doc.text("48V", k.p48, y); }
    y += 12;
    const chs = channelNumbers(rows);
    rows.forEach((r, k) => {
      const c = Math.floor(k / per), j = k % per;
      const x0 = M + c * (cw + gap), p = at(x0), ry = y + j * RH;
      if (j % 2 === 0) { doc.setFillColor(20, 20, 20); doc.rect(x0, ry - RH + 4, cw, RH, "F"); }
      doc.setFontSize(FS); doc.setFont("helvetica", "bold"); doc.setTextColor(255, 255, 255);
      doc.text(String(chs[k]), p.n, ry);
      doc.setFont("helvetica", "normal");
      doc.text(doc.splitTextToSize(String(r.input || "-"), p.mic - p.input - 6)[0], p.input, ry);
      doc.setTextColor(190);
      doc.text(doc.splitTextToSize(String(r.mic || "-"), p.p48 - p.mic - 4)[0], p.mic, ry);
      if (r.p48) { doc.setTextColor(...NEON); doc.text("+48V", p.p48, ry); }
    });
    y += per * RH + 2;
  }

  // MONITORS (red) | IEM (green): each name in their stage color with their icon.
  if (showBox) {
    y += 8;
    const colW = 96, gapB = 34, bw = 28 + colW * 2 + gapB;
    doc.setDrawColor(70); doc.setLineWidth(0.75); doc.roundedRect(M, y, bw, boxH, 5, 5);
    [["MONITORS", [240, 82, 82], wedges], ["IEM", NEON, iems]].forEach(([label, col, who], c) => {
      const x0 = M + 14 + c * (colW + gapB);
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...col);
      doc.text(label, x0, y + 14);
      doc.setDrawColor(70); doc.line(x0, y + 18, x0 + colW, y + 18);
      who.forEach(({ name, icon, color }, k) => {
        const ly = y + 30 + k * 13;
        doc.addImage(icons[icon + color], "PNG", x0, ly - 8.5, 10, 10, icon + color, "FAST");
        doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...rgb(color));
        doc.text(name, x0 + 14, ly);
      });
    });
  }
  return doc;
}

// The Stage plot circle's buttons (job 252): the PDF is made from the stage the
// act built in "Build your stage" (Members and inputs), added to their stage
// plot files like an upload, and can be saved to their phone or computer.
// `downloadOnly` (intake, job 257): just a small "Download as PDF" link that
// makes the PDF and saves it to their device; nothing is added to the files.
// Input list on the PDF is optional (job 293): one switch, remembered on
// this device, wherever the PDF is made.
const IL_KEY = "sp_pdf_input_list";
export function useInputListPref() {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(IL_KEY) !== "0"; } catch { return true; } });
  const set = (v) => { setOn(v); try { localStorage.setItem(IL_KEY, v ? "1" : "0"); } catch {} };
  return [on, set];
}
export function InputListSwitch({ on, onChange, className = "" }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)}
      className={`min-h-[40px] flex items-center justify-center gap-2.5 text-[13px] text-white/70 ${className}`}>
      <span className="relative w-9 h-5 rounded-full transition-colors" style={{ background: on ? G : "#333" }}>
        <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: on ? 18 : 2 }} />
      </span>
      Input list on the PDF
    </button>
  );
}

// Save a file to their phone or computer: the share sheet where there is
// one, else a download.
export async function saveFileToDevice(f) {
  if (!f?.name) return;
  try {
    if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: f.name }); return; }
  } catch (e) {
    if (e?.name === "AbortError") return;
  }
  const url = URL.createObjectURL(f);
  const a = document.createElement("a");
  a.href = url;
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export const stagePlotFileName = (actName) => `${MADE_PREFIX}${(actName || "My act").replace(/[\\/:*?"<>|]+/g, "").trim()}.pdf`;

export default function StagePlotPdfActions({ members = [], getInstruments, actName, files = [], onRemoveFile, onAddFile, colors = null, downloadOnly = false }) {
  const [making, setMaking] = useState(false);
  const [madeNote, setMadeNote] = useState("");
  const [made, setMade] = useState(null);
  const onCount = members.filter(placed).length;
  const [inputList, setInputList] = useInputListPref();

  const make = async () => {
    setMaking(true);
    setMadeNote("");
    try {
      const doc = await stagePlotPdf({ actName, members, getInstruments, colors, inputList });
      const name = `${MADE_PREFIX}${(actName || "My act").replace(/[\\/:*?"<>|]+/g, "").trim()}.pdf`;
      // One made plot at a time: a new one replaces the last.
      files.map((f, i) => [f, i]).filter(([f]) => String(f.name || "").startsWith(MADE_PREFIX)).map(([, i]) => i).reverse().forEach((i) => onRemoveFile(i));
      const file = new File([doc.output("blob")], name, { type: "application/pdf" });
      await onAddFile(file);
      setMade(file);
      setMadeNote("Added to your stage plot files.");
    } catch (err) {
      console.error(err);
      setMadeNote("Couldn't make it. Try again.");
    }
    setMaking(false);
  };

  // Save to their phone or computer: the share sheet where there is one, else a download.
  const savePdf = async (f = made) => {
    if (!f?.name) return;
    try {
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: f.name }); return; }
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const download = async () => {
    setMaking(true);
    try {
      const doc = await stagePlotPdf({ actName, members, getInstruments, colors, inputList });
      const name = `${MADE_PREFIX}${(actName || "My act").replace(/[\\/:*?"<>|]+/g, "").trim()}.pdf`;
      await savePdf(new File([doc.output("blob")], name, { type: "application/pdf" }));
    } catch (err) { console.error(err); }
    setMaking(false);
  };
  if (downloadOnly) {
    if (onCount === 0) return null;
    return (
      <div className="w-full h-full flex flex-col gap-1">
        <button type="button" onClick={download} disabled={making} className="w-full flex-1 min-h-[52px] px-3 rounded-[12px] border-[1.5px] border-[#3a3a3a] text-white/75 text-[14px] flex items-center justify-center gap-2 hover:border-white/40 disabled:opacity-50">
          {making ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}Download PDF
        </button>
        <InputListSwitch on={inputList} onChange={setInputList} className="!min-h-[32px] !text-[12px]" />
      </div>
    );
  }

  if (onCount === 0) {
    return <p className="text-[13px] text-white/45 text-center py-1">No stage plot? Put everyone on the stage above and ShowPilot makes one for you.</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={make} disabled={making}
        className="min-h-[46px] rounded-xl font-semibold text-[14.5px] flex items-center justify-center gap-2 disabled:opacity-40" style={{ background: G, color: "#0d0d0d" }}>
        {making ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
        {making ? "Making it…" : made ? "Make it again" : "Make my stage plot"}
      </button>
      <InputListSwitch on={inputList} onChange={setInputList} />
      {madeNote && <span className="text-center text-[12.5px]" style={{ color: madeNote.startsWith("Added") ? G : "#f87171" }}>{madeNote}</span>}
      {made && (
        <button type="button" onClick={savePdf} className="min-h-[46px] rounded-xl border font-semibold text-[14.5px] flex items-center justify-center gap-2" style={{ borderColor: G + "66", color: G, background: G + "12" }}>
          <Download className="w-4 h-4" /> Save PDF to my device
        </button>
      )}
    </div>
  );
}

// The full stage plot page's PDF icon (job 293): anyone looking at the stage,
// engineers included, can download it, with or without the input list.
export function StagePdfButton({ actName, members = [], getInstruments, colors = null, busColors = null, className = "", routing = null, routingName = "", venue = "", date = "" }) {
  const [open, setOpen] = useState(false);
  const [making, setMaking] = useState(false);
  const [err, setErr] = useState(false);
  const [inputList, setInputList] = useInputListPref();
  // Which input list goes on it (job 516): none, the act's, or the engineer's routing.
  const [which, setWhich] = useState(null);
  const pick = which || (!inputList ? "none" : routing ? "mine" : "theirs");
  const ready = members.some(placed);
  const go = async () => {
    setMaking(true); setErr(false);
    try {
      const mine = pick === "mine" && routing;
      const doc = await stagePlotPdf({
        actName, members, getInstruments, colors, busColors, venue, date,
        inputList: pick !== "none",
        inputRows: mine ? routing.rows : null,
        routingLabel: mine ? (routingName ? `${routingName}'s routing` : "My routing") : "Band's routing",
        consoleName: mine ? routing.console || "" : "",
        buses: null, // Monitors / IEM follow the stage plot (job 565)
      });
      await saveFileToDevice(new File([doc.output("blob")], stagePlotFileName(actName), { type: "application/pdf" }));
      setOpen(false);
    } catch (e) { console.error(e); setErr(true); }
    setMaking(false);
  };
  const opts = [["none", "None"], ["theirs", "Theirs"], ...(routing ? [["mine", "My routing"]] : [])];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} disabled={!ready} aria-label="Stage plot PDF" title="Stage plot PDF"
        className={`disabled:opacity-40 ${className}`} style={{ color: "rgba(140,255,61,0.75)" }}>
        <Download className="w-[18px] h-[18px]" />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[95] bg-black/70 flex items-end sm:items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Stage plot PDF" className="w-full max-w-[380px] rounded-2xl border border-[#2a2a2a] bg-[#111] p-5 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <p className="text-white text-[17px] font-semibold leading-snug">Stage plot PDF</p>
                <p className="text-white/55 text-[13px] mt-1 leading-snug">One page: the stage{pick !== "none" ? " and the input list" : ""}.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-9 h-9 -mr-2 -mt-1 flex items-center justify-center text-white/45"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[10.5px] tracking-[0.16em] text-white/45" style={{ fontFamily: SCENE_MONO }}>INPUT LIST</span>
              <div role="radiogroup" aria-label="Input list on the PDF" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${opts.length}, minmax(0, 1fr))` }}>
                {opts.map(([k, label]) => (
                  <button key={k} type="button" role="radio" aria-checked={pick === k} onClick={() => { setWhich(k); setInputList(k !== "none"); }}
                    className="min-h-[44px] rounded-[10px] border text-[13.5px] font-semibold"
                    style={pick === k ? { borderColor: G, color: G, background: G + "1f" } : { borderColor: "#333", color: "rgba(255,255,255,0.7)", background: "#161616" }}>{label}</button>
                ))}
              </div>
            </div>
            <button type="button" onClick={go} disabled={making} className="min-h-[48px] rounded-xl font-semibold text-[15px] flex items-center justify-center gap-2 disabled:opacity-60" style={{ background: G, color: "#0d0d0d" }}>
              {making ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}{making ? "Making it…" : "Download PDF"}
            </button>
            {err && <p className="text-[12.5px] text-[#f87171] text-center">Couldn't make it. Try again.</p>}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
