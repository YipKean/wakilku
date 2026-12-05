import { publishedCatalogue } from "../business/dist/dto.js";
import { createCampaign } from "./campaign.mjs";
import { openCampaignStore } from "./campaign-store.mjs";

const emittedTypes = new Set(["product.published.v1", "product.unpublished.v1"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Bind to one authorized shop. Events only trigger a scoped reread; T1 is authoritative.
export function campaignEventHandler(businessId, catalogue, { storagePath } = {}) {
  if (typeof businessId !== "string" || !uuid.test(businessId)) throw new TypeError("A configured business ID is required");
  if (!catalogue || typeof catalogue.readPublished !== "function")
    throw new TypeError("A public catalogue reader is required");
  const campaigns = new Map();
  const storage = storagePath ? openCampaignStore(storagePath, businessId) : null;
  const awaitingRead = new Map();
  let pending = Promise.resolve();
  function handle(event) {
    if (event?.business_id !== businessId || event.source !== "business-service" || event.schema_version !== 1 || !emittedTypes.has(event.event_type))
      return Promise.resolve({ action: "ignore" });
    return refresh(event.data?.product_id, event.data?.revision);
  }
  function refresh(productId, revision) {
    if (typeof productId !== "string" || !uuid.test(productId) || !Number.isSafeInteger(revision) || revision < 1)
      return Promise.reject(new TypeError("Invalid catalogue event data"));
    // Block approval and export until the latest queued delivery has a valid read.
    const delivery = Symbol();
    awaitingRead.set(productId, delivery);
    const run = async () => {
      const store = storage?.forProduct(productId);
      const beforeRead = store?.revision();
      const current = publishedCatalogue(await catalogue.readPublished(businessId), businessId);
      const product = current.products.find(item => item.id === productId);
      let manager = campaigns.get(productId);
      if (!product) {
        // Even a delayed publication can reveal a withdrawal on the current read.
        if (store && !store.withdraw(revision, beforeRead))
          throw new Error("Campaign changed during catalogue read. Retry delivery.");
        manager?.sync({ published: false });
        return { action: "remove", business_id: businessId, product_id: productId };
      }
      manager ??= createCampaign(() => !awaitingRead.has(productId), store);
      const draft = manager.sync({
        published: true, productId, productRevision: product.revision, name: product.name,
        priceSen: product.price_minor, unit: product.unit, quantity: product.quantity_per_unit,
        availability: product.availability,
      });
      if (!draft) throw new Error("Stale public catalogue revision");
      campaigns.set(productId, manager);
      return { action: "candidate", draft, availability: product.availability };
    };
    const next = pending.then(run).then(result => {
      if (awaitingRead.get(productId) === delivery) awaitingRead.delete(productId);
      return result;
    });
    pending = next.catch(() => {});
    return next;
  }
  handle.refresh = refresh;
  handle.getCampaign = productId => campaigns.get(productId);
  handle.close = () => storage?.close();
  return handle;
}
