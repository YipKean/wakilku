import { productDetails } from "./catalogue.mjs";

export const maxBudgetQuantity = 1_000_000;

function safeAmount(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Invalid " + field);
  return value;
}

export function checkProductBudget(catalogue, args) {
  if (typeof args.product_id !== "string" || !args.product_id.trim()) throw new TypeError("Missing product ID");
  const [item] = productDetails(catalogue, { product_ids: [args.product_id] });
  if (item.status !== "published") return { status: "unavailable", product_id: args.product_id };
  return { ...budgetForListing(item, args), products: [item] };
}

export function budgetForListing(item, {
  quantity, quantity_unit, budget_sen, strict_budget = false,
}) {
  const { product_id } = item;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxBudgetQuantity) {
    throw new RangeError("Quantity out of range");
  }
  if (quantity_unit !== "packs" && quantity_unit !== "pieces") throw new TypeError("Unknown quantity unit");
  if (budget_sen !== undefined) safeAmount(budget_sen, "budget");
  if (typeof strict_budget !== "boolean" || (strict_budget && budget_sen === undefined)) {
    throw new TypeError("A strict budget requires a spending limit");
  }

  if (item.currency !== "MYR" || typeof item.unit !== "string" || !item.unit.trim()) {
    throw new TypeError("Missing MYR sale unit");
  }
  const packSize = safeAmount(item.quantity_per_unit, "pack size");
  if (!packSize) throw new RangeError("Empty pack");
  const price = safeAmount(item.price_minor, "published price");
  const packs = quantity_unit === "pieces" ? Math.ceil(quantity / packSize) : quantity;
  const pieces = safeAmount(packs * packSize, "piece count");
  const subtotal = safeAmount(packs * price, "subtotal");
  const result = {
    status: "published", product_id, name: item.name, currency: item.currency,
    price_per_pack_sen: price, unit: item.unit, quantity_per_unit: packSize, availability: item.availability,
    pack_count: packs, pieces_supplied: pieces, subtotal_sen: subtotal,
  };
  if (budget_sen === undefined) return result;

  const within_budget = strict_budget ? subtotal < budget_sen : subtotal <= budget_sen;
  const over_budget_sen = Math.max(0, subtotal - budget_sen);
  return { ...result, budget_sen, strict_budget, within_budget, over_budget_sen };
}
