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

export function publicCatalogueReader(address, businessId) {
  const url = new URL(address);
  const loopback = ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
  if (!z.uuid().safeParse(businessId).success || url.username || url.password || url.search || url.hash ||
      !(url.protocol === "https:" || (loopback && url.protocol === "http:"))) {
    throw new Error("Set a business UUID and a public HTTPS catalogue URL or loopback HTTP URL.");
  }
  return async function load() {
    const response = await fetch(url, {
      headers: { accept: "application/json" }, cache: "no-store", credentials: "omit",
      redirect: "error", signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxBytes) {
      await response.body?.cancel();
      throw new Error("Published catalogue unavailable");
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > maxBytes) throw new Error("Published catalogue too large");
      chunks.push(chunk);
    }
    return parsePublished(Buffer.concat(chunks), businessId);
  };
}
