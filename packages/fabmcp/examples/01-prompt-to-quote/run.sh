#!/bin/sh
# A prompt, a part made with cad, and quotes for it from four vendors, in one
# headless Claude Code session. Run it from a text-to-cad checkout, with fabmcp
# built (npm run build --workspace fabmcp) and cad, claude and Chrome installed.
#
# Running it is your consent to upload the part the agent makes to JLCPCB
# (JLC3DP), PCBWay, Craftcloud and Sculpteo, and it accepts Sculpteo's API terms.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../../.." && pwd)
work=$(mktemp -d)
cat > "$work/fabmcp.json" <<CONFIG
{
  "mcpServers": {
    "fabmcp": {
      "command": "node",
      "args": ["$root/packages/fabmcp/dist/bin.js"],
      "env": {
        "FABMCP_JLCPCB_ALLOW_BROWSER": "1",
        "FABMCP_PCBWAY_ALLOW_BROWSER": "1",
        "FABMCP_CRAFTCLOUD_ALLOW_BROWSER": "1",
        "FABMCP_SCULPTEO_ACCEPT_TERMS": "1"
      }
    }
  }
}
CONFIG
cd "$work"
echo "Working in $work" >&2
claude -p "$(cat "$here/prompt.txt")" \
  --plugin-dir "$root" \
  --mcp-config "$work/fabmcp.json" --strict-mcp-config \
  --permission-mode acceptEdits \
  --allowedTools Skill Read Write Edit Glob Grep "Bash(cad:*)" mcp__fabmcp
