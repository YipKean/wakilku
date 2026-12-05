import {randomBytes,randomUUID} from 'node:crypto'
import {transaction} from './dist/database.js'
import {uuid} from './dist/model.js'
import {SessionError,tokenHash} from './local-session.mjs'

// Server-only: call on explicit guest continuation, never from arbitrary actor claims.
export async function provisionGuestBuyerSession(pool,businessId) {
  uuid(businessId)
  return transaction(pool,async tx=>{
    const shop=(await tx.query('SELECT data FROM businesses WHERE id=$1 FOR SHARE',[businessId])).rows[0]?.data
    if(shop?.status!=='published') throw new SessionError('shop_unavailable')
    const actorId=randomUUID(),token=randomBytes(32).toString('hex')
    await tx.query("INSERT INTO memberships(actor_id,business_id,role) VALUES($1,$2,'buyer')",[actorId,businessId])
    await tx.query("INSERT INTO local_demo_sessions(token_hash,actor_id,business_id,expires_at) VALUES($1,$2,$3,clock_timestamp()+interval '1 hour')",[tokenHash(token),actorId,businessId])
    return token
  })
}
export async function resolveBuyerSession(pool,authorization) {
  const match=typeof authorization==='string'&&/^Bearer ([a-f0-9]{64})$/.exec(authorization)
  if(!match) throw new SessionError('unauthenticated')
  const row=(await pool.query(`SELECT s.actor_id,s.business_id,m.role FROM local_demo_sessions s
    JOIN memberships m USING(actor_id,business_id)
    WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND s.firebase_uid IS NULL`,[tokenHash(match[1])])).rows[0]
  if(!row) throw new SessionError('unauthenticated')
  if(row.role!=='buyer') throw new SessionError('forbidden')
  return {actorId:row.actor_id,businessId:row.business_id}
}
export async function revokeGuestBuyerSession(pool,token) {
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)) return
  await pool.query(`UPDATE local_demo_sessions s SET revoked_at=COALESCE(revoked_at,clock_timestamp())
    WHERE token_hash=$1 AND firebase_uid IS NULL AND EXISTS(SELECT 1 FROM memberships m WHERE m.actor_id=s.actor_id AND m.business_id=s.business_id AND m.role='buyer')`,[tokenHash(token)])
}
