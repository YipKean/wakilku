import { z } from "zod";
import { productDetails } from "./catalogue.mjs";
import { listingTerms } from "./replies.mjs";
import { publishedSellerLinks } from "./selection.mjs";

export function listingOrigin(address) {
  const url = new URL(address);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw Error("Set WAKILKU_PUBLIC_ORIGIN to the public HTTPS origin serving this buyer endpoint.");
  }
  return url.origin;
}

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export async function serveListing(req, res, load) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405, { Allow: "GET, HEAD" }).end();
  const id = req.url.slice("/p/".length);
  if (!z.uuid().safeParse(id).success) return res.writeHead(404).end("Listing unavailable.");
  try {
    const catalogue = await load();
    const [product] = productDetails(catalogue, { product_ids: [id] });
    if (product.status !== "published") return res.writeHead(404).end("Listing unavailable.");
    const name = escapeHtml(product.name);
    const links = publishedSellerLinks(catalogue, product.business_id);
    const linkItems = links.map(link =>
      `<li><a href="${escapeHtml(link.url)}" rel="noreferrer">${escapeHtml(link.label)}${link.simulated ? " (unavailable)" : ""}</a></li>`
    ).join("");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(`<!doctype html>
<html lang="en-MY"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name} · WakilKu</title><style>
:root {color-scheme:light dark;font:17px/1.5 "DM Sans",system-ui,sans-serif}
main {max-width:34rem;margin:10vh auto;padding:1rem;overflow-wrap:anywhere} h1 {line-height:1.12}
h2 {font-size:1.2rem;margin-bottom:.3rem} ul {padding-inline-start:1.3rem;margin-top:0} li a {display:inline-block;padding:.3rem 0}
</style><main><p>WakilKu</p><h1>${name}</h1><p>${escapeHtml([product.seller, product.service_area].filter(Boolean).join(" · "))}</p>
<p><strong>${escapeHtml(listingTerms(product))}</strong></p>${product.description ? "<p>" + escapeHtml(product.description) + "</p>" : ""}
${linkItems ? `<nav aria-labelledby="seller-links"><h2 id="seller-links">Seller links</h2><ul>${linkItems}</ul></nav>` : ""}</main></html>`);
  } catch {
    res.writeHead(503).end("Couldn’t load this listing. Please try again.");
  }
}
