import { useEffect, useId, useRef, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { ToolbarButton } from "@cad/ui/primitives/toolbar-button";
import { useI18n, english } from "@cad/ui/i18n";
import { VIEWPORT_BACKGROUNDS } from "@cad/core/lib/viewportTheme.js";
import { useViewerMobile } from "../../../file-viewer/responsive.js";
import { NAVIGATION_GIZMOS, normalizeNavigationGizmo } from "../camera/navigationGizmo.js";
import { SettingsCard } from "../view-settings/SettingsCard.jsx";
import { useStripButtonClass } from "../tools/stripTouch.js";
import { NAVBAR_VIEW_BUTTON_CLASS } from "./NavbarViewControls.jsx";
import { DisplayIcon } from "./DisplayColumn.jsx";

/**
 * Studio's **Display** card (Studio's file, kept from before Jake's display column, #1058): what a host with no navbar
 * cannot reach in a navbar's Settings, and the renderer's own switches. How the picture is drawn (Style, Projection,
 * the model's effects) is the display column's (`DisplayColumn.jsx`) in every host. The card's rows, in two sections
 * and ONE hairline between them: the file's own (a renderer's switches: an FEA result's loads and fixtures, a CAM
 * job's rapids and stock), then the person's, the same in every file and every CAD view, kept in their settings (the
 * **Background**, a 3D view's **Navigation** and **Show grid**) where there is no navbar to hold Settings. **Reset**
 * puts the file's own grid back where the grid is not the person's. It stays open while the person works in the view;
 * its X, its button, Escape, another file and Preview close it. Its button is the strip's tile where there is no navbar
 * (`stripView`), the navbar's otherwise (`navbarButton`), and there only for a renderer's switches.
 *
 * A group is `{ id, label, value, options, onChange, data, reset? }` (a choice: `options` `{ value, label, Icon?,
 * disabled? }`, `data` the attribute each option carries) or `{ id, label, value, onChange, toggle: true, reset? }` (a
 * switch). `reset` is the value a file with no saved record gets (none: Reset leaves it alone). What a change counts
 * (`usage/controls.js`) is the group's `onChange`'s.
 */

// Display's Navigation (Jake's ProjectionModeIcons.js had them until #1058), at the same 1.45 stroke as the projections: the axis balls (three stems out of a centre, a ball
// at each end, in the faint shell they sit in) and the view cube (the cube, a face of it marked, as one is picked).
function AxisBallsIcon({ className, strokeWidth = 1.45 }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth={strokeWidth} strokeOpacity="0.45" />
      <path d="M12 12V6.4M12 12l4.9 2.8M12 12l-4.9 2.8" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" />
      <circle cx="12" cy="5.6" r="2" fill="currentColor" />
      <circle cx="17.6" cy="15.2" r="2" fill="currentColor" />
      <circle cx="6.4" cy="15.2" r="2" fill="currentColor" />
    </svg>
  );
}

function ViewCubeIcon({ className, strokeWidth = 1.45 }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" />
      <path d="M4 8l8 4.5L20 8M12 12.5v8" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 12.5 20 8v8l-8 4.5Z" fill="currentColor" fillOpacity="0.35" />
    </svg>
  );
}

// The Background's icons, the app menu's Theme's own: the screen, the sun and the moon.
const BACKGROUND_ICONS = Object.freeze({ system: Monitor, light: Sun, dark: Moon });
// Which section each group stands in: the file's own (kept with its view, in this tab), then the person's, the same in
// every file and every CAD view (kept in their settings): the Background, the Navigation and Show grid, in that order.
const PERSON_GROUPS = Object.freeze(["background", "navigation", "grid"]);

/**
 * A 3D view's **Navigation**: the control its corner turns the camera with, Studio’s view cube (the default) or the axis
 * balls (`camera/navigationGizmo.js`). The person's, the same in every file and every CAD view (`ViewerHost.navigationGizmo`):
 * Reset leaves it alone. `navigation`: `{ value, onChange }`.
 */
export function navigationGroup(navigation, t = english) {
  if (!navigation?.onChange) return null;
  const value = normalizeNavigationGizmo(navigation.value);
  return { id: "navigation", label: t("display.navigation"), value, data: "data-display-navigation",
    options: NAVIGATION_GIZMOS.map(gizmo => ({ value: gizmo, label: t(gizmo === "cube" ? "viewCube.label" : "display.navigation.axes"),
      Icon: gizmo === "cube" ? ViewCubeIcon : AxisBallsIcon })),
    onChange: next => { if (next !== value) navigation.onChange(next); } };
}

/** The grid, a switch: every display mode draws it. */
export function gridGroup(grid, t = english, reset = undefined) {
  if (!grid) return null;
  return { id: "grid", label: t("display.showGrid"), toggle: true, value: grid.value === true, data: "data-display-grid", reset,
    onChange: value => grid.onChange(value === true) };
}

export function backgroundGroup(background, t = english, used = null) {
  if (!background) return null;
  return { id: "background", label: t("display.background"), value: background.value, data: "data-display-background",
    options: VIEWPORT_BACKGROUNDS.map(value => ({ value, label: value === "system" ? t("appearance.system") : t(`display.background.${value}`), Icon: BACKGROUND_ICONS[value] })),
    onChange: value => { if (value === background.value) return; used?.(value === "system" ? "viewport_background_theme" : `viewport_background_${value}`); background.onChange(value); } };
}

/**
 * Studio's card's groups for a 3D view: the renderer's own switches (`gates`: `{ id, label, checked, onChange }`), then,
 * where there is no navbar (`navbar` false) to open Settings, the person's Background, Navigation and Show grid.
 * `defaults`: what a file with no saved record gets (`viewerDisplaySettings.js`'s `DISPLAY_DEFAULTS`), Reset's; the
 * grid has none where it is the person's.
 */
export function studioDisplayGroups({ navbar = false, navigation = null, grid = null, background = null, gates = null, defaults = null, t = english, used = null }) {
  const own = (gates || []).map(gate => ({ id: `gate-${gate.id}`, label: gate.label, toggle: true, value: gate.checked,
    data: "data-display-gate", onChange: gate.onChange }));
  const person = navbar ? [] : [backgroundGroup(background, t, used), navigationGroup(navigation, t), gridGroup(grid, t, defaults?.grid)];
  return [...own, ...person].filter(Boolean);
}

/** What each group has on screen, said on Display's button (`data-view-display="solid"`, `data-view-side="top"` …), to a host or a test. */
function groupStates(groups) {
  return Object.fromEntries(groups.map(group => [`data-view-${group.id}`, String(group.value)]));
}


/** Whether Reset has something to put back: a group of the file's own away from its default. */
export const displayChanged = groups => groups.some(group => group.reset !== undefined && group.value !== group.reset);

/** The card's rows: the file's own section, then the person's (`SettingsCard.jsx`'s rows). */
export function displaySections(groups) {
  const row = group => (group.toggle
    ? { kind: "switch", id: group.id, label: group.label, value: group.value, onChange: group.onChange, controlProps: { [group.data]: "" } }
    : { kind: "select", id: group.id, label: group.label, value: group.value, options: group.options, onChange: group.onChange, data: group.data });
  return [groups.filter(group => !PERSON_GROUPS.includes(group.id)).map(row), groups.filter(group => PERSON_GROUPS.includes(group.id)).map(row)];
}

// The strip's tile: the strip's own size, its tooltip over it.
function DisplayTile(props) {
  return <ToolbarButton {...props} className={useStripButtonClass()} tooltipSide="top" />;
}

/**
 * Display's button and its card, for a frame (`RendererShell.jsx`): `navbarButton`, the navbar's;
 * `stripView`, the strip's tile and a phone's More row where there is no navbar; `card`, what the frame docks at the
 * view's right edge (`ViewFrame.jsx`'s `card`: `{ open, content }`). The button is a toggle (pressed while the card is
 * open). `closeKey`: another value (another file) closes it; `closed`: it is closed while true (Preview).
 * @param {{ groups: object[], onReset?: (() => void) | null, disabled?: boolean, closeKey?: unknown, closed?: boolean }} options
 */
export function useDisplaySettings({ groups, onReset = null, disabled = false, closeKey = null, closed = false }) {
  const { t } = useI18n();
  const mobile = useViewerMobile();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(closeKey);
  if (key !== closeKey) { setKey(closeKey); if (open) setOpen(false); }
  else if (open && (closed || !groups.length)) setOpen(false);
  const buttonRef = useRef(null);
  const cardRef = useRef(null);
  // Closing hands the keyboard, where it was in the card, back to the button.
  const close = () => {
    const focused = typeof document === "undefined" ? null : document.activeElement;
    if (focused && cardRef.current?.contains(focused)) buttonRef.current?.focus({ preventScroll: true });
    setOpen(false);
  };
  const toggle = () => { if (open) close(); else setOpen(true); };
  const Icon = DisplayIcon;
  const label = t("display.label");
  const shown = open && !closed;
  // On a phone the card is a popover: a press anywhere else (the model, the navbar) puts it away, as the phone's sheet
  // goes. Its button keeps its own toggle, and what the card opened (a dropdown's list, portalled out of it) is the card's.
  // On a desktop it stays while the person works the view, and closes by its X, its button or Escape.
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!mobile || !shown || typeof document === "undefined") return undefined;
    const away = event => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (cardRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      if (target.closest("[data-radix-popper-content-wrapper], [role=menu], [role=listbox], [role=dialog]")) return;
      closeRef.current();
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [mobile, shown]);
  // Escape on the button, as in the card, puts the card away.
  const onKeyDown = event => { if (event.key === "Escape" && shown && !event.defaultPrevented) { event.preventDefault(); close(); } };
  const buttonProps = { ref: buttonRef, label, disabled, onClick: toggle, onKeyDown, "aria-pressed": shown, "aria-expanded": shown,
    "aria-controls": shown ? id : undefined, "data-escape-owner": shown ? "" : undefined, "data-display-settings": "", ...groupStates(groups) };
  return {
    open: shown, close,
    navbarButton: groups.length ? <ToolbarButton {...buttonProps} tooltipSide="bottom" tooltip={!mobile} className={NAVBAR_VIEW_BUTTON_CLASS}>
      <Icon aria-hidden="true" />
    </ToolbarButton> : null,
    stripView: groups.length ? { id: "display", label, icon: <Icon aria-hidden="true" />, disabled, active: shown, onSelect: toggle,
      tile: <DisplayTile {...buttonProps}><Icon aria-hidden="true" /></DisplayTile> } : null,
    card: { open: shown, content: <SettingsCard ref={cardRef} id={id} title={label} closeLabel={t("display.close")} onClose={close} closeOnEscape
      sections={displaySections(groups)} data-display-settings-card=""
      {...(groups.some(group => group.reset !== undefined) ? { onReset, resetLabel: t("settings.reset"), resetDisabled: !displayChanged(groups),
        resetProps: { "data-display-reset": "" } } : {})} /> }
  };
}
