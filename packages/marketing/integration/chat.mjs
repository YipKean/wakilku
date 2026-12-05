import assert from "node:assert/strict";
import { once } from "node:events";
import { fixture } from "../../business/dist/seed.js";
import { provisionSession } from "../../business/local-session.mjs";
import { createSellerServer } from "../../business/seller-server.mjs";
import { sellerServer } from "../../seller-agent/server.mjs";
import { catalogueReview } from "../../seller-agent/catalogue-review.mjs";
import { publishedCatalogueText } from "../../../apps/telegram/seller-catalogue.mjs";
import { createSellerBot } from "../../../apps/telegram/seller-bot.mjs";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}

// Run against the unpublished fixture left by the outbox replay test.
export async function checkChat(pool, catalogue, storagePath) {
  const api = createSellerServer({ pool });
  const config = { storagePath, origin: await listen(api), shopId: fixture.businessId, productId: fixture.productId };
  const web = sellerServer(null, config);
  try {
    const base = await listen(web);
    const authorization = "Bearer " + await provisionSession(pool, "seller");
    const buyer = "Bearer " + await provisionSession(pool, "buyer");
    let state = await (await fetch(base + "/state")).json();
    const products = async () => (await catalogue.readPublished(config.shopId)).products;
    async function act(action, fields = {}, token = authorization, status = 200) {
      const res = await fetch(base + "/action", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Session": state.sessionId, authorization: token },
        body: JSON.stringify({ action, revision: state.chat.revision, ...fields }),
      });
      const result = await res.json();
      assert.equal(res.status, status, result.error);
      if (res.ok) state = result;
      return result.card;
    }
    await act("turn", { text: "Matcha cookies RM31 per box of 10", online: false });
    await act("review");
    await act("preparePublish", {}, buyer, 409);
    const card = await act("preparePublish");
    assert.match(card.text, /RM31\.00 per box · quantity 10/);
    assert.deepEqual(await products(), []);
    await act("confirmCatalogue", { key: card.key }, buyer, 409);
    await act("reset");
    await act("confirmCatalogue", { key: card.key }, authorization, 409);
    await act("turn", { text: "Matcha cookies RM31 per box of 10", online: false });
    await act("review");
    const { key } = await act("preparePublish");
    const receipt = await act("confirmCatalogue", { key });
    assert.deepEqual(await act("confirmCatalogue", { key }), receipt);
    assert.equal((await products())[0].price_minor, 3100);

    await act("loadCampaign", {}, buyer, 409);
    await act("loadCampaign");
    assert.match(state.campaign.caption, /RM31.00/);
    await act("approveCampaign", { revision: state.campaign.revision });
    const approvedRevision = state.campaign.revision;
    await act("exportCampaign", { revision: approvedRevision });
    assert.match(state.export, /RM31.00/);

    let sent, sequence = 0;
    const chat = { id: 4321, type: "private" };
    const from = { id: chat.id, is_bot: false };
    const bot = createSellerBot({
      token: "123456:" + "x".repeat(32), sellerId: chat.id, catalogue: catalogueReview(config), authorization,
      readCatalogue: page => publishedCatalogueText({ ...config, page }),
      fetchImpl: async (url, init) => {
        if (url.endsWith("/sendMessage")) {
          sent = { ...JSON.parse(init.body), message_id: ++sequence, chat, from: { id: 123456, is_bot: true } };
          return Response.json({ ok: true, result: sent });
        }
        return Response.json({ ok: true, result: true });
      },
    });
    const message = text => bot.handleUpdate({ update_id: ++sequence, message: { message_id: sequence, chat, from, text } });
    const callback = (card, actor = from) => bot.handleUpdate({ update_id: ++sequence, callback_query: {
      id: String(sequence), from: actor, message: card, data: card.reply_markup.inline_keyboard[0][0].callback_data,
    } });
    await message("/withdraw");
    const withdrawal = sent;
    await callback(withdrawal, { ...from, id: 99 });
    assert.equal((await products()).length, 1);
    await callback(withdrawal);
    assert.deepEqual(await products(), []);
    await act("exportCampaign", { revision: approvedRevision }, authorization, 409);
    const sellerProducts = async () => (await (await fetch(config.origin + "/v1/seller/products", {
      headers: { authorization },
    })).json()).data.products;
    const catalogueBefore = await sellerProducts();
    const seedDraft = async () => (await (await fetch(config.origin + "/v1/seller/products/" + fixture.productId, {
      headers: { authorization },
    })).json()).data;
    const seedBefore = await seedDraft();
    for (const text of ["Matcha choco banana", "RM20", "a box", "3 pieces"]) await message(text);
    const localReview = sent;
    await message("/publish");
    assert.match(sent.text, /confirm it before publishing/);
    assert.deepEqual(await sellerProducts(), catalogueBefore);
    await callback(localReview);
    await message("/publish");
    const firstCard = sent;
    assert.match(firstCard.text, /Publish Matcha choco banana/);
    assert.match(firstCard.text, /RM20\.00 per box · quantity 3/);
    await message("/publish");
    const publication = sent;
    assert.equal((await sellerProducts()).length, catalogueBefore.length + 1);
    await callback(firstCard);
    await message("Yes");
    assert.deepEqual(await products(), []);
    await callback(publication);
    assert.match(sent.text, /recorded published/);
    await message("/catalogue");
    assert.match(sent.text, /Matcha choco banana — RM20\.00 per box · quantity per unit 3/);
    const [published] = await products();
    assert.notEqual(published.id, fixture.productId);
    assert.equal(published.price_minor, 2000);
    assert.equal(published.quantity_per_unit, 3);
    assert.equal(published.availability, "unknown");
    assert.deepEqual(published.media, []);
    assert.deepEqual(await seedDraft(), seedBefore);
    await message("/withdraw");
    assert.match(sent.text, /Withdraw Matcha choco banana/);
    await callback(sent);
    assert.deepEqual(await products(), []);
    assert.deepEqual(await seedDraft(), seedBefore);
  } finally {
    await Promise.all([web, api].map(server => new Promise(resolve => server.close(resolve))));
  }
}
