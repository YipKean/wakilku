// Loaded only for PostgreSQL mode so the standalone rehearsal needs no T1 build.
import { Catalogue } from "../business/dist/catalogue.js";
import { localPool } from "../business/dist/database.js";
import { validate } from "../business/dist/model.js";

export function postgresReader(businessId) {
  const pool = localPool();
  pool.on("error", () => console.error("Catalogue connection unavailable."));
  const catalogue = new Catalogue(pool);
  return {
    close: () => pool.end(),
    async load() {
      const snapshot = await catalogue.readPublished(businessId);
      for (const shop of snapshot.businesses) {
        validate("business", shop);
        if (shop.id !== businessId || shop.status !== "published") throw new Error("Invalid public business");
      }
      for (const product of snapshot.products) {
        validate("product", product);
        if (product.business_id !== businessId || product.status !== "published" ||
            !Number.isSafeInteger(product.price_minor) || !Number.isSafeInteger(product.quantity_per_unit)) {
          throw new Error("Invalid public product");
        }
      }
      return snapshot;
    },
  };
}
