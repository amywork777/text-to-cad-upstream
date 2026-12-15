#!/usr/bin/env node
// The bought parts of a small assembly, searched at three distributors.
//
//   FABMCP_DIGIKEY_CLIENT_ID=... FABMCP_DIGIKEY_CLIENT_SECRET=... \
//   FABMCP_MOUSER_API_KEY=... \
//   FABMCP_NEXAR_CLIENT_ID=... FABMCP_NEXAR_CLIENT_SECRET=... \
//   node examples/04-bom-search/run.mjs
//
// Nothing is uploaded: a search sends only the words. A distributor whose key
// is not set answers "not-configured" and names the variables it needs.
import { connect, heading } from "../lib/fab.mjs";

const bom = [
  { line: "U1", query: "NE555P", quantity: 10 },
  { line: "C1", query: "100nF 50V X7R 0603", quantity: 100 },
  { line: "J1", query: "USB-C receptacle 16 pin", quantity: 10 },
];
const vendors = ["digikey", "mouser", "nexar"];
const { call, close } = await connect();

for (const { line, query, quantity } of bom) {
  heading(`${line}  search_parts  "${query}"  (need ${quantity})`);
  const { results } = await call("search_parts", { query, limit: 3, vendors });
  for (const r of results) {
    if (r.kind !== "parts") {
      console.log(`  ${r.vendor.padEnd(8)} ${r.kind}: ${r.message}`);
      continue;
    }
    if (r.parts.length === 0) console.log(`  ${r.vendor.padEnd(8)} no match`);
    for (const p of r.parts) {
      // The price break that applies at this quantity: the largest one not above it.
      const price = p.pricing?.filter((b) => b.quantity <= quantity).at(-1);
      const cost = price ? `${price.unitPrice} ${price.currency} each at ${price.quantity}+` : "no price given";
      const stock = p.stock === undefined ? "stock not given" : `${p.stock} in stock`;
      console.log(`  ${r.vendor.padEnd(8)} ${p.partNumber.padEnd(22)} ${stock.padEnd(18)} ${cost}`);
      console.log(`  ${"".padEnd(8)} ${p.description}  ${p.url}`);
    }
  }
}

await close();
