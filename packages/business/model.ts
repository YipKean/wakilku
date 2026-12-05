import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { default as formats } from 'ajv-formats'

export type Context = { actorId: string; businessId: string }
export type Product = {
  id: string; business_id: string; name: string; description: string; category: string;
  price_minor: number; currency: 'MYR'; unit: string; quantity_per_unit: number;
  media: { asset_id: string; type: 'image' | 'video' }[]; tags: string[];
  availability: 'in_stock' | 'out_of_stock' | 'made_to_order' | 'unknown';
  status: 'draft' | 'pending_review' | 'published' | 'unpublished' | 'archived';
  revision: number; created_at: string; updated_at: string
}
export type Editable = Pick<Product, 'name' | 'description' | 'category' | 'price_minor' | 'currency' | 'unit' | 'quantity_per_unit' | 'media' | 'tags' | 'availability'>
export type Action = 'publish' | 'withdraw'
export class DomainError extends Error {}
const ajv = new Ajv2020({ strict: false })
formats.default(ajv)
const validators = Object.fromEntries(['product','business','event'].map(name => [name,
  ajv.compile(JSON.parse(readFileSync(new URL(`../../../agamennon-codex/contracts/schemas/${name}.schema.json`, import.meta.url), 'utf8')))]))
export function validate(name: string, value: unknown) {
  if (!validators[name](value)) throw new DomainError(`invalid_${name}`)
}
export function uuid(value: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new DomainError('invalid_id')
}
export function revision(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) throw new DomainError('invalid_revision')
}
export function digest(value: unknown): string {
  function sorted(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(sorted)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).sort(([a],[b]) => a.localeCompare(b)).map(([k,x]) => [k, sorted(x)]))
    return v
  }
  return createHash('sha256').update(JSON.stringify(sorted(value))).digest('hex')
}
export function edited(product: Product, input: Editable): Product {
  const keys = ['name','description','category','price_minor','currency','unit','quantity_per_unit','media','tags','availability']
  if (Object.keys(input).length !== keys.length || Object.keys(input).some(k => !keys.includes(k))) throw new DomainError('invalid_edit')
  const next = { ...product, ...input }
  validate('product', next)
  if (!Number.isSafeInteger(next.price_minor) || !Number.isSafeInteger(next.quantity_per_unit) || !next.name.trim() || !next.unit.trim()) throw new DomainError('invalid_edit')
  return next
}
