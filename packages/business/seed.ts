import { readFile } from 'node:fs/promises'
import type pg from 'pg'
import { transaction } from './database.js'
import { validate } from './model.js'
export const fixture = {
  businessId: '00000000-0000-4000-8000-000000000001', productId: '00000000-0000-4000-8000-000000000002',
  sellerId: '00000000-0000-4000-8000-000000000100', buyerId: '00000000-0000-4000-8000-000000000200',
  otherBusinessId: '00000000-0000-4000-8000-000000000101', otherSellerId: '00000000-0000-4000-8000-000000000102'
}
export function rehearsalProfile<T extends { links: Record<string, unknown>[] }>(business: T) {
  return { ...business, name: 'Ah Bakes', description: 'Home bakery in Puchong',
    links: business.links.map((link: Record<string, unknown>) => ({ ...link, label: 'Contact seller' })) }
}
export async function seed(pool: pg.Pool) {
  const base = new URL('../../../agamennon-codex/contracts/fixtures/',import.meta.url)
  const business = rehearsalProfile(JSON.parse(await readFile(new URL('business.json',base),'utf8')))
  const product = JSON.parse(await readFile(new URL('product.json',base),'utf8'))
  product.status = 'pending_review'
  validate('business',business); validate('product',product)
  const other = { ...business,id:fixture.otherBusinessId,slug:'other-fictional-shop',name:'Other fictional shop' }
  await transaction(pool, async tx => {
    for (const b of [business,other]) await tx.query('INSERT INTO businesses VALUES($1,$2) ON CONFLICT DO NOTHING',[b.id,b])
    for (const m of [[fixture.sellerId,business.id,'seller'],[fixture.buyerId,business.id,'buyer'],[fixture.otherSellerId,other.id,'seller']])
      await tx.query('INSERT INTO memberships VALUES($1,$2,$3) ON CONFLICT DO NOTHING',m)
    for (const asset of product.media) await tx.query('INSERT INTO owned_assets VALUES($1,$2) ON CONFLICT DO NOTHING',[asset.asset_id,business.id])
    const inserted = await tx.query('INSERT INTO products VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',[product.id,business.id,product])
    if (inserted.rows.length) await tx.query('INSERT INTO product_drafts VALUES($1,1,$2)',[product.id,product])
  })
}
