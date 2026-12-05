import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { serveDemo } from "./demo-preview.mjs";
import { buyerReply } from "./replies.mjs";
import { checkProductBudget, maxBudgetQuantity } from "./budget.mjs";
import { readCatalogue, search, sellerContact, productDetails, sellerProfile } from "./catalogue.mjs";

const icon = readFileSync(new URL("./assets/icon-128.png", import.meta.url)).toString("base64");
const cardUri = "ui://wakilku/product-cards-v2.html";
const cardMime = "text/html;profile=mcp-app";
const demoArt = process.env.WAKILKU_CATALOGUE_DB || process.env.WAKILKU_CATALOGUE_FILE || process.env.WAKILKU_CATALOGUE_MODE === "postgres" ? "" : "data:image/webp;base64," +
  readFileSync(new URL("./assets/matcha-demo.webp", import.meta.url)).toString("base64");
const cardTemplate = readFileSync(new URL("./product-cards.html", import.meta.url), "utf8")
  .replaceAll("__WAKILKU_ICON__", "data:image/png;base64," + icon)
  .replace("__MATCHA_DEMO_ART__", demoArt);
const cardToolMeta = { ui: { resourceUri: cardUri }, "openai/outputTemplate": cardUri };

const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const term = z.string().trim().min(1).max(120);

function createPlugin(load, log) {
  const server = new McpServer({ name: "wakilku", title: "WakilKu", description: "Find local products and check how many packs fit your budget.", version: "0.2.0", icons: [{ src: "data:image/png;base64," + icon, mimeType: "image/png", sizes: ["128x128"] }] }, {
    instructions: "Help shoppers choose from published listings. Reply in the buyer’s language. Lead with the answer and one reason it fits. When cards are visible, skip repeating their details. Use IDs internally unless asked. Use check_product_budget for quantity totals and price requests. Only quote current listed prices. No tool can approve a discount.",
  });
  server.registerResource("product-cards", cardUri, { mimeType: cardMime }, () => ({
    contents: [{ uri: cardUri, mimeType: cardMime, text: cardTemplate }],
  }));

  function register(name, description, inputSchema, execute, metadata) {
    server.registerTool(name, { description, inputSchema, annotations, _meta: metadata }, async args => {
      try {
        const result = { demo: true, ...execute(await load(), args) };
        log(name);
        return { content: [{ type: "text", text: buyerReply(result) }], structuredContent: result };
      } catch {
        log(name + " unavailable");
        return { isError: true, content: [{ type: "text", text: "I couldn’t load the catalogue. Please try again." }] };
      }
    });
  }

  register("search_products",
    "Find published products by keyword, area, availability or budget. Prices are per pack in sen (RM1 = 100 sen). Use offset + 20 for the next full page.",
    { query: term.optional(), business_id: z.uuid().optional(), availability: z.enum(["in_stock","out_of_stock","made_to_order","unknown"]).optional(), offset: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(), area: term.optional(), max_price_sen: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional() },
    (catalogue, args) => ({ products: search(catalogue, args) }), cardToolMeta);

  register("get_product_details",
    "Check up to five products from search. Use current prices and pack sizes to compare value.",
    { product_ids: z.array(z.uuid()).min(1).max(5) },
    (catalogue, args) => ({ products: productDetails(catalogue, args) }), cardToolMeta);

  register("check_product_budget",
    "Check how many whole packs a buyer needs and their subtotal before delivery. A strict budget means the subtotal must be below the limit. This uses the listed price.",
    {
      product_id: z.uuid(), quantity: z.number().int().min(1).max(maxBudgetQuantity),
      quantity_unit: z.enum(["pieces", "packs"]),
      budget_sen: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
      strict_budget: z.boolean().optional(),
    }, checkProductBudget, { ui: { visibility: ["app", "model"] }, "openai/widgetAccessible": true });

  register("get_seller_profile",
    "Check a seller’s area, delivery, pickup and hours. A missing detail is unconfirmed.",
    { business_id: z.uuid() }, sellerProfile);

  register("get_seller_contact",
    "Look up a requested contact option. Pass the buyer’s own complete message verbatim. Use only for an explicit request for that channel. Demo links send no messages.",
    { product_id: z.uuid(), channel: z.enum(["instagram", "human_support"]), buyer_request: term },
    sellerContact);
  return server;
}

export function createBuyerServer({ load, log = console.info, allowedOrigin } = {}) {
  let postgres;
  if (!load) {
    const mode = process.env.WAKILKU_CATALOGUE_MODE ?? "demo";
    if (mode === "demo") load = readCatalogue;
    else if (mode === "postgres") {
      const businessId = process.env.WAKILKU_BUSINESS_ID;
      if (!z.uuid().safeParse(businessId).success || process.env.WAKILKU_CATALOGUE_FILE) {
        throw new Error("PostgreSQL mode requires WAKILKU_BUSINESS_ID and no catalogue file.");
      }
      load = async () => {
        const { postgresReader } = await import("./postgres.mjs");
        postgres ??= postgresReader(businessId);
        return postgres.load();
      };
    } else throw new Error("Unknown WAKILKU_CATALOGUE_MODE");
  }
  const httpServer = createServer(async (req, res) => {
    if (req.url === "/demo" || req.url?.startsWith("/demo/")) {
      return serveDemo(req, res, () => createPlugin(load, log), cardTemplate);
    }
    if (req.url !== "/mcp") return res.writeHead(404).end();
    if (req.headers.origin && req.headers.origin !== allowedOrigin) return res.writeHead(403).end();
    if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
    const server = createPlugin(load, log);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.once("close", () => { void server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  httpServer.once("close", () => { void postgres?.close(); });
  return httpServer;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.HOST ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? 8787);
  createBuyerServer({ allowedOrigin: process.env.MCP_ALLOWED_ORIGIN }).listen(port, host, () => {
    console.info(`WakilKu demo listening on http://${host}:${port}/mcp`);
  });
}
