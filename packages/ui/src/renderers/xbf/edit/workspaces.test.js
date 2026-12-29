import assert from "node:assert/strict";
import { test } from "node:test";
import { ISOLATE_FIRST, workspaceChoices, workspaceTabIds } from "./workspaces.js";

const why = options => Object.fromEntries(workspaceChoices(options).map(each => [each.id, each.why]));

test("a part offers Design, Drawing and Render, and Assemble where an assembly places it", () => {
  assert.deepEqual(why({ assembly: false }), { design: "", assemble: "No assembly in this project uses this part.", drawing: "", render: "" });
  const targets = [{ title: "Shelf", open() {} }];
  const assemble = workspaceChoices({ assembly: false, targets }).find(each => each.id === "assemble");
  assert.deepEqual([assemble.why, assemble.targets], ["", targets]);
});

test("an assembly offers Assemble and Render, and says how its parts are designed and drawn", () => {
  assert.deepEqual(why({ assembly: true }), { design: ISOLATE_FIRST, assemble: "", drawing: "Open a part to make its drawing.", render: "" });
});

test("an open command holds the workspace, but a workspace that can not be had says its own reason", () => {
  assert.deepEqual(why({ assembly: false, held: true }), { design: "Finish or cancel the command first.",
    assemble: "No assembly in this project uses this part.", drawing: "Finish or cancel the command first.", render: "Finish or cancel the command first." });
});

test("each workspace has its own tabs", () => {
  assert.deepEqual(["design", "assemble", "drawing"].map(workspaceTabIds), [["solid", "sketch", "inspect"], ["assemble", "inspect"], ["drafting"]]);
});
