#!/usr/bin/env node
// A 3D-printed L bracket as an STL: the same part priced at four vendors.
//
//   FABMCP_JLCPCB_ALLOW_BROWSER=1 FABMCP_PCBWAY_ALLOW_BROWSER=1 \
//   FABMCP_CRAFTCLOUD_ALLOW_BROWSER=1 FABMCP_SCULPTEO_ACCEPT_TERMS=1 \
//   node examples/03-print-bracket/run.mjs
//
// Each switch lets fabmcp upload the generated bracket to that vendor. The
// three browser vendors run one after another, about a minute each, and
// Craftcloud opens a visible Chrome window.
import { connect, heading, printFindings, printQuotes } from "../lib/fab.mjs";
import { writeBracketStl } from "../lib/parts.mjs";

const bracket = writeBracketStl();
const vendors = ["jlcpcb", "pcbway", "craftcloud", "sculpteo"];
const { call, close } = await connect();

for (const vendor of vendors) {
  heading(`check_manufacturability  bracket.stl  at ${vendor}`);
  printFindings(await call("check_manufacturability", { file: bracket.path, vendor, process: "3d-printing" }));
}

// The three websites price their default material when none is named.
heading("get_quote  bracket.stl  x 5  at the three websites (each one's default material)");
const browser = await call("get_quote", { file: bracket.path, quantity: 5, process: "3d-printing", vendors: ["jlcpcb", "pcbway", "craftcloud"] });

// Sculpteo's API wants one of its own material names, so read its live catalog first.
const { capabilities } = await call("get_capabilities", { vendor: "sculpteo", live: true });
const material = capabilities.materials.find((name) => name === "white_plastic") ?? capabilities.materials[0];
heading(`get_quote  bracket.stl  x 5  at sculpteo  in ${material}  (1 of its ${capabilities.materials.length} materials)`);
const api = await call("get_quote", { file: bracket.path, quantity: 5, material, vendors: ["sculpteo"] });

heading("Side by side, cheapest first");
printQuotes([...browser.results, ...api.results]);

await close();
