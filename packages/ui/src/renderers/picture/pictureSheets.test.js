import assert from "node:assert/strict";
import test from "node:test";

import { drawNear, layoutSheets, paintSheets, SHEET_GAP } from "./pictureSheets.js";

test("a PDF's sheets stack top to bottom a gap apart, framed whole, y up", () => {
  const a3 = { bitmap: "a", width: 1191, height: 842 };
  const a4 = { bitmap: "b", width: 595, height: 842 };
  const { sheets, bounds } = layoutSheets([a3, a4]);
  assert.deepEqual(sheets.map(sheet => sheet.top), [0, 842 + SHEET_GAP]);
  assert.deepEqual(bounds, [0, -(842 * 2 + SHEET_GAP), 1191, 0]);
});

test("an image is one sheet, and nothing has no bounds", () => {
  assert.deepEqual(layoutSheets([{ bitmap: "p", width: 640, height: 480 }]).bounds, [0, -480, 640, 0]);
  assert.equal(layoutSheets([]).bounds, null);
});

test("each sheet is painted where the view's transform puts its top-left corner", () => {
  const drawn = [];
  const ctx = { save() {}, restore() {}, setTransform() {}, drawImage: (...args) => drawn.push(args) };
  const { sheets } = layoutSheets([{ bitmap: "a", width: 100, height: 50 }, { bitmap: "b", width: 100, height: 50 }]);
  paintSheets(ctx, { sheets }, { transform: { scale: 2, offsetX: 10, offsetY: 20 } });
  assert.deepEqual(drawn, [["a", 10, 20, 200, 100], ["b", 10, (50 + SHEET_GAP) * 2 + 20, 200, 100]]);
});

test("a sheet not drawn yet is painted as blank paper in its place", () => {
  const filled = [];
  const ctx = { save() {}, restore() {}, setTransform() {}, drawImage() {}, fillRect: (...args) => filled.push(args) };
  const { sheets } = layoutSheets([{ bitmap: "a", width: 100, height: 50 }, { bitmap: null, width: 100, height: 50 }]);
  paintSheets(ctx, { sheets }, { transform: { scale: 1, offsetX: 0, offsetY: 0 } });
  assert.deepEqual(filled, [[0, 50 + SHEET_GAP, 100, 50]]);
});

/** Ten sheets 100 tall, `drawNear` over them, and what it drew and let go of, by sheet number. */
function tenSheets({ fails = [], ...options } = {}) {
  const { sheets } = layoutSheets(Array.from({ length: 10 }, () => ({ bitmap: null, width: 100, height: 100 })));
  const drawn = [], closed = [];
  const near = drawNear(sheets, async (sheet) => {
    const number = sheets.indexOf(sheet);
    drawn.push(number);
    if (fails.includes(number)) throw new Error(`page ${number}`);
    return { close: () => closed.push(number) };
  }, options);
  const held = () => sheets.flatMap((sheet, number) => (sheet.bitmap ? [number] : []));
  return { near, drawn, closed, held, top: number => sheets[number].top };
}

test("the sheets on screen are drawn first, then a screen either side, and no others", async () => {
  let paints = 0;
  const { near, drawn, top } = tenSheets({ onDrawn: () => { paints += 1; } });
  near.show(top(4), top(4) + 100);
  await near.drawn();
  assert.deepEqual(drawn, [4, 3, 5]);
  assert.equal(paints, 3);
});

test("sheets left far behind are let go of, but for the first", async () => {
  const { near, closed, held, top } = tenSheets();
  near.show(0, 100);
  await near.drawn();
  assert.deepEqual(held(), [0, 1]);
  near.show(top(8), top(8) + 100);
  await near.drawn();
  assert.deepEqual(held(), [0, 7, 8, 9]);
  assert.deepEqual(closed, [1]);
});

test("a scroll past a sheet being drawn drops it and goes on to those on screen", async () => {
  const { near, closed, held, top } = tenSheets();
  near.show(top(2), top(2) + 100);
  near.show(top(8), top(8) + 100);
  await near.drawn();
  assert.deepEqual(closed, [2]);
  assert.deepEqual(held(), [7, 8, 9]);
});

test("a page that cannot be drawn is reported once, and the others still are", async () => {
  const errors = [];
  const { near, drawn, held } = tenSheets({ fails: [1], onError: error => errors.push(error.message) });
  near.show(0, 224);
  await near.drawn();
  near.show(0, 224);
  await near.drawn();
  assert.deepEqual(errors, ["page 1"]);
  assert.deepEqual(held(), [0, 2, 3]);
  assert.deepEqual(drawn, [0, 1, 2, 3]);
});

test("closed, it lets go of every sheet and draws no more", async () => {
  const { near, drawn, held } = tenSheets();
  near.show(0, 100);
  const drawing = near.drawn();
  near.close();
  await drawing;
  near.show(500, 600);
  await near.drawn();
  assert.deepEqual(held(), []);
  assert.deepEqual(drawn, [0]);
});
