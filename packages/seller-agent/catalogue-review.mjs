import { randomUUID, createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { DemoError } from "./turn.mjs";

const editable = ({ name, description, category, price_minor, currency, unit, quantity_per_unit, media, tags, availability }) =>
  ({ name, description, category, price_minor, currency, unit, quantity_per_unit, media, tags, availability });
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const stalePhoto = () => new DemoError(409, "The catalogue draft changed. Send the photo again and review the latest listing.");

function withCover(media, assetId) {
  const firstImage = media.findIndex(item => item.type === "image");
  return [{ type: "image", asset_id: assetId }, ...media.filter((item, i) => i !== firstImage && item.asset_id !== assetId)];
}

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
  let pending, campaigns, proposal, lastPhotoSave, selectedPhotoTarget;
  const reviewSessionId = randomUUID();
  const collection = "/v1/seller/products";
  const ownerPath = id => collection + "/" + id;
  async function call(path, authorization, method = "GET", body, key, uploadRevision) {
    let response, data;
    try {
      response = await fetch(origin + path, {
        method, redirect: "error", signal: AbortSignal.timeout(5000),
        headers: { authorization, ...(uploadRevision
          ? { "content-type": "image/jpeg", "x-draft-revision": String(uploadRevision) }
          : { "content-type": "application/json" }), ...(key && { "idempotency-key": key }) },
        body: uploadRevision ? body : JSON.stringify(body),
      });
      data = await response.json();
    } catch {
      throw new DemoError(502, "Catalogue result unknown. Retry the same action or check the seller workspace.");
    }
    if (!response.ok || data.success !== true)
      throw new DemoError(response.status === 401 ? 401 : 409, "Catalogue rejected this action. Check your session and review the latest revisions.");
    return data.data;
  }

  async function chatProduct(name, authorization, newFields, revision) {
    const { products } = await call(collection, authorization);
    if (!products.every(p => uuid.test(p.id) && p.business_id === shopId) ||
        !products.some(p => p.id === productId)) throw new DemoError(409, "Check the connected seller shop.");
    const normalized = name.trim().toLowerCase();
    const matches = products.filter(p => p.name.trim().toLowerCase() === normalized);
    if (matches.length > 1) throw new DemoError(409, "Several listings have this name. Choose the listing in the seller workspace.");
    if (matches.length) return matches[0].id;
    if (!newFields) return null;
    const key = `telegram-product-${reviewSessionId}-${revision}`;
    const created = await call(collection, authorization, "POST", newFields, key);
    const dto = await import("../business/dist/dto.js");
    const { product, draft } = dto.sellerProductResponse(created, created.product.id, shopId);
    if (!isDeepStrictEqual(editable(draft.data), newFields)) throw new Error("Created draft mismatch");
    return product.id;
  }

  async function readCover(id, media, authorization) {
    const image = media.find(item => item.type === "image");
    if (!image) return;
    try {
      const response = await fetch(origin + ownerPath(id) + "/photos/" + image.asset_id, {
        headers: { authorization, accept: "image/jpeg" }, redirect: "error", signal: AbortSignal.timeout(5000),
      });
      if (response.status === 204) return; // Legacy catalogue media have a reference only.
      if (!response.ok || response.headers.get("content-type") !== "image/jpeg") throw new Error();
      const parts = [];
      let size = 0;
      for await (const part of response.body) {
        size += part.length;
        if (size > 8 * 1024 * 1024) throw new Error();
        parts.push(part);
      }
      const bytes = Buffer.concat(parts);
      if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) throw new Error();
      return bytes;
    } catch {
      throw new DemoError(409, "Could not preview the reviewed cover. Send /publish to review again.");
    }
  }

  return {
    close() { campaigns?.close(); },
    async photoTarget(authorization, name) {
      const actor = sessionKey(authorization);
      const dto = await import("../business/dist/dto.js");
      selectedPhotoTarget = null;
      const targetId = await chatProduct(name, authorization).catch(error => {
        if (error instanceof DemoError) return null; // The chat can still preview a private photo.
        throw error;
      });
      if (!targetId) return null;
      const { draft } = dto.sellerProductResponse(await call(ownerPath(targetId), authorization), targetId, shopId);
      if (name.trim().toLowerCase() !== draft.data.name.trim().toLowerCase()) return null;
      const ownSave = lastPhotoSave?.productId === targetId && lastPhotoSave.actor === actor && lastPhotoSave.revision === draft.revision &&
        isDeepStrictEqual(lastPhotoSave.fields, editable(draft.data));
      selectedPhotoTarget = { productId: targetId, draftRevision: draft.revision, baseMedia: ownSave ? lastPhotoSave.baseMedia : draft.data.media, actor };
      return selectedPhotoTarget;
    },
    async stagePhoto(authorization, target, bytes, key) {
      const actor = sessionKey(authorization);
      if (!target || target !== selectedPhotoTarget || target.actor !== actor || !uuid.test(key) ||
          !Number.isSafeInteger(target.draftRevision) || target.draftRevision < 1)
        throw stalePhoto();
      const data = await call(ownerPath(target.productId) + "/photos", authorization, "POST", bytes, key, target.draftRevision);
      if (!uuid.test(data?.asset_id) || data.draft_revision !== target.draftRevision) throw stalePhoto();
      const cover = { productId: target.productId, draftRevision: target.draftRevision, assetId: data.asset_id };
      proposal = { ...cover, actor, baseMedia: target.baseMedia };
      return cover;
    },
    async campaign(input, authorization) {
      sessionKey(authorization);
      const dto = await import("../business/dist/dto.js");
      const { product } = dto.sellerProductResponse(await call(ownerPath(productId), authorization), productId, shopId);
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
    async prepare(state, action, authorization, { previewCover = false, matchChatProduct = false } = {}) {
      pending = null;
      const actor = sessionKey(authorization);
      if (!["publish", "withdraw"].includes(action) || state.pendingEdit)
        throw new DemoError(409, "Finish or cancel the pending edit first.");
      const dto = await import("../business/dist/dto.js");
      let targetId = productId;
      const [item] = state.options;
      if (action === "publish") {
        if (state.options.length !== 1)
          throw new DemoError(409, "Publication needs one product in the chat draft.");
        if (!state.reviewed || !state.ready)
          throw new DemoError(409, "Review the complete chat draft and confirm it before publishing.");
        if (item.weightGrams || item.approximate || !item.quantity)
          throw new DemoError(409, "This catalogue supports an exact piece count per selling unit. It cannot publish a weight or estimated count yet.");
        if (matchChatProduct) targetId = await chatProduct(item.name, authorization, {
          name: item.name, price_minor: item.priceSen, unit: item.unit, quantity_per_unit: item.quantity,
          currency: "MYR", description: "", category: "", tags: [], media: [], availability: "unknown",
        }, state.revision);
      } else if (matchChatProduct && item) {
        if (state.options.length !== 1) throw new DemoError(409, "Choose one listing to withdraw in the seller workspace.");
        targetId = await chatProduct(item.name, authorization);
        if (!targetId) throw new DemoError(409, "There is no catalogue listing with this name to withdraw.");
      }
      const current = dto.sellerProductResponse(await call(ownerPath(targetId), authorization), targetId, shopId);
      let draft = current.draft;
      if (action === "publish") {
        if (item.name.trim().toLowerCase() !== draft.data.name.trim().toLowerCase())
          throw new DemoError(409, `Your chat draft is “${item.name}”. The catalogue draft is “${draft.data.name}”. Check the listing in the seller workspace before publishing.`);
        if (current.product.status === "published")
          throw new DemoError(409, "Review and confirm withdrawal before replacing a published listing.");
        const fields = { ...editable(draft.data), price_minor: item.priceSen, unit: item.unit, quantity_per_unit: item.quantity };
        const cover = item.coverPhoto;
        if (cover?.local) throw new DemoError(409, "This photo is only in your private chat draft. Send it again for the connected product before publishing.");
        const ownSave = lastPhotoSave?.productId === targetId && lastPhotoSave.actor === actor && lastPhotoSave.revision === draft.revision &&
          isDeepStrictEqual(lastPhotoSave.fields, editable(draft.data));
        if (cover) {
          if (proposal?.actor !== actor || cover.productId !== targetId || proposal.assetId !== cover.assetId ||
              cover.draftRevision !== proposal.draftRevision || (draft.revision !== cover.draftRevision && !ownSave))
            throw stalePhoto();
          fields.media = cover.removed ? proposal.baseMedia : withCover(proposal.baseMedia, cover.assetId);
        } else if (ownSave) {
          // The seller cleared their chat draft after preparing a private catalogue change.
          fields.media = lastPhotoSave.baseMedia;
        }
        if (!isDeepStrictEqual(fields, editable(draft.data))) {
          if (cover || ownSave) lastPhotoSave = { productId: targetId, actor, revision: draft.revision + 1, fields,
            baseMedia: cover ? proposal.baseMedia : lastPhotoSave.baseMedia };
          draft = dto.draftResponse(await call(ownerPath(targetId) + "/draft", authorization, "PUT",
            { draft_revision: draft.revision, fields }), targetId, shopId);
          if (!isDeepStrictEqual(fields, editable(draft.data))) throw new Error("Draft mismatch");
        }
      }
      const revisions = { expected_revision: current.product.revision, draft_revision: draft.revision };
      const card = dto.reviewResponse(await call("/v1/products/" + targetId + "/review", authorization, "POST", { action, ...revisions }), shopId);
      const fields = editable(action === "publish" ? draft.data : current.product);
      if (card.product_id !== targetId || card.action !== action || card.expected_revision !== revisions.expected_revision ||
          card.draft_revision !== revisions.draft_revision || !isDeepStrictEqual(fields, editable(card.fields)))
        throw new Error("Review mismatch");
      const key = randomUUID();
      const coverJpeg = previewCover && action === "publish" ? await readCover(targetId, card.fields.media, authorization) : undefined;
      pending = { key, actor, card, revisions, revision: state.revision };
      return { key, action, text: describe(card), revision: state.revision, ...(coverJpeg && { coverJpeg }) };
    },
    async confirm(state, key, authorization) {
      const review = pending;
      if (!review || review.key !== key || sessionKey(authorization) !== review.actor ||
          state.revision !== review.revision || state.pendingEdit ||
          (review.card.action === "publish" && !state.reviewed))
        throw new DemoError(409, "Review the latest catalogue change first.");
      const { action, approval_id, product_id } = review.card;
      const dto = await import("../business/dist/dto.js");
      const result = dto.confirmationResponse(await call("/v1/products/" + product_id + (action === "publish" ? "/publish" : "/unpublish"),
        authorization, "POST", { ...review.revisions, approval_id, confirmed: true }, key), product_id, shopId, action);
      if (result.revision !== review.revisions.expected_revision + 1 ||
          !isDeepStrictEqual(editable(result), editable(review.card.fields))) throw new Error("Confirmation mismatch");
      if (action === "publish") lastPhotoSave = undefined;
      return { text: `Catalogue recorded ${result.status} · ${result.name} · revision ${result.revision}.` };
    },
  };
}
