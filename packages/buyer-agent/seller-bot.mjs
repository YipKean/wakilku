import { createRequire } from "node:module";
import { z } from "zod";

const require = createRequire(import.meta.url);
const maxResponseBytes = 4096;

async function sendEnquiry(url, enquiry) {
  const { request_id, business_id, product_id, topic } = enquiry;
  const receipt = { request_id, product_id, topic };
  try {
    const response = await fetch(url, {
      method: "POST", redirect: "error", credentials: "omit", cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": request_id },
      body: JSON.stringify(enquiry), signal: AbortSignal.timeout(4000),
    });
    if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxResponseBytes) {
      await response.body?.cancel();
      return { status: response.status === 409 ? "conflict" : "unconfirmed", ...receipt };
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > maxResponseBytes) return { status: "unconfirmed", ...receipt };
      chunks.push(chunk);
    }
    const ack = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (ack.status === "accepted" && typeof ack.request_id === "string" && ack.request_id.toLowerCase() === request_id.toLowerCase() &&
        ack.business_id === business_id && ack.product_id === product_id) {
      return { status: "acknowledged", ...receipt };
    }
  } catch { /* An unknown delivery outcome can be retried with the original request ID. */ }
  return { status: "unconfirmed", ...receipt };
}

export function createSellerBot(env = process.env) {
  const address = env.WAKILKU_SELLER_BOT_URL;
  const businessId = env.WAKILKU_SELLER_BOT_BUSINESS_ID;
  if (!address && !businessId) return undefined;
  const url = new URL(address);
  const { safeExternalUrl } = require("../business/profile-links.mjs");
  const loopback = url.protocol === "http:" && ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
  if (!z.uuid().safeParse(businessId).success || url.username || url.password || url.hash || url.search ||
      (!loopback && !safeExternalUrl(address))) throw new Error("Invalid shop-bound seller bot configuration");

  const pending = new Map();
  const recent = new Map();
  return {
    businessId,
    async send(enquiry) {
      const { request_id, product_id, topic } = enquiry;
      if (enquiry.business_id !== businessId) return { status: "unconfigured", product_id };
      const binding = JSON.stringify(enquiry);
      const active = pending.get(request_id);
      const cached = recent.get(request_id);
      const existing = active ?? cached;
      if (existing && existing.binding !== binding) {
        return { status: "conflict", request_id, product_id, topic };
      }
      if (active) return active.result;
      if (cached && cached.result.status !== "unconfirmed") return cached.result;
      if (pending.size >= 256) return { status: "unconfirmed", request_id, product_id, topic };
      const entry = { binding, result: sendEnquiry(url, enquiry) };
      pending.set(request_id, entry);
      try {
        const receipt = await entry.result;
        // The receiving bot must also deduplicate the ID durably across process restarts.
        recent.delete(request_id);
        if (recent.size >= 512) recent.delete(recent.keys().next().value);
        recent.set(request_id, { binding, result: receipt });
        return receipt;
      } finally {
        pending.delete(request_id);
      }
    },
  };
}
