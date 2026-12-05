import {isIP} from 'node:net'
import {DomainError,schemaValidator} from './dist/model.js'

export function safeExternalUrl(raw) {
  if(typeof raw!=='string'||raw.length>2048||raw!==raw.trim()) return false
  try {
    const url=new URL(raw),host=url.hostname.replace(/\.$/,'')
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&host.includes('.')&&!isIP(host)
      &&!host.startsWith('[')&&!/\.(localhost|local|internal|home|lan|home\.arpa)$/.test(host)
  } catch {return false}
}
const validLinks=schemaValidator({type:'array',maxItems:50,items:{type:'object',additionalProperties:false,
  required:['kind','label','url'],properties:{kind:{enum:['social','website','marketplace','contact','custom']},
    label:{type:'string',minLength:1,maxLength:160},url:{type:'string',minLength:1,maxLength:2048}}}})
export function parseLinks(links) {
  if(!validLinks(links)||links.some(link=>!link.label.trim()||!safeExternalUrl(link.url))) throw new DomainError('invalid_links')
  if(new Set(links.map(link=>new URL(link.url).href)).size!==links.length) throw new DomainError('duplicate_link')
  return links
}
export function isMapLink(link) {
  const url=new URL(link.url),host=url.hostname.replace(/\.$/,'').replace(/^www\./,'')
  return host==='maps.app.goo.gl'||host==='maps.apple.com'||/^maps\.google\.[a-z.]+$/.test(host)
    ||host==='waze.com'||host.endsWith('.waze.com')
    ||(/^google\.[a-z.]+$/.test(host)&&/^\/maps(?:\/|$)/.test(url.pathname))
    ||(host==='goo.gl'&&url.pathname.startsWith('/maps'))
    ||(host==='bing.com'&&url.pathname.startsWith('/maps'))
}
export function parseLinkDraft(input) {
  exact(input,['draft_revision','links','location_visibility'])
  if(!['private','public'].includes(input.location_visibility)) throw new DomainError('invalid_location_visibility')
  parseLinks(input.links)
  if(input.links.some(link=>{const host=new URL(link.url).hostname.replace(/\.$/,'');return ['linktr.ee','linktree.com'].some(domain=>host===domain||host.endsWith('.'+domain))}))
    throw new DomainError('aggregator_link_not_allowed')
  if(input.location_visibility==='private'&&input.links.some(isMapLink)) throw new DomainError('location_visibility_required')
  return input
}
export function exact(input,keys) {
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).sort().join(',')!==keys.toSorted().join(',')) throw new DomainError('invalid_body')
}
