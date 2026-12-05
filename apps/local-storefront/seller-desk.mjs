import { randomUUID } from "node:crypto";
import { editableKeys } from "../../packages/business/dist/model.js";
import {
  sellerProductResponse,
  draftResponse,
} from "../../packages/business/dist/dto.js";

import { createConversation } from "../../packages/seller-agent/conversation.mjs";
import { sellerTurn, DemoError } from "../../packages/seller-agent/turn.mjs";
import { catalogueReview } from "../../packages/seller-agent/catalogue-review.mjs";
import { createProvider } from "../../packages/seller-agent/openai.mjs";
export { DemoError, createProvider };

function checkInput(input, keys) {
  if (!input || Object.keys(input).sort().join(",") !== keys.sort().join(","))
    throw new DemoError(400, "invalid_desk_action");
}

export function sellerDesk({ origin, productId, shopId, actorId, provider }) {
  const chat = createConversation();
  const catalogue = catalogueReview({ origin, productId, shopId });
  const messages = [];
  const conversationId = randomUUID();
  let initialized = false,
    busy = false,
    baseRevision,
    card,
    receipt;
  async function read(path, authorization) {
    const res = await fetch(origin + path, {
      headers: { authorization },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new DemoError(res.status, "desk_read_failed");
    return (await res.json()).data;
  }
  function loadListing(listing) {
    const p = listing.draft.data;
    chat.replace([
      {
        name: p.name,
        priceSen: p.price_minor,
        unit: p.unit,
        quantity: p.quantity_per_unit,
      },
    ]);
    baseRevision = listing.draft.revision;
    initialized = true;
    card = null;
    receipt = null;
  }
  return {
    async request(context, authorization, input) {
      if (context.actorId !== actorId || context.businessId !== shopId)
        throw new DemoError(403, "forbidden");
      if (busy) throw new DemoError(409, "desk_busy");
      busy = true;
      try {
        const ownerPath = "/v1/seller/products/" + productId;
        let [raw, profile] = await Promise.all([
          read(ownerPath, authorization),
          read("/v1/seller/business/profile", authorization),
        ]);
        let listing = sellerProductResponse(raw, productId, shopId);
        if (profile.business.id !== shopId)
          throw new DemoError(403, "forbidden");
        if (!initialized) {
          loadListing(listing);
          messages.push({ role: "assistant", text: chat.view().reply });
        }
        if (input !== undefined) {
          const state = chat.view();
          if (input?.revision !== state.revision)
            throw new DemoError(409, "revision_conflict");
          switch (input.action) {
            case "turn":
              checkInput(input, ["action", "revision", "questionId", "text"]);
              await sellerTurn(chat, provider, {
                revision: state.revision,
                questionId: input.questionId,
                text: input.text,
                online: Boolean(provider),
              });
              messages.push(
                { role: "user", text: input.text.trim() },
                { role: "assistant", text: chat.view().reply }
              );
              if (messages.length > 60)
                messages.splice(0, messages.length - 60);
              card = null;
              break;
            case "review":
              checkInput(input, ["action", "revision"]);
              if (state.pendingEdit || !state.ready || state.reviewed)
                throw new DemoError(409, "revision_conflict");
              chat.review(state.revision);
              card = null;
              break;
            case "save": {
              checkInput(input, ["action", "revision"]);
              const [option] = state.options;
              if (
                !state.ready ||
                state.pendingEdit ||
                state.options.length !== 1 ||
                option.weightGrams ||
                option.approximate ||
                !option.quantity
              )
                throw new DemoError(409, "desk_incomplete");
              if (baseRevision !== listing.draft.revision)
                throw new DemoError(409, "desk_stale");
              const fields = Object.fromEntries(
                editableKeys.map((key) => [key, listing.draft.data[key]])
              );
              const changes = {
                name: option.name,
                price_minor: option.priceSen,
                unit: option.unit,
                quantity_per_unit: option.quantity,
              };
              if (
                Object.entries(changes).some(
                  ([key, value]) => fields[key] !== value
                )
              ) {
                const response = await fetch(origin + ownerPath + "/draft", {
                  method: "PUT",
                  headers: {
                    authorization,
                    "content-type": "application/json",
                  },
                  body: JSON.stringify({
                    draft_revision: baseRevision,
                    fields: { ...fields, ...changes },
                  }),
                  signal: AbortSignal.timeout(5000),
                });
                if (!response.ok)
                  throw new DemoError(response.status, "desk_stale");
                listing.draft = draftResponse(
                  (await response.json()).data,
                  productId,
                  shopId
                );
                baseRevision = listing.draft.revision;
              }
              card = null;
              receipt = null;
              break;
            }
            case "reload":
              checkInput(input, ["action", "revision"]);
              loadListing(listing);
              messages.splice(0, messages.length, {
                role: "assistant",
                text: chat.view().reply,
              });
              break;
            case "prepare":
              checkInput(input, ["action", "revision", "operation"]);
              if (profile.business.status !== "published")
                throw new DemoError(409, "desk_first_release");
              if (!["publish", "withdraw"].includes(input.operation))
                throw new DemoError(400, "invalid_desk_action");
              if (
                input.operation === "publish" &&
                baseRevision !== listing.draft.revision
              )
                throw new DemoError(409, "desk_stale");
              card = await catalogue.prepare(
                state,
                input.operation,
                authorization
              );
              break;
            case "confirm":
              checkInput(input, ["action", "revision", "key", "confirmed"]);
              if (
                input.confirmed !== true ||
                !input.key ||
                (input.key !== card?.key && input.key !== receipt?.key)
              )
                throw new DemoError(409, "invalid_or_expired_approval");
              const result = await catalogue.confirm(
                state,
                input.key,
                authorization
              );
              receipt = { key: input.key, text: result.text };
              card = null;
              break;
            default:
              throw new DemoError(400, "invalid_desk_action");
          }
          if (["prepare", "confirm"].includes(input.action)) {
            listing = sellerProductResponse(
              await read(ownerPath, authorization),
              productId,
              shopId
            );
            baseRevision = listing.draft.revision;
          }
        }
        return {
          shop: {
            id: shopId,
            name: profile.business.name,
            status: profile.business.status,
          },
          listing: {
            name: listing.draft.data.name,
            id: productId,
            draftRevision: listing.draft.revision,
            status: listing.product.status,
            revision: listing.product.revision,
          },
          chat: chat.view(),
          messages: messages.slice(),
          conversationId,
          card: card ?? null,
          receipt: receipt?.text ?? null,
        };
      } finally {
        busy = false;
      }
    },
  };
}
