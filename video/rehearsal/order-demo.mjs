import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { localPool } from '../../packages/business/dist/database.js';
import { fixture } from '../../packages/business/dist/seed.js';
import { provisionSession } from '../../packages/business/local-session.mjs';
import { createSellerServer } from '../../packages/business/seller-server.mjs';
import { catalogueReview } from '../../packages/seller-agent/catalogue-review.mjs';
import { createSellerBot } from '../../apps/telegram/seller-bot.mjs';
import { sellerOrderReader } from '../../apps/telegram/seller-orders.mjs';

const pool=localPool();
const scratch=await mkdtemp(join(tmpdir(),'ah-bakes-order-film-'));
const { businessId, productId }=fixture;
const requests='/v1/seller/order-requests';
const capture={ fixture:'Ah Bakes', transport:'Telegram Bot API simulated locally; real messages and buttons from the application. The film-only read adapter maps seller-authorized order requests to the bot summary format.', telegram:[] };
let web, service;
const listen=async server=>{server.listen(0,'127.0.0.1');await once(server,'listening');return 'http://127.0.0.1:'+server.address().port};
const close=async server=>{if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}};
async function request(origin,path,{body,headers={}}={}) {
  const r=await fetch(origin+path,{method:body?'POST':'GET',headers:{...(body?{origin,'content-type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined,redirect:'error'});
  const result=await r.json();
  assert.equal(r.status,200, path+' '+JSON.stringify(result));
  return {data:result.data,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
try {
  // The real storefront seeds its standard fixture: only allow an empty disposable database.
  assert.equal((await pool.query("select to_regclass('public.businesses') as rel")).rows[0].rel,null);
  const placeholder=createServer();const webOrigin=await listen(placeholder);await close(placeholder);
  const port=new URL(webOrigin).port;
  web=spawn(process.execPath,[fileURLToPath(new URL('../../apps/local-storefront/server.mjs',import.meta.url))],{cwd:scratch,env:{
    PATH:process.env.PATH,DATABASE_URL:process.env.DATABASE_URL,FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',
    WAKILKU_OPERATOR_REHEARSAL:'yes',WAKILKU_STOREFRONT_PORT:port,WAKILKU_PROVIDER_ENV:'/dev/null',
  },stdio:['ignore','pipe','inherit']});
  const ready=await Promise.race([once(web.stdout,'data'),once(web,'exit').then(()=>{throw Error('storefront failed to start')}),delay(20000,undefined,{ref:false}).then(()=>{throw Error('storefront startup timeout')})]); assert.ok(ready);
  const code=(await readFile(join(scratch,'.local','owner-code'),'utf8')).trim();
  const {cookie:owner}=await request(webOrigin,'/api/login',{body:{code}});
  const {data:claim}=await request(webOrigin,'/api/setup/claim',{body:{},headers:{cookie:owner}});
  assert.equal(claim.claimed,true);assert.equal(claim.business_id,businessId);
  const shop='/api/shops/'+businessId;
  let {data:before}=await request(webOrigin,shop);assert.equal(before.products.length,0);
  capture.setup={business:before.businesses[0].name,area:before.businesses[0].service_area,claimed:claim.claimed,shown_product_count:before.products.length,shop_preprovisioned:true};
  service=createSellerServer({pool});
  const api=await listen(service),authorization='Bearer '+await provisionSession(pool,'seller');
  const sessionFile=join(scratch,'bot.curl');
  await writeFile(sessionFile,'header = "Authorization: '+authorization+'"\n',{mode:0o600});

  // Only the film uses this adapter. Main does not natively expose the bot's window/count shape.
  const readOrders=sellerOrderReader({WAKILKU_SELLER_SESSION_FILE:sessionFile,WAKILKU_SELLER_ORIGIN:api,WAKILKU_SELLER_SHOP_ID:businessId,WAKILKU_SELLER_ORDERS_PATH:requests}, async(url,options)=>{
    assert.equal(url.origin,api);assert.equal(url.pathname,requests);
    const response=await fetch(api+requests,options);if(!response.ok)return response;
    const {data}=await response.json();
    const from=url.searchParams.get('from'),until=url.searchParams.get('until');
    const rows=data.order_requests.filter(row=>row.business_id===businessId && row.created_at>=from && row.created_at<until)
      .sort((a,b)=>b.created_at.localeCompare(a.created_at));
    const orders=rows.slice(0,10).map(row=>({order_id:row.id,business_id:row.business_id,total_sen:row.total_minor,currency:row.currency,placed_at:row.created_at}));
    return Response.json({success:true,data:{business_id:businessId,from,until,count:rows.length,orders}});
  });
  let last,sequence=0;
  const chat={id:4321,type:'private'},from={id:chat.id,is_bot:false};
  const bot=createSellerBot({token:'123456:'+'x'.repeat(32),sellerId:chat.id,authorization,catalogue:catalogueReview({origin:api,shopId:businessId,productId}),readOrders,
    fetchImpl:async(url,options)=>{
      const op=new URL(url).pathname.split('/').pop();
      // Simulated transport never sends credentials, updates or messages to Telegram.
      if(op==='sendMessage'){
        const outgoing=JSON.parse(options.body);
        last={...outgoing,message_id:++sequence,chat,from:{id:123456,is_bot:true}};
        capture.telegram.push({direction:'bot',text:last.text,buttons:last.reply_markup?.inline_keyboard?.flat().map(b=>b.text)??[]});
        return Response.json({ok:true,result:last});
      }
      assert.equal(op,'answerCallbackQuery');return Response.json({ok:true,result:true});
    }});
  async function say(text){capture.telegram.push({direction:'seller',text});await bot.handleUpdate({update_id:++sequence,message:{message_id:sequence,chat,from,text}})}
  async function tap(card){const b=card.reply_markup?.inline_keyboard?.[0]?.[0];assert.ok(b,card.text);capture.telegram.push({direction:'seller',button:b.text});await bot.handleUpdate({update_id:++sequence,callback_query:{id:String(sequence),from,message:card,data:b.callback_data}})}
  await say('Matcha cookies RM28 per box of 10');await tap(last);
  await say('/publish');const review=last;assert.match(review.text,/Publish Matcha Cookies\?/);
  assert.equal((await request(webOrigin,shop)).data.products.length,0);
  await tap(review);assert.match(last.text,/recorded published/);
  const {data:catalogue}=await request(webOrigin,shop);const [product]=catalogue.products;
  assert.equal(product.id,productId);assert.equal(product.price_minor,2800);assert.equal(product.quantity_per_unit,10);
  capture.published={name:product.name,price_sen:product.price_minor,pack:product.quantity_per_unit,unit:product.unit,revision:product.revision,shop:catalogue.businesses[0].name};
  const {cookie:guest}=await request(webOrigin,shop+'/buyer-session',{body:{}});
  const headers={cookie:guest,'idempotency-key':randomUUID()};
  const body={product_id:product.id,expected_revision:product.revision,quantity:1,confirmed:true};
  const {data:order}=await request(webOrigin,shop+'/orders',{body,headers});
  const {data:repeat}=await request(webOrigin,shop+'/orders',{body,headers});
  assert.deepEqual(repeat,order);assert.equal(order.status,'requested');assert.equal(order.total_minor,2800);
  assert.deepEqual((await request(webOrigin,shop+'/orders/'+order.id,{headers:{cookie:guest}})).data,order);
  assert.deepEqual((await request(webOrigin,'/api/orders',{headers:{cookie:owner}})).data.order_requests,[order]);
  await say('/orders');assert.ok(last.text.includes(order.id),last.text);assert.match(last.text,/Buyer orders placed · 1/);assert.match(last.text,/RM28.00/);
  capture.buyer=order;capture.seller_report=last.text;capture.replay={submissions:2,matching_receipts:repeat.id===order.id,stored_requests:1,after_replay_id:repeat.id};
  const output=process.env.WAKILKU_ORDER_DEMO_OUTPUT || join(tmpdir(),'wakilku-order-rehearsal-'+order.id+'.json');
  await writeFile(output,JSON.stringify(capture,null,2)+'\n',{flag:'wx'});
  console.log('Saved rehearsal transcript to '+output);
  console.log('Verified Telegram publication and storefront buyer submission twice. One saved request.\n'+last.text);
} finally {
  if(web && web.exitCode===null){const done=once(web,'exit');web.kill();await done}
  await close(service);await pool.end();await rm(scratch,{recursive:true,force:true});
}
