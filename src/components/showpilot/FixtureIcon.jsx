import React from "react";

// Fixture pictures (job 500): each kind drawn the way the real fixture looks
// (yoke and base, lens, housing), its lens lit in the 3D stage's color for
// that kind. 48x48 drawings, shown small next to the word.
//   <FixtureIcon type="par" size={22} />
const DRAW = {
  spot: (
    <>
      <rect x="13" y="39" width="22" height="7" rx="2" fill="#2a2a2a" stroke="#4a4a4a" />
      <rect x="16" y="40.5" width="6" height="1.6" rx="0.8" fill="#8CFF3D" opacity="0.7" />
      <path d="M10 36V14a3 3 0 0 1 3-3h1v25zM38 36V14a3 3 0 0 0-3-3h-1v25z" fill="#3b3b3b" stroke="#555" />
      <rect x="10" y="35" width="28" height="4" rx="1.5" fill="#333" stroke="#4d4d4d" />
      <rect x="14.5" y="7" width="19" height="25" rx="7" fill="#454545" stroke="#626262" />
      <rect x="16" y="8.5" width="16" height="4" rx="2" fill="#5c5c5c" />
      <circle cx="24" cy="20" r="7" fill="#151515" stroke="#2a2a2a" />
      <circle cx="24" cy="20" r="4.6" fill="#f4f4f4" />
      <circle cx="24" cy="20" r="2.4" fill="#ffffff" />
      <circle cx="22.3" cy="18.2" r="1.1" fill="#fff" opacity="0.95" />
      <circle cx="11" cy="22" r="1.6" fill="#222" /><circle cx="37" cy="22" r="1.6" fill="#222" />
    </>
  ),
  wash: (
    <>
      <rect x="13" y="39" width="22" height="7" rx="2" fill="#2a2a2a" stroke="#4a4a4a" />
      <path d="M8 36V16a3 3 0 0 1 3-3h1v23zM40 36V16a3 3 0 0 0-3-3h-1v23z" fill="#3b3b3b" stroke="#555" />
      <rect x="8" y="35" width="32" height="4" rx="1.5" fill="#333" stroke="#4d4d4d" />
      <circle cx="24" cy="20" r="12.5" fill="#444" stroke="#626262" />
      <circle cx="24" cy="20" r="10" fill="#141414" />
      <circle cx="24" cy="20" r="2.2" fill="#93c5fd" />
      <circle cx="24" cy="13.6" r="2.2" fill="#60A5FA" /><circle cx="24" cy="26.4" r="2.2" fill="#60A5FA" />
      <circle cx="18.5" cy="16.8" r="2.2" fill="#60A5FA" /><circle cx="29.5" cy="16.8" r="2.2" fill="#60A5FA" />
      <circle cx="18.5" cy="23.2" r="2.2" fill="#60A5FA" /><circle cx="29.5" cy="23.2" r="2.2" fill="#60A5FA" />
      <circle cx="23.3" cy="19.3" r="0.8" fill="#fff" />
    </>
  ),
  beam: (
    <>
      <rect x="14" y="39" width="20" height="7" rx="2" fill="#2a2a2a" stroke="#4a4a4a" />
      <path d="M12 36V18a3 3 0 0 1 3-3h1v21zM36 36V18a3 3 0 0 0-3-3h-1v21z" fill="#3b3b3b" stroke="#555" />
      <rect x="12" y="35" width="24" height="4" rx="1.5" fill="#333" stroke="#4d4d4d" />
      <path d="M17 12a7 7 0 0 1 14 0v14a4 4 0 0 1-4 4h-6a4 4 0 0 1-4-4z" fill="#454545" stroke="#626262" />
      <circle cx="24" cy="14" r="5" fill="#151515" stroke="#2a2a2a" />
      <circle cx="24" cy="14" r="2.8" fill="#C084FC" />
      <circle cx="24" cy="14" r="1.2" fill="#f5e8ff" />
      <path d="M24 9V1" stroke="#d8b4fe" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
    </>
  ),
  par: (
    <>
      <path d="M24 3v5" stroke="#777" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="19" y="2" width="10" height="3" rx="1" fill="#666" />
      <path d="M9 22V10h30v12" fill="none" stroke="#585858" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M12 11h24l-2 25a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z" fill="#3a3a3a" stroke="#5e5e5e" />
      <path d="M14.5 15h19M14.8 19h18.4" stroke="#4f4f4f" />
      <rect x="13" y="35" width="22" height="8" rx="2" fill="#262626" stroke="#555" />
      <ellipse cx="24" cy="39" rx="9" ry="2.6" fill="#F59E0B" />
      <ellipse cx="24" cy="38.6" rx="4.5" ry="1.2" fill="#fde68a" />
      <circle cx="9" cy="22" r="1.8" fill="#666" /><circle cx="39" cy="22" r="1.8" fill="#666" />
    </>
  ),
  strobe: (
    <>
      <path d="M6 30V20h36v10" fill="none" stroke="#585858" strokeWidth="2.4" />
      <rect x="5" y="13" width="38" height="20" rx="3" fill="#3c3c3c" stroke="#626262" />
      <rect x="8" y="16" width="32" height="14" rx="2" fill="#181818" />
      <path d="M10 23h28" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <path d="M10 23h28" stroke="#e0f2fe" strokeWidth="6" strokeLinecap="round" opacity="0.25" />
      <rect x="18" y="35" width="12" height="7" rx="1.5" fill="#2a2a2a" stroke="#4a4a4a" />
    </>
  ),
  blinder: (
    <>
      <path d="M24 2v5" stroke="#777" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="5" y="7" width="38" height="36" rx="3" fill="#3a3a3a" stroke="#626262" />
      <circle cx="15" cy="17" r="7.2" fill="#1a1a1a" /><circle cx="33" cy="17" r="7.2" fill="#1a1a1a" />
      <circle cx="15" cy="33" r="7.2" fill="#1a1a1a" /><circle cx="33" cy="33" r="7.2" fill="#1a1a1a" />
      <circle cx="15" cy="17" r="5.2" fill="#FBBF24" /><circle cx="33" cy="17" r="5.2" fill="#FBBF24" />
      <circle cx="15" cy="33" r="5.2" fill="#FBBF24" /><circle cx="33" cy="33" r="5.2" fill="#FBBF24" />
      <circle cx="15" cy="17" r="2" fill="#fef3c7" /><circle cx="33" cy="17" r="2" fill="#fef3c7" />
      <circle cx="15" cy="33" r="2" fill="#fef3c7" /><circle cx="33" cy="33" r="2" fill="#fef3c7" />
    </>
  ),
  led_bar: (
    <>
      <path d="M8 30v6M40 30v6" stroke="#585858" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="2" y="17" width="44" height="13" rx="2.5" fill="#3a3a3a" stroke="#626262" />
      <rect x="4" y="19.5" width="40" height="8" rx="1.5" fill="#141414" />
      <rect x="5.5" y="21" width="4.5" height="5" rx="1" fill="#22D3EE" /><rect x="12" y="21" width="4.5" height="5" rx="1" fill="#22D3EE" />
      <rect x="18.5" y="21" width="4.5" height="5" rx="1" fill="#67e8f9" /><rect x="25" y="21" width="4.5" height="5" rx="1" fill="#67e8f9" />
      <rect x="31.5" y="21" width="4.5" height="5" rx="1" fill="#22D3EE" /><rect x="38" y="21" width="4.5" height="5" rx="1" fill="#22D3EE" />
      <rect x="5" y="34" width="38" height="3" rx="1.5" fill="#2a2a2a" stroke="#4a4a4a" />
    </>
  ),
  truss_straight: (
    <>
      <path d="M2 15h44M2 33h44" stroke="#c9ced6" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M2 19h44M2 29h44" stroke="#8b929c" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M5 15l7 18 7-18 7 18 7-18 7 18 6-15" fill="none" stroke="#aab0b9" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="1" y="13" width="3" height="22" rx="1" fill="#6b7280" /><rect x="44" y="13" width="3" height="22" rx="1" fill="#6b7280" />
    </>
  ),
  truss_box: (
    <>
      <rect x="5" y="5" width="38" height="38" rx="2" fill="none" stroke="#c9ced6" strokeWidth="2.6" />
      <rect x="10" y="10" width="28" height="28" rx="1" fill="none" stroke="#8b929c" strokeWidth="1.6" />
      <path d="M5 5l5 5M43 5l-5 5M5 43l5-5M43 43l-5-5M17 5l-7 5M31 5l7 5M17 43l-7-5M31 43l7-5" stroke="#aab0b9" strokeWidth="1.3" />
    </>
  ),
  truss_circle: (
    <>
      <circle cx="24" cy="24" r="20" fill="none" stroke="#c9ced6" strokeWidth="2.6" />
      <circle cx="24" cy="24" r="14" fill="none" stroke="#8b929c" strokeWidth="1.6" />
      <path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M38 38l-4-4M38 10l-4 4M10 38l4-4" stroke="#aab0b9" strokeWidth="1.3" />
    </>
  ),
  screen: (
    <>
      <rect x="3" y="7" width="42" height="26" rx="2" fill="#1b1b1b" stroke="#5e5e5e" strokeWidth="1.5" />
      <path d="M17 7v26M31 7v26M3 20h42" stroke="#333" />
      <rect x="5" y="9" width="10" height="9" fill="#1e3a8a" opacity="0.7" /><rect x="19" y="9" width="10" height="9" fill="#7c3aed" opacity="0.6" /><rect x="33" y="22" width="10" height="9" fill="#0e7490" opacity="0.7" />
      <path d="M20 33v8M28 33v8M14 41h20" stroke="#585858" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  // A pipe (job 501) with its hanging clamps.
  truss_pipe: (
    <>
      <rect x="2" y="21" width="44" height="5" rx="2.5" fill="#b6bcc6" stroke="#8b929c" />
      <rect x="3" y="21.6" width="42" height="1.4" rx="0.7" fill="#e5e7eb" />
      <path d="M10 13v8M38 13v8" stroke="#8b929c" strokeWidth="2" strokeLinecap="round" />
      <rect x="7.5" y="10" width="5" height="3.5" rx="1" fill="#6b7280" /><rect x="35.5" y="10" width="5" height="3.5" rx="1" fill="#6b7280" />
    </>
  ),
};
DRAW.fog = DRAW.wash;

export const hasFixtureIcon = (type) => !!DRAW[type];

export default function FixtureIcon({ type, size = 22, className = "", title }) {
  const d = DRAW[type];
  if (!d) return null;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={"shrink-0 " + className} aria-hidden={title ? undefined : true} role={title ? "img" : undefined} aria-label={title}>
      {d}
    </svg>
  );
}
