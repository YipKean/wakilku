import { productDetails } from "../buyer-agent/catalogue.mjs";

const emittedTypes = new Set(["product.published.v1", "product.unpublished.v1"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Bind this once per authorized shop. Each delivery is only a hint to reread T1.
export function discoveryEventHandler(businessId, catalogue) {
  if (typeof businessId !== "string" || !uuid.test(businessId)) throw new TypeError("A configured business ID is required");

  return async function handle(event) {
    if (event?.business_id !== businessId || event.source !== "business-service" ||
        event.schema_version !== 1 || !emittedTypes.has(event.event_type)) {
      return { action: "ignore" };
    }
    const productId = event.data?.product_id;
    if (typeof productId !== "string" || !uuid.test(productId) || !Number.isSafeInteger(event.data.revision) || event.data.revision < 1) {
      throw new TypeError("Invalid catalogue event data");
    }
    const current = await catalogue.readPublished(businessId);
    const [listing] = productDetails(current, { product_ids: [productId] });
    if (listing.status !== "published" || listing.business_id !== businessId) {
      return { action: "remove", business_id: businessId, product_id: productId };
    }
    return { action: "candidate", listing };
  };
}
