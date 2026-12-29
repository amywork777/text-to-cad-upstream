import { waitForXbfVersion } from "@cad/core/lib/xbf/xbfDocument.js";

/**
 * The rest of the pace between two asks for a document's next version, spent listening for it (Studio). An ask is
 * answered early when the build only moved a stage, and a version landing next must be drawn at once: a page that slept
 * the pace out showed a size typed up to a second after its part was built. So the rest is an ask for the version alone,
 * which the build's stages do not answer; a host that answers it at once (the CAD app's) is slept out as before.
 *
 * @param {{ url: string, fetch?: typeof fetch }} served
 * @param {string} version  The version on screen.
 * @param {number} ms  What is left of the pace.
 * @param {{ signal: AbortSignal, pause: (ms: number, signal: AbortSignal) => Promise<unknown> }} options
 * @returns {Promise<boolean>} Whether another version landed meanwhile.
 */
export async function landsWithinPace(served, version, ms, { signal, pause }) {
  const until = performance.now() + ms;
  const { version: landed } = await waitForXbfVersion(served.url, version, { wait: ms / 1000, signal, fetch: served.fetch });
  if (landed && landed !== version) return true;
  const left = until - performance.now();
  if (left > 0) await pause(left, signal);
  return false;
}
