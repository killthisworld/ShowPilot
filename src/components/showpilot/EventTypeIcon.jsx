import React from "react";
import {
  Mic, Disc3, Smile, Tent, Drama, Briefcase, PartyPopper, MessageSquare, Video, CalendarDays,
  Sparkles, Star, Music, Heart, Trophy, Camera, Utensils, BookOpen, Flag, Gamepad2, Church, Sun,
} from "lucide-react";
import { typeInfo } from "@/lib/eventTypeCatalog";

// Icon keys (job 481): one per built-in type, plus the extra ones a custom
// type can pick. A subcategory never changes the icon - a wedding shows the
// Private Event icon with "Wedding" beside it.
export const TYPE_ICONS = {
  concert: Mic, club: Disc3, festival: Tent, comedy: Smile, theatre: Drama, corporate: Briefcase,
  private: PartyPopper, openmic: MessageSquare, livestream: Video,
  sparkles: Sparkles, star: Star, music: Music, heart: Heart, trophy: Trophy, camera: Camera,
  utensils: Utensils, book: BookOpen, flag: Flag, game: Gamepad2, church: Church, sun: Sun,
};

// `meta` is the event's event_type_meta (a custom type's icon / base / color
// as the owner made it), so everyone on the event sees the same icon.
const iconFor = (type, meta) => TYPE_ICONS[typeInfo(type, null, meta).icon] || CalendarDays;

// The bare glyph for a type (no tile), used for large faded backdrops.
export function EventTypeGlyph({ type, meta = null, className, style }) {
  const Icon = iconFor(type, meta);
  return <Icon className={className} style={style} />;
}

// Small colored tile for an event: its uploaded image if there is one,
// otherwise the icon for its type. Types with no icon get a calendar glyph
// in their own stable color. `color` (optional) overrides the type's color,
// e.g. fan pages use brand green.
export default function EventTypeIcon({ type, meta = null, imageUrl, size = 34, color: colorOverride }) {
  const color = colorOverride || (type ? typeInfo(type, null, meta).color : null);
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        className="shrink-0 object-cover"
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.26), border: `1px solid ${color || "#333"}66`, background: "#161616" }}
      />
    );
  }
  if (!color) return null;
  const Icon = iconFor(type, meta);
  return (
    <span
      className="shrink-0 flex items-center justify-center"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.26), background: color + "1f", border: `1px solid ${color}44`, color }}
    >
      <Icon style={{ width: size * 0.53, height: size * 0.53 }} />
    </span>
  );
}

// The type as a chip: the main type's icon, then the subcategory's name if
// there is one, else the type's (job 481).
export function EventTypeChip({ type, subtype = null, meta = null, size = "md", className = "" }) {
  if (!type) return null;
  const info = typeInfo(type, subtype, meta);
  const Icon = TYPE_ICONS[info.icon] || CalendarDays;
  const sm = size === "sm";
  return (
    <span
      title={info.subtype ? `${info.name}: ${info.subtype}` : info.name}
      className={`inline-flex items-center shrink-0 rounded-full font-bold ${className}`}
      style={{ gap: sm ? 4 : 6, height: sm ? 22 : 28, padding: sm ? "0 9px 0 7px" : "0 12px 0 10px", background: info.color, color: "#0d0d0d", fontFamily: "'Barlow Condensed', sans-serif", fontSize: sm ? 13 : 16, letterSpacing: "0.02em" }}
    >
      <Icon style={{ width: sm ? 12 : 15, height: sm ? 12 : 15 }} strokeWidth={2.3} />
      {info.label}
    </span>
  );
}
