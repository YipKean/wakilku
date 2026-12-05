import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { DomainError } from './dist/model.js'

export const photoByteLimit = 8 * 1024 * 1024
const pixelLimit = 25_000_000

export async function readPhoto(req) {
  if (req.headers['content-type'] !== 'image/jpeg') throw new DomainError('jpeg_required')
  if (Number(req.headers['content-length']) > photoByteLimit) throw new DomainError('photo_too_large')
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > photoByteLimit) throw new DomainError('photo_too_large')
    chunks.push(chunk)
  }
  const bytes = Buffer.concat(chunks)
  if (!bytes.length) throw new DomainError('invalid_photo')
  let jpeg
  try {
    const image = sharp(bytes, { limitInputPixels: pixelLimit, failOn: 'warning' })
    const info = await image.metadata()
    if (info.format !== 'jpeg' || (info.pages ?? 1) !== 1) throw new Error()
    jpeg = await image.autoOrient().resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
  } catch {
    throw new DomainError('invalid_photo')
  }
  if (jpeg.length > photoByteLimit) throw new DomainError('photo_too_large')
  return { jpeg, sourceHash: createHash('sha256').update(bytes).digest('hex') }
}
