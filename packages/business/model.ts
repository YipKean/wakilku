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
export const editableKeys = ['name','description','category','price_minor','currency','unit','quantity_per_unit','media','tags','availability'] as const
export type Editable = Pick<Product, typeof editableKeys[number]>
export type Action = 'publish' | 'withdraw'
export class DomainError extends Error {}
const ajv = new Ajv2020({ strict: false })
formats.default(ajv)
const validators = Object.fromEntries(['product','business','event'].map(name => [name,
  ajv.compile(JSON.parse(readFileSync(new URL(`../../../agamennon-codex/contracts/schemas/${name}.schema.json`, import.meta.url), 'utf8')))]))
export function schemaValidator<T>(schema: object) {
  return ajv.compile<T>(schema)
}
export function validate(name: string, value: unknown) {
  if (!validators[name](value)) throw new DomainError(`invalid_${name}`)
}
export function uuid(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new DomainError('invalid_id')
}
export function revision(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new DomainError('invalid_revision')
}
export function digest(value: unknown): string {
  function sorted(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(sorted)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).sort(([a],[b]) => a.localeCompare(b)).map(([k,x]) => [k, sorted(x)]))
    return v
  }
  return createHash('sha256').update(JSON.stringify(sorted(value))).digest('hex')
}
const isEditable = schemaValidator<Editable>({
  type: 'object', required: editableKeys, additionalProperties: false,
  properties: Object.fromEntries(editableKeys.map(key => [key, {
    $ref: 'https://agamennon.example/schemas/product.schema.json#/properties/' + key
  }]))
})
export function parseEditable(value: unknown): Editable {
  if (!isEditable(value) || !Number.isSafeInteger(value.price_minor) || !Number.isSafeInteger(value.quantity_per_unit)
      || !value.name.trim() || !value.unit.trim()) throw new DomainError('invalid_edit')
  return value
}
export function edited(product: Product, input: Editable): Product {
  const next = { ...product, ...parseEditable(input) }
  validate('product', next)
  return next
}
