import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hashString, seededRandom } from "@/lib/constellation";
import portalMapUrl from "@/assets/portal-map.webp";
import portalMap2Url from "@/assets/portal-map-2.webp";
import portalSkyUrl from "@/assets/portal-map-sky.webp";
import portalBackUrl from "@/assets/portal-map-back.webp";
import portalTiltUrl from "@/assets/portal-map-tilt.webp";

// The back of a venue's or an act's digital card (jobs 532, 536, 537): a
// booking portal. A black hole on the left, deep space behind it, and TAP
// TO / BOOK A DATE on the right. The hole's shape is real: light bent round
// a black hole, ray-traced once into src/assets/portal-map*.webp (made by
// scripts/trace-portal-map.py). The card paints its disk from that map: hot
// and bright where it turns towards you, the far side bent over the top and
// under the bottom, streaked like gas, with the owner's own access-key arcs
// (the same as SkyKey's) as the bright bands in it. The whole card is the
// link: tapping it spins you into the hole, then opens the
// booking page. Every owner gets their own disk pattern and their own sky.
// Styles: venues Blue / Black / White / Green, acts Red / Black / White /
// Green. White and Green are negatives of the space look (ink clouds, black
// stars). Techs keep the logbook back and its three soundwave styles.
export const PROFILE_BLUE = "#60A5FA";
export const PROFILE_RED = "#F87171";
// The page background behind a shared card can be Showpilot space (job 542):
// stored as this in page_bg_image_url instead of a picture's address.
export const SPACE_PAGE_BG = "showpilot:space";

const BASE = {
  black: { bg: "#000000", wave: "#FFFFFF", label: "Black / White" },
  white: { bg: "#FFFFFF", wave: "#000000", label: "White / Black" },
  green: { bg: "#8CFF3D", wave: "#000000", label: "Green / Black" },
};

// The styles a card can pick, by whose it is ("venue", "act" or "tech").
// bg / wave: the picker swatch's background and its mark.
export function waveStyles(kind) {
  if (kind === "tech") return BASE;
  const c = kind === "venue" ? PROFILE_BLUE : PROFILE_RED;
  return {
    accent: { bg: `radial-gradient(circle at 40% 50%, ${c}55, transparent 70%), #020309`, wave: c, label: kind === "venue" ? "Blue" : "Red" },
    black: { ...BASE.black, bg: "radial-gradient(circle at 40% 50%, #ffffff33, transparent 70%), #000000" },
    white: { ...BASE.white, bg: "#F4F5F7", label: "White / Black" },
    green: BASE.green,
  };
}
// The style in use: a venue's or an act's card starts in its own colour.
export function waveStyleKey(kind, saved) {
  const all = waveStyles(kind);
  if (saved && all[saved]) return saved;
  return kind === "tech" ? "black" : "accent";
}

// How the portal looks in each style.
function look(kind, key) {
  const c = kind === "venue" ? PROFILE_BLUE : PROFILE_RED;
  const deep = kind === "venue" ? "#1D4ED8" : "#9F1239";
  switch (key) {
    case "black": return { dark: true, bg: "#000000", neb: "#9AA0B0", neb2: "#3A3F4A", nebOp: [0.85, 0.6], ink: "#FFFFFF", stars: 0.9, disk: "#FFFFFF", hot: "#FFFFFF", tap: "rgba(255,255,255,0.62)", book: "#FFFFFF", glow: "#FFFFFF", border: "#222222" };
    case "white": return { dark: false, bg: "#F4F5F7", neb: "#2A2F3A", neb2: "#000000", nebOp: [0.5, 0.32], ink: "#000000", stars: 0.85, disk: "#000000", hot: "#000000", tap: "rgba(0,0,0,0.55)", book: "#0B0B0B", glow: null, border: "#DDDDDD" };
    case "green": return { dark: false, bg: "#8CFF3D", neb: "#0F3D00", neb2: "#000000", nebOp: [0.5, 0.3], ink: "#000000", stars: 0.8, disk: "#000000", hot: "#000000", tap: "rgba(0,0,0,0.6)", book: "#0B0B0B", glow: null, border: "#8CFF3D" };
    default: return { dark: true, bg: "#020309", neb: c, neb2: deep, nebOp: [0.85, 0.6], ink: "#FFFFFF", stars: 1, disk: c, hot: "#FFFFFF", tap: c, book: "#FFFFFF", glow: c, border: "#141826" };
  }
}

// The card is drawn on a 384 x 240 board (16:10) and scales with the card.
const W = 384;
const H = 240;
const CX = W * 0.28; // the hole's centre
const CY = H * 0.5;
const HOLE_R = 26; // the hole's radius on the board (RS in the tracer)
// The part of the board the map covers (scripts/trace-portal-map.py).
const MAP = { x0: 0, x1: 330, y0: 20, y1: 220, rin: 2.5, rout: 18 };
// The owner's key rings, as bands in the disk (radius: the horizon is 1).
const RINGS = [{ slots: 22, at: 3.2, half: 0.45 }, { slots: 30, at: 5.5, half: 0.8 }, { slots: 38, at: 9, half: 1.2 }];
const FALL_MS = 800;
const SPIN = 0.7; // the inner gas goes round about every 8 seconds, the outer slower
const NOISE_BINS = 64;
const NOISE_N = 512;
const SKY_SCALE = 2.5; // the still sky is drawn once at this many pixels per board unit

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// How bright the gas glows at radius r with Doppler / redshift factor g:
// evenly bright out to r = 8, then dropping to a faint glow further out (so
// the ring round the hole has a clean outer edge, as in Interstellar, while
// the band, seen edge-on, still reaches far, fading out as it reaches the
// words), brighter where it comes at you
// (real gas would be g^4; a gentler g^1.8 keeps the far side lit).
const glow = (r, g) => Math.pow(r / 2.6, -0.8) * smooth(MAP.rin, MAP.rin + 0.5, r) * (1 - 0.92 * smooth(8, 11, r)) * (1 - smooth(11, 15.5, r)) * Math.pow(g, 1.8);

// How much brighter gas looks for how steeply the light crosses it (c:
// |cos| x 255): a thin sheet seen edge-on glows far brighter than seen face
// on. That's what makes the band through the middle bright and the ring
// round the hole fine.
const slab = (c) => Math.pow(Math.max(c / 255, 0.05), -0.7) * 0.8;

// The traced map, loaded once for every card on the page.
let mapPromise = null;
const loadImage = (url) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = url;
});
const pixels = (img) => {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  return x.getImageData(0, 0, c.width, c.height).data;
};
function loadMap() {
  if (mapPromise) return mapPromise;
  mapPromise = Promise.all([loadImage(portalMapUrl), loadImage(portalMap2Url), loadImage(portalSkyUrl), loadImage(portalBackUrl), loadImage(portalTiltUrl)]).then(([ia, ib, ic, id, ie]) => {
    const w = ia.naturalWidth; const h = ia.naturalHeight;
    const A = pixels(ia); const B = pixels(ib); const C = pixels(ic); const Dm = pixels(id); const Em = pixels(ie);
    const cw = ic.naturalWidth;
    const shadow = []; const cover = []; const idx = []; const em = []; const om = []; const phi = []; const bin = []; const ring = []; const band = []; const back = [];
    const em2 = []; const om2 = []; const phi2 = []; const bin2 = [];
    for (let i = 0, n = w * h; i < n; i++) {
      const o = i * 4;
      if (!A[o + 3]) continue;
      const rq = (A[o] << 8) | A[o + 1];
      if (!rq) { shadow.push(i); cover.push(B[o + 2]); continue; }
      const r = MAP.rin + ((rq - 1) / 65534) * (MAP.rout - MAP.rin);
      const g = 0.2 + (B[o + 1] / 255) * 1.6;
      // Seen edge-on, light passes through much more gas: brighter.
      const e = glow(r, g) * slab(Em[o]);
      // The gas seen through this gas (the far side wrapping under the hole).
      const r2 = Dm[o] ? MAP.rin + ((Dm[o] - 1) / 254) * (MAP.rout - MAP.rin) : 0;
      const e2 = Dm[o] ? glow(r2, 0.2 + (Dm[o + 1] / 255) * 1.6) * slab(Em[o + 1]) : 0;
      // Gas too faint to see isn't painted (keeps each frame quick), unless
      // the hole is behind it (then it's what keeps that pixel black).
      if (e + e2 < 0.0015 && B[o + 2] !== 255) continue;
      idx.push(i);
      back.push(B[o + 2] === 255 ? 1 : 0);
      em.push(e);
      om.push(Math.pow(r, -1.5));
      phi.push(((A[o + 2] << 8) | B[o]) / 65536);
      bin.push(((r - MAP.rin) / (MAP.rout - MAP.rin)) * (NOISE_BINS - 1));
      let ri = -1; let bw = 0;
      RINGS.forEach((rg, k) => { const t = 1 - ((r - rg.at) / rg.half) ** 2; if (t > bw) { bw = t; ri = k; } });
      ring.push(ri); band.push(bw);
      if (Dm[o]) {
        em2.push(e2); om2.push(Math.pow(r2, -1.5));
        phi2.push(Dm[o + 2] / 256); bin2.push(((r2 - MAP.rin) / (MAP.rout - MAP.rin)) * (NOISE_BINS - 1));
      } else { em2.push(0); om2.push(0); phi2.push(0); bin2.push(0); }
    }
    // The bent sky: where on the card's sky each pixel's light came from,
    // and how far that is from where the pixel is (none: no bending to show).
    const skyIdx = []; const skyX = []; const skyY = []; const skyBend = []; const skyDim = [];
    for (let i = 0, n = w * h; i < n; i++) {
      const o = i * 4;
      const rq = (A[o] << 8) | A[o + 1];
      if (A[o + 3] && ((!rq && B[o + 2] === 255) || (rq && B[o + 2] === 255))) continue; // all hole, or gas with the hole behind
      const oc = ((((i / w) | 0) >> 1) * cw + Math.min(cw - 1, (i % w) >> 1)) * 4; // the sky map is half size
      const qx = (C[oc] << 4) | (C[oc + 1] >> 4); const qy = ((C[oc + 1] & 15) << 8) | C[oc + 2];
      const sx = (qx / 4095) * 1000 - 300; const sy = (qy / 4095) * 1000 - 300;
      const bx = MAP.x0 + ((i % w) + 0.5) * ((MAP.x1 - MAP.x0) / w); const by = MAP.y0 + (((i / w) | 0) + 0.5) * ((MAP.y1 - MAP.y0) / h);
      // Strong bending near the hole, easing off further out (seen this
      // close, the whole sky would swirl; that reads as a whirlpool, not space).
      const rho = Math.hypot(bx - CX, by - CY) / HOLE_R;
      const k = 1 - 0.95 * smooth(1.1, 1.9, rho);
      const ex = bx + (sx - bx) * k; const ey = by + (sy - by) * k;
      const bend = Math.hypot(ex - bx, ey - by);
      if (bend < 0.25 || rho > 2.2) continue;
      skyIdx.push(i); skyX.push(ex); skyY.push(ey);
      // alpha (fades out with distance) and how lit (right at the edge the
      // whole sky is squeezed into a thin dark band)
      skyBend.push(smooth(0.25, 1.5, bend) * (1 - smooth(1.5, 2.2, rho)));
      // light bent right round the back (close to the edge) sees sky that
      // isn't on the card: dark
      // Dark right round the hole, but not behind see-through gas further
      // out: there a dark band read as a shadow, making the ring look like
      // it curled into the hole where it meets the band.
      const dim = smooth(1.1, 1.5, rho);
      skyDim.push(rq ? Math.max(dim, smooth(1.2, 1.3, rho)) : dim);
    }
    return {
      skyIdx: Int32Array.from(skyIdx), skyX: Float32Array.from(skyX), skyY: Float32Array.from(skyY), skyBend: Float32Array.from(skyBend), skyDim: Float32Array.from(skyDim),
      w, h, shadow: Int32Array.from(shadow), cover: Uint8Array.from(cover), idx: Int32Array.from(idx), back: Uint8Array.from(back),
      em: Float32Array.from(em), om: Float32Array.from(om), phi: Float32Array.from(phi),
      bin: Float32Array.from(bin), ring: Int8Array.from(ring), band: Float32Array.from(band),
      em2: Float32Array.from(em2), om2: Float32Array.from(om2), phi2: Float32Array.from(phi2), bin2: Float32Array.from(bin2),
    };
  });
  mapPromise.catch(() => { mapPromise = null; });
  return mapPromise;
}

// The owner's own disk: their key's arcs (on / off slots, as SkyKey makes
// them) and the streaks of gas, both from the seed. Made once per seed.
const diskCache = new Map();
function ownerDisk(seedText) {
  const key = seedText || "showpilot";
  if (diskCache.has(key)) return diskCache.get(key);
  const base = hashString(key);
  const slots = RINGS.map((ring, ri) => {
    const on = Array.from({ length: ring.slots }, (_, i) => seededRandom(base + ri * 997 + i * 31) > 0.38);
    on[0] = true;
    return Uint8Array.from(on, Number);
  });
  // Smooth both round the disk and across it (so the gas flows in soft
  // bands, not thin stripes): layers of eased noise, [cells round, cells
  // across, strength].
  const noise = new Float32Array(NOISE_BINS * NOISE_N);
  const ease = (f) => f * f * (3 - 2 * f);
  [[6, 4, 1], [16, 10, 0.6], [40, 26, 0.35], [90, 50, 0.2]].forEach(([cu, cr, amp], o) => {
    const lat = new Float32Array((cr + 2) * cu);
    for (let b = 0; b < cr + 2; b++) for (let j = 0; j < cu; j++) lat[b * cu + j] = seededRandom(base + o * 104729 + b * 7919 + j * 13);
    for (let b = 0; b < NOISE_BINS; b++) {
      const v = (b / (NOISE_BINS - 1)) * cr; const b0 = Math.floor(v); const fb = ease(v - b0);
      const r0 = b0 * cu; const r1 = (b0 + 1) * cu;
      for (let k = 0; k < NOISE_N; k++) {
        const u = (k / NOISE_N) * cu; const j = Math.floor(u); const fu = ease(u - j); const j1 = (j + 1) % cu;
        const a0 = lat[r0 + j] * (1 - fu) + lat[r0 + j1] * fu;
        const a1 = lat[r1 + j] * (1 - fu) + lat[r1 + j1] * fu;
        noise[b * NOISE_N + k] += amp * (a0 * (1 - fb) + a1 * fb);
      }
    }
  });
  let lo = Infinity; let hi = -Infinity;
  for (let i = 0; i < noise.length; i++) { const v = noise[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < noise.length; i++) noise[i] = (noise[i] - lo) / (hi - lo || 1);
  const out = { slots, noise };
  diskCache.set(key, out);
  return out;
}

// Start loading the black hole before the card is flipped (the card's
// front calls this), so the back is ready when it turns.
export function preloadPortal(seed) {
  const idle = typeof window !== "undefined" && window.requestIdleCallback ? window.requestIdleCallback : (f) => setTimeout(f, 200);
  idle(() => { loadMap().catch(() => {}); if (seed) ownerDisk(seed); });
}

// Paint one frame of the disk into `px` (RGBA). t: how far it has turned.
// The gas streaks at angle ph (turns) and radius bin bf, smooth between
// samples and between radii.
function streaks(noise, ph, bf) {
  const u = ph * NOISE_N; const j = u | 0; const fu = u - j; const j2 = (j + 1) % NOISE_N;
  const b0 = bf | 0; const fb = bf - b0; const b1 = Math.min(NOISE_BINS - 1, b0 + 1);
  const n0 = noise[b0 * NOISE_N + j] * (1 - fu) + noise[b0 * NOISE_N + j2] * fu;
  const n1 = noise[b1 * NOISE_N + j] * (1 - fu) + noise[b1 * NOISE_N + j2] * fu;
  const n = n0 * (1 - fb) + n1 * fb;
  return 0.3 + 1.05 * n * Math.sqrt(n); // n^1.5: crisper strands
}

function paint(map, own, L, px, t) {
  const [dr, dg, db] = L.diskRgb;
  const dark = L.dark;
  for (let k = 0, n = map.idx.length; k < n; k++) {
    let ph = map.phi[k] - t * map.om[k];
    ph -= Math.floor(ph);
    let tex = streaks(own.noise, ph, map.bin[k]);
    // The owner's key arcs: brighter where an arc is, dimmer in its gaps,
    // with soft ends.
    const ri = map.ring[k];
    if (ri >= 0) {
      const sl = own.slots[ri]; const ns = RINGS[ri].slots;
      const v = ph * ns; const s0 = v | 0; const f = v - s0;
      const here = sl[s0]; const next = sl[(s0 + 1) % ns]; const prev = sl[(s0 + ns - 1) % ns];
      let on = here;
      if (f > 0.85) on = here + (next - here) * smooth(0.85, 1.15, f);
      else if (f < 0.15) on = prev + (here - prev) * smooth(-0.15, 0.15, f);
      tex *= 1 + map.band[k] * (on * 0.8 - 0.3);
    }
    let I = map.em[k] * tex * L.exposure;
    if (map.em2[k] > 0) {
      let p2 = map.phi2[k] - t * map.om2[k];
      p2 -= Math.floor(p2);
      I += map.em2[k] * streaks(own.noise, p2, map.bin2[k]) * L.exposure * 0.9;
    }
    const a = 1 - Math.exp(-I);
    const o = map.idx[k] * 4;
    // The hole behind this gas: glowing gas over black, not over space.
    const hole = map.back[k] === 1;
    if (dark) {
      const w = a > 0.6 ? Math.min(1, (a - 0.6) / 0.4) : 0; // white-hot where brightest
      const m = hole ? Math.min(1, a * 1.5) : 1;
      px[o] = (dr + (255 - dr) * w) * m; px[o + 1] = (dg + (255 - dg) * w) * m; px[o + 2] = (db + (255 - db) * w) * m;
      px[o + 3] = hole ? 255 : a * 255;
    } else {
      px[o] = 0; px[o + 1] = 0; px[o + 2] = 0; px[o + 3] = hole ? 255 : Math.min(1, a * 1.15) * 255;
    }
  }
}

const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgb01 = (hex) => hexRgb(hex).map((v) => (v / 255).toFixed(3));

// The space behind it: clouds and stars, from the seed. Stars are mostly
// faint and a few bright, a little warm or cool (on dark cards), some in
// clusters; the brighter ones glow and twinkle.
const STAR_TINTS = ["#FFFFFF", "#FFFFFF", "#FFFFFF", "#FFFFFF", "#D8E6FF", "#D8E6FF", "#FFF0D6", "#FFD9B5"];
function useSky(seedText) {
  return useMemo(() => {
    const base = hashString(seedText || "showpilot");
    const sb = hashString(`${seedText || "showpilot"}stars`);
    const R = (k) => seededRandom(sb + k);
    const twinkle = (k) => ({ dur: 2.4 + R(k) * 4, delay: -R(k + 1) * 6 });
    const star = (x, y, u, k) => {
      const r = 0.16 + Math.pow(u, 5) * 1.35;
      return {
        x, y, r,
        o: Math.min(1, 0.22 + (r - 0.16) * 0.7 + R(k + 3) * 0.25),
        tint: STAR_TINTS[Math.floor(R(k + 5) * STAR_TINTS.length)],
        tw: r > 0.5 || R(k + 7) < 0.18 ? twinkle(k + 9) : null,
      };
    };
    const stars = Array.from({ length: 240 }, (_, i) => star(R(i * 7) * W, R(i * 13) * H, R(i * 17), i * 31));
    // Clusters: a dense knot of small stars with a faint haze, away from the
    // hole and the words.
    const spots = [[300, 26], [355, 222], [190, 214], [36, 30], [250, 34], [42, 214]];
    const pick = Math.floor(R(4001) * spots.length);
    const clusters = [spots[pick], spots[(pick + 2 + Math.floor(R(4003) * 3)) % spots.length]].map(([cx, cy], c) => {
      const spread = 7 + R(4005 + c) * 6;
      const members = Array.from({ length: 70 }, (_, i) => {
        const k = 5000 + c * 997 + i * 11;
        const a = R(k) * Math.PI * 2; const d = Math.sqrt(-2 * Math.log(Math.max(1e-6, R(k + 1)))) * spread * 0.6;
        return star(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, R(k + 2) * 0.82, k);
      });
      return { cx, cy, spread, members };
    });
    // The brightest few, with soft spikes.
    const glints = Array.from({ length: 5 }, (_, i) => ({
      x: R(i * 71 + 3) * W,
      y: R(i * 89 + 5) * H,
      l: 4 + R(i * 5) * 6,
      tw: twinkle(i * 19 + 700),
    }));
    // Shooting stars: two, each crossing now and then, high up (above the
    // words, which start about a quarter of the way down).
    // (the first one a few seconds after the card shows: each crosses at
    // 90% of its cycle)
    const meteors = [
      { x: 330 + R(6001) * 30, y: 6 + R(6003) * 8, dur: 9 + R(6005) * 4, at: 2.5 + R(6007) * 2 },
      { x: 150 + R(6011) * 50, y: 8 + R(6013) * 12, dur: 13 + R(6015) * 5, at: 8 + R(6017) * 3 },
    ].map((m) => ({ ...m, delay: m.at - 0.9 * m.dur }));
    // Extra faint stars near the hole, only drawn bent round it.
    const near = Array.from({ length: 260 }, (_, i) => {
      const a = R(i * 41 + 9) * Math.PI * 2;
      const d = HOLE_R * (1.05 + Math.pow(R(i * 43 + 11), 1.6) * 2.6);
      return { x: CX + Math.cos(a) * d, y: CY + Math.sin(a) * d, r: 0.15 + R(i * 47) * 0.35, o: 0.12 + R(i * 53) * 0.4 };
    });
    const all = [...stars, ...clusters.flatMap((c) => c.members)];
    return { stars, clusters, glints, meteors, near, still: all.filter((st) => !st.tw), twinkling: all.filter((st) => st.tw), cloud: base % 97, cloud2: (base >> 5) % 97 };
  }, [seedText]);
}


// The still sky (clouds and stars) drawn once into a picture, kept per card
// and style: the SVG's cloud filters are slow to draw, so the card shows
// this picture instead of the live SVG once it's ready.
const skyPics = new Map();
function skyPicture(svgEl, key) {
  if (skyPics.has(key)) return skyPics.get(key);
  const clone = svgEl.cloneNode(true);
  clone.setAttribute("width", String(W * SKY_SCALE)); clone.setAttribute("height", String(H * SKY_SCALE));
  clone.setAttribute("preserveAspectRatio", "none");
  clone.removeAttribute("class"); clone.removeAttribute("style");
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  const p = loadImage(url).then((img) => {
    // Rasterise now (an SVG picture can otherwise be redrawn at every paint).
    const c = document.createElement("canvas");
    c.width = W * SKY_SCALE; c.height = H * SKY_SCALE;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return c;
  });
  p.catch(() => { skyPics.delete(key); URL.revokeObjectURL(url); });
  skyPics.set(key, p);
  return p;
}

// The sky bent round the hole: the card's own sky seen through the traced
// map, so stars and clouds near the hole smear into arcs. Fades out where
// the bending is too small to see. Kept per card and style. If the browser
// won't let the sky be read back, the card simply goes without.
const bentSkies = new Map();
function bendSky(pic, map, edge, key) {
  if (bentSkies.has(key)) return bentSkies.get(key);
  const scale = map.w / (MAP.x1 - MAP.x0);
  const fw = Math.round(W * scale); const fh = Math.round(H * scale);
  const c = document.createElement("canvas");
  c.width = fw; c.height = fh;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(pic, 0, 0, fw, fh);
  const src = x.getImageData(0, 0, fw, fh).data;
  const outC = document.createElement("canvas");
  outC.width = map.w; outC.height = map.h;
  const ctx = outC.getContext("2d");
  const out = ctx.createImageData(map.w, map.h);
  const d = out.data;
  const fold = (v, n) => { v %= 2 * n; if (v < 0) v += 2 * n; return v < n ? v : 2 * n - 1 - v; };
  for (let k = 0, n = map.skyIdx.length; k < n; k++) {
    const i = map.skyIdx[k];
    const sx = fold(Math.round(map.skyX[k] * scale), fw); const sy = fold(Math.round(map.skyY[k] * scale), fh);
    const j = (sy * fw + sx) * 4; const o = i * 4;
    // Right at the hole's edge the whole sky is squeezed into a thin band:
    // dark on a dark card, the card's own colour on a light one (so the
    // hole keeps a crisp edge).
    const m = map.skyDim[k];
    d[o] = edge[0] + (src[j] - edge[0]) * m; d[o + 1] = edge[1] + (src[j + 1] - edge[1]) * m; d[o + 2] = edge[2] + (src[j + 2] - edge[2]) * m;
    d[o + 3] = Math.max(map.skyBend[k], 1 - m) * 255;
  }
  ctx.putImageData(out, 0, 0);
  bentSkies.set(key, outC);
  return outC;
}

// The moving sky, one frame at time t (seconds): twinkling stars (the
// brightest with a soft glow and spikes) and, now and then, a shooting
// star. Stars near the hole are left to the bent stars (paintStars).
function drawLive(ctx, sky, L, t, still) {
  const sc = STAR_SCALE;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W * sc, H * sc);
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  const near = (x, y) => Math.hypot(x - CX, y - CY) / (HOLE_R * STAR_OUT);
  const tw = (st) => (still ? 1 : 0.3 + 0.7 * (0.5 + 0.5 * Math.cos(((t + st.tw.delay) / st.tw.dur) * Math.PI * 2)));
  for (const st of sky.twinkling) {
    const fade = smooth(3 / STAR_OUT, 1, near(st.x, st.y));
    if (fade <= 0) continue;
    const a = st.o * L.stars * tw(st) * fade;
    const fill = L.dark ? st.tint : L.ink;
    if (st.r > 0.6) {
      const g = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, st.r * 3.2);
      g.addColorStop(0, fill); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = a * 0.45; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = a; ctx.fillStyle = fill;
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = L.ink; ctx.fillStyle = L.ink;
  for (const gl of sky.glints) {
    const fade = smooth(3 / STAR_OUT, 1, near(gl.x, gl.y));
    if (fade <= 0) continue;
    const a = 0.9 * tw(gl) * fade;
    const g = ctx.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, 3.4);
    g.addColorStop(0, L.ink); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = a * 0.5; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(gl.x, gl.y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = a; ctx.fillStyle = L.ink;
    ctx.beginPath(); ctx.arc(gl.x, gl.y, 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = a * 0.5; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(gl.x - gl.l, gl.y); ctx.lineTo(gl.x + gl.l, gl.y); ctx.moveTo(gl.x, gl.y - gl.l); ctx.lineTo(gl.x, gl.y + gl.l); ctx.stroke();
  }
  if (still) return;
  // Shooting stars: each crosses in the last tenth of its cycle.
  for (const m of sky.meteors) {
    let p = ((t + m.delay) / m.dur) % 1; if (p < 0) p += 1;
    if (p < 0.9) continue;
    const q = (p - 0.9) / 0.1;
    const x = m.x - 138 * q; const y = m.y + 34.5 * q;
    const a = Math.min(1, (p - 0.9) / 0.01) * (1 - smooth(0.7, 1, q));
    const g = ctx.createLinearGradient(x, y, x + 26, y - 6.5);
    g.addColorStop(0, L.ink); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = a; ctx.strokeStyle = g; ctx.lineWidth = 0.7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 26, y - 6.5); ctx.stroke();
    ctx.fillStyle = L.ink;
    ctx.beginPath(); ctx.arc(x, y, 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Stars near the hole, bent round it (a point lens: each star shows as an
// arc pushed out from the hole, longer the closer it is to the ring, plus a
// faint second image on the far side, inside the ring). The bending eases
// off further out, where the card's own (unbent) stars take over.
const STAR_SCALE = 2; // canvas pixels per board unit
const STAR_OUT = 3.8; // bent out to this many hole radii
function paintStars(sky, L, cv) {
  if (cv.width !== W * STAR_SCALE) { cv.width = W * STAR_SCALE; cv.height = H * STAR_SCALE; }
  const ctx = cv.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.setTransform(STAR_SCALE, 0, 0, STAR_SCALE, 0, 0);
  ctx.lineCap = "round";
  const tE = HOLE_R * 1.5; // the Einstein ring
  const all = [
    ...sky.stars.map((s) => ({ ...s, o: s.o * L.stars })),
    ...sky.clusters.flatMap((c) => c.members).map((s) => ({ ...s, o: s.o * L.stars })),
    ...sky.glints.map((g) => ({ x: g.x, y: g.y, r: 1.1, o: 0.85 })),
    ...sky.near.map((s) => ({ ...s, o: s.o * L.stars })),
  ];
  // Tapered: brightest in the middle, thinning out to the ends.
  const arc = (rad, ang, half, width, alpha) => {
    if (alpha < 0.02) return;
    [[1, 0.3, 0.7], [0.55, 0.45, 0.85], [0.22, 0.7, 1]].forEach(([f, a, wf]) => {
      ctx.globalAlpha = Math.min(1, alpha * a);
      ctx.lineWidth = width * wf;
      ctx.beginPath();
      ctx.arc(CX, CY, rad, ang - half * f, ang + half * f);
      ctx.stroke();
    });
  };
  ctx.strokeStyle = L.ink;
  for (const s of all) {
    const dx = s.x - CX; const dy = s.y - CY;
    const t = Math.hypot(dx, dy);
    if (t > HOLE_R * STAR_OUT || t < 0.5) continue;
    const fade = 1 - smooth(HOLE_R * 3, HOLE_R * STAR_OUT, t); // hand over to the unbent stars
    const ang = Math.atan2(dy, dx);
    const root = Math.sqrt(t * t + 4 * tE * tE);
    const lensK = 1 - smooth(HOLE_R * 2.6, HOLE_R * STAR_OUT, t);
    const t1 = t + ((t + root) / 2 - t) * lensK;
    const rho1 = t1 / HOLE_R;
    const half = (0.01 + 0.5 * Math.exp(-(rho1 - 1.15) * 1.9)) * (0.3 + 0.7 * lensK);
    const w = Math.max(0.28, s.r * 1.0);
    arc(t1, ang, half, w, (s.o * fade * 2) / (1 + half * 1.5));
    // the second image, on the far side, just outside the hole
    const t2 = (root - t) / 2;
    if (t2 > HOLE_R * 1.08 && lensK > 0.3) arc(t2, ang + Math.PI, half * 1.3, w * 0.8, s.o * fade * 0.35 * lensK);
  }
}

// The photon ring: light that goes round the hole many times before it
// gets out, a thin bright ring right at the hole's edge, brighter on the
// side turning towards you. Drawn once.
function paintRing(map, L, cv) {
  if (cv.width !== map.w) { cv.width = map.w; cv.height = map.h; }
  const ctx = cv.getContext("2d");
  const out = ctx.createImageData(map.w, map.h);
  const d = out.data;
  const sx = (MAP.x1 - MAP.x0) / map.w; const sy = (MAP.y1 - MAP.y0) / map.h;
  const [dr, dg, db] = L.diskRgb;
  // The ring is behind the hole's near side: where that gas crosses in
  // front, it hides the ring, as much as the gas is bright.
  const hide = new Float32Array(map.w * map.h);
  for (let k = 0, n = map.idx.length; k < n; k++) {
    if (map.phi[k] < 0.5) hide[map.idx[k]] = 1 - Math.exp(-map.em[k] * L.exposure * 1.5);
  }
  const x0 = Math.max(0, Math.floor((CX - HOLE_R * 1.6 - MAP.x0) / sx)); const x1 = Math.min(map.w, Math.ceil((CX + HOLE_R * 1.6 - MAP.x0) / sx));
  const y0 = Math.max(0, Math.floor((CY - HOLE_R * 1.6 - MAP.y0) / sy)); const y1 = Math.min(map.h, Math.ceil((CY + HOLE_R * 1.6 - MAP.y0) / sy));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const dx = MAP.x0 + (x + 0.5) * sx - CX; const dy = MAP.y0 + (y + 0.5) * sy - CY;
      const rho = Math.hypot(dx, dy) / HOLE_R;
      if (rho < 0.9 || rho > 1.6) continue;
      const side = 1 - 0.5 * (dx / (rho * HOLE_R)); // brighter on the left
      const I = (1.8 * Math.exp(-(((rho - 1.03) / 0.035) ** 2)) + 0.12 * Math.exp(-(((rho - 1.06) / 0.06) ** 2))) * side;
      const o = (y * map.w + x) * 4;
      const a = (1 - Math.exp(-I * (L.dark ? 1.4 : 1))) * (1 - hide[y * map.w + x]);
      if (L.dark) {
        const w = a > 0.5 ? Math.min(1, (a - 0.5) / 0.5) : 0;
        d[o] = dr + (255 - dr) * w; d[o + 1] = dg + (255 - dg) * w; d[o + 2] = db + (255 - db) * w;
      }
      d[o + 3] = a * 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}

// The picker's little mark for a portal style: a tipped ring round a black hole.
export function HorizonSwatch({ color }) {
  return (
    <svg viewBox="0 0 60 40" className="w-full h-full" aria-hidden="true">
      <ellipse cx="30" cy="20" rx="24" ry="5" fill="none" stroke={color} strokeWidth="2" transform="rotate(-9 30 20)" />
      <path d="M19 19 A11 11 0 0 1 41 16" fill="none" stroke={color} strokeWidth="3" transform="rotate(-9 30 20)" />
      <circle cx="30" cy="20" r="8.5" fill="#000" />
      <path d="M7 24 Q30 29 53 16" fill="none" stroke={color} strokeWidth="2.4" />
    </svg>
  );
}

// kind: "venue" | "act"; style: the saved soundwave_template; name: whose
// card (for the label only); onClick: open the booking page (none: a preview).
export default function CardBookingBack({ kind, style, seed, name, onClick, title, className = "", shadow = "shadow-2xl" }) {
  const styleKey = waveStyleKey(kind, style);
  const L = useMemo(() => {
    const l = look(kind, styleKey);
    return { ...l, diskRgb: hexRgb(l.dark ? l.disk : "#000000"), exposure: l.dark ? 3.6 : 2.8 };
  }, [kind, styleKey]);
  const sky = useSky(seed);
  const own = useMemo(() => ownerDisk(seed), [seed]);
  const id = `cbb${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [falling, setFalling] = useState(false);
  const fallingRef = useRef(false);
  fallingRef.current = falling;
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const bloomRef = useRef(null);
  const skyRef = useRef(null);
  const starsRef = useRef(null);
  const liveRef = useRef(null);
  const ringRef = useRef(null);
  const svgRef = useRef(null);
  const timers = useRef([]);
  // The still sky as a picture, once it's drawn (until then the live SVG shows).
  const skyKey = `${seed || "pilot"}|${kind}|${styleKey}`;
  const [skyPic, setSkyPic] = useState(null);
  const skyPicRef = useRef(null);
  useLayoutEffect(() => {
    let gone = false;
    setSkyPic(null);
    if (svgRef.current) {
      skyPicture(svgRef.current, skyKey).then((c) => { if (!gone) setSkyPic({ key: skyKey, c }); }).catch(() => {});
    }
    return () => { gone = true; };
  }, [skyKey]);
  useLayoutEffect(() => {
    const cv = skyPicRef.current;
    if (!cv || !skyPic) return;
    if (cv.width !== skyPic.c.width) { cv.width = skyPic.c.width; cv.height = skyPic.c.height; }
    cv.getContext("2d").drawImage(skyPic.c, 0, 0);
  }, [skyPic]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Paint the disk, and keep it turning while the card is on screen.
  useEffect(() => {
    let raf = 0; let alive = true; let seen = true; let last = 0; let turned = 0; let speed = 1;
    let io = null;
    loadMap().then((map) => {
      const cv = canvasRef.current; const bl = bloomRef.current;
      if (!alive || !cv) return;
      if (cv.width !== map.w) { cv.width = map.w; cv.height = map.h; }
      // The glow: the gas drawn small and stretched back up (soft, and far
      // cheaper than blurring it every frame).
      const bw = Math.round(map.w / 5); const bh = Math.round(map.h / 5);
      if (bl && bl.width !== bw) { bl.width = bw; bl.height = bh; }
      const ctx = cv.getContext("2d");
      const bctx = bl?.getContext("2d");
      const frame = ctx.createImageData(map.w, map.h);
      const px = frame.data;
      for (let i = 0; i < map.shadow.length; i++) px[map.shadow[i] * 4 + 3] = map.cover[i];
      if (ringRef.current) paintRing(map, L, ringRef.current);
      if (starsRef.current) paintStars(sky, L, starsRef.current);
      const live = liveRef.current;
      if (live && live.width !== W * STAR_SCALE) { live.width = W * STAR_SCALE; live.height = H * STAR_SCALE; }
      const lctx = live ? live.getContext("2d") : null;
      const skyStart = performance.now();
      if (lctx) drawLive(lctx, sky, L, 0, reduced);
      // The bent sky, from the still sky's picture (kept per card and style).
      if (skyRef.current && svgRef.current) {
        const key = skyKey;
        skyPicture(svgRef.current, key).then((pic) => {
          if (!alive || !skyRef.current) return;
          let bent = null;
          try { bent = bendSky(pic, map, L.dark ? [0, 0, 0] : hexRgb(L.bg), key); } catch { return; }
          const sc = skyRef.current;
          if (sc.width !== bent.width) { sc.width = bent.width; sc.height = bent.height; }
          const sctx = sc.getContext("2d");
          sctx.clearRect(0, 0, sc.width, sc.height);
          sctx.drawImage(bent, 0, 0);
        }).catch(() => {});
      }
      let cost = 0; let frames = 0; let step = 1 / 24;
      const draw = () => {
        const t0 = performance.now();
        paint(map, own, L, px, turned);
        if (lctx && !reduced) drawLive(lctx, sky, L, (performance.now() - skyStart) / 1000, false);
        // A slow phone: turn more slowly rather than hog it.
        cost += performance.now() - t0; frames++;
        if (frames === 20 && cost / frames > 12) step = 1 / 12;
        ctx.putImageData(frame, 0, 0);
        if (bctx) { bctx.clearRect(0, 0, bw, bh); bctx.drawImage(cv, 0, 0, bw, bh); if (ringRef.current) bctx.drawImage(ringRef.current, 0, 0, bw, bh); }
      };
      draw();
      if (reduced) return;
      const tick = (now) => {
        if (!alive) return;
        raf = requestAnimationFrame(tick);
        if (!seen || document.hidden) { last = now; return; }
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        if (dt < step && last) return; // about 24 frames a second is plenty
        last = now;
        // Tapped: the disk spins up as you fall in.
        speed = fallingRef.current ? Math.min(40, speed * 1.25 + 1) : Math.max(1, speed * 0.9);
        turned += dt * SPIN * speed;
        draw();
      };
      raf = requestAnimationFrame(tick);
      if (typeof IntersectionObserver !== "undefined" && wrapRef.current) {
        io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
        io.observe(wrapRef.current);
      }
    }).catch(() => {});
    return () => { alive = false; cancelAnimationFrame(raf); io?.disconnect(); };
  }, [own, L, sky, reduced, skyKey]);

  const go = () => {
    if (!onClick || falling) return;
    if (reduced) { onClick(); return; }
    setFalling(true);
    timers.current.push(setTimeout(() => {
      onClick();
      // Still here (the page didn't change): come back out of the hole.
      timers.current.push(setTimeout(() => setFalling(false), 500));
    }, FALL_MS));
  };

  const [r1, g1, b1] = rgb01(L.neb);
  const [r2, g2, b2] = rgb01(L.neb2);
  const pct = (v, of) => `${(v / of) * 100}%`;
  const mapBox = { left: pct(MAP.x0, W), top: pct(MAP.y0, H), width: pct(MAP.x1 - MAP.x0, W), height: pct(MAP.y1 - MAP.y0, H) };

  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      ref={wrapRef}
      {...(onClick ? { type: "button", onClick: go, "aria-label": kind === "act" ? `Book a date with ${name || "this act"}` : `Book a date at ${name || "this venue"}` } : {})}
      title={title}
      className={`w-full rounded-3xl overflow-hidden ${shadow} border aspect-[16/10] relative block text-left [container-type:inline-size] ${className}`}
      style={{ background: L.bg, borderColor: L.border }}
    >
      {/* Deep space: clouds and stars, drawn once. */}
      {/* The still sky as a picture (once drawn; the SVG below shows until then). */}
      <canvas ref={skyPicRef} aria-hidden="true" className="absolute inset-0 w-full h-full" style={{ visibility: skyPic && skyPic.key === skyKey ? "visible" : "hidden" }} />
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full" aria-hidden="true" style={{ display: skyPic && skyPic.key === skyKey ? "none" : "block" }}>
        <defs>
          <filter id={`${id}n1`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="5" seed={sky.cloud} />
            <feColorMatrix type="matrix" values={`0 0 0 0 ${r1} 0 0 0 0 ${g1} 0 0 0 0 ${b1} 2.4 0 0 0 -1.05`} />
          </filter>
          <filter id={`${id}n2`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.014 0.02" numOctaves="4" seed={sky.cloud2} />
            <feColorMatrix type="matrix" values={`0 0 0 0 ${r2} 0 0 0 0 ${g2} 0 0 0 0 ${b2} 0 2.6 0 0 -1.15`} />
          </filter>
          <radialGradient id={`${id}m`} cx={CX} cy={CY} r={W * 0.75} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.55" stopColor="#fff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.08" />
          </radialGradient>
          <mask id={`${id}mk`}><rect width={W} height={H} fill={`url(#${id}m)`} /></mask>
          {/* Near the hole the stars are drawn bent instead (paintStars). */}
          <radialGradient id={`${id}sm`} cx={CX} cy={CY} r={HOLE_R * STAR_OUT} gradientUnits="userSpaceOnUse">
            <stop offset={(3 / STAR_OUT).toFixed(3)} stopColor="#000" />
            <stop offset="1" stopColor="#fff" />
          </radialGradient>
          <mask id={`${id}smk`}><rect width={W} height={H} fill={`url(#${id}sm)`} /></mask>
          <radialGradient id={`${id}haze`}>
            <stop offset="0" stopColor={L.ink} stopOpacity={L.dark ? 0.2 : 0.1} />
            <stop offset="1" stopColor={L.ink} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill={L.bg} />
        <g mask={`url(#${id}mk)`}>
          <rect width={W} height={H} filter={`url(#${id}n1)`} opacity={L.nebOp[0]} />
          <rect width={W} height={H} filter={`url(#${id}n2)`} opacity={L.nebOp[1]} />
        </g>
        <g mask={`url(#${id}smk)`}>
          {/* Clusters: a faint haze, then their stars (the still ones; the
              twinkling ones are on their own layer below). */}
          {sky.clusters.map((c, i) => (
            <circle key={`h${i}`} cx={c.cx} cy={c.cy} r={c.spread * 2.4} fill={`url(#${id}haze)`} />
          ))}
          {sky.still.map((st, i) => (
            <circle key={i} cx={st.x.toFixed(1)} cy={st.y.toFixed(1)} r={st.r.toFixed(2)} fill={L.dark ? st.tint : L.ink} opacity={+(st.o * L.stars).toFixed(2)} />
          ))}
        </g>
      </svg>

      {/* The moving sky on its own canvas, drawn in the same loop as the
          gas: twinkling stars, the brightest with soft spikes, and the
          shooting stars. */}
      <canvas ref={liveRef} aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* The hole. Tapped: it grows until it swallows the card. */}
      <span
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{ transformOrigin: `${pct(CX, W)} ${pct(CY, H)}`, transform: falling ? "scale(9.5)" : "scale(1)", transition: `transform ${FALL_MS}ms cubic-bezier(.6,0,.9,.3)` }}
      >
        <canvas ref={skyRef} className="absolute" style={mapBox} />
        <canvas ref={starsRef} className="absolute inset-0 w-full h-full" />
        <span className="absolute rounded-full" style={{ left: pct(CX - 150, W), top: pct(CY - 70, H), width: pct(300, W), height: pct(140, H), background: `radial-gradient(closest-side, ${L.dark ? L.disk : "#000000"}${L.dark ? "22" : "10"}, transparent)` }} />
        <canvas ref={bloomRef} className="absolute" style={{ ...mapBox, opacity: L.dark ? 0.55 : 0.3, mixBlendMode: L.dark ? "screen" : "multiply" }} />
        <canvas ref={ringRef} className="absolute" style={mapBox} />
        <canvas ref={canvasRef} className="absolute" style={mapBox} />
        {/* Falling in: a smooth black disc over the hole, so it stays round as it grows. */}
        <span className="absolute rounded-full" style={{ left: pct(CX - HOLE_R, W), top: pct(CY - HOLE_R, H), width: pct(HOLE_R * 2, W), height: pct(HOLE_R * 2, H), background: "radial-gradient(closest-side, #000 94%, transparent)", opacity: falling ? 1 : 0, transition: "opacity 420ms ease-in 140ms" }} />
      </span>

      <span
        className="absolute inset-y-0 right-0 flex flex-col justify-center transition-opacity duration-300"
        style={{ left: "56.5%", opacity: falling ? 0 : 1 }}
      >
        <span className="flex items-center font-semibold font-['IBM_Plex_Mono',monospace]" style={{ color: L.tap, fontSize: "max(9px, 2.6cqw)", letterSpacing: "0.42em", gap: "2.6cqw" }}>
          <span aria-hidden="true" className="block h-px" style={{ width: "5.7cqw", background: L.tap }} />
          TAP TO
        </span>
        <span
          className="block uppercase"
          style={{ fontFamily: "'Barlow Condensed', 'Avenir Next Condensed', 'Arial Narrow', 'Roboto Condensed', sans-serif-condensed, sans-serif", color: L.book, fontSize: "15.1cqw", lineHeight: 0.84, letterSpacing: "0.005em", marginTop: "2.6cqw", fontWeight: 800, textShadow: L.glow ? `0 0 7cqw ${L.glow}55` : `0 0 6cqw ${L.bg}` }}
        >
          <span className="block whitespace-nowrap">Book</span>
          <span className="block whitespace-nowrap">a date</span>
        </span>
      </span>
    </Tag>
  );
}
