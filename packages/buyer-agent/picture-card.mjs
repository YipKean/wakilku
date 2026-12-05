import { constants, readFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { inlineListings } from "./replies.mjs";

const brand = readFileSync(new URL("./assets/icon-128.png", import.meta.url)).toString("base64");
const illustration = readFileSync(new URL("./assets/matcha-illustration.jpg", import.meta.url)).toString("base64");
export const illustrationDataUri = "data:image/jpeg;base64," + illustration;

// The JSON fixture has a media ID. The historical SQLite fixture has none.
// Both refer to the fictional Ah Bakes product. Paths never come from a listing.
const localArtwork = new Map([
  ["00000000-0000-4000-8000-000000000003", { business: "00000000-0000-4000-8000-000000000001", product: "00000000-0000-4000-8000-000000000002", name: "Matcha Cookies", artwork: "matcha" }],
]);
function artwork(product, source) {
  if (source?.status !== "published" || product.business_id !== source.business_id) return "brand";
  for (const media of Array.isArray(source.media) ? source.media : []) {
    const match = localArtwork.get(media?.asset_id);
    if (match && media.type === "image" && match.business === product.business_id && match.product === product.product_id && match.name === product.name) return match.artwork;
  }
  const bundled = (process.env.WAKILKU_CATALOGUE_MODE ?? "demo") === "demo" &&
    !process.env.WAKILKU_CATALOGUE_FILE && !process.env.WAKILKU_CATALOGUE_DB;
  return bundled && product.name === "Matcha Cookies" && product.product_id === "22222222-2222-4222-8222-222222222222" &&
    product.business_id === "11111111-1111-4111-8111-111111111111" ? "matcha" : "brand";
}

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const photoFormats = new Set(["jpeg", "png", "webp"]);
const maxPhotoBytes = 8 * 1024 * 1024;

async function thumbnail(input, jpegOnly = false) {
  if (input.length < 12) return;
  const jpeg = input.readUInt16BE(0) === 0xffd8;
  const png = input.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp = input.toString("ascii", 0, 4) === "RIFF" && input.toString("ascii", 8, 12) === "WEBP";
  if (jpegOnly ? !jpeg : !jpeg && !png && !webp) return;
  const image = sharp(input, { limitInputPixels: 25_000_000 });
  if (!photoFormats.has((await image.metadata()).format)) return;
  const thumbnail = await image.autoOrient().resize(480, 340, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fffdf7" }).jpeg({ quality: 72 }).toBuffer();
  return "data:image/jpeg;base64," + thumbnail.toString("base64");
}

async function approvedPhoto(directory, assetId) {
  for (const ext of ["jpg", "jpeg", "png", "webp"]) {
    let file;
    try {
      file = await open(join(directory, assetId.toLowerCase() + "." + ext),
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const stat = await file.stat();
      if (!stat.isFile() || stat.size < 12 || stat.size > maxPhotoBytes) continue;
      const input = await file.readFile();
      const photo = await thumbnail(input);
      if (photo) return photo;
    } catch {
      // Files are optional and may be removed or replaced between catalogue reads.
    } finally {
      await file?.close();
    }
  }
}

async function productArtwork(product, source, directory, readCover) {
  if (!source || source.business_id !== product.business_id) return { artwork: "brand" };
  if (readCover) {
    const cover = source.media?.find(media => media.type === "image");
    if (!cover) return { artwork: "brand" };
    try {
      const photo = await thumbnail(await readCover(source.business_id, source.id, cover.asset_id), true);
      if (photo) return { artwork: "photo", photo };
    } catch {
      // A cover may have been replaced or withdrawn since the catalogue read.
    }
    console.warn("WakilKu could not load the published product photo. Showing the brand tile.");
    return { artwork: "brand" };
  }
  if (!directory) return { artwork: artwork(product, source) };
  for (const media of source.media ?? []) {
    if (media?.type !== "image" || typeof media.asset_id !== "string" || !uuidPattern.test(media.asset_id)) continue;
    const photo = await approvedPhoto(directory, media.asset_id);
    if (photo) return { artwork: "photo", photo };
  }
  return { artwork: "brand" };
}

const xmlEntities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
function xml(text) {
  return String(text).replace(/[\u0000-\u001f\u007f-\u009f\ufffe\uffff]/gu, " ").replace(/[&<>"']/g, c => xmlEntities[c]);
}
function lines(text, columns, limit) {
  const tokens = String(text).trim().split(/\s+/u);
  const output = [];
  let current = "";
  for (const token of tokens) {
    if (current && (current + " " + token).length > columns) {
      output.push(current);
      current = "";
    }
    current = current ? current + " " + token : token;
    if (current.length > columns) current = Array.from(current).slice(0, columns - 1).join("") + "…";
    if (output.length === limit) break;
  }
  if (current && output.length < limit) output.push(current);
  return output;
}
const format = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 2 });
export const maxShortlist = 3;

async function renderShortlist(items, products) {
  const header = 58, row = 156, width = 840, height = header + row * items.length + 12;
  const rows = items.map((item, index) => {
    const y = header + index * row;
    const product = products[index];
    const terms = Number.isSafeInteger(product.price_minor) && product.price_minor >= 0 && product.currency === "MYR"
      ? `RM${format.format(product.price_minor / 100)} per ${product.unit}${product.quantity_per_unit > 1 ? " of " + product.quantity_per_unit : ""}`
      : "Price unavailable";
    const art = item.artwork === "matcha" ? illustrationDataUri : item.photo;
    const tile = art
      ? `<image x="568" y="0" width="240" height="140" clip-path="url(#tile)" preserveAspectRatio="xMidYMid slice" xlink:href="${art}"/>`
      : `<rect x="568" width="240" height="140" rx="12" fill="#e4ecd9"/><image x="661" y="43" width="54" height="54" xlink:href="data:image/png;base64,${brand}"/>`;
    const caption = item.artwork === "matcha" ? '<rect x="578" y="108" width="163" height="23" rx="5" fill="#fff8e9"/><text x="586" y="125" font-size="15">Product illustration</text>' : "";
    const titles = lines(item.name, 29, 2);
    return `<g transform="translate(0 ${y})">${tile}${caption}
      <text x="22" y="34" font-size="24" fill="#48665b">${index + 1}.</text>
      <svg x="58" width="495" height="140" overflow="hidden">
        <text y="34" font-weight="700" font-size="28">${titles.map((t,i) => `<tspan x="0" dy="${i ? 29 : 0}">${xml(t)}</tspan>`).join("")}</text>
        <text y="${titles.length > 1 ? 89 : 66}" fill="#536359" font-size="19">${xml(lines(item.seller, 43, 1)[0] ?? "")}</text>
        <text y="121" font-weight="700" font-size="25">${xml(terms)}</text>
      </svg>${index < items.length - 1 ? '<path d="M22 148H809" stroke="#d6ddcf"/>' : ""}</g>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" font-family="sans-serif" fill="#153f39">
    <defs><clipPath id="tile"><rect x="568" width="240" height="140" rx="12"/></clipPath></defs>
    <rect width="100%" height="100%" rx="18" fill="#faf9ed"/>
    <image x="23" y="15" width="28" height="28" xlink:href="data:image/png;base64,${brand}"/>
    <text x="60" y="37" font-weight="700" font-size="22">WakilKu</text>${rows.join("")}</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
}
async function renderPicture(item, product, result) {
  const illustrated = item.artwork === "matcha";
  const width = 840, height = 364;
  const source = illustrated ? illustrationDataUri : item.photo;
  const figure = source
    ? `<image x="530" y="24" width="286" height="316" preserveAspectRatio="xMidYMid slice" clip-path="url(#photo)" xlink:href="${source}"/>${illustrated ? '<rect x="546" y="299" width="181" height="28" rx="6" fill="#fff8e9"/><text x="557" y="319" font-size="17" fill="#294339">Product illustration</text>' : ""}`
    : `<rect x="530" y="24" width="286" height="316" rx="16" fill="#e4ecd9"/><image x="615" y="119" width="116" height="116" xlink:href="data:image/png;base64,${brand}"/>`;
  const titles = lines(item.name, 23, 2);
  const seller = lines(item.seller ?? "", 44, 1)[0] ?? "";
  const total = result.subtotal_sen !== undefined;
  const price = total ? result.subtotal_sen : product.price_minor;
  const unit = product.quantity_per_unit > 1 ? `${product.unit} of ${product.quantity_per_unit}` : product.unit;
  const pricing = total ? `${result.pack_count} ${result.pack_count === 1 ? "pack" : "packs"} · ${result.pieces_supplied} pieces · before delivery` : "per " + unit;
  const availability = { made_to_order: "Made to order", in_stock: "In stock", out_of_stock: "Out of stock", unknown: "Availability unconfirmed" };
  let foot = availability[product.availability] ?? "Availability unconfirmed";
  if (total && result.within_budget === true) foot = "Within your budget";
  if (total && result.within_budget === false) foot = result.over_budget_sen === 0
    ? "Equals your limit; you asked to stay below it" : "RM" + format.format(result.over_budget_sen / 100) + " over budget";
  const priceText = Number.isSafeInteger(price) && price >= 0 && product.currency === "MYR"
    ? "RM" + format.format(price / 100) : "Price unavailable";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" font-family="sans-serif" fill="#153f39">
    <defs><clipPath id="photo"><rect x="530" y="24" width="286" height="316" rx="16"/></clipPath></defs>
    <rect width="${width}" height="${height}" rx="18" fill="#faf9ed"/>${figure}
    <image x="30" y="25" width="34" height="34" xlink:href="data:image/png;base64,${brand}"/>
    <text x="74" y="50" font-size="22" font-weight="bold">WakilKu</text>
    <svg x="30" y="78" width="484" height="260" overflow="hidden">
      <text y="34" font-size="34" font-weight="bold">${titles.map((t,i)=>`<tspan x="0" dy="${i ? 38 : 0}">${xml(t)}</tspan>`).join("")}</text>
      <text y="${titles.length > 1 ? 104 : 70}" font-size="18" fill="#536359">${xml(seller)}</text>
      <text y="166" font-size="46" font-weight="bold">${xml(priceText)}</text>
      <text y="199" font-size="21">${xml(pricing)}</text>
      <text y="246" font-size="20" fill="#526657">${xml(foot)}</text>
    </svg></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
}

export async function pictureResult(result, args, text, catalogue, readCover) {
  const shops = new Set(catalogue.businesses.filter(shop => shop.status === "published").map(shop => shop.id));
  const publicRecords = new Map(catalogue.products.filter(p => p.status === "published" && shops.has(p.business_id)).map(p => [p.id, p]));
  const products = [];
  for (const product of result.products ?? []) {
    if (product.status !== "unavailable" && publicRecords.get(product.product_id)?.business_id === product.business_id &&
        !products.some(p => p.product_id === product.product_id)) products.push(product);
    if (products.length === maxShortlist) break;
  }
  const items = [];
  for (const [index, line] of inlineListings({ ...result, products }).entries()) {
    const product = products[index];
    if (!product) continue;
    const media = await productArtwork(product, publicRecords.get(product.product_id), process.env.WAKILKU_PUBLIC_ASSETS_DIR, readCover);
    const item = { ...line, product_id: product.product_id, ...media };
    if (result.subtotal_sen !== undefined) {
      item.seller = [product.seller, product.service_area].filter(Boolean).join(" · ");
      item.request = args;
    }
    items.push(item);
  }
  const content = [{ type: "text", text }];
  if (items.length) {
    try {
      const picture = items.length > 1 ? await renderShortlist(items, products) : await renderPicture(items[0], products[0], result);
      content.push({ type: "image", mimeType: "image/jpeg", data: picture.toString("base64") });
    } catch {
      // A rendering failure still leaves the current catalogue text and HTML view.
      console.warn("WakilKu could not render the product image.");
    }
  }
  return { content, structuredContent: result, _meta: { "wakilku/display": { text, items } } };
}
