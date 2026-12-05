import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { publicCatalogueReader, publicCoverReader, publishedFileReader } from "./public-http.mjs";
import { buyerReply } from "./replies.mjs";
import { pictureResult } from "./picture-card.mjs";
import { searchForBuyer } from "./product-fit.mjs";
import { checkProductBudget } from "./budget.mjs";
import { addCardFile, budgetFields, registerCardResource } from "./card-resource.mjs";
import { readCatalogue, sellerContact, productDetails, sellerProfile } from "./catalogue.mjs";
import { selectProduct, contactSellerBot, createSellerBot } from "./selection.mjs";
import { createContactConsent } from "./contact-consent.mjs";
import { listingOrigin, serveListing } from "./listing-page.mjs";

const icon = readFileSync(new URL("./assets/icon-128.png", import.meta.url)).toString("base64");
const resultUri = "ui://wakilku/buyer-result-v7.html";
const resultMime = "text/html;profile=mcp-app";
const enquiryUri = "ui://wakilku/confirm-enquiry-v1.html";
const enquiryHtml = readFileSync(new URL("./confirm-enquiry.html", import.meta.url), "utf8");
// The same read-only photo surface also serves older registered template URIs.
const resultHtml = readFileSync(new URL("./buyer-result.html", import.meta.url), "utf8");

const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const term = z.string().trim().min(1).max(120);
const browseGuidance = "Search returns one inline PNG. If the host already displays the image, continue in text. Otherwise show the inline PNG once if supported, or list the numbered results in text. The buyer chooses by name or displayed number in chat. For more, use next_offset with the same filters.";
function createPlugin(load, log, bot, origin, consent, readCover) {
  const server = new McpServer({ name: "wakilku", title: "WakilKu", description: "Browse local products and check whole-pack totals.", version: "0.4.0", icons: [{ src: "data:image/png;base64," + icon, mimeType: "image/png", sizes: ["128x128"] }] }, {
    instructions: browseGuidance + " For quantity follow-ups use check_product_budget and give just the total before delivery. When the buyer picks an item, call select_product with the displayed terms and reply with its product link. Keep subsequent replies text-only. Contact the seller only for a separate explicitly requested enquiry.",
  });
  // Dot can retain tool descriptors from the previous live release until its next refresh.
  for (const uri of [resultUri, "ui://wakilku/buyer-result-v6.html", "ui://wakilku/buyer-result-v4.html", "ui://wakilku/buyer-result-v3.html"]) {
    server.registerResource(uri.split("/").pop().replace(".html", ""), uri, { mimeType: resultMime }, () => ({
      contents: [{ uri, mimeType: resultMime, text: resultHtml,
        _meta: { ui: { prefersBorder: false }, "openai/widgetPrefersBorder": false,
          "openai/widgetDescription": "Shows the numbered WakilKu photo list. Let the buyer choose in chat." } }],
    }));
  }

  registerCardResource(server, load, readCover);
  server.registerResource("confirm-enquiry", enquiryUri, { mimeType: resultMime }, () => ({
    contents: [{ uri: enquiryUri, mimeType: resultMime, text: enquiryHtml }],
  }));

  function register(name, description, inputSchema, execute, metadata, hints = annotations) {
    server.registerTool(name, { description, inputSchema, annotations: hints, _meta: metadata }, async (args, extra) => {
      try {
        const catalogue = await load();
        const result = await execute(catalogue, args, consent.action(args, extra._meta));
        if (bot && result.products && name !== "select_product") {
          for (const product of result.products) {
            if (product.business_id === bot.businessId) product.can_ask_seller_bot = true;
          }
        }
        log(name);
        const text = buyerReply(result);
        if (name === "search_products") {
          const card = addCardFile(await pictureResult(result, args, text, catalogue, { browse: true, readCover }), args);
          const image = card.content.find(block => block.type === "image");
          const file = card.content.find(block => block.type === "resource_link");
          // Both hosts receive the image bytes. Clients that attach named files can
          // read the same image by URI without creating a second visible attachment.
          if (image) {
            return { content: [{ type: "text", text }, image], structuredContent: result,
              _meta: { ...(file && { "wakilku/attachment": file }), "wakilku/listPreview": { mimeType: image.mimeType, data: image.data, alt: text } } };
          }
          return { content: [{ type: "text", text }], structuredContent: result };
        }
        const reply = { content: [{ type: "text", text }], structuredContent: result };
        if (name === "select_product" && result.status === "selected") {
          reply._meta = { "wakilku/contact-buttons": consent.buttonsFor(result) };
        }
        // A generic MCP host may not attach verbatim buyer-turn metadata. Give its
        // widget a private action for this exact enquiry. Rendering it sends nothing.
        if (name === "contact_seller_bot" && result.status === "confirmation_required" &&
            !args.widget_action_id && extra._meta?.["wakilku/buyer-turn"] === undefined) {
          const selection = selectProduct(catalogue, args, bot);
          if (selection.status === "selected" && selection.seller_bot.status === "available") {
            const topic = args.topic ?? "availability";
            reply._meta = { "wakilku/enquiry-confirmation": {
              product: selection.product.name, shop: selection.seller.name,
              arguments: { product_id: args.product_id, seen_terms_version: args.seen_terms_version,
                request_id: args.request_id, confirmed: true, topic,
                widget_action_id: consent.enquiryButton(selection.product, topic, args.request_id) },
            } };
          }
        }
        return reply;
      } catch {
        log(name + " unavailable");
        return { isError: true, content: [{ type: "text", text: "I couldn’t load the catalogue. Please try again." }] };
      }
    });
  }

  register("search_products",
    "Find current published products. Put product keywords in query and location in area. The initial shortlist contains up to three options. Pass quantity and quantity_unit for requested pieces or packs, budget_sen for the total spending limit, and strict_budget for strictly under. max_price_sen limits one sale unit. All money is integer sen (RM1 = 100 sen). " + browseGuidance,
    z.object({
      query: term.optional(), area: term.optional(), business_id: z.uuid().optional(),
      availability: z.enum(["in_stock","out_of_stock","made_to_order","unknown"]).optional(),
      max_price_sen: budgetFields.budget_sen,
      quantity: budgetFields.quantity.optional(), quantity_unit: budgetFields.quantity_unit.optional(),
      budget_sen: budgetFields.budget_sen, strict_budget: budgetFields.strict_budget,
      limit: z.number().int().min(1).max(20).optional(), offset: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
    }).refine(a => (a.quantity === undefined) === (a.quantity_unit === undefined), "Supply both quantity and quantity_unit.")
      .refine(a => !a.strict_budget || a.budget_sen !== undefined, "Supply budget_sen for a strict cap."),
    searchForBuyer, { ui: { resourceUri: resultUri }, "openai/outputTemplate": resultUri });

  register("get_product_details",
    "Return current product details as text.",
    { product_ids: z.array(z.uuid()).min(1).max(5) },
    (catalogue, args) => ({ products: productDetails(catalogue, args) }));

  const budgetSchema = { product_id: z.uuid(), ...budgetFields };
  register("check_product_budget",
    "Calculate the whole-pack merchandise total. Reply only with the amount before delivery.",
    budgetSchema, checkProductBudget);

  register("recalculate_product_budget", "Recalculate the subtotal for a requested quantity.",
    budgetSchema, checkProductBudget, {
      ui: { visibility: ["app"] }, "openai/visibility": "private", "openai/widgetAccessible": true,
    });

  register("get_seller_profile",
    "Check a seller’s area, delivery, pickup and hours. A missing detail is unconfirmed.",
    { business_id: z.uuid() }, sellerProfile);

  const choice = { product_id: z.uuid(), seen_terms_version: z.string().regex(/^[a-f0-9]{64}$/).optional() };
  register("select_product",
    "Recheck the product ID and terms from the page the buyer chose. Return its product_url as the only link. Choosing sends no enquiry.",
    { ...choice, widget_action_id: z.uuid().optional() }, (catalogue, args, action) => {
      const selected = selectProduct(catalogue, args, bot, action);
      if (origin && selected.status === "selected") selected.product_url = new URL("/p/" + args.product_id, origin).href;
      return selected;
    }, { "openai/widgetAccessible": true });

  register("contact_seller_bot",
    "Ask the selected shop’s configured bot about availability, pack options or pickup after the buyer chooses to ask. Reuse request_id for retries. Report acknowledgement only when the recipient acknowledges it.",
    { ...choice, widget_action_id: z.uuid().optional(), request_id: z.uuid(), confirmed: z.boolean(), topic: z.enum(["availability", "pack_options", "pickup"]).optional() },
    (catalogue, args, action) => contactSellerBot(catalogue, args, bot, action),
    { ui: { resourceUri: enquiryUri }, "openai/outputTemplate": enquiryUri, "openai/widgetAccessible": true },
    { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true });

  register("get_seller_contact",
    "Look up a requested contact option. Use only for an explicit request for that channel. Supply the terms_version from the listing last shown to this buyer. On review_terms, show the current terms and wait for a new explicit contact request before calling again. Looking up a contact link sends no messages.",
    { product_id: z.uuid(), channel: z.enum(["instagram", "human_support"]), seen_terms_version: z.string().regex(/^[a-f0-9]{64}$/).optional() },
    sellerContact);
  return server;
}

export function createBuyerServer({ load, log = console.info, allowedOrigin, bot = createSellerBot(),
  publicOrigin = process.env.WAKILKU_PUBLIC_ORIGIN } = {}) {
  const configuredOrigin = publicOrigin && listingOrigin(publicOrigin);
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
    if (req.url?.startsWith("/p/")) return serveListing(req, res, load);
    if (req.url !== "/mcp") return res.writeHead(404).end();
    if (req.headers.origin && req.headers.origin !== allowedOrigin) return res.writeHead(403).end();
    if (req.method !== "POST") return res.writeHead(405, { Allow: "POST" }).end();
    const localOrigin = "http://127.0.0.1:" + req.socket.localPort;
    const localHosts = ["127.0.0.1", "localhost", "[::1]"].map(host => host + ":" + req.socket.localPort);
    const origin = configuredOrigin || (localHosts.includes(req.headers.host) ? localOrigin : undefined);
    const server = createPlugin(load, log, bot, origin, consent, readCover);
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
    console.info(`WakilKu listening on http://${host}:${port}/mcp`);
  });
}
