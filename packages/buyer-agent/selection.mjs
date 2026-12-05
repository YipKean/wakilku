import { createRequire } from "node:module";
import { productDetails, sellerProfile } from "./catalogue.mjs";
import { z } from "zod";

export { createSellerBot } from "./seller-bot.mjs";
const require = createRequire(import.meta.url);

export function publishedSellerLinks(catalogue, businessId) {
  const shop = catalogue.businesses.find(item => item.id === businessId && item.status === "published");
  const links = shop?.links;
  if (!Array.isArray(links) || !links.length) return [];
  const { parseLinks } = require("../business/profile-links.mjs");
  const result = [];
  const seen = new Set();
  for (const link of links.slice(0, 50)) {
    try { parseLinks([link]); } catch { continue; }
    const url = new URL(link.url);
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    const host = url.hostname.replace(/\.$/, "");
    const simulated = /(^|\.)example\.(com|org|net)$|\.(example|invalid|test)$/.test(host);
    result.push({ ...link, simulated });
  }
  return result;
}

export function selectProduct(catalogue, { product_id, seen_terms_version }, bot, action) {
  const [product] = productDetails(catalogue, { product_ids: [product_id] });
  if (product.status !== "published") return { status: "unavailable", product_id };
  if (seen_terms_version !== product.terms_version) return { status: "review_terms", products: [product] };
  const seller = sellerProfile(catalogue, { business_id: product.business_id });
  return {
    status: "selected", product, products: [product], seller,
    ...(action === "shop_links" && { links: publishedSellerLinks(catalogue, product.business_id) }),
    seller_bot: { status: bot?.businessId === seller.business_id ? "available" : "unconfigured" },
  };
}

export async function contactSellerBot(catalogue, args, bot, action) {
  const { product_id, request_id, topic = "availability" } = args;
  if (args.confirmed !== true || action !== topic) return { status: "confirmation_required", product_id };
  const selection = selectProduct(catalogue, args, bot);
  if (selection.status !== "selected") return selection;
  if (selection.seller_bot.status !== "available") return { status: "unconfigured", product_id };
  if (!z.uuid().safeParse(request_id).success || !["availability", "pack_options", "pickup"].includes(topic)) {
    throw new TypeError("Invalid product enquiry");
  }
  return bot.send({
    type: "product_enquiry", request_id, business_id: selection.seller.business_id,
    product_id, terms_version: selection.product.terms_version, topic,
  });
}
