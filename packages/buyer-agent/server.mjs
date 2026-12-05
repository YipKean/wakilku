import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { publicCatalogueReader, publicCoverReader, publishedFileReader } from "./public-http.mjs";
import { buyerReply } from "./replies.mjs";
import { illustrationDataUri, pictureResult } from "./picture-card.mjs";
import { checkProductBudget } from "./budget.mjs";
import { addCardFile, budgetFields, registerCardResource } from "./card-resource.mjs";
import { readCatalogue, search, sellerContact, productDetails, sellerProfile } from "./catalogue.mjs";
import { selectProduct, contactSellerBot, createSellerBot } from "./selection.mjs";
import { createContactConsent } from "./contact-consent.mjs";

const icon = readFileSync(new URL("./assets/icon-128.png", import.meta.url)).toString("base64");
const resultUri = "ui://wakilku/buyer-result-v4.html";
const resultMime = "text/html;profile=mcp-app";
const resultHtml = readFileSync(new URL("./buyer-result.html", import.meta.url), "utf8")
  .replace("__BRAND_ICON__", "data:image/png;base64," + icon)
  .replace("__MATCHA_ART__", illustrationDataUri);
const resultMeta = { ui: { resourceUri: resultUri }, "openai/outputTemplate": resultUri };

const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const term = z.string().trim().min(1).max(120);
const pictureDelivery = "Include the returned product-card image in the first buyer reply. In dot, attach the original JPEG directly to the conversation with the answer. The named product-card.jpg MCP resource contains the same image bytes and can be read as a file.";
const browseChoices = "On an ordinary browse, present the search result’s next_action.choices as native host choices with the picture in the same reply. Use equivalent widget controls once when already visible. On a text-only host accept the product number or name. Wait for a choice before invoking its tool, and collect any missing budget inputs from the buyer.";

function browseNextAction(items, products) {
  const single = items.length === 1;
  const choices = items.map(({ product_id, name }, index) => ({
    label: single ? "Choose this product" : `${index + 1}. ${name}`,
    tool: "select_product",
    arguments: { product_id, seen_terms_version: products.find(p => p.product_id === product_id).terms_version },
  }));
  if (single) choices.push({
    label: "Check my budget", tool: "check_product_budget", arguments: { product_id: items[0].product_id },
    collect_if_missing: ["quantity", "quantity_unit", "budget_sen"],
  });
  return { type: "single_select", prompt: single ? "What would you like to do?" : "Which product would you like?", choices };
}

function createPlugin(load, log, bot, consent, readCover) {
  const server = new McpServer({ name: "wakilku", title: "WakilKu", description: "Find local products and check how many packs fit your budget.", version: "0.3.0", icons: [{ src: "data:image/png;base64," + icon, mimeType: "image/png", sizes: ["128x128"] }] }, {
    instructions: "Show up to three current published options in the buyer’s language. For one match, say so. Number multiple choices and give a concrete difference such as pack size or availability. " + pictureDelivery + " " + browseChoices + " For budget questions, check whole packs. If an old product ID is unavailable, search again before answering. When the buyer picks an option, call select_product with the ID and terms_version from the shown row. Show shop links only when requested. Only contact a configured seller bot for a buyer-directed enquiry about the chosen product. Keep IDs internal. Only quote listed prices.",
  });
  server.registerResource("buyer-result", resultUri, { mimeType: resultMime }, () => ({
    contents: [{ uri: resultUri, mimeType: resultMime, text: resultHtml }],
  }));

  registerCardResource(server, load, readCover);

  function register(name, description, inputSchema, execute, metadata, hints = annotations) {
    server.registerTool(name, { description, inputSchema, annotations: hints, _meta: metadata }, async (args, extra) => {
      try {
        const catalogue = await load();
        const result = { demo: true, ...await execute(catalogue, args, consent.action(args, extra._meta)) };
        if (metadata === resultMeta && bot && result.products) {
          for (const product of result.products) {
            if (product.business_id === bot.businessId) product.can_ask_seller_bot = true;
          }
        }
        log(name);
        const text = buyerReply(result);
        if (metadata === resultMeta) {
          const card = await pictureResult(result, args, text, catalogue, readCover);
          const items = card._meta["wakilku/display"].items;
          if (name === "search_products" && items.length) {
            card.structuredContent.next_action = browseNextAction(items, result.products);
          }
          return addCardFile(card, args);
        }
        const reply = { content: [{ type: "text", text }], structuredContent: result };
        if (name === "select_product" && result.status === "selected") {
          reply._meta = { "wakilku/contact-buttons": consent.buttonsFor(result) };
        }
        return reply;
      } catch {
        log(name + " unavailable");
        return { isError: true, content: [{ type: "text", text: "I couldn’t load the catalogue. Please try again." }] };
      }
    });
  }

  register("search_products",
    "Find current published products. Put product keywords in query and location in area. The initial shortlist contains up to three options. Use next_offset for more. Prices are per pack in sen (RM1 = 100 sen). " + pictureDelivery + " " + browseChoices,
    { query: term.optional(), business_id: z.uuid().optional(), availability: z.enum(["in_stock","out_of_stock","made_to_order","unknown"]).optional(), limit: z.number().int().min(1).max(20).optional(), offset: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(), area: term.optional(), max_price_sen: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional() },
    (catalogue, args) => {
      const limit = args.limit ?? 3;
      const rows = search(catalogue, { ...args, limit: limit + 1 });
      return { products: rows.slice(0, limit), next_offset: rows.length > limit ? (args.offset ?? 0) + limit : null };
    }, resultMeta);

  register("get_product_details",
    "Check up to five products from search. Use current prices and pack sizes to compare value. " + pictureDelivery,
    { product_ids: z.array(z.uuid()).min(1).max(5) },
    (catalogue, args) => ({ products: productDetails(catalogue, args) }), resultMeta);

  const budgetSchema = { product_id: z.uuid(), ...budgetFields };
  register("check_product_budget",
    "Check whole packs and the subtotal before delivery. Use strict_budget for a price below a limit. " + pictureDelivery,
    budgetSchema, (catalogue, args) => {
      const result = checkProductBudget(catalogue, args);
      if (result.status === "published") {
        result.products = productDetails(catalogue, { product_ids: [args.product_id] });
      }
      return result;
    }, resultMeta);

  register("recalculate_product_budget", "Refresh the quantity and subtotal on the open product card.",
    budgetSchema, checkProductBudget, {
      ui: { visibility: ["app"] }, "openai/visibility": "private", "openai/widgetAccessible": true,
    });

  register("get_seller_profile",
    "Check a seller’s area, delivery, pickup and hours. A missing detail is unconfirmed.",
    { business_id: z.uuid() }, sellerProfile);

  const choice = { product_id: z.uuid(), seen_terms_version: z.string().regex(/^[a-f0-9]{64}$/).optional() };
  register("select_product",
    "Open a product the buyer explicitly chose by button, number or name. Use the ID and terms_version from the displayed choice. Show its current price. The host can request the published shop links separately for the chosen listing. Label simulated contacts and third-party references accurately. Selecting a product sends no seller message.",
    { ...choice, widget_action_id: z.uuid().optional() }, (catalogue, args, action) => selectProduct(catalogue, args, bot, action),
    { ...resultMeta, "openai/widgetAccessible": true });

  register("contact_seller_bot",
    "Ask the selected shop’s configured bot about availability, pack options or pickup after the buyer chooses to ask. Reuse request_id for retries. Report acknowledgement only when the recipient acknowledges it.",
    { ...choice, widget_action_id: z.uuid().optional(), request_id: z.uuid(), confirmed: z.boolean(), topic: z.enum(["availability", "pack_options", "pickup"]).optional() },
    (catalogue, args, action) => contactSellerBot(catalogue, args, bot, action), { "openai/widgetAccessible": true },
    { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true });

  register("get_seller_contact",
    "Look up a requested contact option. Use only for an explicit request for that channel. Supply the terms_version from the listing last shown to this buyer. On review_terms, show the current terms and wait for a new explicit contact request before calling again. Demo links send no messages.",
    { product_id: z.uuid(), channel: z.enum(["instagram", "human_support"]), seen_terms_version: z.string().regex(/^[a-f0-9]{64}$/).optional() },
    sellerContact);
  return server;
}

export function createBuyerServer({ load, log = console.info, allowedOrigin, bot = createSellerBot() } = {}) {
  let postgres, readCover;
  if (!load) {
    const mode = process.env.WAKILKU_CATALOGUE_MODE ?? "demo";
    if (mode === "demo") load = readCatalogue;
    else if (mode === "http") {
      load = publicCatalogueReader(process.env.WAKILKU_CATALOGUE_URL, process.env.WAKILKU_BUSINESS_ID);
      readCover = publicCoverReader(process.env.WAKILKU_CATALOGUE_URL, process.env.WAKILKU_BUSINESS_ID);
    }
    else if (mode === "export") load = publishedFileReader(process.env.WAKILKU_CATALOGUE_FILE, process.env.WAKILKU_BUSINESS_ID);
    else if (mode === "postgres") {
      const businessId = process.env.WAKILKU_BUSINESS_ID;
      if (!z.uuid().safeParse(businessId).success || process.env.WAKILKU_CATALOGUE_FILE) {
        throw new Error("PostgreSQL mode requires WAKILKU_BUSINESS_ID and no catalogue file.");
      }
      if (process.env.WAKILKU_PUBLIC_PHOTO_ORIGIN) {
        readCover = publicCoverReader(process.env.WAKILKU_PUBLIC_PHOTO_ORIGIN, businessId);
      }
      load = async () => {
        const { postgresReader } = await import("./postgres.mjs");
        postgres ??= postgresReader(businessId);
        return postgres.load();
      };
    } else throw new Error("Unknown WAKILKU_CATALOGUE_MODE");
  }
  const consent = createContactConsent();
  const httpServer = createServer(async (req, res) => {
    if (req.url !== "/mcp") return res.writeHead(404).end();
    if (req.headers.origin && req.headers.origin !== allowedOrigin) return res.writeHead(403).end();
    if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
    const server = createPlugin(load, log, bot, consent, readCover);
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
