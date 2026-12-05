import { z } from "zod";
import { readFile } from "node:fs/promises";

const maxBytes = 2 * 1024 * 1024;

async function parsePublished(bytes, businessId) {
  // Reuse T1's wire contract, including shop scope and public row validation.
  const { publishedCatalogue } = await import("../business/dist/dto.js");
  const value = JSON.parse(bytes.toString("utf8"));
  return publishedCatalogue(value?.success === true ? value.data : value, businessId);
}

export function publishedFileReader(path, businessId) {
  if (!path || !z.uuid().safeParse(businessId).success) {
    throw new Error("Set a published catalogue file and its business UUID.");
  }
  return async () => {
    const bytes = await readFile(path);
    if (bytes.length > maxBytes) throw new Error("Published catalogue too large");
    return parsePublished(bytes, businessId);
  };
}

function publicAddress(address, businessId) {
  const url = new URL(address);
  const loopback = ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
  if (!z.uuid().safeParse(businessId).success || url.username || url.password || url.search || url.hash ||
      !(url.protocol === "https:" || (loopback && url.protocol === "http:"))) {
    throw new Error("Set a business UUID and a public HTTPS catalogue URL or loopback HTTP URL.");
  }
  return url;
}

async function readPublic(url, accept, limit) {
  const response = await fetch(url, {
    headers: { accept }, cache: "no-store", credentials: "omit",
    redirect: "error", signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > limit ||
      (accept === "image/jpeg" && response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== accept)) {
    await response.body?.cancel();
    throw new Error("Published content unavailable");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > limit) throw new Error("Published content too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function publicCatalogueReader(address, businessId) {
  const url = publicAddress(address, businessId);
  return async () => parsePublished(await readPublic(url, "application/json", maxBytes), businessId);
}

export function publicCoverReader(address, businessId) {
  const { origin } = publicAddress(address, businessId);
  return async (shopId, productId, assetId) => {
    if (shopId !== businessId || !z.uuid().safeParse(productId).success || !z.uuid().safeParse(assetId).success)
      throw new Error("Invalid published cover");
    const url = new URL(`/v1/public/businesses/${shopId}/products/${productId}/photos/${assetId}`, origin);
    return readPublic(url, "image/jpeg", 8 * 1024 * 1024);
  };
}
