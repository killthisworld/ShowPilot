import React from "react";

// The guest look (design-principle-guest-first-visit, Jay Dec 4): someone
// with no Show Pilot account, here for the first time. Deep space, a soft
// halo in the colour of whoever sent them, one centred column, a small tag
// on top, few words, round buttons. Same family as the invite key page.

export const GUEST_BG = "#05060d";
export const GUEST_MONO = { fontFamily: "'IBM Plex Mono', 'JetBrains Mono', ui-monospace, monospace" };
export const GUEST_DISPLAY = { fontFamily: "'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif" };
const GREEN = "#8CFF3D";

const STARS = [
  [8, 12, 1], [22, 6, 1.5], [37, 18, 1], [55, 9, 1], [71, 15, 1.5], [88, 7, 1], [93, 28, 1], [12, 34, 1.5],
  [30, 42, 1], [64, 38, 1], [81, 47, 1.5], [6, 58, 1], [45, 61, 1], [91, 66, 1], [18, 77, 1.5], [36, 86, 1],
  [58, 80, 1], [76, 91, 1.5], [96, 84, 1], [50, 96, 1],
];

export function GuestTag({ children, color }) {
  return (
    <span className="relative inline-flex items-center text-[10.5px] tracking-[0.2em] rounded-full px-3 py-1 uppercase" style={{ ...GUEST_MONO, color, border: `1px solid ${color}66` }}>
      {children}
    </span>
  );
}

// The sender's picture in a glowing ring (or their initial).
export function GuestPhoto({ src, name = "", color, size = 104 }) {
  return (
    <span className="relative shrink-0 rounded-full overflow-hidden flex items-center justify-center" style={{ width: size, height: size, background: "#151522", boxShadow: `0 0 0 3px ${GUEST_BG}, 0 0 0 5px ${color}, 0 0 40px ${color}88` }}>
      {src ? <img src={src} alt="" className="w-full h-full object-cover" /> : <span className="font-bold" style={{ ...GUEST_DISPLAY, color, fontSize: size * 0.42 }}>{(name.trim()[0] || "?").toUpperCase()}</span>}
    </span>
  );
}

export function GuestButton({ children, color, onClick, disabled, type = "button", className = "" }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`w-full min-h-[54px] rounded-full font-extrabold text-[16px] flex items-center justify-center gap-2 disabled:opacity-40 transition-opacity ${className}`}
      style={{ background: color, color: "#0d0d0d" }}>
      {children}
    </button>
  );
}

// A round field.
export function GuestField({ label, color, className = "", ...props }) {
  return (
    <label className={`block w-full text-left ${className}`}>
      {label && <span className="block mb-1.5 pl-3 text-[10px] tracking-[0.16em] text-white/55 uppercase" style={GUEST_MONO}>{label}</span>}
      <input {...props}
        className="w-full min-h-[50px] px-5 rounded-full bg-black/60 border text-white text-[16px] placeholder:text-white/30 outline-none backdrop-blur-sm"
        style={{ borderColor: `${color}55`, boxShadow: `0 0 22px ${color}14` }} />
    </label>
  );
}

// Big tap choices.
export function GuestChips({ options, value, onChange, color, cols = 2 }) {
  return (
    <div className="grid gap-2 w-full" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {options.map(([k, label]) => {
        const on = value === k;
        return (
          <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={on}
            className="min-h-[50px] px-2 rounded-2xl text-[14px] leading-tight border transition-colors"
            style={on ? { borderColor: color, background: `${color}1f`, color: "#fff", boxShadow: `0 0 18px ${color}33` } : { borderColor: "rgba(255,255,255,0.13)", background: "rgba(255,255,255,0.03)", color: "rgba(255,255,255,0.8)" }}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function GuestSteps({ count, at, color }) {
  return (
    <div className="flex gap-1.5 justify-center" aria-label={`Step ${at} of ${count}`}>
      {Array.from({ length: count }, (_, i) => <i key={i} className="block w-6 h-1 rounded-sm" style={{ background: i < at ? color : "rgba(255,255,255,0.15)" }} />)}
    </div>
  );
}

// The page: stars, the halo, one column, and a quiet line at the bottom.
export default function GuestShell({ color, children, footer, haloTop = "32%" }) {
  return (
    <div className="min-h-[100dvh] text-white relative isolate overflow-hidden flex flex-col items-center px-6 pt-[max(40px,env(safe-area-inset-top))] pb-20" style={{ background: GUEST_BG, fontFamily: "Inter, system-ui, sans-serif" }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        {STARS.map(([x, y, s], i) => <span key={i} className="absolute rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, opacity: 0.35 + (i % 3) * 0.15 }} />)}
        <div className="absolute left-1/2 rounded-full" style={{ top: haloTop, width: 520, height: 520, transform: "translate(-50%, -50%)", background: `radial-gradient(circle, ${color}2e 0%, transparent 65%)` }} />
      </div>
      <div className="relative w-full max-w-[380px] lg:max-w-[440px] flex flex-col items-center text-center gap-5 my-auto">
        {children}
      </div>
      {footer && <div className="absolute bottom-5 left-0 right-0 px-6 text-center text-[12.5px] text-white/50">{footer}</div>}
    </div>
  );
}

export function GuestSignIn({ to }) {
  return (
    <a href={`/login?redirect=${encodeURIComponent(to)}`} className="hover:text-white/80">
      Have an account? <span className="underline underline-offset-2" style={{ color: GREEN }}>Sign in</span>
    </a>
  );
}
