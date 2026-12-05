const pageSize = 8;

function label(value) {
  const clean = value.replace(/[\p{Cc}\p{Bidi_Control}\s]+/gu, " ").trim();
  return clean.length > 160 ? clean.slice(0, 159) + "…" : clean;
}

function listing(product) {
  const digits = String(product.price_minor).padStart(3, "0");
  const price = "RM" + digits.slice(0, -2) + "." + digits.slice(-2);
  return `${label(product.name)} — ${price} per ${label(product.unit)} · quantity per unit ${product.quantity_per_unit} · ${product.availability.replaceAll("_", " ")}`;
}

export async function publishedCatalogueText({ origin, shopId, page = 1 }, read = fetch) {
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin) ||
      !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(shopId) ||
      !Number.isSafeInteger(page) || page < 1) throw new Error("Invalid catalogue configuration or page.");

  const { publishedCatalogue } = await import("../../packages/business/dist/dto.js");
  const response = await read(origin + "/v1/public/businesses/" + shopId + "/catalogue", {
    method: "GET", redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Could not load the published catalogue.");
  const envelope = await response.json();
  if (envelope.success !== true) throw new Error("Could not load the published catalogue.");
  const { businesses, products } = publishedCatalogue(envelope.data, shopId);
  if (!products.length) return "No published listings yet.";
  const pages = Math.ceil(products.length / pageSize);
  if (page > pages) return "That page is no longer available. Use /catalogue to see the current listings.";
  const start = (page - 1) * pageSize;
  return [
    `Published catalogue · ${label(businesses[0].name)}`,
    ...products.slice(start, start + pageSize).map(listing),
    ...(pages > 1 ? [`Page ${page} of ${pages}`] : []),
    ...(page < pages ? [`More listings · /catalogue ${page + 1}`] : []),
  ].join("\n");
}
