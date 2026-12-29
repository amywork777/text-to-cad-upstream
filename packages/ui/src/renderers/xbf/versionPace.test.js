import assert from "node:assert/strict";
import { test } from "node:test";
import { editSent, landsWithinPace } from "./versionPace.js";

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

test("a host that answers at once with the same version is slept out, so it is not asked again and again", async t => {
  const slept = [];
  const asked = [];
  let now = 0;
  t.mock.method(performance, "now", () => now);
  assert.equal(await landsWithinPace(served("v1", asked), "v1", 1000, { signal: new AbortController().signal, pause: async ms => { slept.push(ms); now += ms; } }), false);
  assert.deepEqual([slept, asked.length], [[1000], 1]);
});

test("an edit wakes a host's page that is sleeping the pace out, which then asks closely until the version lands", async t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const answers = ["v1", "v1", "v1", "v2"];
  const slept = [];
  const document = { url: "https://cad.test/api/v1/documents/xbf/one",
    fetch: async () => new Response(JSON.stringify({ version: answers.shift() }), { headers: { "content-type": "application/json" } }) };
  const pause = ms => {
    slept.push(ms);
    // The first sleep is the whole pace: only the edit ends it.
    if (slept.length === 1) { now += 400; editSent(); return new Promise(() => {}); }
    now += ms;
    return Promise.resolve();
  };
  assert.equal(await landsWithinPace(document, "v1", 1000, { signal: new AbortController().signal, pause }), true);
  assert.deepEqual(slept, [1000, 30, 30]);
});
