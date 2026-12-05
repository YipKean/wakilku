import { createHash } from "node:crypto";
import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { checkProductBudget, maxBudgetQuantity } from "./budget.mjs";
import { productDetails } from "./catalogue.mjs";
import { pictureResult } from "./picture-card.mjs";

const base = "wakilku://cards/";
const filename = "product-card.jpg";
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const hash = z.string().regex(/^[0-9a-f]{64}$/);
export const budgetFields = {
  quantity: z.number().int().min(1).max(maxBudgetQuantity),
  quantity_unit: z.enum(["pieces", "packs"]),
  budget_sen: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  strict_budget: z.boolean().optional(),
};
const selection = z.strictObject({
  product_id: z.uuid(), terms_version: hash, jpeg_sha256: hash, budget: z.strictObject(budgetFields).optional(),
});

export function addCardFile(reply, args) {
  const image = reply.content.find(block => block.type === "image");
  const chosen = reply._meta?.["wakilku/display"]?.items[0];
  if (!image || !chosen) return reply;
  const product = reply.structuredContent.products.find(p => p.product_id === chosen.product_id && p.status !== "unavailable");
  const bytes = Buffer.from(image.data, "base64");
  const requested = { product_id: product.product_id, terms_version: product.terms_version, jpeg_sha256: digest(bytes) };
  if (reply.structuredContent.subtotal_sen !== undefined) {
    const { quantity, quantity_unit, budget_sen, strict_budget } = args;
    requested.budget = { quantity, quantity_unit, budget_sen, strict_budget };
  }
  const key = Buffer.from(JSON.stringify(requested)).toString("base64url");
  reply.content.push({
    type: "resource_link", uri: base + key + "/" + filename, name: filename,
    mimeType: "image/jpeg", size: bytes.length, description: "Original WakilKu product picture for this reply.",
  });
  return reply;
}

export function registerCardResource(server, load) {
  const template = new ResourceTemplate(base + "{key}/" + filename, { list: undefined });
  server.registerResource("product-card-jpeg", template, { mimeType: "image/jpeg" }, async (uri, { key }) => {
    // The opaque reference carries public render inputs. Read through the same
    // configured catalogue and compare both listing terms and picture bytes.
    const missing = () => new McpError(-32002, "This product picture is unavailable. Run a fresh lookup.");
    try {
      if (typeof key !== "string" || !/^[A-Za-z0-9_-]{1,800}$/.test(key)) throw missing();
      const reference = selection.parse(JSON.parse(Buffer.from(key, "base64url").toString("utf8")));
      const catalogue = await load();
      const products = productDetails(catalogue, { product_ids: [reference.product_id] });
      if (products[0].status !== "published" || products[0].terms_version !== reference.terms_version) throw missing();
      const args = { product_id: reference.product_id, ...reference.budget };
      const result = reference.budget ? { ...checkProductBudget(catalogue, args), products } : { products };
      const card = await pictureResult(result, args, "", catalogue);
      const image = card.content.find(block => block.type === "image");
      if (!image || digest(Buffer.from(image.data, "base64")) !== reference.jpeg_sha256) throw missing();
      return { contents: [{ uri: uri.href, mimeType: "image/jpeg", blob: image.data }] };
    } catch {
      throw missing();
    }
  });
}
