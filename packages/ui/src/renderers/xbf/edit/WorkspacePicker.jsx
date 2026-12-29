import { Aperture, ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@cad/ui/primitives/dropdown-menu";
import { cn } from "@cad/ui/utils";
import { FLOATING_SURFACE_CLASS } from "../../../lib/floatingSurface.js";
import { generatedIcon } from "./cadIcons.jsx";

const ICONS = Object.freeze({ design: generatedIcon("part"), assemble: generatedIcon("assembly"), drawing: generatedIcon("drawing"), render: Aperture });

/**
 * The workspace in front, and the way to another (`workspaces.js`): a block as tall as the toolbar at its left, as
 * a CAD tool's workspace switcher stands; in the narrow layout (`narrow`) one button of the tab row. A workspace that
 * can not be turned to is dimmed and says why under its name.
 *
 * @param {{ value: string, choices: ReturnType<typeof import("./workspaces.js").workspaceChoices>, onPick: (id: string) => void, narrow?: boolean }} props
 */
export default function WorkspacePicker({ value, choices, onPick, narrow = false }) {
  const Icon = ICONS[value];
  const title = choices.find(each => each.id === value)?.title;
  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild>
      <button type="button" aria-label={`Workspace: ${title}`} data-cad-workspace-picker=""
        className={cn("flex shrink-0 items-center text-foreground transition-colors hover:bg-cad-ws-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/45 aria-expanded:bg-cad-ws-selected",
          narrow ? "h-7 gap-1.5 rounded-control px-2 text-xs font-medium" : "w-24 flex-col justify-center gap-1 border-r border-border")}>
        <Icon className={narrow ? "size-4" : "size-7"} aria-hidden="true" />
        <span className="flex items-center gap-1 text-xs font-medium leading-none">{title}<ChevronDown className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" /></span>
        {narrow ? null : <span className="text-tiny leading-none text-muted-foreground">Workspace</span>}
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" sideOffset={4} collisionPadding={8} aria-label="Workspace"
      className={cn(FLOATING_SURFACE_CLASS, "w-64 data-[state=closed]:animate-none!")}>
      {choices.map(each => {
        const Mark = ICONS[each.id];
        const several = !each.why && each.targets.length > 1;
        const only = each.targets.length === 1 ? each.targets[0] : null;
        const said = each.id === value ? "" : each.why || (only ? `Opens ${only.title}` : several ? "This part is in:" : "");
        return [
          <DropdownMenuCheckboxItem key={each.id} checked={each.id === value} disabled={each.id !== value && (Boolean(each.why) || several)}
            onSelect={() => { if (only) only.open(); else if (each.id !== value) onPick(each.id); }}>
            <Mark className="size-4" aria-hidden="true" />
            <span className="flex min-w-0 flex-col"><span>{each.title}</span>
              {said ? <span className="whitespace-normal text-tiny text-muted-foreground">{said}</span> : null}</span>
          </DropdownMenuCheckboxItem>,
          ...(several ? each.targets.map(target => <DropdownMenuItem key={`${each.id}:${target.title}`} inset onSelect={() => target.open()}>
            {target.title}</DropdownMenuItem>) : []),
        ];
      })}
    </DropdownMenuContent>
  </DropdownMenu>;
}
