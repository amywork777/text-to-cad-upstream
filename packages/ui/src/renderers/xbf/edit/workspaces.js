/**
 * The editor's workspaces: Design, Assemble, Drawing and Render, as a CAD tool's window is turned to one job at a
 * time. Design and Drawing are two sets of the toolbar's tabs over the same part; Assemble is an assembly's, so on a
 * part it opens the assembly the part is in; Render is the viewer's own Preview, which has its own way out.
 */
export const WORKSPACES = Object.freeze([
  { id: "design", title: "Design" }, { id: "assemble", title: "Assemble" },
  { id: "drawing", title: "Drawing" }, { id: "render", title: "Render" },
]);

const TABS = Object.freeze({ design: ["solid", "sketch", "inspect"], assemble: ["assemble", "inspect"], drawing: ["drafting"] });

/** The toolbar's tab ids in a workspace. */
export const workspaceTabIds = id => TABS[id] || TABS.design;

export const ISOLATE_FIRST = "This is the assembly. Isolate a part to edit it: double-click it in the design tree.";

/**
 * What the workspace picker offers on the document in front: each workspace, whether it can be turned to (`why`: the
 * reason it can not), and for Assemble on a part the assemblies it may open (`targets`, `{ title, open }`).
 *
 * @param {{ assembly: boolean, held?: boolean, canOpenParts?: boolean, targets?: { title: string, open: () => void }[], canRender?: boolean }} options
 *   `held`: a command or a sketch is open, or a change is being saved.
 */
export function workspaceChoices({ assembly, held = false, canOpenParts = true, targets = [], canRender = true }) {
  const why = {
    design: assembly ? (canOpenParts ? ISOLATE_FIRST : "This is the assembly. Ask the agent to change a part.") : "",
    assemble: assembly || targets.length ? "" : "No assembly in this project uses this part.",
    drawing: assembly ? "Open a part to make its drawing." : "",
    render: canRender ? "" : "The model is still opening.",
  };
  return WORKSPACES.map(each => ({ ...each, why: why[each.id] || (held ? "Finish or cancel the command first." : ""),
    targets: each.id === "assemble" && !assembly ? targets : [] }));
}
