import { initializeApp, deleteApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { randomBytes, randomUUID } from 'node:crypto'
import { transaction } from './dist/database.js'
import { SessionError, tokenHash } from './local-session.mjs'

export async function provisionFirebaseSellerMapping(pool,{projectId,uid,actorId,businessId}) {
  if (typeof projectId!=='string'||!projectId.length||typeof uid!=='string'||!uid.length||uid.length>128) throw new SessionError('invalid_identity')
  await transaction(pool,async tx=>{
    const member=(await tx.query('SELECT role FROM memberships WHERE actor_id=$1 AND business_id=$2 FOR SHARE',[actorId,businessId])).rows[0]
    if(member?.role!=='seller') throw new SessionError('forbidden')
    await tx.query('INSERT INTO firebase_seller_mappings VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[projectId,uid,actorId,businessId])
    const row=(await tx.query('SELECT actor_id,business_id FROM firebase_seller_mappings WHERE project_id=$1 AND firebase_uid=$2',[projectId,uid])).rows[0]
    if(row.actor_id!==actorId||row.business_id!==businessId) throw new SessionError('identity_mapping_conflict')
  })
}

export function createFirebaseSellerAuth({pool,projectId,mode}) {
  const host=process.env.FIREBASE_AUTH_EMULATOR_HOST
  if(typeof projectId!=='string'||!projectId.length) throw new Error('firebase_project_required')
  if(mode==='emulator') {
    if(!projectId.startsWith('demo-')||!/^127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(host??'')||Number(host.split(':')[1])>65535)
      throw new Error('firebase_emulator_requires_demo_project_and_loopback')
  } else if(mode!=='live'||host||projectId.startsWith('demo-')) throw new Error('firebase_mode_configuration_invalid')
  const app=initializeApp({projectId,...(mode==='live'?{credential:applicationDefault()}:{})},'wakilku-'+randomUUID())
  const auth=getAuth(app)
  const guard=()=>{if(process.env.FIREBASE_AUTH_EMULATOR_HOST!==host) throw new SessionError('unauthenticated')}
  return {
    async exchange(idToken) {
      guard()
      let claims
      try {claims=await auth.verifyIdToken(idToken,true)} catch {throw new SessionError('unauthenticated')}
      if(claims.aud!==projectId||claims.iss!==`https://securetoken.google.com/${projectId}`||claims.firebase?.sign_in_provider!=='google.com')
        throw new SessionError('unauthenticated')
      return transaction(pool,async tx=>{
        const row=(await tx.query(`SELECT f.actor_id,f.business_id FROM firebase_seller_mappings f
          JOIN memberships m USING(actor_id,business_id) WHERE f.project_id=$1 AND f.firebase_uid=$2 AND m.role='seller' FOR SHARE`,[projectId,claims.uid])).rows[0]
        if(!row) throw new SessionError('forbidden')
        const token=randomBytes(32).toString('hex')
        const expiresAt=new Date(Math.min(Date.now()+3600000,claims.exp*1000)).toISOString()
        await tx.query(`INSERT INTO local_demo_sessions(token_hash,actor_id,business_id,expires_at,firebase_project,firebase_uid,firebase_auth_time)
          VALUES($1,$2,$3,$4,$5,$6,$7)`,[tokenHash(token),row.actor_id,row.business_id,expiresAt,projectId,claims.uid,claims.auth_time])
        return {token,expiresAt,actorId:row.actor_id,businessId:row.business_id}
      })
    },
    async validateSession(row) {
      guard()
      if(row.firebase_project!==projectId) throw new SessionError('unauthenticated')
      try {
        const user=await auth.getUser(row.firebase_uid)
        if(user.disabled||Number(row.firebase_auth_time)*1000<Date.parse(user.tokensValidAfterTime)) throw new Error('revoked')
      } catch {throw new SessionError('unauthenticated')}
    },
    async revoke(token) {
      if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)) throw new SessionError('unauthenticated')
      await pool.query('UPDATE local_demo_sessions SET revoked_at=clock_timestamp() WHERE token_hash=$1 AND firebase_project=$2',[tokenHash(token),projectId])
    },
    async close() {await deleteApp(app)}
  }
}
