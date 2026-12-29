import assert from "node:assert/strict";
import { test } from "node:test";
import { landsWithinPace } from "./versionPace.js";

const served = (version, asked) => ({
  url: "https://cad.test/api/v1/documents/xbf/one",
  fetch: async url => { asked.push(new URL(url).searchParams); return new Response(JSON.stringify({ version }), { headers: { "content-type": "application/json" } }); }
});

test("a version that lands within the pace is told at once, asked for alone and not by the build's stages", async () => {
  const asked = [];
  const pause = () => assert.fail("nothing is slept out");
  assert.equal(await landsWithinPace(served("v2", asked), "v1", 800, { signal: new AbortController().signal, pause }), true);
  assert.deepEqual([asked[0].get("after"), asked[0].get("wait"), asked[0].has("progress")], ["v1", "0.8", false]);
});

test("a host that answers at once with the same version is slept out, so it is not asked again and again", async () => {
  const slept = [];
  assert.equal(await landsWithinPace(served("v1", []), "v1", 60_000, { signal: new AbortController().signal, pause: async ms => { slept.push(ms); } }), false);
  assert.equal(slept.length, 1);
  assert.ok(slept[0] > 30_000);
});
