#!/usr/bin/env node
// Walks through fabmcp the way an agent would: start the server, list the
// vendors, read one vendor's capabilities, check a part, ask for quotes.
// Everything printed is what the server returned. With no credentials set you
// see handoff links and "not-configured" results, and no prices.
//
//   npm run demo                      the example plate
//   npm run demo -- path/to/part.step your own part
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { relative, resolve } from "node:path";
import { writePlateDxf, writePlateStl } from "../examples/lib/parts.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const given = process.argv[2];
// With no file given, the demo writes its own plate: Git holds no CAD files here.
const files = given ? [resolve(given)] : [writePlateDxf().path, writePlateStl().path];

const env = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== undefined));
const client = new Client({ name: "fabmcp-demo", version: "0" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [here("../dist/bin.js")], env }));

const call = async (name, args = {}) => {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw new Error(`${name}: ${result.content[0]?.text}`);
  return result.structuredContent;
};
// Paths are shown from the folder the demo was started in.
const shown = (file) => relative(process.cwd(), file);
// The first sentence of a message says what is missing; the rest is the vendor's long note.
const brief = (message) => message.split(/(?<=\.)\s/)[0];
const heading = (text) => console.log(`\n\x1b[1m${text}\x1b[0m`);

heading("1. list_vendors");
const { vendors, orderingEnabled } = await call("list_vendors");
for (const v of vendors) {
  const state =
    v.supports.length === 0 ? "link only" : v.configured ? `ready: ${v.supports.join(", ")}` : `needs ${v.missingEnv.join(", ")}`;
  console.log(`  ${v.id.padEnd(14)} ${v.access.padEnd(11)} ${state}`);
}
console.log(`  ordering: ${orderingEnabled ? "ON" : "off (quote-only)"}`);

const maker = vendors.find((v) => v.fileFormats.length > 0);
if (maker) {
  heading(`2. get_capabilities  ${maker.id}`);
  const { capabilities } = await call("get_capabilities", { vendor: maker.id });
  console.log(`  processes   ${capabilities.processes.join(", ")}`);
  console.log(`  materials   ${capabilities.materials.slice(0, 6).join(", ")}${capabilities.materials.length > 6 ? ", ..." : ""}`);
  console.log(`  formats     ${capabilities.fileFormats.join(", ")}`);
  if (capabilities.tolerances) console.log(`  tolerances  ${capabilities.tolerances}`);
  if (capabilities.maxSize) console.log(`  max size    ${capabilities.maxSize}`);
  console.log(`  source      ${capabilities.source} (read ${capabilities.retrieved})`);
}

for (const file of files) {
  const takers = vendors.filter((v) => v.fileFormats.some((format) => file.toLowerCase().endsWith(`.${format}`)));
  if (takers[0]) {
    heading(`3. check_manufacturability  ${shown(file)}  at ${takers[0].id}`);
    const report = await call("check_manufacturability", { file, vendor: takers[0].id });
    if (report.findings) {
      console.log(`  ${report.verdict} (basis: ${report.basis})`);
      for (const f of report.findings) console.log(`  [${f.severity}] ${f.message}`);
    } else {
      console.log(`  ${report.kind}: ${report.message}`);
    }
  }

  heading(`4. get_quote  ${shown(file)}  x 10`);
  const { results } = await call("get_quote", { file, quantity: 10 });
  if (results.length === 0) console.log("  No vendor accepts this file type.");
  for (const r of results) {
    if (r.kind === "quote") {
      const lead = r.leadTimeDays === undefined ? "" : `, ${r.leadTimeDays} days`;
      const excludes = r.excludes?.length ? `, excludes ${r.excludes.join(" and ")}` : "";
      const how = r.source === "browser" ? "read off the vendor's website" : "from the vendor's API";
      console.log(`  ${r.vendor.padEnd(14)} ${"quote".padEnd(15)} ${r.total.toFixed(2)} ${r.currency}${lead}${excludes}  (${how}, ${r.retrievedAt})`);
    } else {
      console.log(`  ${r.vendor.padEnd(14)} ${r.kind.padEnd(15)} ${r.kind === "handoff" ? r.url : brief(r.message)}`);
    }
  }
}

heading("5. search_parts  M3 socket head screw");
const { results: searches } = await call("search_parts", { query: "M3 socket head screw", limit: 3 });
if (searches.length === 0) console.log("  No distributor with a search API is registered.");
for (const s of searches) {
  if (s.kind !== "parts") console.log(`  ${s.vendor.padEnd(14)} ${s.kind.padEnd(15)} ${brief(s.message)}`);
  else for (const p of s.parts) console.log(`  ${s.vendor.padEnd(14)} ${p.partNumber}  ${p.description}  ${p.url}`);
}

await client.close();
