// Supabase Edge Function: read-stage-plot (job 477)
// An act's own stage plot (a PDF or a photo they uploaded) read by Google
// Gemini and turned into Show Pilot's interactive stage: who's on stage,
// what they play, whether they sing, and roughly where they stand.
//
// Signed-in users only. Only files stored in this project's storage are
// read (never any other web address), PDFs and images up to 15 MB.
// Uses the GEMINI_API_KEY secret already set for generate-experience.
//
// Deploy with: supabase functions deploy read-stage-plot

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Show Pilot's stage positions (src/lib/stagePositions.js).
const POSITIONS = ["drums", "percussion", "bass", "guitar", "keys", "vocals", "horns", "strings", "dj", "other"];
const MAX_BYTES = 15 * 1024 * 1024;

const PROMPT = `You are reading a band's stage plot (a stage layout drawing for a live show).
List every performer on the stage. For each one give:
- name: their name or role as written (e.g. "Kish", "Drummer", "Bass"). If none is written, use what they play.
- position: one of ${POSITIONS.join(", ")} - what they mainly play. Use "vocals" only for someone who only sings.
- instruments: what they play, as short names (e.g. "Drums", "Bass", "Electric Guitar", "Acoustic Guitar", "Keys", "Synth", "Trumpet", "Tracks"). Leave vocals out of this list.
- vocals: true if they sing or have a vocal mic.
- x: where they stand left to right as seen from the audience, 0 = far left, 1 = far right.
- y: where they stand front to back, 0 = back of the stage, 1 = the very front edge.
If the drawing marks "upstage"/"downstage", upstage is the back. If it is drawn with the audience at the top, flip it so 1 is the front.
Ignore monitors, amps, DI boxes and power drops unless they are the only way to tell who stands where.
Also give "notes": one short sentence on anything you could not read or were unsure about, or "".
If this is not a stage plot, return an empty performers list and say so in notes.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    performers: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          position: { type: "STRING", enum: POSITIONS },
          instruments: { type: "ARRAY", items: { type: "STRING" } },
          vocals: { type: "BOOLEAN" },
          x: { type: "NUMBER" },
          y: { type: "NUMBER" },
        },
        required: ["name", "position", "instruments", "vocals", "x", "y"],
      },
    },
    notes: { type: "STRING" },
  },
  required: ["performers", "notes"],
};

const clamp01 = (v: unknown, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(0.95, Math.max(0.05, n)) : d;
};
const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function toBase64(bytes: Uint8Array) {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Sign in first" }, 401);
    const base = Deno.env.get("SUPABASE_URL") ?? "";
    const sb = createClient(base, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Sign in first" }, 401);

    const { url } = await req.json().catch(() => ({}));
    // Only this project's stored files.
    let u: URL;
    try { u = new URL(String(url || "")); } catch { return json({ error: "That file can't be read" }, 400); }
    if (u.host !== new URL(base).host || !u.pathname.startsWith("/storage/v1/object/")) return json({ error: "That file can't be read" }, 400);

    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) return json({ error: "The stage plot reader isn't set up yet" }, 500);

    const file = await fetch(u.toString());
    if (!file.ok) return json({ error: "Couldn't open the file" }, 400);
    const type = (file.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const mime = type === "application/pdf" || type.startsWith("image/") ? type
      : /\.pdf$/i.test(u.pathname) ? "application/pdf"
      : /\.(png)$/i.test(u.pathname) ? "image/png"
      : /\.(jpe?g)$/i.test(u.pathname) ? "image/jpeg"
      : /\.(webp)$/i.test(u.pathname) ? "image/webp"
      : "";
    if (!mime) return json({ error: "Only PDFs and photos can be read" }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_BYTES) return json({ error: "That file is too big to read (15 MB max)" }, 400);

    const g = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: mime, data: toBase64(bytes) } }, { text: PROMPT }] }],
        generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0.1 },
      }),
    });
    if (!g.ok) {
      console.error("Gemini error:", await g.text());
      return json({ error: "Couldn't read the stage plot. Try again." }, 502);
    }
    const out = await g.json();
    const raw = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "{}";
    let parsed: { performers?: unknown[]; notes?: string } = {};
    try { parsed = JSON.parse(raw); } catch { parsed = {}; }

    const performers = (Array.isArray(parsed.performers) ? parsed.performers : []).slice(0, 20).map((p, i) => {
      const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
      const position = POSITIONS.includes(String(o.position)) ? String(o.position) : "other";
      return {
        name: text(o.name, 60) || `Member ${i + 1}`,
        position,
        instruments: (Array.isArray(o.instruments) ? o.instruments : []).map((x) => text(x, 40)).filter(Boolean).slice(0, 6),
        vocals: o.vocals === true,
        x: clamp01(o.x, 0.5),
        y: clamp01(o.y, 0.5),
      };
    });
    return json({ performers, notes: text(parsed.notes, 300) });
  } catch (e) {
    console.error(e);
    return json({ error: "Couldn't read the stage plot. Try again." }, 500);
  }
});
