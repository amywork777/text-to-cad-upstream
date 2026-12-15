#!/usr/bin/env node
// A sheet-metal plate as a DXF: a check at OSH Cut, a quote at SendCutSend.
//
//   FABMCP_SENDCUTSEND_ALLOW_BROWSER=1 FABMCP_OSHCUT_ALLOW_UPLOAD=1 node examples/02-sheet-plate/run.mjs
//
// Each switch lets fabmcp upload the generated plate to that vendor. Leave one
// out and that vendor's row says "not-configured".
import { connect, heading, printFindings, printQuotes } from "../lib/fab.mjs";
import { writePlateDxf } from "../lib/parts.mjs";

const plate = writePlateDxf();
const material = "5052 aluminum .125";
const { call, close } = await connect();

heading("Who cuts sheet and takes a DXF");
const { vendors } = await call("list_vendors", { process: "laser-cutting" });
for (const v of vendors.filter((v) => v.fileFormats.includes("dxf"))) {
  console.log(`  ${v.id.padEnd(12)} ${v.access.padEnd(10)} ${v.supports.join(", ") || "link only"}`);
}

// OSH Cut names a material by the number of one of its sheets, so read its live catalog first.
heading("get_capabilities  oshcut  (live)");
const { capabilities } = await call("get_capabilities", { vendor: "oshcut", live: true });
const sheet = capabilities.materials.find((name) => /5052/.test(name) && /\(0\.125 in\)/.test(name));
console.log(`  ${capabilities.materials.length} sheets. Using "${sheet}"`);

heading("check_manufacturability  plate.dxf  at oshcut (its own DFM API)");
printFindings(await call("check_manufacturability", { file: plate.path, vendor: "oshcut", material: sheet.split(":")[0], sizeMm: plate.sizeMm }));

heading("check_manufacturability  plate.dxf  at sendcutsend (published limits)");
printFindings(await call("check_manufacturability", { file: plate.path, vendor: "sendcutsend", sizeMm: plate.sizeMm, process: "laser-cutting" }));

heading(`get_quote  plate.dxf  x 10  in ${material}`);
const { results } = await call("get_quote", { file: plate.path, quantity: 10, material, vendors: ["sendcutsend", "oshcut"] });
printQuotes(results);

await close();
