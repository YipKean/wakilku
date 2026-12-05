import { createHash, randomBytes } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { fixture } from './dist/seed.js'
import { localPool } from './dist/database.js'

export class SessionError extends Error {}
export const tokenHash = token => createHash('sha256').update(token).digest('hex')
const personas = {
  seller: { actorId: fixture.sellerId, businessId: fixture.businessId },
  buyer: { actorId: fixture.buyerId, businessId: fixture.businessId },
  'other-seller': { actorId: fixture.otherSellerId, businessId: fixture.otherBusinessId }
}

// Operator-only provisioning. There is deliberately no HTTP login/provisioning route.
export async function provisionSession(pool, persona) {
  const context = personas[persona]
  if (!context) throw new SessionError('unknown_demo_persona')
  const token = randomBytes(32).toString('hex')
  await pool.query(`INSERT INTO local_demo_sessions(token_hash,actor_id,business_id,expires_at)
    VALUES($1,$2,$3,clock_timestamp()+interval '1 hour')`, [tokenHash(token),context.actorId,context.businessId])
  return token
}

export async function resolveSession(pool, authorization, firebaseSessions) {
  const match = typeof authorization === 'string' && /^Bearer ([a-f0-9]{64})$/.exec(authorization)
  if (!match) throw new SessionError('unauthenticated')
  const result = await pool.query(`SELECT s.actor_id,s.business_id,m.role,s.firebase_project,s.firebase_uid,s.firebase_auth_time
    FROM local_demo_sessions s JOIN memberships m USING(actor_id,business_id)
    WHERE token_hash=$1 AND revoked_at IS NULL AND expires_at>clock_timestamp()
      AND (s.firebase_uid IS NULL OR EXISTS (SELECT 1 FROM firebase_seller_mappings f
        WHERE f.project_id=s.firebase_project AND f.firebase_uid=s.firebase_uid AND f.actor_id=s.actor_id AND f.business_id=s.business_id))`, [tokenHash(match[1])])
  const row = result.rows[0]
  if (!row) throw new SessionError('unauthenticated')
  if (row.role !== 'seller') throw new SessionError('forbidden')
  if (row.firebase_uid) {
    if(!firebaseSessions) throw new SessionError('unauthenticated')
    await firebaseSessions.validateSession(row)
  }
  return { actorId:row.actor_id,businessId:row.business_id }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [persona,file] = process.argv.slice(2)
  if (!file) throw new Error('Usage: node local-session.mjs seller|buyer|other-seller /absolute/session.curl')
  const pool=localPool()
  try {
    const token=await provisionSession(pool,persona)
    await writeFile(file,`header = "Authorization: Bearer ${token}"\n`,{mode:0o600,flag:'wx'})
    console.log('Provisioned fictional session. Curl config saved to ' + file + '; expires in one hour.')
  } finally { await pool.end() }
}
