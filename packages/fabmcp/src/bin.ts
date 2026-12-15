#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { enabledBrowserAdapters, RESTRICTED_BROWSER_ENV, withBrowser } from "./browser/adapter.js";
import { createCache } from "./browser/cache.js";
import { createBrowserRuntime } from "./browser/runtime.js";
import { browserAdapters as everyBrowserAdapter } from "./browser/vendors/index.js";
import { createServer } from "./server.js";
import { vendors } from "./vendors/index.js";

const runtime = createBrowserRuntime(process.env);
const browserAdapters = enabledBrowserAdapters(everyBrowserAdapter, process.env);
const [command, vendorId] = process.argv.slice(2);

if (command === "login") {
  const adapter = browserAdapters.find((candidate) => candidate.id === vendorId);
  if (!adapter) {
    const off = everyBrowserAdapter.some((candidate) => candidate.id === vendorId);
    console.error(
      off
        ? `${vendorId}'s terms restrict automated use of its website, so its browser adapter is off. Set ${RESTRICTED_BROWSER_ENV}=1 to switch it on.`
        : `Usage: fabmcp login <vendor>\nVendors with a browser login: ${browserAdapters.map((a) => a.id).join(", ") || "none"}`,
    );
    process.exit(2);
  }
  console.error(`Opening ${adapter.loginUrl}. Sign in, then close the window. The session is kept in ${runtime.profileDir(adapter.id)}.`);
  await runtime.login(adapter.id, adapter.loginUrl);
  console.error("Window closed. fabmcp will use this session next time.");
} else {
  const all = withBrowser(vendors, browserAdapters, runtime, createCache(process.env));
  // fabmcp runs from a checkout, so the command names this file and no package to download.
  const loginCommand = (id: string) => `node "${fileURLToPath(import.meta.url)}" login ${id}`;
  const server = createServer({ vendors: all, env: process.env, loginCommand });
  await server.connect(new StdioServerTransport());
}
