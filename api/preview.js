// Link previews (job 203). When someone pastes a ShowPilot link into iMessage,
// Slack, Discord and the like, the app fetches the page and reads its title,
// description, picture and color. The site is a single page app, so every link
// would otherwise say "ShowPilot" in green. vercel.json sends ONLY preview
// fetchers (bots) for /v/<code>, /intake/<code>, /gig/shared, /gig/web and the
// fan page links (/rsvp/<token>, /e/<token>, /<custom-name>, job 220) here;
// this returns the normal index.html with the event's name, the invitation
// type, the overview-card picture (api/card.js) and the profile's color filled
// in. People opening the link never come through here.
import { lookup, colorFor, typeLabel, prettyDate, lookupCard, resolveShort, routeOf } from "./_preview.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default async function handler(req, res) {
  // Never hand out a vercel.app address (job 523).
  const rawHost = req.headers["x-forwarded-host"] || req.headers.host || "showpilot.space";
  const host = /\.vercel\.app$/i.test(rawHost) ? "showpilot.space" : rawHost;
  const origin = `https://${host}`;
  let { kind, key } = req.query || {};
  // A short link (/l/<code>): preview whatever it stands for (Jay, Dec 4).
  if (kind === "short") {
    const to = routeOf(await resolveShort(key));
    kind = to?.kind || null;
    key = to?.key || null;
  }

  let html;
  try {
    html = await (await fetch(`${origin}/index.html`)).text();
  } catch {
    res.statusCode = 302;
    res.setHeader("Location", "/");
    return res.end();
  }

  // A digital card: its own card front is the picture (Jay, Dec 4).
  const card = kind === "card" ? await lookupCard(key) : null;
  const info = card ? null : await lookup(kind, key);
  if (card) {
    const img = `${origin}/api/card?kind=card&key=${encodeURIComponent(key)}`;
    const tags = [
      `<meta property="og:type" content="profile" />`,
      `<meta property="og:image" content="${img}" />`,
      `<meta property="og:image:width" content="1200" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta property="og:image:alt" content="${esc(card.display_name || "Digital card")}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:image" content="${img}" />`,
    ].join("\n    ");
    html = html
      .replace(/\s*<!-- Link preview card[\s\S]*?-->/i, "")
      .replace(/\s*<meta (?:property="og:[^"]*"|name="twitter:[^"]*"|name="description")[^>]*>/gi, "")
      // No title under the picture: the card already has the name on it.
      .replace(/<title>[^<]*<\/title>\s*/i, "")
      .replace(/<\/head>/i, `    ${tags}\n  </head>`);
  } else if (info) {
    const color = colorFor(info.role);
    const type = typeLabel(kind, info);
    const desc = [type, prettyDate(info.date), info.venue].filter(Boolean).join(" · ");
    const img = `${origin}/api/card?kind=${encodeURIComponent(kind)}&key=${encodeURIComponent(key)}`;
    const tags = [
      `<meta property="og:type" content="website" />`,
      `<meta property="og:description" content="${esc(desc)}" />`,
      `<meta property="og:image" content="${img}" />`,
      `<meta property="og:image:width" content="1200" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:image" content="${img}" />`,
      `<meta name="description" content="${esc(desc)}" />`,
    ].join("\n    ");
    html = html
      // Drop the main site's default card tags (index.html) so this event's
      // card is the only one; crawlers take the first og:image they find.
      .replace(/\s*<!-- Link preview card[\s\S]*?-->/i, "")
      .replace(/\s*<meta (?:property="og:[^"]*"|name="twitter:[^"]*"|name="description")[^>]*>/gi, "")
      // No page title (job 221): the card picture already carries the event
      // name, so the strip under it in a text just shows showpilot.space.
      .replace(/<title>[^<]*<\/title>\s*/i, "")
      .replace(/<meta name="theme-color"[^>]*>/i, `<meta name="theme-color" content="${color}" />`)
      .replace(/<\/head>/i, `    ${tags}\n  </head>`);
  }

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  res.statusCode = 200;
  res.end(html);
}
