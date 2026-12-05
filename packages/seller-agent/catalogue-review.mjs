import { randomUUID, createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { DemoError } from "./turn.mjs";

const editable = ({ name, description, category, price_minor, currency, unit, quantity_per_unit, media, tags, availability }) =>
  ({ name, description, category, price_minor, currency, unit, quantity_per_unit, media, tags, availability });

function sessionKey(authorization) {
  if (!/^Bearer [a-f0-9]{64}$/.test(authorization)) throw new DemoError(401, "Enter a valid T1 seller session token.");
  return createHash("sha256").update(authorization).digest("hex");
}

export function catalogueConfig(env = process.env) {
  const { WAKILKU_SELLER_PRODUCT_ID: productId, WAKILKU_SELLER_SHOP_ID: shopId,
    WAKILKU_SELLER_ORIGIN: origin = "http://127.0.0.1:8790" } = env;
  if (!productId && !shopId) return null;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  if (!uuid.test(productId) || !uuid.test(shopId) || !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin))
    throw new Error("Configure the local T1 origin, shop and product together.");
  return { origin, productId, shopId, storagePath: env.WAKILKU_CAMPAIGN_DB };
}

function describe(card) {
  const f = card.fields;
  const sen = String(f.price_minor).padStart(3, "0");
  const price = `RM${sen.slice(0, -2)}.${sen.slice(-2)} per ${f.unit} · quantity ${f.quantity_per_unit}`;
  return [
    `${card.action === "publish" ? "Publish" : "Withdraw"} ${f.name}?`,
    price, f.availability.replaceAll("_", " "), f.description, f.category,
    `Tags · ${JSON.stringify(f.tags)}`,
    ...f.media.map(item => `${item.type} · ${item.asset_id}`),
    `Shop · ${f.business_id}`, `Product · ${f.id}`,
    `Product revision ${card.expected_revision} · draft revision ${card.draft_revision}`,
    `Expires ${card.expires_at}`,
  ].join("\n");
}

// One private instance per browser session or mapped Telegram seller.
export function catalogueReview({ origin, productId, shopId, storagePath }) {
  let pending, campaigns;
  const ownerPath = "/v1/seller/products/" + productId;
  const commandPath = "/v1/products/" + productId;
  async function call(path, authorization, method = "GET", body, key) {
    let response, data;
    try {
      response = await fetch(origin + path, {
        method, redirect: "error", signal: AbortSignal.timeout(5000),
        headers: { authorization, "content-type": "application/json", ...(key && { "idempotency-key": key }) },
        body: JSON.stringify(body),
      });
      data = await response.json();
    } catch {
      throw new DemoError(502, "Catalogue result unknown. Retry the same action or check the seller workspace.");
    }
    if (!response.ok || data.success !== true)
      throw new DemoError(response.status === 401 ? 401 : 409, "Catalogue rejected this action. Check your session and review the latest revisions.");
    return data.data;
  }

  return {
    close() { campaigns?.close(); },
    async campaign(input, authorization) {
      sessionKey(authorization);
      const dto = await import("../business/dist/dto.js");
      const { product } = dto.sellerProductResponse(await call(ownerPath, authorization), productId, shopId);
      if (!campaigns) {
        const { campaignEventHandler } = await import("../marketing/catalogue-events.mjs");
        campaigns = campaignEventHandler(shopId, {
          readPublished: () => call("/v1/public/businesses/" + shopId + "/catalogue", ""),
        }, { storagePath });
      }
      const { draft } = await campaigns.refresh(productId, product.revision);
      if (!draft) throw new DemoError(409, "This listing is hidden. Publish it before preparing a campaign.");
      const manager = campaigns.getCampaign(productId);
      const { action, revision, caption, script, imageIds } = input;
      const result = { campaign: draft, campaignTitle: product.name };
      if (action === "editCampaign") result.campaign = manager.edit(revision, { caption, script, imageIds });
      if (action === "approveCampaign") result.campaign = manager.approve(revision);
      if (action === "exportCampaign") result.export = manager.export(revision);
      return result;
    },
    async prepare(state, action, authorization) {
      pending = null;
      const actor = sessionKey(authorization);
      if (!["publish", "withdraw"].includes(action) || state.pendingEdit)
        throw new DemoError(409, "Finish or cancel the pending edit first.");
      const dto = await import("../business/dist/dto.js");
      const current = dto.sellerProductResponse(await call(ownerPath, authorization), productId, shopId);
      let draft = current.draft;
      if (action === "publish") {
        if (current.product.status === "published")
          throw new DemoError(409, "Review and confirm withdrawal before replacing a published listing.");
        const [item] = state.options;
        if (!state.reviewed || !state.ready || state.options.length !== 1 || item.weightGrams || item.approximate ||
            !item.quantity || item.name.trim().toLowerCase() !== draft.data.name.trim().toLowerCase())
          throw new DemoError(409, "Confirm one draft with the configured product name and an exact selling unit and count. Weighted or estimated quantities need a richer catalogue record.");
        const fields = { ...editable(draft.data), price_minor: item.priceSen, unit: item.unit, quantity_per_unit: item.quantity };
        if (!isDeepStrictEqual(fields, editable(draft.data))) {
          draft = dto.draftResponse(await call(ownerPath + "/draft", authorization, "PUT",
            { draft_revision: draft.revision, fields }), productId, shopId);
          if (!isDeepStrictEqual(fields, editable(draft.data))) throw new Error("Draft mismatch");
        }
      }
      const revisions = { expected_revision: current.product.revision, draft_revision: draft.revision };
      const card = dto.reviewResponse(await call(commandPath + "/review", authorization, "POST", { action, ...revisions }), shopId);
      const fields = editable(action === "publish" ? draft.data : current.product);
      if (card.product_id !== productId || card.action !== action || card.expected_revision !== revisions.expected_revision ||
          card.draft_revision !== revisions.draft_revision || !isDeepStrictEqual(fields, editable(card.fields)))
        throw new Error("Review mismatch");
      const key = randomUUID();
      pending = { key, actor, card, revisions, revision: state.revision };
      return { key, action, text: describe(card), revision: state.revision };
    },
    async confirm(state, key, authorization) {
      const review = pending;
      if (!review || review.key !== key || sessionKey(authorization) !== review.actor ||
          state.revision !== review.revision || state.pendingEdit ||
          (review.card.action === "publish" && !state.reviewed))
        throw new DemoError(409, "Review the latest catalogue change first.");
      const { action, approval_id } = review.card;
      const dto = await import("../business/dist/dto.js");
      const result = dto.confirmationResponse(await call(commandPath + (action === "publish" ? "/publish" : "/unpublish"),
        authorization, "POST", { ...review.revisions, approval_id, confirmed: true }, key), productId, shopId, action);
      if (result.revision !== review.revisions.expected_revision + 1 ||
          !isDeepStrictEqual(editable(result), editable(review.card.fields))) throw new Error("Confirmation mismatch");
      return { text: `Catalogue recorded ${result.status} · ${result.name} · revision ${result.revision}.` };
    },
  };
}
