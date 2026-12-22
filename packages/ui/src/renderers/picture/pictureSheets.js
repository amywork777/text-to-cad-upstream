/**
 * A picture file as the sheets a flat view paints: a PNG, JPEG or WebP is one sheet, a PDF a sheet
 * per page (an engineering drawing's sheets), stacked top to bottom with a gap between, as a
 * reader scrolls them. A sheet is a bitmap and its size in the view's units: an image's pixels, a
 * PDF's points, so a drawing reads at its printed size at 100% and a page is rendered sharper than
 * that to stay crisp as the person zooms in. A PDF opens once its first page is drawn; the others are
 * drawn as they come near the screen (`drawNear`), so a long one opens as soon as a short one.
 *
 * Coordinates are the flat view's (`@cad/core/lib/drawing2d/transform.js`: y up), so the
 * first sheet's top-left corner is the origin and the sheets go down into negative y.
 */

/** A PDF's pages: what may be read, and how sharp each is rendered, past its printed size. */
export const PDF_FILE = /\.pdf$/i;
const PDF_RENDER_SCALE = 2;
/** The most pixels one rendered page may hold: a large sheet is rendered less sharp, not refused. */
const MAX_SHEET_PIXELS = 6000 * 6000;
/** The gap between a PDF's sheets, in the view's units. */
export const SHEET_GAP = 24;

let pdfWorker = null;

/** pdf.js, loaded the first time a PDF is opened, with its worker (`pdfWorker.js`) started once. */
async function loadPdf() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfWorker) {
    pdfWorker = new Worker(new URL("./pdfWorker.js", import.meta.url), { type: "module" });
    pdfjs.GlobalWorkerOptions.workerPort = pdfWorker;
  }
  return pdfjs;
}

/** A page's bitmap, sharper than printed, no larger than `MAX_SHEET_PIXELS`. */
async function renderPage(page) {
  const printed = page.getViewport({ scale: 1 });
  const area = printed.width * printed.height * PDF_RENDER_SCALE * PDF_RENDER_SCALE;
  const scale = area > MAX_SHEET_PIXELS ? Math.sqrt(MAX_SHEET_PIXELS / (printed.width * printed.height)) : PDF_RENDER_SCALE;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return createImageBitmap(canvas);
}

/**
 * Draws `sheets` as they come near the screen, one at a time, those on it first, and lets go of the
 * bitmaps of those far from it. The first sheet is kept: it is the file's thumbnail.
 * @param {{ bitmap: ImageBitmap | null, height: number, top: number }[]} sheets
 * @param {(sheet: object) => Promise<ImageBitmap>} draw
 * @param {{ onDrawn?: () => void, onError?: (error: unknown) => void }} [options]
 */
export function drawNear(sheets, draw, { onDrawn, onError } = {}) {
  const failed = new Set();
  let wanted = [], drawing = null, closed = false;
  const next = () => (closed ? undefined : wanted.find(sheet => !sheet.bitmap && !failed.has(sheet)));
  const run = async () => {
    for (let sheet = next(); sheet; sheet = next()) {
      try {
        const bitmap = await draw(sheet);
        if (closed || !wanted.includes(sheet)) { bitmap.close(); continue; }
        sheet.bitmap = bitmap;
        onDrawn?.();
      } catch (error) {
        failed.add(sheet);
        if (!closed) onError?.(error);
      }
    }
    drawing = null;
  };
  return {
    /** What is on screen now, from `top` to `bottom` in the view's units: it and a screen either side are drawn. */
    show(top, bottom) {
      if (closed) return;
      const within = room => sheets.filter(sheet => sheet.top < bottom + room && sheet.top + sheet.height > top - room);
      wanted = [...new Set([...within(0), ...within(bottom - top)])];
      for (const sheet of sheets.slice(1)) {
        if (sheet.bitmap && !wanted.includes(sheet)) { sheet.bitmap.close(); sheet.bitmap = null; }
      }
      if (!drawing && next()) drawing = run();
    },
    /** Resolves once everything asked for is drawn. */
    drawn: () => drawing ?? Promise.resolve(),
    close() {
      closed = true;
      for (const sheet of sheets) { sheet.bitmap?.close(); sheet.bitmap = null; }
    }
  };
}

/**
 * The sheets of the picture in `bytes`, read as `file` names it, each with its place (`top`, in the
 * view's units, from the first sheet's top), and the bounds that frame them all, with `drawNear`'s
 * `show`, `drawn` and `close`. A PDF stays open until `close`.
 * @param {ArrayBuffer} bytes
 * @param {string} file
 * @param {{ signal?: AbortSignal, onDrawn?: () => void, onError?: (error: unknown) => void }} [options]
 */
export async function readSheets(bytes, file, { signal, onDrawn, onError } = {}) {
  if (!PDF_FILE.test(file)) {
    const bitmap = await createImageBitmap(new Blob([bytes]));
    const picture = layoutSheets([{ bitmap, width: bitmap.width, height: bitmap.height }]);
    return { ...picture, ...drawNear(picture.sheets, async () => bitmap) };
  }
  const pdfjs = await loadPdf();
  const loading = pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false });
  try {
    const pdf = await loading.promise;
    const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, index) => pdf.getPage(index + 1)));
    signal?.throwIfAborted();
    const picture = layoutSheets(pages.map(page => {
      const { width, height } = page.getViewport({ scale: 1 });
      return { page, bitmap: null, width, height };
    }));
    const [first] = picture.sheets;
    if (first) first.bitmap = await renderPage(first.page);
    const near = drawNear(picture.sheets, sheet => renderPage(sheet.page), { onDrawn, onError });
    return { ...picture, ...near, close() { near.close(); void loading.destroy(); } };
  } catch (error) {
    void loading.destroy();
    throw error;
  }
}

/**
 * Sheets placed top to bottom, `SHEET_GAP` apart, and the bounds that frame them
 * (`[minX, minY, maxX, maxY]`, y up).
 * @param {readonly { bitmap: CanvasImageSource | null, width: number, height: number }[]} sheets
 */
export function layoutSheets(sheets) {
  let top = 0, width = 0;
  const placed = sheets.map((sheet) => {
    const at = { ...sheet, top };
    top += sheet.height + SHEET_GAP;
    width = Math.max(width, sheet.width);
    return at;
  });
  const height = Math.max(0, top - SHEET_GAP);
  return { sheets: placed, bounds: placed.length ? [0, -height, width, 0] : null };
}

/**
 * Paints `picture`'s sheets under `transform` (`scale`, `offsetX`, `offsetY`: a unit at (x, y) is
 * at screen (x·scale + offsetX, −y·scale + offsetY)), in CSS pixels on a backing store `pixelRatio`
 * times as dense. A sheet not drawn yet is blank paper.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ sheets: readonly { bitmap: CanvasImageSource | null, width: number, height: number, top: number }[] }} picture
 * @param {{ transform: { scale: number, offsetX: number, offsetY: number }, pixelRatio?: number }} view
 */
export function paintSheets(ctx, picture, { transform, pixelRatio = 1 }) {
  ctx.save();
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  for (const sheet of picture.sheets) {
    const place = [transform.offsetX, sheet.top * transform.scale + transform.offsetY,
      sheet.width * transform.scale, sheet.height * transform.scale];
    if (sheet.bitmap) ctx.drawImage(sheet.bitmap, ...place);
    else ctx.fillRect(...place);
  }
  ctx.restore();
}
