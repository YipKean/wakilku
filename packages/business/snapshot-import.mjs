import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { extractDraft } from '../../primitives/link-import/dist/extract.js'
import { DomainError, revision } from './dist/model.js'

export async function importSample(catalogue, context, productId, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).sort().join(',') !== 'draft_revision,snapshot_id,source_url') throw new DomainError('invalid_import')
  revision(body.draft_revision)
  if (body.source_url !== 'https://ah-bakes.example/' || body.snapshot_id !== 'ah-bakes-v1')
    throw new DomainError('unsupported_source')
  const html = await readFile(new URL('./fixtures/ah-bakes-v1.html', import.meta.url), 'utf8')
  const extracted = extractDraft(html, body.source_url)
  if (extracted.status !== 'draft' || extracted.draft.products.length !== 1) throw new DomainError('invalid_snapshot')
  const candidate = extracted.draft.products[0]
  if (!candidate.priceSen || !candidate.unit) throw new DomainError('incomplete_snapshot')
  const source = { kind: 'curated_snapshot', snapshot_id: body.snapshot_id, url: body.source_url,
    sha256: createHash('sha256').update(html).digest('hex') }
  const evidence = { ...source, fields: { name: candidate.name, price_minor: candidate.priceSen, unit: candidate.unit } }
  const draft = await catalogue.importSnapshot(context, productId, body.draft_revision,
    { name: candidate.name.value, price_minor: candidate.priceSen.value, unit: candidate.unit.value }, evidence)
  return { draft, source, imported_fields: ['name', 'price_minor', 'unit'], missing_fields: [],
    retained_fields: ['description','category','currency','quantity_per_unit','media','tags','availability'] }
}
