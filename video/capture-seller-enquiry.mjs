import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {seedCatalogue} from '../packages/buyer-agent/catalogue.mjs';
import {createBuyerServer} from '../packages/buyer-agent/server.mjs';
import {createSellerBot as createContact} from '../packages/buyer-agent/seller-bot.mjs';
import {runBuyerJourney} from '../packages/buyer-agent/integration/submission-journey.mjs';
import {createEnquiryReceiver} from '../packages/seller-agent/enquiries.mjs';
import {openSellerInbox} from '../packages/seller-agent/enquiry-inbox.mjs';
import {createSellerBot} from '../apps/telegram/seller-bot.mjs';

const mode = process.argv[2] ?? '--check';
assert.ok(['--check', '--write', '--prepare-telegram'].includes(mode), 'Choose --check, --write or --prepare-telegram');
let keepInbox = false;
const captureFile = new URL('./src/seller-enquiry.json', import.meta.url);
const catalogue = await seedCatalogue({cookieVariants: true});
const product = catalogue.products.find(p => p.name === 'Matcha Crinkle Cookies');
assert.deepEqual([product.price_minor, product.quantity_per_unit], [2200, 6]);
const dir = await mkdtemp(join(tmpdir(), 'wakilku-recording-'));
const dbPath = join(dir, 'enquiries.sqlite');
const load = () => catalogue;
const receiver = createEnquiryReceiver({shopId: product.business_id, dbPath, catalogue: load});
const inbox = openSellerInbox(dbPath);
const address = await receiver.listen();
const contact = createContact({WAKILKU_SELLER_BOT_URL: 'http://127.0.0.1:' + address.port + '/enquiries',
  WAKILKU_SELLER_BOT_BUSINESS_ID: product.business_id});
let enquiry;
const buyer = createBuyerServer({load, publicOrigin: '', log: () => {}, bot: {
  ...contact, async send(payload) { enquiry = {...payload}; return contact.send(payload); },
}});
try {
  buyer.listen(0, '127.0.0.1');
  await once(buyer, 'listening');
  // A fixed fictional rehearsal ID lets repeat takes verify the same script in a fresh database.
  const receipt = await runBuyerJourney({mcpUrl: 'http://127.0.0.1:' + buyer.address().port + '/mcp',
    productId: product.id, query: product.name, requestId: '9ea68af1-b935-4352-a667-8047a31ad71d'});
  const scope = {businessId: product.business_id};
  const {entries} = inbox.list(scope);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].request_id, receipt.request_id);
  const messages = [];
  const sellerId = 101;
  const command = '/enquiries';
  const bot = createSellerBot({token: '123:' + 'x'.repeat(32), sellerId,
    readEnquiries: before => inbox.list(scope, before),
    async fetchImpl(url, options) {
      assert.equal(new URL(url).pathname.split('/').at(-1), 'sendMessage');
      const body = JSON.parse(options.body);
      assert.equal(body.chat_id, sellerId);
      messages.push(body.text);
      return Response.json({ok: true, result: {message_id: 2, chat: {id: sellerId}}});
    },
  });
  await bot.handleUpdate({update_id: 1, message: {message_id: 1, chat: {id: sellerId, type: 'private'},
    from: {id: sellerId, is_bot: false}, text: command}});
  assert.equal(messages.length, 1);
  assert.ok(messages[0].includes(receipt.request_id) && messages[0].includes(product.id));
  const capture = {product: product.name, enquiry, command, createdAt: entries[0].created_at, telegramText: messages[0]};
  if (mode === '--write') {
    await writeFile(captureFile, JSON.stringify(capture, null, 2) + '\n');
  } else {
    const saved = JSON.parse(await readFile(captureFile));
    assert.deepEqual({...capture, createdAt: saved.createdAt,
      telegramText: capture.telegramText.replace(capture.createdAt, saved.createdAt)}, saved);
  }
  console.log(command + '\n' + messages[0]);
  if (mode === '--prepare-telegram') {
    // Quote the private inbox path even when TMPDIR contains spaces or apostrophes.
    const quotedPath = "'" + dbPath.replaceAll("'", "'\"'\"'") + "'";
    console.log('To film the seller on Telegram, run from the repository root with your dedicated recording bot credentials already exported:');
    console.log('WAKILKU_ENQUIRY_DB=' + quotedPath + ' WAKILKU_ENQUIRY_SHOP_ID=' + product.business_id +
      ' node apps/telegram/seller-bot.mjs --start');
    keepInbox = true;
  }
} finally {
  if (buyer.listening) await new Promise(resolve => buyer.close(resolve));
  await receiver.close();
  inbox.close();
  if (!keepInbox) await rm(dir, {recursive: true, force: true});
}
