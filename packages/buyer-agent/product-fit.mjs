import { maxShortlist, search } from "./catalogue.mjs";
import { budgetForListing } from "./budget.mjs";
import { comparisonLine, packCountLabel, stockLabel } from "./replies.mjs";

export function comparePackCost(row, request, stockQuantity) {
  try {
    const quote = budgetForListing(row, request);
    quote.insufficient_stock = Number.isInteger(stockQuantity) && stockQuantity < quote.pack_count;
    return quote;
  } catch {
    // Older incomplete listings remain browsable without a calculated quote.
    return undefined;
  }
}

function fitRank({ quote, availability }) {
  if (!quote) return 3;
  if (quote.insufficient_stock || !["in_stock", "made_to_order"].includes(availability)) return 2;
  return quote.within_budget === false ? 1 : 0;
}

export function searchForBuyer(catalogue, args) {
  const { offset = 0, quantity, quantity_unit, budget_sen, strict_budget } = args;
  const limit = Math.min(args.limit ?? maxShortlist, maxShortlist);
  const compare = quantity !== undefined || budget_sen !== undefined || args.max_price_sen !== undefined;
  if (!compare) {
    const rows = search(catalogue, { ...args, limit: limit + 1 });
    return { products: rows.slice(0, limit), next_offset: rows.length > limit ? offset + limit : null };
  }

  // Evaluate the whole filtered catalogue before pagination. A cheap single pack
  // can cost more than another listing once the full requested quantity is met.
  const rows = search(catalogue, { ...args, offset: 0, limit: Infinity });
  const stock = new Map(catalogue.products.map(p => [p.id, p.stock_quantity]));
  const request = { quantity: quantity ?? 1, quantity_unit: quantity_unit ?? "packs", budget_sen, strict_budget };
  for (const row of rows) {
    const quote = comparePackCost(row, request, stock.get(row.product_id));
    if (!quote) continue;
    row.quote = quote;
    row.comparison = comparisonLine(quote);
  }
  rows.sort((a, b) => {
    const rankDifference = fitRank(a) - fitRank(b);
    if (rankDifference || !a.quote || !b.quote) return rankDifference;
    return a.quote.subtotal_sen - b.quote.subtotal_sen ||
      Number(b.availability === "in_stock") - Number(a.availability === "in_stock");
  });
  const products = rows.slice(offset, offset + limit);
  const result = { products, next_offset: offset + limit < rows.length ? offset + limit : null };
  if (!rows.length || offset > 0) return result;
  const best = rows[0];
  if (fitRank(best) !== 0) {
    result.fit_summary = budget_sen === undefined
      ? "I couldn’t confirm an available option for that quantity."
      : "I couldn’t confirm an available option within that budget.";
    return result;
  }
  const q = best.quote;
  result.recommended_product_id = best.product_id;
  const cap = budget_sen === undefined ? "" : `, within your RM${budget_sen / 100} budget`;
  result.fit_summary = `I’d pick ${best.name}. You get ${q.pieces_supplied} ${q.pieces_supplied === 1 ? "piece" : "pieces"} in ${packCountLabel(q)} for RM${q.subtotal_sen / 100} before delivery${cap}. ${stockLabel(best.availability)}`;
  return result;
}
