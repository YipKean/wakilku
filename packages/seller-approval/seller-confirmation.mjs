import { Catalogue } from '../business/dist/catalogue.js'
import { catalogueApprovals } from './approvals.mjs'

// Construct for one request. The server supplies a resolver for its verified session.
export function sellerConfirmation(pool, authenticatedContext) {
  const catalogue = new Catalogue(pool, catalogueApprovals)
  async function sellerContext() {
    const { actorId, businessId } = await authenticatedContext()
    return { actorId, businessId }
  }
  return {
    async prepare({ productId, action, expectedRevision, draftRevision }) {
      const context = await sellerContext()
      return catalogue.prepareConfirmation(context, productId, action, expectedRevision, draftRevision)
    },
    async confirm({ productId, action, expectedRevision, draftRevision, approvalId, idempotencyKey, requestId }) {
      const context = await sellerContext()
      return catalogue.confirm(context, {
        productId, action, expectedRevision, draftRevision, approvalId, idempotencyKey, requestId
      })
    }
  }
}
