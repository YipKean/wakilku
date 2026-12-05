import { createHash } from "node:crypto";
import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { checkProductBudget, maxBudgetQuantity } from "./budget.mjs";
import { productDetails } from "./catalogue.mjs";
import { maxShortlist, pictureResult } from "./picture-card.mjs";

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
const listing = z.strictObject({ product_id: z.uuid(), terms_version: hash });
const selection = listing.extend({
  jpeg_sha256: hash, budget: z.strictObject(budgetFields).optional(),
  additional: z.array(listing).min(1).max(maxShortlist - 1).optional(),
});

export function addCardFile(reply, args) {
  const image = reply.content.find(block => block.type === "image");
  const items = reply._meta?.["wakilku/display"]?.items;
  if (!image || !items?.length) return reply;
  const displayed = items.map(item => {
    const product = reply.structuredContent.products.find(p => p.product_id === item.product_id && p.status !== "unavailable");
    return { product_id: product.product_id, terms_version: product.terms_version };
  });
  const bytes = Buffer.from(image.data, "base64");
  const requested = { ...displayed[0], jpeg_sha256: digest(bytes) };
  if (displayed.length > 1) requested.additional = displayed.slice(1);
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

export function registerCardResource(server, load, readCover) {
  const template = new ResourceTemplate(base + "{key}/" + filename, { list: undefined });
  server.registerResource("product-card-jpeg", template, { mimeType: "image/jpeg" }, async (uri, { key }) => {
    // The opaque reference carries public render inputs. Read through the same
    // configured catalogue and compare both listing terms and picture bytes.
    const missing = () => new McpError(-32002, "This product picture is unavailable. Run a fresh lookup.");
    try {
      if (typeof key !== "string" || !/^[A-Za-z0-9_-]{1,1200}$/.test(key)) throw missing();
      const reference = selection.parse(JSON.parse(Buffer.from(key, "base64url").toString("utf8")));
      if (reference.additional && reference.budget) throw missing();
      const displayed = [reference, ...(reference.additional ?? [])];
      const ids = displayed.map(entry => entry.product_id);
      if (new Set(ids).size !== ids.length) throw missing();
      const catalogue = await load();
      const products = productDetails(catalogue, { product_ids: ids });
      if (products.length !== ids.length || products.some((p, i) => p.product_id !== ids[i] ||
          p.status !== "published" || p.terms_version !== displayed[i].terms_version)) throw missing();
      const args = { product_id: reference.product_id, ...reference.budget };
      const result = reference.budget ? { ...checkProductBudget(catalogue, args), products } : { products };
      const card = await pictureResult(result, args, "", catalogue, readCover);
      const image = card.content.find(block => block.type === "image");
      if (!image || digest(Buffer.from(image.data, "base64")) !== reference.jpeg_sha256) throw missing();
      return { contents: [{ uri: uri.href, mimeType: "image/jpeg", blob: image.data }] };
    } catch {
      throw missing();
    }
  });
}
