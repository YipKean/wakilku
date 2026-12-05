import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { demoCookies } from "./demo-cookies.mjs";
import { readPublishedCatalogue } from "./sqlite-catalogue.mjs";

export const maxShortlist = 3;
export const rehearsalFile = new URL(".demo/catalogue.json", import.meta.url);
const seed = new URL("../../agamennon-codex/contracts/fixtures/", import.meta.url);
const demoChannels = {
  instagram: { kind: "social", url: "https://example.com/ah-bakes/instagram" },
  human_support: { kind: "contact", url: "https://example.com/contact" },
};

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

export async function seedCatalogue({ cookieVariants = false } = {}) {
  const [business, product] = await Promise.all([
    readJson(new URL("business.json", seed)),
    readJson(new URL("product.json", seed)),
  ]);
  business.name = "Ah Bakes";
  business.description = "Home bakery";
  business.links = business.links.map(link => link.label === "Contact demo seller" ? { ...link, label: "Contact seller" } : link);
  business.links.push({ label: "Instagram", ...demoChannels.instagram });
  // Extra fictional listings make comparisons possible before T1 publishes a seller.
  const samples = [
    ["Dark Chocolate Brownies", "brownies", 2400, 6, "in_stock"],
    ["Butter Croissants", "croissants", 1800, 3, "made_to_order"],
    ["Banana Loaf", "cake", 3200, 1, "in_stock"],
    ["Pandan Cupcakes", "cupcakes", 3000, 6, "out_of_stock"],
    ["Almond Biscotti", "biscotti", 2600, 12, "made_to_order"],
    ["Cinnamon Rolls", "rolls", 2200, 4, "in_stock"],
  ];
  const products = samples.map(([name, category, price_minor, quantity_per_unit, availability], i) => ({
    ...product, id: `00000000-0000-4000-8000-00000000001${i}`, name, category: "food.bakery." + category,
    description: "Sold by the box.", tags: [category], media: [],
    price_minor, quantity_per_unit, availability,
  }));
  return { businesses: [business], products: [product, ...products, ...(cookieVariants ? demoCookies(product) : [])] };
}

export async function readCatalogue(env = process.env) {
  if (env.WAKILKU_CATALOGUE_FILE) return readJson(env.WAKILKU_CATALOGUE_FILE);
  if (env.WAKILKU_CATALOGUE_DB || env.WAKILKU_REHEARSAL !== "1") {
    return readPublishedCatalogue(env.WAKILKU_CATALOGUE_DB || undefined, env.WAKILKU_SHOP_ID || undefined);
  }
  try {
    return await readJson(rehearsalFile);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return seedCatalogue({ cookieVariants: true });
  }
}

function words(text) {
  return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

// Use bounded equivalents so a Malay query can match an English product name
// while location matching still uses the seller's exact service-area words.
const productAliases = new Map(Object.entries({
  biskut: "cookie", cookies: "cookie", coklat: "chocolate", gelap: "dark",
  brownies: "brownie", croissants: "croissant", kek: "cake", cakes: "cake",
  pisang: "banana", cupcakes: "cupcake", rolls: "roll", badam: "almond",
  mentega: "butter",
}));

function productWords(text) {
  return words(text).map(word => productAliases.get(word) ?? word);
}

const shoppingFillers = new Set(["find", "show", "search", "me", "for", "some", "any", "please", "delicious", "tasty", "cari", "carikan", "tolong", "sedap", "yang"]);

function published(catalogue) {
  const shops = new Map(catalogue.businesses.filter(shop => shop.status === "published")
    .map(shop => [shop.id, shop]));
  return catalogue.products
    .filter(product => product.status === "published" && shops.has(product.business_id))
    .map(product => ({ product, shop: shops.get(product.business_id) }));
}

function card({ product, shop }) {
  const terms = {
    product_id: product.id, business_id: shop.id, name: product.name, seller: shop.name,
    service_area: shop.service_area, price_minor: product.price_minor, currency: product.currency,
    unit: product.unit, quantity_per_unit: product.quantity_per_unit, availability: product.availability,
  };
  // Bind the comparison to exactly the public listing terms available to the buyer.
  const terms_version = createHash("sha256").update(JSON.stringify(terms)).digest("hex");
  return { ...terms, terms_version };
}

export function search(catalogue, { query = "", area, max_price_sen, business_id, availability, offset = 0, limit = 20 }) {
  const terms = [...new Set(productWords(query).filter(term => !shoppingFillers.has(term)))];
  const location = area === undefined ? [] : words(area);
  if ((query && !terms.length) || (area !== undefined && !location.length)) return [];
  const matches = [];
  for (const entry of published(catalogue)) {
    const { product, shop } = entry;
    if (business_id && shop.id !== business_id) continue;
    if (availability && product.availability !== availability) continue;
    if (max_price_sen !== undefined && product.price_minor > max_price_sen) continue;
    const keywords = productWords([product.name, product.description, product.category, ...(product.tags ?? []), shop.name].join(" "));
    const serviceArea = words(shop.service_area ?? "");
    if (!terms.every(term => keywords.includes(term)) || !location.every(word => serviceArea.includes(word))) continue;
    const name = productWords(product.name);
    const exactName = terms.length > 0 && name.join(" ") === terms.join(" ");
    const nameMatches = terms.filter(term => name.includes(term)).length;
    matches.push({ listing: card(entry), exactName, nameMatches });
  }
  matches.sort((a, b) => Number(b.exactName) - Number(a.exactName) || b.nameMatches - a.nameMatches ||
    Number(a.listing.availability === "out_of_stock") - Number(b.listing.availability === "out_of_stock") ||
    a.listing.price_minor - b.listing.price_minor || a.listing.product_id.localeCompare(b.listing.product_id));
  return matches.slice(offset, offset + limit).map(match => match.listing);
}

export function productDetails(catalogue, { product_ids }) {
  const current = new Map(published(catalogue).map(entry => [entry.product.id, entry]));
  return product_ids.map(product_id => {
    const entry = current.get(product_id);
    if (!entry) return { product_id, status: "unavailable" };
    return { ...card(entry), status: "published", description: entry.product.description ?? null, category: entry.product.category ?? null, stock_quantity: entry.product.stock_quantity ?? null };
  });
}

export function sellerProfile(catalogue, { business_id }) {
  const shop = catalogue.businesses.find(b => b.id === business_id && b.status === "published");
  if (!shop) return { status: "unavailable" };
  // A service area alone doesn't establish delivery fees or pickup hours.
  return {
    status: "published", business_id, name: shop.name, description: shop.description ?? null,
    service_area: shop.service_area ?? null, delivery_terms: shop.delivery_terms ?? null,
    pickup_terms: shop.pickup_terms ?? null, opening_hours: shop.opening_hours ?? null,
  };
}

// Only complete, unambiguous demo requests. MCP tool arguments are supplied by the client.
const requests = {
  instagram: new Set([
    "instagram", "instagram kedai", "instagram kedai ni", "ig kedai ni", "boleh bagi instagram kedai ni",
    "what's their instagram", "what is their instagram", "can i have their instagram", "show me their instagram",
  ]),
  human_support: new Set([
    "human support", "human support please", "nak cakap dengan manusia", "nak bercakap dengan manusia",
    "can i talk to the seller", "can i speak to a human", "i want to talk to a human",
  ]),
};

export function sellerContact(catalogue, { product_id, channel, buyer_request, seen_terms_version }) {
  const request = buyer_request.trim().toLowerCase().replace(/[?.!]$/, "").replace(/\s+/g, " ");
  if (!requests[channel].has(request)) return { status: "clarification_needed" };
  const entry = published(catalogue).find(({ product }) => product.id === product_id);
  const destination = demoChannels[channel];
  if (!entry?.shop.links?.some(link => link.kind === destination.kind && link.url === destination.url)) {
    return { status: "unavailable" };
  }
  const listing = card(entry);
  if (listing.terms_version !== seen_terms_version) {
    return { status: "review_terms", listing, channel };
  }
  return { status: "available", channel, url: destination.url, simulated: true };
}
