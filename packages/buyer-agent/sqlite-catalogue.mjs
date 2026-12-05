import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export const sampleDatabase = fileURLToPath(new URL("../../primitives/link-import/sample-db/ah-bakes.sqlite", import.meta.url));
const demoShop = "11111111-1111-4111-8111-111111111111";
const require = createRequire(import.meta.url);

function readPortableCatalogue(database, shopId) {
  // One statement reads the shop and its products at the same publication snapshot.
  const row = database.prepare(`
    SELECT b.profile, (
      SELECT json_group_array(json(p.product) ORDER BY p.rowid)
      FROM published_products p
      WHERE p.shop_id = b.id AND p.product->>'business_id' = b.id
        AND p.product->>'id' = p.id AND p.product->>'status' = 'published'
    ) AS products
    FROM published_businesses b
    WHERE b.id = ? AND b.profile->>'id' = b.id AND b.profile->>'status' = 'published'
  `).get(shopId);
  const catalogue = row
    ? { businesses: [JSON.parse(row.profile)], products: JSON.parse(row.products) }
    : { businesses: [], products: [] };
  // Keep the legacy sample usable without the T1 build.
  const { publishedCatalogue } = require("../business/dist/dto.js");
  return publishedCatalogue(catalogue, shopId);
}

export function readPublishedCatalogue(path = sampleDatabase, shopId = demoShop) {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    if (database.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'published_businesses'").get()) {
      return readPortableCatalogue(database, shopId);
    }
    // This view joins both publication states. The shop scope comes from the server.
    const rows = database.prepare(`
      SELECT shop_id, shop_name, locality, product_id, name, price_sen, currency,
             unit, quantity_per_unit, availability, stock_quantity
      FROM published_catalogue
      WHERE shop_id = ?
    `).all(shopId);
    if (!rows.length) return { businesses: [], products: [] };

    const shop = rows[0];
    return {
      businesses: [{
        id: shop.shop_id, name: shop.shop_name, service_area: shop.locality,
        status: "published", links: [],
      }],
      products: rows.map(row => ({
        id: row.product_id, business_id: row.shop_id, name: row.name,
        price_minor: row.price_sen, currency: row.currency, unit: row.unit,
        quantity_per_unit: row.quantity_per_unit, availability: row.availability,
        stock_quantity: row.stock_quantity, status: "published",
      })),
    };
  } finally {
    database.close();
  }
}
