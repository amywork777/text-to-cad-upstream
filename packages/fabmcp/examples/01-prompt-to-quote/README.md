# 1. A prompt, a part, and quotes for it

One headless Claude Code session: the `cad` skill models the part and exports it,
then the `fab-quote` skill prices it at four vendors through fabmcp.

[Video (39 s)](https://github.com/amywork777/text-to-cad-upstream/releases/download/fabmcp-demo-videos/fabmcp-agent-fab-quote.mp4): the session below, replayed
with the waits shortened.

## Run it

From the repository's root:

```sh
npm run build --workspace fabmcp
packages/fabmcp/examples/01-prompt-to-quote/run.sh
```

Running it is your consent to upload the part the agent makes to JLCPCB
(JLC3DP), PCBWay, Craftcloud and Sculpteo. [`run.sh`](run.sh) starts fabmcp with
those four switches set, loads this checkout as the plugin, and runs:

```sh
claude -p "$(cat prompt.txt)" --plugin-dir <checkout> --mcp-config fabmcp.json \
  --strict-mcp-config --permission-mode acceptEdits \
  --allowedTools Skill Read Write Edit Glob Grep "Bash(cad:*)" mcp__fabmcp
```

The prompt, in [`prompt.txt`](prompt.txt):

> Design a 50 x 30 x 5 mm mounting plate with two 5 mm through holes 30 mm apart and 2 mm rounded vertical edges. Export it as STL. Then use the fab-quote skill to compare what 5 of them would cost to 3D print at JLCPCB, PCBWay, Craftcloud and Sculpteo. I agree to the STL being uploaded to those four vendors.

## What it did

Captured on 2026-12-14. The session took 114 seconds and made 26 tool calls.
The capture added `--output-format stream-json --verbose` to record the calls,
ran the browsers headless, and used a `cad` built from this checkout. Below are
the calls that did the work, one line each with the first line of its result.
Housekeeping calls (a file search, a tool lookup, reading the snapshot, one
command the permission rules refused) are left out, and model ids are shortened
to `<id>`.

```text
● Skill   text-to-cad:cad
● Skill   text-to-cad:fab-quote
● Bash    cad --version
  ⎿ cad 0.11.25
● Bash    cad server start
  ⎿ the cad server (cad 0.11.25) is already running
● Write   src/mounting_plate.py
● fabmcp  list_vendors  process=3d-printing
  ⎿ 8 vendors
● Bash    cad run src/mounting_plate.py
  ⎿ built src/mounting_plate.py::mounting_plate cold in 0.81s: bodies 1 run; 14 misses, 0 hits; body 0.32s, names 0.01s, d…
● fabmcp  get_capabilities  vendor=jlcpcb
  ⎿ 29 materials, formats: stl, step, 3mf, obj
● fabmcp  get_capabilities  vendor=pcbway
  ⎿ 28 materials, formats: step, iges, stl, obj, 3mf
● fabmcp  get_capabilities  vendor=craftcloud
  ⎿ 1 materials, formats: step, stl, obj, 3mf
● fabmcp  get_capabilities  vendor=sculpteo
  ⎿ 3 materials, formats: stl
● Bash    cad model export <id> STL/mounting_plate.stl
  ⎿ wrote STL/mounting_plate.stl (16.7 KB) in 0.02s
● Bash    cad model snapshot <id> /tmp/fab-quote-demo/snap.png
  ⎿ wrote /tmp/fab-quote-demo/snap.png (1600x1200, solid) in 0.97s
● Bash    cad model dfm <id> --process printing --technology sls
  ⎿ info: rules_general at rules: the verdicts are cad general rules (version 2026-11-10): general practice drawn from pub…
● fabmcp  check_manufacturability  vendor=jlcpcb process=3d-printing material="PA12-HP Nylon"
  ⎿ no-issues-found (basis: published-limits)
● fabmcp  check_manufacturability  vendor=pcbway process=3d-printing material=Nylon
  ⎿ no-issues-found (basis: published-limits)
● fabmcp  check_manufacturability  vendor=craftcloud process=3d-printing material="SLS Nylon PA12"
  ⎿ no-issues-found (basis: published-limits)
● fabmcp  check_manufacturability  vendor=sculpteo process=3d-printing material=white_plastic
  ⎿ no-issues-found (basis: published-limits)
● fabmcp  get_quote  vendors=sculpteo process=3d-printing material=white_plastic quantity=5
  ⎿ quote: 28.75 USD, source: vendor-api
● fabmcp  get_quote  vendors=jlcpcb process=3d-printing material="PA12-HP Nylon" quantity=5
  ⎿ quote: 13.75 USD, source: browser, provisional
● fabmcp  get_quote  vendors=pcbway process=3d-printing material=Nylon quantity=5
  ⎿ quote: 24.89 USD, source: browser, provisional
● fabmcp  get_quote  vendors=craftcloud process=3d-printing material="SLS Nylon PA12" quantity=5
  ⎿ quote: 30.00 USD, source: browser
```

Three of the four prices were read off the vendor's website in Chrome, and
Sculpteo's came from its API.

## What it answered

The agent's reply, as it wrote it. The link to the local viewer is shortened.

---

All four quotes are back, so here is the result. The plate is built and exported to `/private/tmp/fab-quote-demo/STL/mounting_plate.stl`, and you can view it [here](http://127.0.0.1:3246/...).

## Quotes for 5 pieces in nylon PA12

JLCPCB is cheapest for the parts at $13.75, but its quote shows no shipping or lead time, so the delivered ranking is still open.

| Vendor | Total (USD) | Unit | Lead time | Excludes | Read via | Link |
| --- | --- | --- | --- | --- | --- | --- |
| JLCPCB (JLC3DP) | $13.75 | $2.75 | not shown | shipping, import duties and taxes | browser | [quote page](https://jlc3dp.com/3d-printing-quote) |
| PCBWay | $24.89 | $4.98 | 3–4 business days before shipping | shipping, VAT, customs duties | browser | [quote page](https://www.pcbway.com/rapid-prototyping/manufacture/) |
| Sculpteo | $28.75 | $5.75 | not given | shipping, tax | vendor API | [sculpteo.com](https://www.sculpteo.com/en/) |
| Craftcloud | $30.00 | $6.00 | 3–5 business days production, plus 1–3 shipping | shipping | browser | [offer](https://craftcloud3d.com/en/material/offer?materialId=03a417a3-d9c9-5717-ab7f-3966a8ad4555&finishGroupId=2a7697fc-b7bb-5b3d-908f-e05500773201&materialConfigId=6c633df0-aca1-5b95-aaab-5c19b4e0d24f) |

- **JLCPCB:** priced as PA12-HP Nylon (MJF), black, with JLC3DP's default finish. The vendor marks it provisional: "The final price is subject to review."
- **PCBWay:** priced as PA12, white. The page shows a shipping estimate of $26.55 (DHL to the US), which would make about $51.44 delivered. The vendor marks it provisional: "The price currently displayed is the system's pre-quotation (for reference ONLY), and the official quotation will be generated after manual review by engineer in according to the complexity of the part structure and process requirements."
- **Sculpteo:** priced as `white_plastic`, their name for the material I took to be white PA12.
- **Craftcloud:** this is the cheapest of 46 marketplace offers by delivered price, from Panashape in Texas (SLS Nylon PA12, standard finish, solid white). Shipping is $10.00 via UPS, so $40.00 delivered, with arrival estimated Dec 18–24. The page words the price line as "Production (incl. minimum)".

Only Craftcloud and PCBWay showed shipping, so on the numbers available Craftcloud is the cheapest confirmed delivered price. All four vendors were configured, and nothing was ordered or added to a cart.

## The part

- **Dimensions:** 50 × 30 × 5 mm, with two 5 mm through holes 30 mm apart and 2 mm radius on the four vertical edges. Assertions in the model confirm these against the geometry.
- **Printability:** the general-practice 3D printing check (run as SLS) passed with no findings. These are general rules, not any one shop's limits, and the vendor checks only compared file type, material and size with published limits.

## Assumptions

- **Hole position:** you gave the spacing but not the placement, so I centred the holes on the plate along the 50 mm length (10 mm in from each short edge).
- **Material:** you didn't name one, so I chose nylon PA12 because all four vendors offer it. The processes and colours still differ (MJF black at JLCPCB, SLS white at Craftcloud), so the comparison is close but not identical.

The model source is `src/mounting_plate.py`.
