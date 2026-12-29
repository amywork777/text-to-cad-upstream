/**
 * Studio (studio-base): how the CAD tools are laid out. `full` is a CAD tool's window: the whole ribbon and the
 * design tree open. `narrow` is for a view beside a chat: the ribbon folded to the commands used most, the design
 * tree put away until it is asked for. `auto` takes one or the other by the view's width. The host sets it
 * (`studio/editorMode` in its host context); no host, it is auto. One per page, as a page is one view. Plain JS, as
 * the Node tests read it too.
 */
import { useSyncExternalStore } from "react";

export const EDITOR_MODES = Object.freeze(["auto", "narrow", "full"]);
/** Auto is narrow in a view under this many pixels wide: what the Features tab's named groups need beside the tree. */
export const AUTO_NARROW_PX = 900;

/** @param {string} mode @param {number} width @returns {boolean} */
export const narrowAt = (mode, width) => mode === "narrow" || (mode !== "full" && width < AUTO_NARROW_PX);

let mode = "auto";
const listeners = new Set();

export const editorModeHost = {
  /** @returns {string} */
  get: () => mode,
  /** The host's context says the mode: anything but a known one is auto. @param {unknown} next */
  set(next) {
    const value = EDITOR_MODES.includes(next) ? next : "auto";
    if (value === mode) return;
    mode = value;
    for (const listener of listeners) listener();
  },
  /** @param {() => void} listener @returns {() => void} */
  subscribe(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
};

const subscribe = listener => {
  const unsubscribe = editorModeHost.subscribe(listener);
  window.addEventListener("resize", listener);
  return () => { unsubscribe(); window.removeEventListener("resize", listener); };
};
const narrowNow = () => narrowAt(mode, window.innerWidth);

/** Whether the CAD tools are laid out narrow now: a render only as that changes, not at each step of a resize. */
export const useNarrowEditor = () => useSyncExternalStore(subscribe, narrowNow, () => false);
