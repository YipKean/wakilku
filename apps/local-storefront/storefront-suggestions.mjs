const words = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";

function hasShopDestination(link) {
  if (!words(link.label) || !URL.canParse(link.url)) return false;
  const url = new URL(link.url);
  return ["https:", "http:"].includes(url.protocol) &&
    !/(^|\.)(example\.(com|net|org)|example|localhost|invalid)$/.test(url.hostname);
}

export function storefrontSuggestions({ business, products }) {
  if (!business || !Array.isArray(products)) return [];
  const suggestions = [];
  const description = words(business.description);
  if (!description || description === words(business.name)) suggestions.push("description");

  const listings = products.filter(product =>
    product.business_id === business.id && product.status === "published");
  if (listings.length === 0) suggestions.push("catalogue");
  if (listings.some(p => !words(p.description) || words(p.description) === words(p.name)))
    suggestions.push("productDetails");
  if (listings.some(p => !words(p.unit) || !Number.isSafeInteger(p.quantity_per_unit) || p.quantity_per_unit < 1))
    suggestions.push("productUnits");
  if (!business.links?.some(hasShopDestination)) suggestions.push("shopLinks");
  if (!words(business.service_area)) suggestions.push("serviceArea");
  return suggestions;
}

export function storefrontSections(business, products) {
  if (!business || !Array.isArray(products)) return null;
  const links = (business.links ?? []).filter(hasShopDestination);
  const listings = products.filter(p => p.business_id === business.id && p.status === "published");
  const checks = [
    Boolean(words(business.name)),
    Boolean(words(business.description) && words(business.description) !== words(business.name)),
    listings.length > 0,
    listings.length > 0 && listings.every(p => Number.isSafeInteger(p.price_minor) && p.price_minor >= 0 && words(p.unit) && Number.isSafeInteger(p.quantity_per_unit) && p.quantity_per_unit > 0),
    links.some(l => l.kind === "contact"),
  ];
  return {
    complete: checks.filter(Boolean).length,
    total: checks.length,
    missing: ["contact", "marketplace", "social"].filter(kind => !links.some(l => l.kind === kind)),
  };
}
