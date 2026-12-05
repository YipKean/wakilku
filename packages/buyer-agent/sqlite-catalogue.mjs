import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

export const sampleDatabase = fileURLToPath(new URL("../../primitives/link-import/sample-db/ah-bakes.sqlite", import.meta.url));
const demoShop = "11111111-1111-4111-8111-111111111111";

export function readPublishedCatalogue(path = sampleDatabase, shopId = demoShop) {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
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
