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

export const stockLabel = value => availability[value] ?? "Stock unconfirmed.";

export function listingTerms(p) {
  const pack = p.quantity_per_unit > 1 ? ` of ${p.quantity_per_unit}` : "";
  return `RM${money.format(p.price_minor / 100)} per ${p.unit}${pack}. ${stockLabel(p.availability)}`;
}

// Display metadata stays with this tool result and uses the same amounts as its chat text.
export function inlineListings(result) {
  if (result.subtotal_sen !== undefined) {
    return [{ name: result.name, terms: budgetLine(result) }];
  }
  return (result.products ?? []).filter(p => p.status !== "unavailable").map(p => ({
    name: p.name, seller: [p.seller, p.service_area].filter(Boolean).join(" · "), terms: listingTerms(p),
  }));
}

export function packCountLabel(quote) {
  if (quote.unit === "box") return quote.pack_count === 1 ? "1 box" : quote.pack_count + " boxes";
  return quote.pack_count + (quote.pack_count === 1 ? " pack" : " packs");
}

export function comparisonLine(quote) {
  if (!quote) return "";
  const pieces = quote.pieces_supplied === 1 ? "piece" : "pieces";
  let text = `${packCountLabel(quote)} · ${quote.pieces_supplied} ${pieces} · RM${money.format(quote.subtotal_sen / 100)} before delivery`;
  if (quote.within_budget === false) text += quote.over_budget_sen === 0 ? " · At strict limit" : " · Over budget";
  if (quote.insufficient_stock) text += " · Insufficient stock";
  return text;
}

export function budgetLine(result) {
  const unit = result.pack_count === 1 ? "pack" : "packs";
  let text = `${result.pack_count} ${unit} (${result.pieces_supplied} pieces) ${result.pack_count === 1 ? "costs" : "cost"} RM${money.format(result.subtotal_sen / 100)} before delivery.`;
  if (result.within_budget === false) {
    text += result.subtotal_sen === result.budget_sen
      ? " That reaches your limit. You asked to stay below it."
      : ` That’s RM${money.format((result.subtotal_sen - result.budget_sen) / 100)} over budget.`;
  }
  if (result.within_budget === true) text += ` That fits your RM${money.format(result.budget_sen / 100)} budget.`;
  return text;
}

export function buyerReply(result) {
  if (result.status === "selected") {
    if (result.links) {
      return result.links.map(link => link.simulated ? link.label + " (unavailable)" : link.label + " · " + link.url).join("\n")
        || "The seller hasn’t published any shop links.";
    }
    return result.product_url ? result.product_url : "A public product link is unavailable.";
  }
  if (result.status === "review_terms" && !result.channel) {
    const p = result.products?.[0] ?? result.product;
    return p ? `Here’s the current listing for ${p.name}. ${listingTerms(p)} Choose it again if it still fits.` : "Please choose a current listing.";
  }
  const enquiries = {
    acknowledged: "The seller’s bot received your product enquiry.",
    unconfirmed: "I couldn’t confirm that the seller’s bot received your enquiry.",
    unconfigured: "This shop hasn’t connected a seller bot.",
    confirmation_required: "Would you like me to ask the seller’s bot about this product?",
    conflict: "That request was already used for a different enquiry.",
  };
  if (Object.hasOwn(enquiries, result.status)) return enquiries[result.status];
  if (Array.isArray(result.products) && result.subtotal_sen === undefined) {
    if (!result.products.length) return "No products match those filters.";
    const visible = result.products.filter(p => p.status !== "unavailable");
    if (!visible.length) return "Those listings are no longer available.";
    const lines = visible.slice(0, 3).map((p, index) =>
      `${visible.length > 1 ? (index + 1) + ". " : ""}${p.name} from ${p.seller} — ${listingTerms(p)}${p.quote ? " " + comparisonLine(p.quote) : ""}`);
    if (result.fit_summary) lines.unshift(result.fit_summary);
    if (visible.length < result.products.length) lines.push("Some listings are no longer available.");
    if (result.next_offset != null) lines.push("More matches are available.");
    return lines.join("\n");
  }
  if (result.subtotal_sen !== undefined) return `RM${money.format(result.subtotal_sen / 100)} before delivery.`;
  if (result.status === "published") {
    return [result.name, result.service_area].filter(Boolean).join(" · ") + ". " +
      ([result.delivery_terms, result.pickup_terms, result.opening_hours].filter(Boolean).join(" · ") ||
       "The seller hasn’t listed delivery, pickup or opening hours.");
  }
  if (result.status === "review_terms") {
    const p = result.listing;
    const area = p.service_area ? ` in ${p.service_area}` : "";
    const request = result.channel === "instagram" ? "Instagram kedai ni?" : "Nak cakap dengan manusia";
    return `${p.name} from ${p.seller}${area} — ${listingTerms(p)} If you still want that contact option, ask “${request}”.`;
  }
  if (result.status === "available") {
    if (result.simulated) return "The seller hasn’t provided a working contact link.";
    return `${result.channel === "instagram" ? "Instagram" : "Seller support"} · ${result.url}`;
  }
  if (result.status === "clarification_needed") return "Which contact option would you like?";
  return "That information isn’t available.";
}
