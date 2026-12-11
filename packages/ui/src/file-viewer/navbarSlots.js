import { createContext, useContext } from "react";

// Home's navbar (`navigation/ViewerNavbar.jsx`) holds Home's own controls — "Recent" and its count at its left, the
// search and Open at its right — in two slots the navbar draws on the grid's column; the home (`library/ModelLibrary.tsx`)
// portals its controls into them. The slots are elements, null until the navbar has drawn them; outside a file viewer
// there are none, and the home draws its controls in its own row. `recents` counts the presses of the navbar's logo
// over the home: at each, the home goes back to Recents, its listing as it first opens.
//
// Importing this module has no environmental effects.

/** @typedef {{ left: HTMLElement | null, right: HTMLElement | null, recents?: number }} NavbarSlots */

/** @type {import("react").Context<NavbarSlots | null>} */
export const NavbarSlotsContext = createContext(/** @type {NavbarSlots | null} */ (null));

/** Home's navbar slots, or null where there is no navbar to hold its controls. */
export const useNavbarSlots = () => useContext(NavbarSlotsContext);

/**
 * A file's navbar's view slot: the element at the row's right end where the view on screen portals its view settings
 * (Display, then Preview where the view has it: `renderers/kit/shell/NavbarViewControls.jsx`), null until the navbar
 * has drawn it, and outside a file viewer's navbar, where a view ends its tool strip with them.
 */
/** @type {import("react").Context<HTMLElement | null>} */
export const NavbarViewSlotContext = createContext(/** @type {HTMLElement | null} */ (null));

/** The navbar's view slot, or null where there is none. */
export const useNavbarViewSlot = () => useContext(NavbarViewSlotContext);

/**
/**
 * Whether the file viewer draws the file's navbar: true under it, false where the host asks for the view alone
 * (`chrome: "bare"`, Studio's), and null outside a file viewer. A view the viewer draws with no navbar ends its strip
 * with what the navbar would hold: Display and Preview (`useNavbarViewControls`), and the panel's toggle (`ViewFrame.jsx`).
 * @type {import("react").Context<boolean | null>}
 */
export const NavbarShownContext = createContext(/** @type {boolean | null} */ (null));

/** Whether the file's navbar is drawn: true, false (the view alone), or null outside a file viewer. */
export const useNavbarShown = () => useContext(NavbarShownContext);

/**
 * A view control as a row of a phone's ⋯ menu (`navigation/ViewerNavbar.jsx`), where the row has no room for its
 * button: its name, its icon, what it does, and whether it can now.
 * @typedef {{ id: string, label: string, icon: import("react").ReactNode, onSelect: () => void, disabled?: boolean }} NavbarViewRow
 */

/**
 * Where a phone's view puts its view controls instead of the view slot: a function the view on screen hands its rows to
 * (`renderers/kit/shell/NavbarViewControls.jsx`), and an empty list as it goes; null where there is no navbar.
 */
/** @type {import("react").Context<((rows: readonly NavbarViewRow[]) => void) | null>} */
export const NavbarViewRowsContext = createContext(/** @type {((rows: readonly NavbarViewRow[]) => void) | null} */ (null));

/** Where a phone's view hands its view controls as ⋯ rows, or null where there is no navbar. */
export const useNavbarViewRows = () => useContext(NavbarViewRowsContext);
