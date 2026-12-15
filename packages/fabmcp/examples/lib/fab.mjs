// Starts fabmcp the way an agent app does, over stdio, and calls its tools.
// The server inherits this process's environment, so credentials and consent
// switches are the ones you set on the command line.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function connect() {
  const bin = fileURLToPath(new URL("../../dist/bin.js", import.meta.url));
  if (!existsSync(bin)) throw new Error("fabmcp is not built. Run: npm run build --workspace fabmcp");
  const env = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== undefined));
  const client = new Client({ name: "fabmcp-example", version: "0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [bin], env }));
  const call = async (name, args = {}) => {
    // Browser vendors take about a minute each and run one at a time.
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 25 * 60 * 1000 });
    if (result.isError) throw new Error(`${name}: ${result.content[0]?.text}`);
    return result.structuredContent;
  };
  return { call, close: () => client.close() };
}

export const heading = (text) => console.log(`\n${text}\n${"-".repeat(text.length)}`);

const money = (amount, currency) => `${amount.toFixed(2)} ${currency}`;

/** One line per vendor: a price only where the vendor gave one. */
export function printQuotes(results) {
  const quotes = results.filter((r) => r.kind === "quote").sort((a, b) => a.total - b.total);
  for (const q of quotes) {
    const parts = [
      q.vendor.padEnd(12),
      money(q.total, q.currency).padStart(12),
      q.unitPrice === undefined ? "" : `${money(q.unitPrice, q.currency)} each`,
      q.leadTimeDays === undefined ? "" : `${q.leadTimeDays} days`,
      `source: ${q.source}`,
      // A browser quote is kept for an hour, so say when the vendor was actually read.
      `read ${(q.cachedFrom ?? q.retrievedAt).slice(0, 16).replace("T", " ")} UTC`,
    ];
    console.log(`  ${parts.filter(Boolean).join("   ")}`);
    if (q.provisional) console.log(`  ${"".padEnd(12)}   provisional: ${q.provisional}`);
    if (q.excludes?.length) console.log(`  ${"".padEnd(12)}   excludes ${q.excludes.join(", ")}`);
    for (const note of q.notes ?? []) console.log(`  ${"".padEnd(12)}   ${note}`);
  }
  for (const r of results.filter((r) => r.kind !== "quote")) {
    console.log(`  ${r.vendor.padEnd(12)}   ${r.kind}: ${r.message}${r.url ? `  ${r.url}` : ""}`);
  }
}

export function printFindings(report) {
  if (!report.findings) return console.log(`  ${report.kind}: ${report.message}`);
  console.log(`  ${report.verdict} (basis: ${report.basis})`);
  for (const f of report.findings) console.log(`  [${f.severity}] ${f.message}`);
}
