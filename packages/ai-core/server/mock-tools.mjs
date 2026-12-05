import registry from "../../../agamennon-codex/contracts/tools.json" with { type: "json" };

// Only the read-only rehearsal handler is mounted. No model can select a role or shop.
export function createMockRunner({ role, shopId }, search) {
  const handlers = new Map([["search_products", search]]);
  return function run(name, input) {
    const tool = registry.tools.find((tool) => tool.name === name);
    if (!shopId || !tool?.roles.includes(role) || tool.approval !== "none" || !handlers.has(name)) {
      throw new Error("tool_denied");
    }
    if (
      typeof input?.query !== "string" ||
      input.query.length > 200 ||
      Object.keys(input).some((key) => key !== "query")
    )
      throw new Error("invalid_query");
    const rows = handlers.get(name)({ business_id: shopId, query: input.query });
    if (!Array.isArray(rows)) throw new Error("invalid_projection");
    return rows.map(
      ({ business_id, product_id, name, price_minor, currency, unit, quantity_per_unit, availability }) => {
        if (
          business_id !== shopId ||
          !Number.isSafeInteger(price_minor) ||
          price_minor < 0 ||
          !Number.isSafeInteger(quantity_per_unit) ||
          quantity_per_unit < 1 ||
          currency !== "MYR" ||
          ![product_id, name, unit, availability].every((value) => typeof value === "string" && value.trim())
        ) {
          throw new Error("invalid_projection");
        }
        return {
          business_id,
          product_id,
          name,
          price_minor,
          currency,
          unit,
          quantity_per_unit,
          availability,
        };
      },
    );
  };
}
