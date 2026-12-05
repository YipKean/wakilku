// The full records stay in structuredContent for cards and follow-up tool calls.
const money = new Intl.NumberFormat("en-MY", {
  minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const availability = {
  made_to_order: "Made to order.",
  in_stock: "In stock.",
  out_of_stock: "Out of stock.",
  unknown: "Stock unconfirmed.",
};

function productLine(p) {
  const pack = p.quantity_per_unit > 1 ? ` of ${p.quantity_per_unit}` : "";
  return `${p.name} from ${p.seller} — RM${money.format(p.price_minor / 100)} per ${p.unit}${pack}. ${availability[p.availability] ?? "Stock unconfirmed."}`;
}

export function buyerReply(result) {
  if (Array.isArray(result.products) && result.subtotal_sen === undefined) {
    if (!result.products.length) return "No products match those filters.";
    const visible = result.products.filter(p => p.status !== "unavailable");
    if (!visible.length) return "Those listings are no longer available.";
    const lines = visible.slice(0, 3).map(productLine);
    if (visible.length > lines.length) lines.push(`Plus ${visible.length - lines.length} more in these results.`);
    if (visible.length < result.products.length) lines.push("Some listings are no longer available.");
    return lines.join("\n");
  }
  if (result.subtotal_sen !== undefined) {
    const unit = result.pack_count === 1 ? "pack" : "packs";
    let text = `${result.pack_count} ${unit} (${result.pieces_supplied} pieces) ${result.pack_count === 1 ? "costs" : "cost"} RM${money.format(result.subtotal_sen / 100)} before delivery.`;
    if (result.within_budget === false) {
      text += result.subtotal_sen === result.budget_sen
        ? " That reaches your limit. You asked to stay below it."
        : ` That’s RM${money.format((result.subtotal_sen - result.budget_sen) / 100)} over budget.`;
    }
    return text;
  }
  if (result.status === "published") {
    return [result.name, result.service_area].filter(Boolean).join(" · ") + ". " +
      ([result.delivery_terms, result.pickup_terms, result.opening_hours].filter(Boolean).join(" · ") ||
       "The seller hasn’t listed delivery, pickup or opening hours.");
  }
  if (result.status === "available") return `Demo ${result.channel === "instagram" ? "Instagram" : "support"} link: ${result.url}`;
  if (result.status === "clarification_needed") return "Which contact option would you like?";
  return "That information isn’t available.";
}
