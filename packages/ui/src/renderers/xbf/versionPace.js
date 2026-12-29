import { waitForXbfVersion } from "@cad/core/lib/xbf/xbfDocument.js";

// After an edit is sent the next version is a build away, so a host that answers at once is asked this often at first,
// then less as the build runs on (a tenth of the time since), until the pace is the usual one again.
const BUILD_ASK_MS = 30;
let editedAt = -Infinity;
const listening = new Set();

/** An edit that builds was sent: whoever sleeps the pace out wakes, and listens closely for its version (Studio). */
export function editSent() {
  editedAt = performance.now();
  for (const wake of listening) wake();
}

/** How long to sleep before the next ask, with `left` of the pace to go. */
const nap = left => Math.min(left, Math.max(BUILD_ASK_MS, (performance.now() - editedAt) / 10));

/**
 * The rest of the pace between two asks for a document's next version, spent listening for it (Studio). An ask is
 * answered early when the build only moved a stage, and a version landing next must be drawn at once: a page that slept
 * the pace out showed a size typed up to a second after its part was built. So the rest is an ask for the version alone,
 * which the build's stages do not answer. A host that answers it at once holds no call for a page (Studio's, whose views
 * share a few): there the rest is slept out, cut short by an edit (`editSent`) and asked again as its build runs.
 *
 * @param {{ url: string, fetch?: typeof fetch }} served
 * @param {string} version  The version on screen.
 * @param {number} ms  What is left of the pace.
 * @param {{ signal: AbortSignal, pause: (ms: number, signal: AbortSignal) => Promise<unknown> }} options
 * @returns {Promise<boolean>} Whether another version landed meanwhile.
 */
export async function landsWithinPace(served, version, ms, { signal, pause }) {
  const until = performance.now() + ms;
  for (;;) {
    const left = until - performance.now();
    const { version: landed } = await waitForXbfVersion(served.url, version, { wait: Math.max(0, Math.round(left)) / 1000, signal, fetch: served.fetch });
    if (landed && landed !== version) return true;
    const rest = until - performance.now();
    if (rest <= 0) return false;
    let wake;
    const woken = new Promise(resolve => { wake = resolve; });
    listening.add(wake);
    try { await Promise.race([pause(nap(rest), signal), woken]); } finally { listening.delete(wake); }
    if (until - performance.now() <= 0) return false;
  }
}
