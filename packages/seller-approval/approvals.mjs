import { randomUUID } from 'node:crypto'
import { digest, DomainError } from '../business/dist/model.js'

/** @type {import('../business/catalogue.js').ApprovalPort} */
export const catalogueApprovals = {
  async issue(tx, binding) {
    const approvalId = randomUUID()
    const result = await tx.query(`
      INSERT INTO catalogue_approvals (id, binding_digest, expires_at)
      VALUES ($1, $2, clock_timestamp() + interval '5 minutes')
      RETURNING expires_at
    `, [approvalId, digest(binding)])
    return { approvalId, expiresAt: result.rows[0].expires_at.toISOString() }
  },

  async consume(tx, approvalId, binding) {
    const result = await tx.query(`
      UPDATE catalogue_approvals SET consumed_at = clock_timestamp()
      WHERE id = $1 AND binding_digest = $2
        AND consumed_at IS NULL AND expires_at > clock_timestamp()
    `, [approvalId, digest(binding)])
    if (result.rowCount !== 1) throw new DomainError('invalid_or_expired_approval')
  }
}
