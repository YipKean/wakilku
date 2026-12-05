import { randomUUID } from 'node:crypto'
import { digest, DomainError } from '../dist/model.js'

// Test-only table and adapter. T2 supplies the production transaction-aware port.
export async function installTestApprovals(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS test_approvals (
    id uuid PRIMARY KEY, binding_hash text NOT NULL,
    expires_at timestamptz NOT NULL, consumed boolean NOT NULL DEFAULT false
  )`)
}
export const testApprovals = {
  async issue(tx,binding) {
    const id = randomUUID()
    const result = await tx.query("INSERT INTO test_approvals(id,binding_hash,expires_at) VALUES($1,$2,clock_timestamp()+interval '5 minutes') RETURNING expires_at",[id,digest(binding)])
    return {approvalId:id,expiresAt:result.rows[0].expires_at.toISOString()}
  },
  async consume(tx,id,binding) {
    const result = await tx.query(`UPDATE test_approvals SET consumed=true
      WHERE id=$1 AND binding_hash=$2 AND NOT consumed AND expires_at>clock_timestamp() RETURNING id`,[id,digest(binding)])
    if(!result.rows.length) throw new DomainError('invalid_or_expired_approval')
  }
}
