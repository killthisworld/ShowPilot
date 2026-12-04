import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { circleIconFor } from "@/lib/circleIcons";
import { createPortal } from "react-dom";
import { Lock, Check, CheckCircle, CalendarDays, X, Plane, ChevronLeft, ChevronRight, Send } from "lucide-react";
import SkyKey from "@/components/showpilot/SkyKey";
import NightSky from "@/components/showpilot/NightSky";
import { SCENE_MONO } from "@/lib/sceneStyle";
import PilotCardView from "@/pages/PilotCardView";

// The access key + web for the engineers' intake forms (Performer Intake and
// Opener Set Info, job 195), the same way acts get the venue's Event Form:
// the link opens a key, Unlock my web opens it (only the stars and the key
// while it opens), then the act's web: the sender (the engineer) in the
// middle, linking to their digital card (job 196), and a circle per part of
// the form. A circle is green once it's filled in.
// Phones open a circle in a sheet from the bottom; laptops beside the web.
const GREEN = "#8CFF3D";
const mono = { fontFamily: SCENE_MONO };

export function useIsDesktop() {
  const q = "(min-width: 1024px)";
  const [on, setOn] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return undefined;
    const f = () => setOn(m.matches);
    m.addEventListener?.("change", f);
    return () => m.removeEventListener?.("change", f);
  }, []);
  return on;
}

// Laptop layout that fits the window (job 202): the web is sized to the
// screen height so nothing scrolls, and it stays put when a circle opens.
// With room either side it stays centred and the circle opens to its right;
// on a narrower laptop it sits on the left the whole time.
function useViewport() {
  const get = () => ({ w: typeof window !== "undefined" ? window.innerWidth : 1366, h: typeof window !== "undefined" ? window.innerHeight : 860 });
  const [v, setV] = useState(get);
  useEffect(() => {
    const f = () => setV(get());
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return v;
}
// The web and its panel are one block, centred, sized to the window (job 247):
// the panel is always there beside the web (what's in it when nothing's open,
// the circle when one is), so nothing hugs one edge of a wide screen.
// fill (job 361, booking packages): no cap on the page width; the web keeps
// its size and the panel beside it runs to the right edge.
export function DesktopFit({ reserved = 250, top = null, web, below = null, panel = null, panelKey = "", idle = null, fill = false }) {
  const { w, h } = useViewport();
  const GAP = 40, PAD = 64;
  // The page's own width (no scrollbar), capped like the rest of the app.
  const pageW = (typeof document !== "undefined" && document.documentElement.clientWidth) || w;
  const vw = fill ? pageW : Math.min(1400, pageW);
  const avail = vw - PAD;
  // Whatever else the page holds (title, buttons, notices) takes room the
  // guess above can't know, so after drawing, the web gives back whatever
  // the page runs past the window by (job 346). A new window size starts over.
  const [give, setGive] = useState(0);
  useEffect(() => { setGive(0); }, [w, h, reserved, panelKey]);
  useLayoutEffect(() => {
    const over = document.documentElement.scrollHeight - window.innerHeight;
    if (over > 1 && over < 500) setGive((g) => Math.min(400, g + over));
  });
  const tall = Math.max(340, Math.min(fill ? 860 : 720, h - reserved - give));
  const size = Math.max(340, Math.min(tall, avail - GAP - 340));
  const panelW = fill ? Math.max(320, avail - GAP - size) : Math.max(320, Math.min(440, avail - GAP - size));
  const body = panel || idle;
  // An open window may run down to the bottom of the screen, not just the
  // web's height, so long ones scroll less or not at all (job 447); the
  // "Fill it in" list stays a narrow column beside the web.
  const panelRef = useRef(null);
  const [roomBelow, setRoomBelow] = useState(0);
  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    setRoomBelow(Math.max(0, Math.round(h - (top - window.scrollY) - 24)));
  }, [h, w, panelKey, !!panel]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxH = panel ? Math.max(size, roomBelow) : size;
  const boxW = !panel && fill ? Math.min(460, panelW) : panelW;
  return (
    <div className="mx-auto flex flex-col gap-4" style={{ width: fill ? "100%" : size + GAP + panelW, maxWidth: "100%" }}>
      {top}
      <div className="flex items-start" style={{ gap: GAP }}>
        <div className="flex flex-col gap-4 shrink-0" style={{ width: size }}>{web}{below}</div>
        <div className="shrink-0" style={{ width: panelW }} ref={panelRef}>
          {body && (
            <div key={panel ? panelKey : "idle"} className="ikw-in rounded-[18px] border border-[#262626] bg-[#151515]/95 backdrop-blur p-6 shadow-[0_20px_50px_rgba(0,0,0,0.55)] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y" style={{ maxHeight: maxH, width: boxW, maxWidth: "100%" }}>
              {body}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// The send-off (job 200): on Submit the circles pull into the centre, the
// centre circle gathers itself and shoots off into the sky toward whoever
// sent the form, then the thanks / rating fades in.
export const SEND_OFF_MS = 2050;
export const SEND_OFF_CSS = `
@keyframes so-fly { 0% { transform: none; opacity: 1; } 24% { transform: scale(.6); opacity: 1; } 34% { transform: scale(.68); opacity: 1; } 100% { transform: translate(34vw, -88vh) scale(.05); opacity: 0; } }
.so-fly { animation: so-fly 1.3s cubic-bezier(.5,0,.8,.25) .62s both; }
@keyframes so-trail { 0%, 30% { opacity: 0; transform: rotate(-65deg) scaleX(0); } 45% { opacity: .9; } 100% { opacity: 0; transform: rotate(-65deg) scaleX(1); } }
.so-trail { position: absolute; left: 50%; top: 50%; width: 120%; height: 3px; transform-origin: 0 50%; border-radius: 3px; animation: so-trail 1.3s ease-in .62s both; }
.so-gone { opacity: 0 !important; transition: opacity .45s ease; pointer-events: none; }
@keyframes so-fade { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
.so-fade { animation: so-fade 1s cubic-bezier(.2,.8,.2,1) both; }
@media (prefers-reduced-motion: reduce) { .so-fly, .so-trail { animation: none; opacity: 0; } .so-fade { animation: none; } }`;
const reducedMotion = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
export function useSendOff(active, onDone) {
  useEffect(() => {
    if (!active) return undefined;
    const t = setTimeout(() => onDone?.(), reducedMotion() ? 60 : SEND_OFF_MS);
    return () => clearTimeout(t);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
}
// A circle's style while the web collapses: slide into the middle and fade.
export const collapseStyle = (off, i = 0) => (off ? {
  left: "50%", top: "50%", width: "9%", height: "9%", opacity: 0,
  transition: `left .6s cubic-bezier(.6,0,.4,1) ${i * 25}ms, top .6s cubic-bezier(.6,0,.4,1) ${i * 25}ms, width .6s ease ${i * 25}ms, height .6s ease ${i * 25}ms, opacity .35s ease ${320 + i * 25}ms`,
} : null);
// The centre circle's wrapper: gathers, then flies off with a short trail.
export function SendOffCenter({ off, color, children }) {
  return (
    <div className={`absolute inset-0 pointer-events-none ${off ? "so-fly" : ""}`}>
      {off && <span aria-hidden="true" className="so-trail" style={{ background: `linear-gradient(90deg, transparent, ${color}cc)`, left: "auto", right: "50%", transformOrigin: "100% 50%" }} />}
      <div className="pointer-events-auto">{children}</div>
    </div>
  );
}

function SkyBack({ seed, dim = 0.3 }) {
  return (
    <div aria-hidden="true" className="fixed inset-0 isolate pointer-events-none" style={{ zIndex: 0 }}>
      <style>{`@keyframes ikw-in { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: none; } } .ikw-in { animation: ikw-in 700ms cubic-bezier(.2,.8,.2,1) both; } @media (prefers-reduced-motion: reduce) { .ikw-in { animation: none; } }${SEND_OFF_CSS}`}</style>
      <NightSky seed={seed} dim={dim} />
    </div>
  );
}

const shortLabel = (label) => {
  const t = String(label || "").trim();
  return t.length <= 16 ? t : t.split(/\s+/).slice(0, 2).join(" ");
};

// Progress in the top right (job 198): a little plane flies along the bar
// as circles go green.
export function PlaneProgress({ done = 0, total = 0, big = false, color = "#8CFF3D" }) {
  const pct = total ? Math.min(100, (done / total) * 100) : 0;
  const size = big ? 18 : 15;
  return (
    <div className={`relative ${big ? "w-[180px]" : "w-[120px]"}`} style={{ height: size + 4 }} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${done} of ${total} done`}>
      <div className={`absolute left-0 right-0 top-1/2 -translate-y-1/2 ${big ? "h-2" : "h-1.5"} rounded bg-[#1f1f1f] overflow-hidden`}>
        <div className="h-full transition-[width] duration-700 ease-out" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span aria-hidden="true" className="absolute top-1/2 transition-[left] duration-700 ease-out" style={{ left: `calc(${pct}% - ${(pct / 100) * size}px)`, transform: "translateY(-50%)" }}>
        <Plane style={{ width: size, height: size, color: pct ? color : "rgba(255,255,255,0.6)", transform: "rotate(45deg)", filter: pct ? `drop-shadow(0 0 4px ${color}aa)` : "none" }} fill="currentColor" strokeWidth={1.5} />
      </span>
    </div>
  );
}

// The sender in the middle of the web (job 196): their picture and name,
// tapping opens their digital card.
// onOpen (job 332): the centre opens its own window on the web instead (the
// act and the sender's card on a booking package).
export function SenderCircle({ center, color, desktop, onOpen = null }) {
  const c = center || {};
  const inner = c.photo ? (
    <>
      <img src={c.photo} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <span aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(6,8,6,0.85))" }} />
      {/* Kept inside the circle's width at that height (job 377): a long name
          wraps (up to three lines) instead of running past the round edge. */}
      <span className="relative mt-auto mb-[14%] font-bold leading-[0.95] max-w-[76%] line-clamp-3 break-words" style={{ fontSize: desktop ? "min(18px, 13.5cqw)" : "min(13px, 13.5cqw)", fontFamily: "'Barlow Condensed', sans-serif", textShadow: "0 1px 6px rgba(0,0,0,0.8)", textWrap: "balance" }}>{(c.name || "").toUpperCase()}</span>
    </>
  ) : (
    <>
      <span className={`${desktop ? "text-[24px]" : "text-[16px]"} font-bold leading-none break-words max-w-full px-2`} style={{ fontFamily: "'Barlow Condensed', sans-serif", color }}>{(c.name || "SHOWPILOT").toUpperCase()}</span>
      {c.label && <span className="text-[9px] sm:text-[10.5px] tracking-[0.1em] text-white/65 mt-0.5" style={mono}>{c.label.toUpperCase()}</span>}
    </>
  );
  const cls = "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[29%] aspect-square rounded-full border-2 overflow-hidden flex flex-col items-center justify-center text-center [container-type:inline-size]";
  const style = { borderColor: color, background: "#0f140c", boxShadow: `0 0 30px ${color}66` };
  // Their digital card opens over the form (job 197); back or tapping
  // outside closes it and leaves you on the form.
  const cardToken = (String(c.href || "").match(/\/pilot\/([^/?#]+)/) || [])[1] || "";
  const [cardOpen, setCardOpen] = useState(false);
  useEffect(() => {
    if (!cardOpen) return;
    const onPop = () => setCardOpen(false);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [cardOpen]);
  // Back from their logbook (opened from this card): show the card again (job 264).
  useEffect(() => {
    let again = false;
    try { again = !!cardToken && sessionStorage.getItem("sp_reopen_card") === cardToken; if (again) sessionStorage.removeItem("sp_reopen_card"); } catch {}
    if (again) setCardOpen(true);
  }, [cardToken]);
  const openCard = () => { try { window.history.pushState({ ...(window.history.state || {}), spCard: 1 }, ""); } catch {} setCardOpen(true); };
  const closeCard = () => { if (window.history.state?.spCard) window.history.back(); else setCardOpen(false); };
  if (onOpen) return <button type="button" onClick={onOpen} aria-label={`${c.name || "The act"}: ${c.openLabel || "artist and digital card"}`} className={cls} style={style}>{inner}</button>;
  if (!cardToken) return <div className={cls} style={style}>{inner}</div>;
  return (
    <>
      <button type="button" onClick={openCard} aria-label={`${c.name || "Sender"}'s digital card`} title="Open their digital card" className={cls} style={style}>{inner}</button>
      {cardOpen && createPortal(<PilotCardView token={cardToken} onClose={closeCard} />, document.body)}
    </>
  );
}

// circles: [{ key, label, short?, hint?, required?, done, body: () => node,
//   icon?: node | photo?: url | initials?: text, ring?: color, tint?: color }] (icon / photo: job 321)
//   tint (job 488): a dot in that color on a circle added by the event type.
// corner: { label, icon: Component, done?, body: () => node } for the top right (Additional services).
// cornerBL: the same, for the bottom left (Tracks; job 224).
// center.pane (job 332): { label, hint?, required?, done?, body: () => node }.
//   Tapping the centre opens it like a circle (pane "center").
export default function IntakeKeyWeb({
  color = GREEN, seed, image = "", fromLine, title, dateLine, keyCode,
  actName, keyTitle = true, center = null, circles = [], corner = null, cornerBL = null, show = null,
  onSave = null, onSend, canSend, sending = false, sendLabel = "Send", error = "", needLine = "",
  sent = false, onSentOff = null, startOpen = false, belowSend = null, onBack = null, readOnly = false, unlockLabel = "Unlock my web", showLabel = "The show",
  fill = false,
  // A real desktop layout (job 527, Book a date): the app rail, one header
  // with every action, the web on the left and the open section as a form
  // on the right. Pages that don't pass it keep the layout they have.
  //   desk: { actions, toLabel, below }
  desk = null,
}) {
  const desktop = useIsDesktop();
  // Submitted: play the send-off, then the page shows the thanks (job 200).
  useSendOff(sent, onSentOff);
  const off = !!sent;
  // startOpen: no key first (the sender's own web, e.g. a booking package; job 246).
  // Back from the sender's logbook (job 264): straight to the web, where their card reopens.
  const [phase, setPhase] = useState(() => {
    let back = false;
    try { back = !!sessionStorage.getItem("sp_reopen_card"); } catch {}
    return startOpen || back ? "open" : "idle";
  }); // idle | unlocking | open
  const [pane, setPane] = useState("start"); // start | show | corner | cornerBL | <circle key>
  const opening = phase === "unlocking";
  const N = circles.length;
  const done = circles.filter((c) => c.done).length;
  const cur = circles.find((c) => c.key === pane) || null;
  const centerPane = center?.pane || null;
  const centerOpen = pane === "center" && !!centerPane;
  const curIdx = cur ? circles.indexOf(cur) : -1;
  const close = () => setPane("start");
  const save = () => { if (cur) onSave?.(cur.key); close(); };
  const shell = !!(desk && desktop);
  // In the desktop layout the first section to fill in is open from the start (job 527).
  const opened = useRef(false);
  useEffect(() => {
    if (!shell || phase !== "open" || opened.current) return;
    opened.current = true;
    const first = circles.find((c) => c.required && !c.done) || circles.find((c) => !c.done);
    if (first) setPane(first.key);
  }, [shell, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- The key ----------
  if (phase !== "open") {
    const keyArt = (size) => (
      <div className="flex flex-col items-center gap-3">
        <div style={{ width: size, height: size }}>
          <div style={{ transform: `scale(${size / 280})`, transformOrigin: "top left" }}>
            <SkyKey seed={seed} color={color} phase={opening ? "unlocking" : "idle"} onDone={() => setPhase("open")} image={image || null} />
          </div>
        </div>
        {!opening && keyCode && <span className="text-[20px] tracking-[0.3em]" style={{ ...mono, color }}>{keyCode}</span>}
      </div>
    );
    const heading = (
      <div className="flex flex-col gap-1">
        {/* keyTitle={false} (job 360): no big title, the from-line a bit bigger. */}
        <span className={keyTitle ? "text-[14px] text-white/70" : `${desktop ? "text-[20px]" : "text-[18px]"} text-white/85 font-semibold`}>{fromLine}</span>
        {keyTitle && <h1 className={`${desktop ? "text-[56px]" : "text-[40px]"} leading-none font-bold`} style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>{title || "Your show"}</h1>}
        {dateLine && <span className="text-[14.5px] text-white/70">{dateLine}</span>}
      </div>
    );
    const action = (
      <div className="flex flex-col gap-3">
        <button type="button" disabled={opening} onClick={() => setPhase("unlocking")} className="min-h-[56px] rounded-[14px] font-bold text-[17px] flex items-center justify-center gap-2.5" style={{ background: color, color: "#0d0d0d", boxShadow: `0 0 24px ${color}55` }}>
          <Lock className="w-5 h-5" />{unlockLabel}
        </button>
        <p className="text-center text-[12.5px] text-white/55 leading-relaxed">{readOnly ? `${N} thing${N === 1 ? "" : "s"} inside. No account needed to read it.` : `${N} thing${N === 1 ? "" : "s"} to fill in. No account needed. Your answers save as you go.`}</p>
      </div>
    );
    if (desktop) {
      return (
        <div className="min-h-screen text-white relative bg-[#05060d]">
          <SkyBack seed={seed} dim={opening ? 0.1 : 0.35} />
          <div className="relative min-h-screen max-w-5xl mx-auto px-8 py-10 flex flex-col" style={{ zIndex: 1 }}>
            {!opening && <div className="text-[18px] font-bold tracking-[0.04em]" style={{ color: GREEN, fontFamily: "'Barlow Condensed', sans-serif" }}>SHOWPILOT</div>}
            {opening ? (
              <div className="flex-1 flex items-center justify-center">{keyArt(420)}</div>
            ) : (
              <div className="flex-1 grid grid-cols-2 gap-12 items-center">
                <div className="flex justify-center">{keyArt(380)}</div>
                <div className="flex flex-col gap-8">{heading}{action}</div>
              </div>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-[100dvh] text-white relative bg-[#05060d]">
        <SkyBack seed={seed} dim={opening ? 0.1 : 0.35} />
        <div className="relative min-h-[100dvh] px-5 pt-5 pb-6 flex flex-col gap-5" style={{ zIndex: 1 }}>
          {!opening && <div className="text-[18px] font-bold tracking-[0.04em]" style={{ color: GREEN, fontFamily: "'Barlow Condensed', sans-serif" }}>SHOWPILOT</div>}
          {!opening && heading}
          <div className="flex-1 flex items-center justify-center py-2">{keyArt(Math.min(opening ? 330 : 300, typeof window !== "undefined" ? window.innerWidth - 50 : 300))}</div>
          {!opening && action}
        </div>
      </div>
    );
  }

  // ---------- The web ----------
  const nodeSize = N > 9 ? 17 : 20;
  const cornerCls = "absolute w-[15%] aspect-square min-w-[54px] rounded-[12px] border-[1.5px] flex flex-col items-center justify-center gap-1 text-[10.5px] sm:text-[12px] font-bold text-center px-1 leading-tight backdrop-blur-sm";
  // The optional boxes: top right and bottom left.
  // In the desktop layout Send to is in the header instead (job 527).
  const extraBoxes = [["corner", shell ? null : corner, "right-0 top-0"], ["cornerBL", cornerBL, "left-0 bottom-0"]].filter(([, c]) => c);
  const cornerOpen = shell && pane === "corner" && corner ? corner : null;
  const openBox = extraBoxes.find(([id]) => id === pane)?.[1] || null;
  const web = (
    <div className="relative w-full aspect-square">
      <svg viewBox="0 0 100 100" className={`absolute inset-0 w-full h-full ${off ? "so-gone" : ""}`} aria-hidden="true">
        <circle cx="50" cy="50" r="37" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.3" />
        {circles.map((c, i) => {
          const ang = -Math.PI / 2 + (i * 2 * Math.PI) / N;
          return <line key={c.key} x1="50" y1="50" x2={50 + 37 * Math.cos(ang)} y2={50 + 37 * Math.sin(ang)} stroke={pane === c.key ? "rgba(255,255,255,0.7)" : c.done ? `${GREEN}80` : "rgba(255,255,255,0.16)"} strokeWidth="0.3" />;
        })}
      </svg>
      {show && (
        <button type="button" onClick={() => setPane(pane === "show" ? "start" : "show")} aria-pressed={pane === "show"} className={`${cornerCls} left-0 top-0 ${off ? "so-gone" : ""}`} style={{ borderColor: color, background: pane === "show" ? `${color}33` : "rgba(17,17,17,0.85)" }}>
          <CalendarDays className="w-[30%] h-[30%]" style={{ color }} />{showLabel}
        </button>
      )}
      {extraBoxes.map(([id, c, pos]) => {
        const Icon = c.icon || circleIconFor(c.key || id, c.label);
        return (
          <button key={id} type="button" onClick={() => setPane(pane === id ? "start" : id)} aria-pressed={pane === id} className={`${cornerCls} ${pos} ${off ? "so-gone" : ""}`}
            style={c.done ? { borderColor: GREEN, background: GREEN, color: "#0d0d0d" } : { borderColor: color, background: pane === id ? `${color}33` : "rgba(17,17,17,0.85)" }}>
            {Icon && <Icon className="w-[28%] h-[28%]" style={{ color: c.done ? "#0d0d0d" : color }} />}{c.label}
          </button>
        );
      })}
      {circles.map((c, i) => {
        const ang = -Math.PI / 2 + (i * 2 * Math.PI) / N;
        const on = pane === c.key;
        // A circle can show what it is (job 321): an icon, or a person's /
        // profile's photo (initials until there is one), with its name
        // underneath. Without either it's the name inside, as before.
        // No icon given: pick one from the circle's key / name (lib/circleIcons.js), so no circle is bare.
        const FallbackIcon = circleIconFor(c.key, c.label);
        const face = c.photo || c.initials ? "photo" : "icon";
        const ring = c.ring || (c.done ? GREEN : "rgba(255,255,255,0.28)");
        return (
          <button key={c.key} type="button" onClick={() => setPane(on ? "start" : c.key)} aria-pressed={on} aria-label={`${c.label}, ${c.done ? "done" : "not filled in yet"}`}
            className="absolute rounded-full flex items-center justify-center p-0 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${50 + 37 * Math.cos(ang)}%`, top: `${50 + 37 * Math.sin(ang)}%`, width: `${nodeSize}%`, height: `${nodeSize}%`,
              background: face === "photo" ? "#141414" : c.done ? GREEN : "rgba(21,21,21,0.92)", color: c.done && face !== "photo" ? "#0d0d0d" : "#f2f2f2",
              border: `${on ? 2.5 : face === "photo" ? 2.5 : 1.5}px solid ${on ? "#FFFFFF" : face === "photo" ? ring : c.done ? GREEN : "rgba(255,255,255,0.28)"}`,
              boxShadow: on ? "0 0 18px rgba(255,255,255,0.45)" : c.done ? `0 0 14px ${face === "photo" ? ring : GREEN}66` : "none",
              ...collapseStyle(off, i),
            }}>
            {face === "photo" ? (
              <span className="absolute inset-0 rounded-full overflow-hidden flex items-center justify-center">
                {c.photo
                  ? <img src={c.photo} alt="" className="w-full h-full object-cover" />
                  : <span className={`${desktop ? "text-[22px]" : "text-[16px]"} font-bold leading-none`} style={{ fontFamily: "'Barlow Condensed', sans-serif", color: ring }}>{c.initials}</span>}
              </span>
            ) : face === "icon" ? (
              <span aria-hidden="true" className="w-[40%] h-[40%] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full">{c.icon || <FallbackIcon />}</span>
            ) : (
              <span className={`${desktop ? "text-[13px]" : "text-[10px]"} font-bold leading-[1.05] text-center px-1 line-clamp-2`}>{c.short || shortLabel(c.label)}</span>
            )}
            {c.tint && !c.done && <span aria-hidden="true" className="absolute right-[2%] top-[2%] w-[22%] h-[22%] rounded-full border-2 border-black" style={{ background: c.tint }} />}
            {face === "photo" && c.done && (
              <span aria-hidden="true" className="absolute -right-[4%] -top-[4%] w-[30%] h-[30%] rounded-full flex items-center justify-center" style={{ background: GREEN }}>
                <Check className="w-[70%] h-[70%] text-[#0d0d0d]" strokeWidth={3.5} />
              </span>
            )}
            {face && (
              <span aria-hidden="true" className={`absolute left-1/2 top-full mt-1 -translate-x-1/2 w-[150%] text-center ${desktop ? "text-[12.5px]" : "text-[10.5px]"} font-semibold leading-tight truncate pointer-events-none`} style={{ color: on ? "#fff" : "rgba(255,255,255,0.78)", textShadow: "0 1px 4px rgba(0,0,0,0.9)" }}>{c.short || shortLabel(c.label)}</span>
            )}
          </button>
        );
      })}
      <SendOffCenter off={off} color={color}><SenderCircle center={center} color={color} desktop={desktop} onOpen={centerPane ? () => setPane(pane === "center" ? "start" : "center") : null} /></SendOffCenter>
    </div>
  );

  const panelHead = (label, sub, hint) => (
    <div className="flex flex-col items-center gap-1 text-center">
      {sub && <div className="text-[10.5px] tracking-[0.12em]" style={{ ...mono, color: sub.startsWith("DONE") ? GREEN : "rgba(255,255,255,0.55)" }}>{sub}</div>}
      <div className={`${desktop ? "text-[30px]" : "text-[22px]"} font-bold leading-tight`} style={desktop ? { fontFamily: "'Barlow Condensed', sans-serif" } : undefined}>{label}</div>
      {hint && <p className="text-[13.5px] text-white/60">{hint}</p>}
    </div>
  );
  // readOnly: someone else's web to look through (a booking package the venue opened; job 246).
  const saveBtn = readOnly
    ? <button type="button" onClick={close} className="w-full min-h-[52px] rounded-[12px] font-bold text-[16px] border border-[#333] text-white">Close</button>
    : <button type="button" onClick={save} className="w-full min-h-[52px] rounded-[12px] font-bold text-[16px]" style={{ background: GREEN, color: "#0d0d0d" }}>Save</button>;
  const circleBody = cur && (
    <div className="flex flex-col gap-3">
      {panelHead(cur.label, readOnly ? `${curIdx + 1} / ${N}` : `${cur.done ? "DONE" : cur.required ? "NEEDED" : "OPTIONAL"} · ${curIdx + 1} / ${N}`, readOnly ? null : cur.hint)}
      <div className="text-left">{cur.body()}</div>
      {saveBtn}
    </div>
  );
  const centerBody = centerOpen && (
    <div className="flex flex-col gap-3">
      {panelHead(centerPane.label, readOnly ? "" : centerPane.done ? "DONE" : centerPane.required ? "NEEDED" : "OPTIONAL", readOnly ? null : centerPane.hint)}
      <div className="text-left">{centerPane.body()}</div>
      {readOnly ? saveBtn : <button type="button" onClick={() => { onSave?.("center"); close(); }} className="w-full min-h-[52px] rounded-[12px] font-bold text-[16px]" style={{ background: GREEN, color: "#0d0d0d" }}>Save</button>}
    </div>
  );
  const cornerBody = openBox && (
    <div className="flex flex-col gap-3">
      {panelHead(openBox.label, readOnly ? "" : openBox.done ? "DONE" : openBox.required ? "NEEDED" : "OPTIONAL", null)}
      <div className="text-left">{openBox.body()}</div>
      {readOnly ? saveBtn : <button type="button" onClick={close} className="w-full min-h-[52px] rounded-[12px] font-bold text-[16px]" style={{ background: GREEN, color: "#0d0d0d" }}>Save</button>}
    </div>
  );
  // Laptop: what's in the web, beside it, until a circle is opened (job 247).
  const idleItems = [
    ...(centerPane ? [{ id: "center", label: centerPane.label, done: !!centerPane.done, required: !!centerPane.required }] : []),
    ...circles.map((c) => ({ id: c.key, label: c.label, done: c.done, required: c.required })),
    ...extraBoxes.map(([id, c]) => ({ id, label: c.label, done: c.done, required: c.required })),
  ];
  const idleBody = (
    <div className="flex flex-col gap-3">
      {panelHead(readOnly ? "What's inside" : "Fill it in", readOnly ? `${N} THING${N === 1 ? "" : "S"}` : `${done} OF ${N} DONE`, readOnly ? "Tap a circle, or pick one here." : "Tap a circle on the web, or pick one here.")}
      <div className="flex flex-col gap-1.5">
        {show && (
          <button type="button" onClick={() => setPane("show")} className="min-h-[46px] px-3 rounded-[10px] border border-[#2a2a2a] bg-[#101010] hover:border-[#444] flex items-center gap-3 text-left">
            <CalendarDays className="w-4 h-4 shrink-0" style={{ color }} />
            <span className="flex-1 min-w-0 text-[14.5px] font-semibold truncate">{showLabel}</span>
          </button>
        )}
        {idleItems.map((it) => (
          <button key={it.id} type="button" onClick={() => setPane(it.id)} className="min-h-[46px] px-3 rounded-[10px] border bg-[#101010] hover:border-[#444] flex items-center gap-3 text-left" style={{ borderColor: !readOnly && it.done ? `${GREEN}66` : "#2a2a2a" }}>
            <span className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center" style={!readOnly && it.done ? { background: GREEN } : { border: "1.5px solid rgba(255,255,255,0.3)" }}>
              {!readOnly && it.done && <Check className="w-3 h-3 text-[#0d0d0d]" strokeWidth={3} />}
            </span>
            <span className="flex-1 min-w-0 text-[14.5px] font-semibold truncate">{it.label}</span>
            {!readOnly && !it.done && it.required && <span className="shrink-0 text-[10px] tracking-[0.1em] text-white/55" style={mono}>NEEDED</span>}
            {readOnly && !it.done && it.id !== "center" && <span className="shrink-0 ml-auto text-[10px] tracking-[0.1em] text-white/40" style={mono}>NOT SENT</span>}
          </button>
        ))}
      </div>
    </div>
  );
  // Green only once every needed circle is filled (job 198).
  const needLeft = circles.filter((c) => c.required && !c.done);
  const ready = canSend && !needLeft.length;
  const sendRow = (
    <div className={`flex flex-col gap-3 ${off ? "so-gone" : ""}`}>
      {error && <p className="text-[14px] text-red-400 text-center">{error}</p>}
      {/* Always a green Submit (job 197); with something still needed it
          opens that circle instead of sending. */}
      {(
        <button type="button" onClick={() => { if (ready) onSend(); else { const need = circles.find((c) => c.required && !c.done); if (centerPane && centerPane.required && !centerPane.done) setPane("center"); else if (need) setPane(need.key); else if (corner && corner.required && !corner.done) setPane("corner"); } }} disabled={sending} aria-label={ready ? sendLabel : `${sendLabel}: fill in ${[...(centerPane && centerPane.required && !centerPane.done ? [centerPane.label] : []), ...needLeft.map((c) => c.short || c.label), ...(corner && corner.required && !corner.done ? [corner.label] : [])].join(", ")} first`} className="w-full min-h-[52px] rounded-[12px] font-bold text-[16px] flex items-center justify-center gap-2 disabled:opacity-50 transition-colors" style={ready ? { background: GREEN, color: "#0d0d0d" } : { background: "#1f1f1f", color: "rgba(255,255,255,0.45)", border: "1px solid #333" }}>
          {sending ? "Sending…" : <><CheckCircle className="w-4 h-4" />{sendLabel}</>}
        </button>
      )}
      {belowSend}
    </div>
  );
  // A Back button in the top left (job 329), for webs opened from inside the app (New event).
  const backBtn = onBack ? (
    <button type="button" onClick={onBack} aria-label="Back" className={`shrink-0 flex items-center gap-1 min-h-[44px] -ml-2 pl-1.5 pr-3 rounded-[10px] text-[15px] font-semibold text-white/75 hover:text-white ${off ? "so-gone" : ""}`}>
      <ChevronLeft className="w-5 h-5" />Back
    </button>
  ) : null;
  const header = (big) => (
    <div className={`flex items-start gap-3 ${off ? "so-gone" : ""}`}>
      <div className="flex-1 min-w-0">
        <div className="text-[11px] tracking-[0.14em] truncate" style={{ ...mono, color }}>{[actName ? `${actName}'s web` : "", dateLine].filter(Boolean).join(" · ").toUpperCase()}</div>
        <h1 className={`${big ? "text-[44px]" : "text-[28px]"} leading-[1.02] font-bold truncate`} style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>{title || "Your show"}</h1>
      </div>
      {!readOnly && (
        <div className="pt-1 flex flex-col items-end gap-1 shrink-0">
          <span className="text-[11px] tracking-[0.08em] text-white/75" style={mono}>{done} OF {N} DONE</span>
          <PlaneProgress done={done} total={N} big={big} color={GREEN} />
        </div>
      )}
    </div>
  );
  const showModal = pane === "show" && show ? createPortal(
    <div className="fixed inset-0 flex items-center justify-center p-4 text-white" style={{ zIndex: 60 }}>
      <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
      <div role="dialog" aria-modal="true" aria-label={showLabel} className="ikw-in relative w-full max-w-[520px] max-h-[88dvh] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y rounded-[18px] border border-[#2a2a2a] bg-[#141414] p-5">
        <button type="button" onClick={close} aria-label="Close" className="absolute right-2 top-2 z-10 w-10 h-10 rounded-full bg-black/60 flex items-center justify-center text-white/80"><X className="w-5 h-5" /></button>
        {show()}
      </div>
    </div>, document.body) : null;

  // A circle that opens as a whole page (job 418: the LD's 3D stage), with
  // Back at the top left to the web.
  const fullPage = cur?.page && !off ? createPortal(
    <div role="dialog" aria-modal="true" aria-label={cur.label} className="fixed inset-0 bg-[#151515] text-white overflow-y-auto overflow-x-hidden overscroll-contain" style={{ zIndex: 50 }}>
      <div className="max-w-[860px] mx-auto px-4 pt-[max(8px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
        <button type="button" onClick={close} aria-label="Back to the web" className="flex items-center gap-1 min-h-[44px] -ml-2 pl-1.5 pr-3 rounded-[10px] text-[15px] font-semibold text-white/75 hover:text-white">
          <ChevronLeft className="w-5 h-5" />Back
        </button>
        {circleBody}
      </div>
    </div>, document.body) : null;

  if (shell) {
    const needLeftAll = [...needLeft, ...(corner && corner.required && !corner.done ? [corner] : [])];
    // Save, then the next section still to fill in (none: the summary).
    const saveNext = () => {
      if (cur) onSave?.(cur.key); else if (centerOpen) onSave?.("center");
      const from = cur ? curIdx : -1;
      const next = [...circles.slice(from + 1), ...circles.slice(0, Math.max(0, from))].find((c) => !c.done && c.key !== cur?.key);
      setPane(next ? next.key : corner && !corner.done ? "corner" : "start");
    };
    const nextAfter = (() => {
      const from = cur ? curIdx : -1;
      return [...circles.slice(from + 1), ...circles.slice(0, Math.max(0, from))].find((c) => !c.done && c.key !== cur?.key) || null;
    })();
    const open = cur && !cur.page ? { label: cur.label, hint: cur.hint, body: cur.body, status: `${cur.done ? "DONE" : cur.required ? "NEEDED" : "OPTIONAL"} · ${curIdx + 1} / ${N}` }
      : centerOpen ? { label: centerPane.label, hint: centerPane.hint, body: centerPane.body, status: centerPane.done ? "DONE" : centerPane.required ? "NEEDED" : "OPTIONAL" }
      : cornerOpen ? { label: cornerOpen.label, hint: "Who the package goes to.", body: cornerOpen.body, status: cornerOpen.done ? "DONE" : "NEEDED" }
      : openBox ? { label: openBox.label, hint: null, body: openBox.body, status: openBox.done ? "DONE" : "OPTIONAL" } : null;
    const sendBtn = (
      <button type="button" disabled={sending} onClick={() => { if (ready && !(corner && corner.required && !corner.done)) onSend(); else if (corner && corner.required && !corner.done && !needLeft.length) setPane("corner"); else { const need = circles.find((c) => c.required && !c.done); if (need) setPane(need.key); } }}
        className="h-10 px-4 rounded-[10px] font-bold text-[14px] flex items-center gap-2 disabled:opacity-50 shrink-0"
        style={ready && !(corner && corner.required && !corner.done) ? { background: GREEN, color: "#0d0d0d" } : { background: "#1f1f1f", color: "rgba(255,255,255,0.5)", border: "1px solid #333" }}
        aria-label={needLeftAll.length ? `${sendLabel}: fill in ${needLeftAll.map((c) => c.short || c.label).join(", ")} first` : sendLabel}>
        <CheckCircle className="w-4 h-4" />{sending ? "Sending…" : sendLabel}
      </button>
    );
    return (
      <div className={`min-h-screen text-white bg-[#0b0b0b] ${off ? "relative" : ""}`}>
        {/* The section bodies are laid out for a phone (centred rows of
            choices); on a computer they line up from the left. */}
        <style>{`.ikw-desk-form .flex-wrap.justify-center,.ikw-desk-form div.justify-center{justify-content:flex-start}.ikw-desk-form p.text-center,.ikw-desk-form span.text-center{text-align:left}`}</style>
        {off && <SkyBack seed={seed} dim={0.25} />}
        <header className={`sticky top-0 z-30 h-[76px] px-7 border-b border-[#1c1c1c] bg-[#0b0b0b]/95 backdrop-blur flex items-center gap-4 ${off ? "so-gone" : ""}`}>
          {onBack && (
            <button type="button" onClick={onBack} className="shrink-0 flex items-center gap-1 h-10 -ml-2 pl-1 pr-2 rounded-[10px] text-[14px] text-white/65 hover:text-white"><ChevronLeft className="w-4 h-4" />Back</button>
          )}
          <div className="min-w-[120px] shrink-0 max-w-[260px]">
            {actName && <div className="text-[10.5px] tracking-[0.14em] truncate" style={{ ...mono, color }}>{String(actName).toUpperCase()}</div>}
            <h1 className="m-0 text-[24px] leading-tight font-bold truncate">{title}</h1>
          </div>
          {corner && (
            <button type="button" onClick={() => setPane("corner")} aria-pressed={pane === "corner"} className="shrink-0 max-w-[280px] h-10 px-3 rounded-[10px] border text-[13.5px] font-semibold flex items-center gap-2"
              style={corner.done ? { borderColor: `${GREEN}66`, color: GREEN } : { borderColor: `${color}88`, color, background: pane === "corner" ? `${color}1a` : "transparent" }}>
              <Send className="w-4 h-4 shrink-0" /><span className="truncate">{corner.done ? `To ${desk.toLabel || "them"}` : <><span className="hidden xl:inline">Send to: pick who it goes to</span><span className="xl:hidden">Send to</span></>}</span>
            </button>
          )}
          <span className="flex-1" />
          {!readOnly && (
            <span className="shrink-0 flex items-center gap-2.5 text-[11px] tracking-[0.1em] text-white/70" style={mono}>
              {done} OF {N}
              <span className="hidden xl:block w-[110px] h-[5px] rounded-full bg-white/10 overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${N ? (done / N) * 100 : 0}%`, background: GREEN }} /></span>
            </span>
          )}
          {desk.actions}
          {sendBtn}
        </header>
        <div className="ikw-in grid grid-cols-[minmax(300px,440px)_minmax(0,1fr)] min-h-[calc(100vh-76px)]">
          <aside className={`border-r border-[#1c1c1c] px-6 py-6 flex flex-col gap-4 ${off ? "relative" : ""}`}>
            <div className="w-full max-w-[390px] mx-auto">{web}</div>
            {error && <p className="m-0 text-[13.5px] text-red-400 text-center">{error}</p>}
            {desk.below}
          </aside>
          <main className={`min-w-0 px-10 py-7 ${off ? "so-gone" : ""}`}>
            {open ? (
              <div className="max-w-[980px] ikw-desk-form" key={pane}>
                <div className="flex items-end justify-between gap-6 pb-4 border-b border-[#1c1c1c]">
                  <div className="min-w-0">
                    <h2 className="m-0 text-[30px] leading-tight font-bold">{open.label}</h2>
                    {open.hint && !readOnly && <p className="m-0 mt-1 text-[14px] text-white/60">{open.hint}</p>}
                  </div>
                  <span className="shrink-0 text-[10.5px] tracking-[0.12em]" style={{ ...mono, color: open.status.startsWith("DONE") ? GREEN : "rgba(255,255,255,0.5)" }}>{open.status}</span>
                </div>
                <div className="pt-5 text-left">{open.body()}</div>
                <div className="mt-6 flex items-center justify-end gap-4">
                  <span className="text-[13px] text-white/45">{nextAfter ? `Next: ${nextAfter.label}` : "That's the last one"}</span>
                  {readOnly
                    ? <button type="button" onClick={close} className="h-11 px-5 rounded-[10px] border border-[#333] font-bold text-[14px]">Close</button>
                    : <button type="button" onClick={saveNext} className="h-11 px-6 rounded-[10px] font-bold text-[15px] flex items-center gap-1.5" style={{ background: GREEN, color: "#0d0d0d" }}>{nextAfter ? <>Save &amp; next<ChevronRight className="w-4 h-4" /></> : "Save"}</button>}
                </div>
              </div>
            ) : (
              // Nothing open: where things stand, and the way to finish.
              <div className="max-w-[560px] pt-10 flex flex-col gap-4">
                <h2 className="m-0 text-[30px] font-bold">{needLeftAll.length ? `${done} of ${N} in` : "Everything needed is in"}</h2>
                <p className="m-0 text-[15px] text-white/60">{needLeftAll.length ? `Still needed: ${needLeftAll.map((c) => c.label).join(", ")}. Pick a circle, or start with the next one.` : `Send it when you're ready${desk.toLabel ? ` to ${desk.toLabel}` : ""}. You can still open any circle to change it.`}</p>
                <div className="flex gap-2">
                  {needLeftAll.length ? <button type="button" onClick={() => setPane(needLeftAll[0] === corner ? "corner" : needLeftAll[0].key)} className="h-11 px-5 rounded-[10px] font-bold text-[14px]" style={{ background: color, color: "#0d0d0d" }}>Open {needLeftAll[0].label}</button> : sendBtn}
                </div>
              </div>
            )}
          </main>
        </div>
        {showModal}
        {fullPage}
      </div>
    );
  }
  if (desktop) {
    return (
      <div className="min-h-screen text-white relative bg-[#05060d]">
        <SkyBack seed={seed} dim={0.25} />
        <div className="ikw-in relative px-8 py-6" style={{ zIndex: 1 }}>
          {/* Fits the window; the web stays put and a circle opens beside it (job 202). */}
          <DesktopFit
            top={<><div className="flex items-center gap-3">{backBtn}<div className="text-[18px] font-bold tracking-[0.04em]" style={{ color: GREEN, fontFamily: "'Barlow Condensed', sans-serif" }}>SHOWPILOT</div></div>{header(true)}</>}
            idle={off ? null : idleBody}
            reserved={250 + (error ? 28 : 0)}
            web={web}
            below={sendRow}
            panel={off ? null : cur ? (cur.page ? null : circleBody) : centerOpen ? centerBody : openBox ? cornerBody : null}
            panelKey={pane}
            fill={fill}
          />
        </div>
        {showModal}
        {fullPage}
      </div>
    );
  }
  const sheetOpen = ((!!cur && !cur.page) || centerOpen || !!openBox) && !off;
  return (
    <div className="min-h-[100dvh] text-white relative bg-[#05060d]">
      <SkyBack seed={seed} dim={0.25} />
      <div className="ikw-in relative px-4 pt-4 pb-8 flex flex-col gap-3" style={{ zIndex: 1 }}>
        {backBtn}
        {header(false)}
        <div className="flex-1 flex flex-col justify-center gap-4 min-h-[calc(100dvh-140px)]">
          {web}
          {sendRow}
        </div>
      </div>
      {sheetOpen && (
        <div className="fixed inset-0" style={{ zIndex: 20 }}>
          <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 bg-black/45" />
          <div role="dialog" aria-modal="true" aria-label={cur ? cur.label : centerOpen ? centerPane.label : openBox?.label} className="absolute left-0 right-0 bottom-0 max-h-[82dvh] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y rounded-t-[22px] border-t border-[#2a2a2a] bg-[#151515] px-4 pt-2 pb-[max(20px,env(safe-area-inset-bottom))] shadow-[0_-18px_40px_rgba(0,0,0,0.6)]">
            <div className="flex items-center justify-center relative h-8 mb-1">
              <span className="w-10 h-1 rounded-full bg-[#3a3a3a]" aria-hidden="true" />
              <button type="button" onClick={close} aria-label="Close" className="absolute right-0 top-0 w-10 h-10 flex items-center justify-center text-white/60"><X className="w-5 h-5" /></button>
            </div>
            {cur ? circleBody : centerOpen ? centerBody : cornerBody}
          </div>
        </div>
      )}
      {showModal}
      {fullPage}
    </div>
  );
}

// After sending (job 195): the night sky, a big tick, and whatever comes
// after it (the rating box).
// bare (job 228): just the night sky and children (the set form's feedback step).
// `wide`: room for a two-column layout on a laptop (the booking screens).
export function IntakeSent({ seed, title = "Sent!", line, children, bare = false, wide = false }) {
  return (
    <div className="min-h-[100dvh] text-white relative bg-[#05060d] flex items-center justify-center px-4">
      <SkyBack seed={seed} dim={0.3} />
      <div className={`so-fade relative text-center max-w-sm w-full py-10 ${wide ? "lg:max-w-[920px]" : ""}`} style={{ zIndex: 1 }}>
        {!bare && <CheckCircle className="w-16 h-16 mx-auto mb-4" style={{ color: GREEN }} />}
        {!bare && <h2 className="text-[30px] font-bold mb-2" style={{ fontFamily: "'Barlow Condensed', sans-serif" }}>{title}</h2>}
        {!bare && line && <p className="text-white/60 text-[15px]">{line}</p>}
        {children}
      </div>
    </div>
  );
}
