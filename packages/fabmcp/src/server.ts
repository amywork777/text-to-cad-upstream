import { createRequire } from "node:module";
/** The MCP shell: tool schemas in, `core.ts` results out. No behaviour lives here. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { createFab, type ConfirmOrder, type FabOptions } from "./core.js";
import { InputError } from "./files.js";
import { PROCESSES, VENDOR_METHODS } from "./vendor.js";

// fabmcp carries the repository's one release version, stamped into its package.json.
export const VERSION: string = createRequire(import.meta.url)("../package.json").version;

const INSTRUCTIONS = [
  "fabmcp connects you to manufacturing vendors: what they can make, what a part costs, and where to buy catalog parts.",
  "Start with list_vendors. Each vendor says whether it has an API and whether its credentials are set.",
  "A price is real only when a result has kind \"quote\". Its source says how it was read: \"vendor-api\", or \"browser\" when fabmcp read it off the vendor's website. Say which. If a quote has \"provisional\", the vendor itself says the price is not final: quote its words alongside the price.",
  "A result with kind \"needs-login\" means the vendor's site wants the person signed in: give them the loginCommand to run. Never ask for their password.",
  "A result with kind \"handoff\" means the vendor has no quoting API: give the person the link. Never estimate or invent a price for it.",
  "fabmcp is quote-only. It cannot order or pay unless the person running the server switched ordering on, and even then the person confirms each order themselves.",
].join(" ");

function reply(value: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }], structuredContent: value };
}

/** Report a caller's mistake as a tool error the model can read and correct. */
async function answering(run: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
  try {
    return reply(await run());
  } catch (error) {
    if (error instanceof InputError) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    throw error;
  }
}

const processSchema = z.enum(PROCESSES);
const vendorId = z.string().describe("A vendor id from list_vendors, such as \"sendcutsend\".");
const filePath = z.string().describe("Absolute path to the part file on this machine (STEP, STL, DXF and others).");
const readOnly = { readOnlyHint: true, openWorldHint: true } as const;

export function createServer(options: FabOptions): McpServer {
  const fab = createFab(options);
  const server = new McpServer({ name: "fabmcp", version: VERSION }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "list_vendors",
    {
      title: "List vendors",
      description:
        "List manufacturing vendors and parts distributors, with how each can be reached (api, browser, restricted or manual), whether its credentials are set, and which tools work with it.",
      inputSchema: {
        process: processSchema.optional().describe("Only vendors that offer this process."),
        supports: z.enum(VENDOR_METHODS).optional().describe("Only vendors whose API supports this operation, such as \"quote\"."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ process, supports }) =>
      answering(async () => ({
        vendors: fab.listVendors({ ...(process && { process }), ...(supports && { supports }) }),
        orderingEnabled: fab.orderingEnabled,
      })),
  );

  server.registerTool(
    "get_capabilities",
    {
      title: "Get vendor capabilities",
      description:
        "Get one vendor's processes, materials, accepted file formats, tolerances and maximum part size, with the public page they were read from and the date. Set live to fetch the vendor's current catalog when its API offers one.",
      inputSchema: {
        vendor: vendorId,
        live: z.boolean().default(false).describe("Ask the vendor's API for current data instead of the recorded page."),
      },
      annotations: readOnly,
    },
    ({ vendor, live }) => answering(() => fab.getCapabilities(vendor, { live })),
  );

  server.registerTool(
    "get_quote",
    {
      title: "Get quotes for a part",
      description:
        "Ask vendors to price a part file. Returns one result per vendor: \"quote\" (a real price, read from the vendor's API or off its website in a browser; see source), \"handoff\" (a link for the person to quote by hand, with no price), \"not-configured\" (credentials or consent missing), \"needs-login\", \"skipped\" or \"error\". Browser vendors run one at a time and can take a minute each, so name the vendors you want. Creates quotes only. Never orders.",
      inputSchema: {
        file: filePath,
        quantity: z.number().int().positive().default(1),
        material: z.string().optional().describe("Material as the vendor names it. See get_capabilities."),
        process: processSchema.optional(),
        finish: z.string().optional(),
        vendors: z.array(vendorId).optional().describe("Vendors to ask. Defaults to every vendor that accepts this file type."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    ({ file, quantity, material, process, finish, vendors }) =>
      answering(() =>
        fab.getQuotes({
          file,
          quantity,
          ...(material !== undefined && { material }),
          ...(process !== undefined && { process }),
          ...(finish !== undefined && { finish }),
          ...(vendors !== undefined && { vendors }),
        }),
      ),
  );

  server.registerTool(
    "check_manufacturability",
    {
      title: "Check manufacturability",
      description:
        "Check a part against one vendor. Uses the vendor's own DFM API when it has one (basis \"vendor-api\"). Otherwise compares file type, process, material and size with the vendor's published limits (basis \"published-limits\"), which is not a geometry review.",
      inputSchema: {
        file: filePath,
        vendor: vendorId,
        material: z.string().optional(),
        process: processSchema.optional(),
        sizeMm: z
          .tuple([z.number().positive(), z.number().positive(), z.number().positive()])
          .optional()
          .describe("The part's bounding box in millimetres. Needed for STEP and DXF, which fabmcp does not measure."),
      },
      annotations: readOnly,
    },
    ({ file, vendor, material, process, sizeMm }) =>
      answering(async () => ({
        ...(await fab.checkManufacturability({
          file,
          vendor,
          ...(material !== undefined && { material }),
          ...(process !== undefined && { process }),
          ...(sizeMm !== undefined && { sizeMm }),
        })),
      })),
  );

  server.registerTool(
    "search_parts",
    {
      title: "Search catalog parts",
      description:
        "Search distributors' catalogs for off-the-shelf parts (fasteners, bearings, electronic components). Returns part numbers, descriptions, links and, where the API gives them, stock and price breaks.",
      inputSchema: {
        query: z.string().min(1).describe("Keywords or a part number."),
        limit: z.number().int().min(1).max(50).default(10),
        vendors: z.array(vendorId).optional().describe("Distributors to search. Defaults to every one with a search API."),
      },
      annotations: readOnly,
    },
    ({ query, limit, vendors }) =>
      answering(async () => ({
        results: await fab.searchParts({ query, limit, ...(vendors !== undefined && { vendors }) }),
      })),
  );

  server.registerTool(
    "get_order_status",
    {
      title: "Get order status",
      description: "Look up the status and tracking of an order the person already placed with a vendor.",
      inputSchema: { vendor: vendorId, orderId: z.string().min(1) },
      annotations: readOnly,
    },
    ({ vendor, orderId }) => answering(async () => ({ ...(await fab.getOrderStatus({ vendor, orderId })) })),
  );

  if (fab.orderingEnabled) {
    const confirm: ConfirmOrder = async (summary) => {
      if (!server.server.getClientCapabilities()?.elicitation) return "cannot-ask";
      const answer = await server.server.elicitInput({
        message: summary,
        requestedSchema: {
          type: "object",
          properties: {
            confirm: { type: "boolean", title: "Place this order", description: "Tick to place the order and be charged." },
          },
          required: ["confirm"],
        },
      });
      return answer.action === "accept" && answer.content?.["confirm"] === true ? "confirmed" : "declined";
    };

    server.registerTool(
      "place_order",
      {
        title: "Place an order",
        description:
          "Order a quote that get_quote returned in this session. Spends real money. The server asks the person directly to confirm the vendor, part, quantity and total; the order is placed only if they say yes. If the client cannot ask the person, nothing is ordered.",
        inputSchema: { vendor: vendorId, quoteId: z.string().min(1).describe("The quoteId from a get_quote result.") },
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
      },
      ({ vendor, quoteId }) => answering(async () => ({ ...(await fab.placeOrder({ vendor, quoteId }, confirm)) })),
    );
  }

  return server;
}
