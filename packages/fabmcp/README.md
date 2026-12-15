# fabmcp

One MCP server that connects AI agents to manufacturing services. An agent
can ask which vendors make a part, what they can make it from, whether it
fits their limits, what it costs, and where to buy the catalog parts around
it.

fabmcp only reports what a vendor gave it: an answer from the vendor's
documented API, or, where you allow it, a price read off the vendor's own
website in a browser. Each quote says which. Where neither exists, fabmcp says
so and gives a link. It never estimates a price, and it cannot order or pay
unless you switch that on and then confirm each order yourself.

## Tools

| Tool | What it does |
|------|--------------|
| `list_vendors` | Vendors, how each is reached (`api`, `browser`, `restricted`, `manual`), and whether its credentials or consent switch are set |
| `get_capabilities` | Processes, materials, file formats, tolerances and maximum size, with the source page and the date it was read. `live: true` asks the vendor's API for its current catalog |
| `get_quote` | Prices a STEP, STL or DXF file at a quantity. One result per vendor |
| `check_manufacturability` | The vendor's own DFM API where it has one, otherwise a comparison with its published limits |
| `search_parts` | Catalog parts from distributors: part number, description, link, and stock and price breaks where the API gives them |
| `get_order_status` | Status and tracking of an order you already placed |
| `place_order` | Off by default. See [Ordering](#ordering) |

Every `get_quote` result has a `kind`:

| `kind` | Meaning |
|--------|---------|
| `quote` | A price from the vendor, with currency, what it excludes, and when it was read. `source` is `vendor-api` or `browser`. `provisional` holds the vendor's own words when it says the price is not final |
| `handoff` | The vendor has no quoting API. A link to quote by hand. No price |
| `not-configured` | Credentials or the consent switch are missing. Names the variables |
| `needs-login` | The vendor's website wants you signed in. Gives the command that opens a window for you to do it |
| `skipped` | The vendor does not take this file type |
| `error` | The vendor refused or failed, with a code and its message |

## Vendors

`list_vendors` is the current list. [docs/VENDORS.md](docs/VENDORS.md) has the
API docs, rate limits and terms behind each API vendor. The ones that price a
part or search a catalog today:

| Vendor | Access | What fabmcp can do | Set |
|--------|--------|--------------------|-----|
| Sculpteo | api | Live materials, STL quotes | `FABMCP_SCULPTEO_ACCEPT_TERMS=1` |
| OSH Cut | api | Live capabilities, DXF sheet DFM check | `FABMCP_OSHCUT_ALLOW_UPLOAD=1` |
| DigiKey | api | Part search | `FABMCP_DIGIKEY_CLIENT_ID`, `FABMCP_DIGIKEY_CLIENT_SECRET` |
| Mouser | restricted | Part search, order status | `FABMCP_MOUSER_API_KEY` |
| SendCutSend | browser | DXF sheet quotes | `FABMCP_SENDCUTSEND_ALLOW_BROWSER=1` |
| JLCPCB (JLC3DP) | browser | 3D printing quotes | `FABMCP_JLCPCB_ALLOW_BROWSER=1` |
| PCBWay | browser | CNC and 3D printing pre-quotations | `FABMCP_PCBWAY_ALLOW_BROWSER=1` |
| Craftcloud | browser | Cheapest marketplace offer for a 3D print | `FABMCP_CRAFTCLOUD_ALLOW_BROWSER=1` |

Several more API vendors and distributors are registered; see `list_vendors`.
Digital Metal is left out: it sells binder-jet machines and no parts service
could be verified.

The `ALLOW`, `ACCEPT` and `ALLOW_BROWSER` variables are consent switches and
not secrets. Each one lets fabmcp send your file to that vendor, which may
keep it. Leave them unset and no file leaves your machine.

## Browser vendors

Some vendors price a part on their website and have no API for it. With that
vendor's switch set, fabmcp opens the site in Chrome, uploads the file, picks
the material and quantity, reads the price the page shows, and closes the
browser. The quote comes back with `source: "browser"` and notes on exactly
what was priced.

What a live run on 2026-12-14 returned, signed out, with sample parts:

| Vendor | Result | Limits |
|--------|--------|--------|
| SendCutSend | Real price | DXF only. Name a material and thickness, such as "5052 aluminum .125". Cut only, no finishes |
| JLCPCB | Real price from JLC3DP, marked provisional | 3D printing only, not circuit boards. Single-body files; an assembly STEP is refused |
| PCBWay | Real price, marked provisional | CNC and 3D printing. PCBWay calls it a "pre-quotation (for reference ONLY)" pending engineer review. Slows down after about 15 page loads |
| Craftcloud | Real price | Needs a visible window: its bot check turns a headless browser away. Clicks "Confirm & continue", which accepts Craftcloud's Terms of Use |
| Xometry | `needs-login` | Asks for an email before showing a price |
| Protolabs | `needs-login` | Asks for an account before taking a file |
| Fictiv | `needs-login` | Shows only a sign-in form |
| McMaster-Carr | `needs-login` | Shows the catalog only to signed-in customers |

For the four `needs-login` vendors, reading a price after you sign in is not
built yet, because the signed-in pages have not been seen. Signing in today
gets an honest "not verified" error, not a price.

**Four of these are off by default.** Xometry, Fictiv and McMaster-Carr
prohibit automated access to their sites in their terms, and Protolabs
restricts it. fabmcp leaves their browser adapters out, so they stay plain
links, unless you start it with `FABMCP_ENABLE_RESTRICTED_BROWSER=1`. That is
your decision and your account's risk, and each still needs its own
`ALLOW_BROWSER` switch. Each vendor's `accessNote` in `list_vendors` quotes
what its terms say: read it before you set a switch.

What the browser layer will and will not do:

- **It stops at the quote.** It refuses to click anything that reads as
  checkout, order, pay, buy or add to cart, and aborts any navigation or form
  post to a checkout or payment address.
- **It never signs in for you.** `node packages/fabmcp/dist/bin.js login <vendor>` opens a window on
  the vendor's site; you sign in, close it, and the session stays in
  `~/.fabmcp/browser/<vendor>`. fabmcp never sees the password.
- **It does not dodge bot checks.** Plain Chrome, no stealth. A bot check
  comes back as a `blocked` error.
- **It is gentle.** One site at a time, five seconds between runs on a site,
  no retries. Quotes are cached for an hour and part searches for a day; a
  cached quote carries `cachedFrom`.

A window appears while a browser vendor runs. Set `FABMCP_BROWSER_HEADLESS=1`
to hide it for vendors that allow that. Browser vendors take about a minute
each, so name the vendors you want in `get_quote`.

Websites change. When a page no longer matches what an adapter expects, the
adapter returns an error saying so; it does not guess. Writing one is
described in [docs/BROWSER-ADAPTERS.md](docs/BROWSER-ADAPTERS.md).

## Install

fabmcp lives in the text-to-cad repository and is not published to npm. It
needs Node 20 or later. Browser vendors also need Google Chrome installed.
From the root of a text-to-cad checkout:

```sh
npm ci --workspace fabmcp
npm run build --workspace fabmcp
```

Add it to an MCP client. For Claude Code, started in the checkout:

```sh
claude --mcp-config packages/fabmcp/mcp.json          # this session only
claude mcp add fabmcp -- node "$PWD/packages/fabmcp/dist/bin.js"
```

`mcp.json`, beside this README, is the same entry for any client
that reads an `mcpServers` block. Its path is relative to the checkout, so the
client must start there. Add credentials and switches as `env`:

```json
{
  "mcpServers": {
    "fabmcp": {
      "command": "node",
      "args": ["packages/fabmcp/dist/bin.js"],
      "env": { "FABMCP_SENDCUTSEND_ALLOW_BROWSER": "1" }
    }
  }
}
```

The text-to-cad plugin does not start fabmcp: no plugin manifest names it.

Credentials are read from environment variables and nowhere else. fabmcp
works with none set: you get capabilities and links, and each tool names the
variables it would need.

## Demo

```sh
npm run demo                        # an example plate, written to examples/out/
npm run demo -- path/to/part.step   # your own part
```

The demo starts the server, connects as an MCP client and prints what each
tool returned. With no credentials you see handoff links and `not-configured`
results, and no prices.

## Examples

[examples/](examples/README.md) has four runs from start to finish, each with
its exact command and the output it gave: an agent that models a part and
quotes it, a sheet-metal plate at SendCutSend and OSH Cut, a printed bracket at
four vendors, and a BOM search. Three short videos show them:
[an agent quoting a part it just made](https://github.com/amywork777/text-to-cad-upstream/releases/download/fabmcp-demo-videos/fabmcp-agent-fab-quote.mp4),
[a live browser quote at SendCutSend](https://github.com/amywork777/text-to-cad-upstream/releases/download/fabmcp-demo-videos/fabmcp-sendcutsend-live-quote.mp4)
and [the demo script](https://github.com/amywork777/text-to-cad-upstream/releases/download/fabmcp-demo-videos/fabmcp-demo.mp4).

## Ordering

fabmcp is quote-only. `place_order` is not registered unless the server is
started with `FABMCP_ENABLE_ORDERING=1`. With it on, an order still goes
through only when all of these hold:

1. The vendor adapter implements ordering against a documented API. No
   shipped adapter does yet, so today the switch enables nothing.
2. The quote was returned by `get_quote` in this session and has not expired.
3. You confirm it. The server asks you directly through MCP elicitation,
   showing the vendor, part, quantity and total. The model cannot answer for
   you. If your client does not support elicitation, the order is refused.

## Use with text-to-cad

The `fab-quote` skill (`skills/fab-quote` in this repository) teaches the
agent to export a part with `cad`, check it against vendor limits and quote it
through fabmcp. With fabmcp added as above, ask the agent something like
"model a 60 x 40 mm mounting plate in 3 mm aluminium and get quotes for 10".
Without fabmcp the skill says it is not connected and stops.

text-to-cad stays in charge of geometry. fabmcp never reads a model's source
and never changes a file: it receives the path of an exported STEP, STL or
DXF, and the quantity, material and size the agent passes.

## Use as a library

```ts
import { createFab, createServer, vendors } from "fabmcp";

const fab = createFab({ vendors, env: process.env });
const { results } = await fab.getQuotes({ file: "/abs/part.stl", quantity: 10 });
```

`createFab` is the whole behaviour with no MCP in it. `createServer` wraps it
as an MCP server you can connect to any transport. Pass your own `vendors`
array to add or drop adapters.

## Add a vendor

An adapter is one file in `src/vendors/` that exports a `Vendor`
([src/vendor.ts](src/vendor.ts)): metadata, plus a method for each operation
the vendor's documented API supports. The rules are in
[docs/VENDORS.md](docs/VENDORS.md). The two that matter most:

- A method exists only if a documented API backs it. No estimates.
- A vendor with no public API is `access.kind: "manual"` and has no methods.
  The server refuses to start otherwise.

## Tests

```sh
npm test
npm run typecheck
```

Tests touch no network. API adapter tests replay recorded HTTP fixtures and
browser adapter tests read saved pages, both from `test/fixtures/`. The
browser runtime's own tests start Chrome against a local test site and are
skipped where Chrome is not installed. `test/contract.test.ts` holds every shipped adapter to the
rules above. To re-record a fixture, run its test with `FABMCP_RECORD=1` and
real credentials; request headers are not stored and secrets are scrubbed.

## License

MIT
