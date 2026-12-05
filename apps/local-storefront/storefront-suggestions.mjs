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
