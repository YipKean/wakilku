export const demoShopId = "00000000-0000-4000-8000-000000000001";
const variants = [
  ["021", "White Chocolate Matcha Cookies", 2400, 8, "made_to_order", "Matcha cookies with white chocolate."],
  ["022", "Sesame Matcha Cookies", 1800, 6, "in_stock", "Matcha cookies with sesame."],
  ["023", "Almond Matcha Cookies", 3200, 12, "in_stock", "Matcha cookies with almonds."],
  ["024", "Cocoa Swirl Matcha Cookies", 2600, 8, "made_to_order", "Matcha cookies with a cocoa swirl."],
  ["025", "Matcha Crinkle Cookies", 2200, 6, "made_to_order", "Crinkle-style matcha cookies."],
];
export function demoCookies(base) {
  if (base.business_id !== demoShopId || base.id !== "00000000-0000-4000-8000-000000000002" || base.name !== "Matcha Cookies") {
    throw new Error("Expected the fictional Ah Bakes matcha listing");
  }
  return variants.map(([suffix, name, price_minor, quantity_per_unit, availability, description]) => ({
    id: "00000000-0000-4000-8000-000000000" + suffix, business_id: demoShopId, name,
    description, category: "food.bakery.cookies",
    tags: ["matcha", "cookies"], status: "published", currency: "MYR", unit: "box",
    media: [], revision: 1, created_at: base.created_at, updated_at: base.updated_at,
    availability, price_minor, quantity_per_unit,
  }));
}
export const demoCookieNames = variants.map(([suffix, name, , , , description]) => ["00000000-0000-4000-8000-000000000" + suffix, name, description]);
