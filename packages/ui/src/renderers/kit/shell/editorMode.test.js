import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AUTO_NARROW_PX, editorModeHost, narrowAt } from "./editorMode.js";

afterEach(() => editorModeHost.set("auto"));

test("auto follows the view's width; narrow and full hold at any width", () => {
  assert.deepEqual([AUTO_NARROW_PX - 1, AUTO_NARROW_PX].map(width => narrowAt("auto", width)), [true, false]);
  assert.deepEqual([400, 2000].map(width => narrowAt("narrow", width)), [true, true]);
  assert.deepEqual([400, 2000].map(width => narrowAt("full", width)), [false, false]);
});

test("takes a known mode from the host, says so once, and anything else is auto", () => {
  let heard = 0;
  const stop = editorModeHost.subscribe(() => { heard += 1; });
  editorModeHost.set("full"); editorModeHost.set("full");
  assert.deepEqual([editorModeHost.get(), heard], ["full", 1]);
  editorModeHost.set({ mode: "narrow" });
  assert.deepEqual([editorModeHost.get(), heard], ["auto", 2]);
  stop();
});
