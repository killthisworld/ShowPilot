// Create stage without AI (job 482): open an act's stage plot file in the
// browser and get back
//   { image: a picture of the plot cropped to its drawing (or null),
//     lines: its text labels as [{ str, x, y, w }] (0-1 of that picture),
//     kind: "pdf" | "image" | "other" }
// PDFs are drawn and read with PDF.js (page 1, nothing leaves the browser).
// Photos are cropped the same way when the file can be read; otherwise the
// picture is shown as it is.
import { joinLines } from "@/lib/plotText";

const isPdf = (file) => /pdf/i.test(file?.type || "") || /\.pdf($|\?)/i.test(file?.name || "") || /\.pdf($|\?)/i.test(file?.url || "");
const isImage = (file) => /^image\//i.test(file?.type || "") || /\.(png|jpe?g|webp|gif|heic)($|\?)/i.test(file?.name || file?.url || "");

// The drawing's edges: anything darker than the paper, with a little margin.
function contentBox(canvas) {
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const luma = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
      if (data[i + 3] > 20 && luma < 225) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0 || (x1 - x0) < w * 0.2 || (y1 - y0) < h * 0.15) return { x: 0, y: 0, w, h };
  const pad = Math.round(Math.max(w, h) * 0.02);
  const x = Math.max(0, x0 - pad), y = Math.max(0, y0 - pad);
  return { x, y, w: Math.min(w, x1 + pad) - x, h: Math.min(h, y1 + pad) - y };
}

function crop(canvas, box) {
  const out = document.createElement("canvas");
  out.width = box.w; out.height = box.h;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, box.w, box.h);
  ctx.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  return out.toDataURL("image/jpeg", 0.85);
}

async function loadPdf(url) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ url, isEvalSupported: false }).promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, 1600 / Math.max(base.width, base.height)) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const text = await page.getTextContent();
    const box = contentBox(canvas);
    const items = text.items.filter((it) => it.str && it.str.trim()).map((it) => {
      const t = pdfjs.Util.transform(viewport.transform, it.transform);
      const size = Math.hypot(t[2], t[3]) || 10;
      const w = (it.width || 0) * viewport.scale;
      return { str: it.str, x: (t[4] + w / 2 - box.x) / box.w, y: (t[5] - size / 2 - box.y) / box.h, w: w / box.w };
    }).filter((i) => i.x >= -0.05 && i.x <= 1.05 && i.y >= -0.05 && i.y <= 1.05);
    return { image: crop(canvas, box), lines: joinLines(items), kind: "pdf" };
  } finally {
    doc.destroy();
  }
}

async function loadImage(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("fetch");
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return { image: crop(canvas, contentBox(canvas)), lines: [], kind: "image" };
  } catch {
    return { image: url, lines: [], kind: "image" }; // shown as it is
  }
}

export async function loadPlot(file) {
  if (!file?.url) return { image: null, lines: [], kind: "other" };
  if (isPdf(file)) return loadPdf(file.url);
  if (isImage(file)) return loadImage(file.url);
  return { image: null, lines: [], kind: "other" };
}
