import React from "react";
import { ChevronRight } from "lucide-react";
import Soundwave from "@/components/showpilot/Soundwave";

// The back of a venue's or an act's digital card (jobs 532, 536): a booking
// link in the card's soundwave style. Venues and acts pick from their own
// colour (blue for a venue, red for an artist / management), black, white
// or green; techs keep the logbook back and its three styles.
export const PROFILE_BLUE = "#60A5FA";
export const PROFILE_RED = "#F87171";

const BASE = {
  black: { bg: "#000000", wave: "#FFFFFF", label: "Black / White" },
  white: { bg: "#FFFFFF", wave: "#000000", label: "White / Black" },
  green: { bg: "#8CFF3D", wave: "#000000", label: "Green / Black" },
};

// The styles a card can pick, by whose it is ("venue", "act" or "tech").
export function waveStyles(kind) {
  if (kind === "tech") return BASE;
  const c = kind === "venue" ? PROFILE_BLUE : PROFILE_RED;
  return { accent: { bg: `linear-gradient(140deg, ${c}33, transparent 80%), #0b0b0b`, wave: c, label: kind === "venue" ? "Blue" : "Red" }, ...BASE };
}
// The style in use: a venue's or an act's card starts in its own colour.
export function waveStyleKey(kind, saved) {
  const all = waveStyles(kind);
  if (saved && all[saved]) return saved;
  return kind === "tech" ? "black" : "accent";
}

// How the booking back looks in each style.
function look(kind, key) {
  const c = kind === "venue" ? PROFILE_BLUE : PROFILE_RED;
  const deep = kind === "venue" ? "#2563EB" : "#DC2626";
  switch (key) {
    case "black": return { bg: "#000000", wave: "#FFFFFF", waveOpacity: 0.9, text: "#FFFFFF", sub: "rgba(255,255,255,0.75)", kicker: c, btnBg: c, btnText: "#0b0b0b", border: "#222" };
    case "white": return { bg: "#FFFFFF", wave: "#000000", waveOpacity: 0.85, text: "#0b0b0b", sub: "rgba(11,11,11,0.7)", kicker: deep, btnBg: "#0b0b0b", btnText: "#FFFFFF", border: "#ddd" };
    case "green": return { bg: "#8CFF3D", wave: "#000000", waveOpacity: 0.85, text: "#0b0b0b", sub: "rgba(11,11,11,0.72)", kicker: "#0b0b0b", btnBg: "#0b0b0b", btnText: "#8CFF3D", border: "#8CFF3D" };
    default: return { bg: `linear-gradient(140deg, ${c}33, transparent 80%), #0b0b0b`, wave: c, waveOpacity: 0.6, text: "#FFFFFF", sub: "rgba(255,255,255,0.75)", kicker: c, btnBg: c, btnText: "#0b0b0b", border: "#222" };
  }
}

// kind: "venue" | "act"; style: the saved soundwave_template; line: the
// sub line under the name; onClick: open the booking page (none: a preview).
export default function CardBookingBack({ kind, style, seed, name, line, onClick, title, className = "", shadow = "shadow-2xl" }) {
  const L = look(kind, waveStyleKey(kind, style));
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      {...(onClick ? { type: "button", onClick, "aria-label": kind === "act" ? `Make an offer to ${name}` : `Book a date at ${name}` } : {})}
      title={title}
      className={`w-full rounded-3xl overflow-hidden ${shadow} border aspect-[16/10] relative flex flex-col justify-end p-6 text-left ${className}`}
      style={{ background: L.bg, borderColor: L.border }}
    >
      {/* A flat strip, so the soundwave keeps its bars instead of shrinking
          into a clump (its drawing is made for the strip's shape). */}
      <span aria-hidden="true" className="absolute top-6 left-6 right-6 h-8" style={{ opacity: L.waveOpacity }}>
        <Soundwave seed={seed || "pilot"} color={L.wave} bars={56} height={11} />
      </span>
      <span className="relative text-[10.5px] tracking-[0.16em] font-semibold font-['IBM_Plex_Mono',monospace]" style={{ color: L.kicker }}>{kind === "act" ? "BOOK THIS ACT" : "PLAY HERE"}</span>
      <span className="relative mt-1 text-[28px] leading-none font-extrabold tracking-[0.02em] truncate font-['Barlow_Condensed',sans-serif] uppercase" style={{ color: L.text }}>{name || "ShowPilot"}</span>
      <span className="relative mt-1.5 text-[13px] truncate" style={{ color: L.sub }}>{line}</span>
      <span className="relative mt-3 self-start h-10 px-4 rounded-full font-extrabold text-[14px] flex items-center gap-1" style={{ background: L.btnBg, color: L.btnText }}>
        {kind === "act" ? "Make an offer" : "Book a date"}<ChevronRight className="w-4 h-4" />
      </span>
    </Tag>
  );
}
