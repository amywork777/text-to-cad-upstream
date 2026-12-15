/** The server as an MCP client sees it, over an in-memory transport. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { beforeEach, expect, test } from "vitest";
import { createServer } from "../src/server.js";
import { byHand, catalog, cutter, placed, tempFile } from "./support/fakes.js";

const vendors = [cutter, byHand, catalog];
const now = () => new Date("2026-03-01T00:00:00.000Z");

interface Connect {
  env?: Record<string, string>;
  /** How the person answers a confirmation. Leave out for a client that cannot ask. */
  answer?: (message: string) => { action: "accept" | "decline"; content?: { confirm: boolean } };
}

async function connect({ env = { CUTTER_KEY: "k" }, answer }: Connect = {}) {
  const server = createServer({ vendors, env, now });
  const client = new Client({ name: "test", version: "0" }, { capabilities: answer ? { elicitation: {} } : {} });
  if (answer) client.setRequestHandler(ElicitRequestSchema, async (request) => answer(request.params.message));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    return { data: result.structuredContent as Record<string, any> | undefined, result };
  };
  return { client, call };
}

beforeEach(() => {
  placed.length = 0;
});

test("offers the read-only tools and no way to order by default", async () => {
  const { client, call } = await connect();
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual([
    "check_manufacturability",
    "get_capabilities",
    "get_order_status",
    "get_quote",
    "list_vendors",
    "search_parts",
  ]);
  expect((await call("list_vendors")).data).toMatchObject({ orderingEnabled: false });
  expect(client.getInstructions()).toContain("quote-only");
});

test("quotes a part end to end: real price from the API vendor, link from the manual one", async () => {
  const { call } = await connect();
  const { data } = await call("get_quote", { file: await tempFile("bracket.dxf"), quantity: 3 });
  expect(data?.["results"]).toEqual([
    expect.objectContaining({ kind: "quote", vendor: "cutter", total: 37.5, currency: "USD", source: "vendor-api" }),
    expect.objectContaining({ kind: "handoff", vendor: "by-hand" }),
  ]);
});

test("serves capabilities with their source, and a limits check", async () => {
  const { call } = await connect();
  expect((await call("get_capabilities", { vendor: "cutter" })).data).toMatchObject({
    live: false,
    capabilities: { materials: ["6061 Aluminum", "Mild Steel"], source: "https://cutter.example.test/specs", retrieved: "2026-01-01" },
  });
  const check = await call("check_manufacturability", { file: await tempFile("a.step"), vendor: "cutter", sizeMm: [500, 10, 10] });
  expect(check.data).toMatchObject({ basis: "published-limits", verdict: "issues-found" });
});

test("reports a caller's mistake as a readable tool error", async () => {
  const { call } = await connect();
  const { result } = await call("get_capabilities", { vendor: "nope" });
  expect(result.isError).toBe(true);
  expect(result.content).toEqual([{ type: "text", text: 'No vendor "nope". Known vendors: cutter, by-hand, catalog.' }]);
  expect((await call("get_quote", { file: "/nonexistent.step", quantity: 0 })).result.isError).toBe(true);
});

const ordering = { CUTTER_KEY: "k", FABMCP_ENABLE_ORDERING: "1" };

test("with ordering on, places an order only after the person confirms it", async () => {
  const asked: string[] = [];
  const { client, call } = await connect({
    env: ordering,
    answer: (message) => {
      asked.push(message);
      return { action: "accept", content: { confirm: true } };
    },
  });
  expect((await client.listTools()).tools.map((t) => t.name)).toContain("place_order");

  await call("get_quote", { file: await tempFile("bracket.dxf"), quantity: 2, vendors: ["cutter"] });
  const { data } = await call("place_order", { vendor: "cutter", quoteId: "Q-1" });

  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain("Total: 25.00 USD");
  expect(data).toEqual({ kind: "ordered", vendor: "cutter", orderId: "O-1", status: "Received" });
  expect(placed).toEqual(["Q-1"]);
});

test.each([
  ["declines", () => ({ action: "decline" as const })],
  ["submits the form unticked", () => ({ action: "accept" as const, content: { confirm: false } })],
])("with ordering on, orders nothing when the person %s", async (_name, answer) => {
  const { call } = await connect({ env: ordering, answer });
  await call("get_quote", { file: await tempFile("bracket.dxf"), quantity: 2, vendors: ["cutter"] });
  expect((await call("place_order", { vendor: "cutter", quoteId: "Q-1" })).data).toMatchObject({ kind: "refused" });
  expect(placed).toEqual([]);
});

test("with ordering on, orders nothing when the client cannot ask the person", async () => {
  const { call } = await connect({ env: ordering });
  await call("get_quote", { file: await tempFile("bracket.dxf"), quantity: 2, vendors: ["cutter"] });
  const { data } = await call("place_order", { vendor: "cutter", quoteId: "Q-1" });
  expect(data).toMatchObject({ kind: "refused", message: expect.stringContaining("cannot ask the person") });
  expect(placed).toEqual([]);
});

test("tells the agent how browser prices and sign-in walls are reported", async () => {
  const { client } = await connect();
  const instructions = client.getInstructions() ?? "";
  expect(instructions).toContain('"browser"');
  expect(instructions).toContain("loginCommand");
  expect(instructions).toContain("Never ask for their password");
});
