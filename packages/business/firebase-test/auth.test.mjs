import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {Pool,localPool,migrate} from '../dist/database.js'
import {seed,fixture} from '../dist/seed.js'
import {createFirebaseSellerAuth,provisionFirebaseSellerMapping} from '../firebase-seller-auth.mjs'
import {createSellerServer} from '../seller-server.mjs'
import {tokenHash} from '../local-session.mjs'

const projectId='demo-wakilku'
async function google(sub) {
  const jwt=[{alg:'none',typ:'JWT'},{sub,email:`${sub}@wakilku.example`,email_verified:true,name:'WakilKu Demo Seller'}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.'
  const response=await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake-key`,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({postBody:new URLSearchParams({id_token:jwt,providerId:'google.com'}).toString(),requestUri:'http://localhost',returnSecureToken:true,tenantId:undefined})})
  const data=await response.json()
  assert.equal(response.status,200,data.error?.message)
  return data
}
test('actual Firebase Auth Emulator verifies Google identity and PostgreSQL seller session boundaries',async()=>{
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9199')
  const admin=localPool(),name='wakilku_firebase_'+randomUUID().replaceAll('-','')
  const url=new URL(process.env.DATABASE_URL);url.pathname='/'+name
  let pool,service,server,app
  try {
    await admin.query(`CREATE DATABASE ${name}`);pool=new Pool({connectionString:url.href})
    await migrate(pool);await seed(pool)
    app=initializeApp({projectId},'test-'+randomUUID());const auth=getAuth(app)
    service=createFirebaseSellerAuth({pool,projectId,mode:'emulator'})
    assert.throws(()=>createFirebaseSellerAuth({pool,projectId:'real-project',mode:'emulator'}),/loopback/)
    assert.throws(()=>createFirebaseSellerAuth({pool,projectId:'real-project',mode:'live'}),/configuration/)
    const passwordResponse=await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`test-${randomUUID()}@wakilku.example`,password:'local-test-only-password',returnSecureToken:true})})
    assert.equal(passwordResponse.status,200)
    await assert.rejects(service.exchange((await passwordResponse.json()).idToken),/unauthenticated/)
    const login=await google('seller-'+randomUUID())
    // Emulator REST uses demo-wakilku project configured by the CLI.
    const claims=await auth.verifyIdToken(login.idToken,true)
    await assert.rejects(service.exchange(login.idToken),/forbidden/)
    await assert.rejects(provisionFirebaseSellerMapping(pool,{projectId,uid:claims.uid,actorId:fixture.buyerId,businessId:fixture.businessId}),/forbidden/)
    await provisionFirebaseSellerMapping(pool,{projectId,uid:claims.uid,actorId:fixture.sellerId,businessId:fixture.businessId})
    await assert.rejects(provisionFirebaseSellerMapping(pool,{projectId,uid:claims.uid,actorId:fixture.otherSellerId,businessId:fixture.otherBusinessId}),/mapping_conflict/)
    const session=await service.exchange(login.idToken)
    assert.equal(session.businessId,fixture.businessId)
    server=createSellerServer({pool,firebaseSessions:service});server.listen(0,'127.0.0.1');await once(server,'listening')
    const base=`http://127.0.0.1:${server.address().port}`
    const read=token=>fetch(base+`/v1/seller/products/${fixture.productId}`,{headers:{Authorization:'Bearer '+token}})
    assert.equal((await read(session.token)).status,200)
    await service.revoke(session.token)
    assert.equal((await read(session.token)).status,401)
    const second=await service.exchange(login.idToken)
    await pool.query('UPDATE local_demo_sessions SET expires_at=clock_timestamp() WHERE token_hash=$1',[tokenHash(second.token)])
    assert.equal((await read(second.token)).status,401)
    const third=await service.exchange(login.idToken)
    await pool.query('DELETE FROM firebase_seller_mappings WHERE firebase_uid=$1',[claims.uid])
    assert.equal((await read(third.token)).status,401)
    await provisionFirebaseSellerMapping(pool,{projectId,uid:claims.uid,actorId:fixture.otherSellerId,businessId:fixture.otherBusinessId})
    const other=await service.exchange(login.idToken)
    assert.equal((await read(other.token)).status,404)
    await auth.updateUser(claims.uid,{disabled:true})
    assert.equal((await read(other.token)).status,401)
    await assert.rejects(service.exchange(login.idToken),/unauthenticated/)
    await auth.updateUser(claims.uid,{disabled:false})
    await new Promise(resolve=>setTimeout(resolve,1100))
    await auth.revokeRefreshTokens(claims.uid)
    assert.equal((await read(other.token)).status,401)
    await assert.rejects(service.exchange(login.idToken),/unauthenticated/)
    const parts=login.idToken.split('.');const payload=JSON.parse(Buffer.from(parts[1],'base64url'));payload.aud='demo-other'
    parts[1]=Buffer.from(JSON.stringify(payload)).toString('base64url')
    await assert.rejects(service.exchange(parts.join('.')),/unauthenticated/)
    payload.aud=projectId;payload.iss='https://securetoken.google.com/demo-other'
    parts[1]=Buffer.from(JSON.stringify(payload)).toString('base64url')
    await assert.rejects(service.exchange(parts.join('.')),/unauthenticated/)
  } finally {
    if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
    if(service)await service.close();if(app)await deleteApp(app);if(pool)await pool.end()
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);await admin.end()
  }
})
