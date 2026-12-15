---
name: fab-quote
description: Prices a finished part with real manufacturing vendors through the fabmcp MCP server - which vendors can make it, what it costs, how long it takes, and where to buy the off-the-shelf parts around it. Use when the person asks what a part would cost to make, where to get it made, for a quote, or for catalog parts such as fasteners, bearings or electronic components. Quote-only - it never orders. Not for geometry manufacturing checks, which the cad skill does, or SendCutSend preflight, which the sendcutsend skill does.
license: MIT
metadata:
  repository: earthtojake/text-to-cad
---

# Fab quote

This skill needs the `fabmcp` MCP server, which is optional and is not started by the plugin. Its
tools are `list_vendors`, `get_capabilities`, `get_quote`, `check_manufacturability`, `search_parts`
and `get_order_status`. If they are not available, say that fabmcp is not connected, point to
https://github.com/earthtojake/text-to-cad/tree/main/packages/fabmcp for how to add it, and stop. Do
not estimate a price yourself.

## Start with the task

| Task | Start with |
| --- | --- |
| Price a part, or find who can make it | [Workflow](#workflow), steps 1 to 7 |
| Find a bought part: a fastener, a bearing, a component | [Workflow](#workflow), step 8 |
| Read a result | [What is real](#what-is-real) |
| The person asks to order | [Ordering](#ordering) |

## Setup

Written for `cad==0.11.25`. Before first use in a chat, run `cad --version`. If it fails, or `cad` is missing or older
than 0.11.12, run `uv tool install --force cad`. If it is older than the release this skill was written for, run
`cad update`.

If cad is a major or minor version newer than this skill, tell the person to update the text-to-cad plugin:
https://github.com/earthtojake/text-to-cad
A project written for an earlier version may need changes; the migration guides say what:
https://github.com/earthtojake/text-to-cad/tree/main/docs/migrations

## What is real

- A result with `kind: "quote"` is a price the vendor gave. Its `source` says
  how fabmcp read it: `vendor-api`, or `browser` when fabmcp read it off the
  vendor's website. Report it exactly, with its currency, what it `excludes`,
  its `notes` (the configuration that was priced), `expiresAt`, and the
  source. If it has `cachedFrom`, say when it was read.
- A result with `kind: "handoff"` means the vendor has no quoting API. Give the
  person the link. It has no price: do not estimate one, and do not fill the
  gap from memory or from another vendor's number.
- A result with `kind: "not-configured"` means the person has not set that
  vendor's credentials or its consent switch. Name the variables in
  `missingEnv`. Do not set them yourself: a consent switch lets fabmcp upload
  the person's file to that vendor, and that is their call.
- A result with `kind: "needs-login"` means the vendor's website wants the
  person signed in. Give them the `loginCommand` to run in a terminal. Never
  ask for a password.
- `check_manufacturability` with `basis: "published-limits"` compares file
  type, process, material and size with the vendor's public spec page. It is
  not a geometry review. Say so, and use `$cad` for its manufacturing checks
  of walls, holes, bends, draft and tool access.

## Workflow

1. **Get the file.** Quote the exported file, not the source. Use `$cad` to
   export if it is missing:
   - STEP for machining, molding and most 3D printing vendors
   - DXF for laser, waterjet and routed sheet parts
   - STL in millimetres where a vendor takes only meshes
2. **Get the size.** Take the bounding box in millimetres from the `$cad`
   measurement of the part. fabmcp measures STL itself but not STEP or DXF.
3. **Find vendors.** Call `list_vendors` with the `process`. Read
   `get_capabilities` for a vendor before you name a material: use the
   vendor's own material name.
4. **Check fit.** Call `check_manufacturability` for each candidate with
   `sizeMm`. Drop vendors with an error finding and tell the person why.
5. **Say what leaves the machine.** `get_quote` uploads the file to each vendor
   asked. Before the first upload in a conversation, tell the person which
   vendors will receive the file. Pass `vendors` explicitly so nothing is sent
   to a vendor the person did not hear named. Vendors with `access:
   "browser"` are slow, about a minute each, and run one at a time.
6. **Quote.** Call `get_quote` with the file, quantity, material and vendors.
   Ask again at other quantities if the person wants price breaks.
7. **Report.** One table, one row per vendor: vendor, result, total and
   currency, unit price, lead time, what is excluded, link. Handoff rows show
   the link and a dash for price. Under the table, list which vendors were not
   configured.
8. **Bought parts.** For fasteners, bearings and components, call
   `search_parts`. Report the part number, the distributor, stock and the
   price break that matches the quantity. Keep each distributor's results
   attributed to it and keep its link.

## Ordering

Do not order. `place_order` exists only when the person started fabmcp with
ordering switched on. Call it only when the person asks, in this conversation,
to order one specific quote. fabmcp then asks the person directly to confirm
the vendor, part, quantity and total. If it reports `refused`, nothing was
ordered: say so and give the vendor link. Never retry a refused order.
