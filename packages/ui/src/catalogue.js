import business from "../../../agamennon-codex/contracts/fixtures/business.json";
import matcha from "../../../agamennon-codex/contracts/fixtures/product.json";

export const assetRoot = "/assets/catalogue-library/";
export const reviewProduct = matcha;
export const reviewShop = business;
export const specimens = {
  businesses: [business],
  products: [
    matcha,
    {
      ...matcha,
      id: "demo-brownies",
      name: "Dark Chocolate Brownies",
      price_minor: 2400,
      quantity_per_unit: 6,
      availability: "in_stock",
      media: [],
    },
    {
      ...matcha,
      id: "demo-croissants",
      name: "Butter Croissants",
      price_minor: 1800,
      quantity_per_unit: 3,
      media: [],
    },
  ],
};

export function visibleListings({ businesses, products }) {
  const shops = new Map(
    businesses
      .filter((shop) => shop.status === "published")
      .map((shop) => [shop.id, shop]),
  );
  return products
    .filter((p) => p.status === "published" && shops.has(p.business_id))
    .map((product) => ({ product, shop: shops.get(product.business_id) }));
}

export function details(product, locale) {
  const ms = locale === "ms-MY";
  const name =
    product.id === matcha.id && product.name === matcha.name
      ? ms
        ? "Biskut matcha"
        : "Matcha cookies"
      : product.name;
  const price = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: product.currency,
  }).format(product.price_minor / 100);
  const count = product.quantity_per_unit;
  const units = { box: "kotak", tray: "dulang", pack: "pek", jar: "balang", bag: "beg", pair: "pasang", book: "buku", set: "set" };
  const unit = ms ? units[product.unit] ?? product.unit : product.unit;
  let pack = ms ? `setiap ${unit} (${count} unit)` : `per ${unit} of ${count}`;
  if (ms && product.id === matcha.id && product.unit === "box") {
    pack = `sekotak (${count} keping)`;
  }
  const availability = {
    made_to_order: ["Dibuat mengikut tempahan", "Made to order"],
    in_stock: ["Ada stok", "In stock"],
    out_of_stock: ["Habis stok", "Out of stock"],
    unknown: ["Stok belum disahkan", "Availability unconfirmed"],
  }[product.availability]?.[ms ? 0 : 1];
  return { name, price, pack, availability };
}
