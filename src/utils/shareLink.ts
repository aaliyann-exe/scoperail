import type { ClientRequest } from '@/types/scope'

const FIELDS = ['id', 'projectId', 'channel', 'message', 'tone', 'clauseIds', 'moduleIds', 'hours', 'burnPkr', 'burnUsd', 'slipDays', 'projectedMarginPct', 'verdict', 'clientReply', 'createdAt', 'resolution', 'tradedItemIds'] as const

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(encoded: string): string {
  const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
}

export function encodeSharePayload(req: ClientRequest): string {
  const src = req as unknown as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of FIELDS) if (src[k] !== undefined) out[k] = src[k]
  return toBase64Url(JSON.stringify(out))
}

export function decodeSharePayload(encoded: string): ClientRequest | null {
  try {
    const d = JSON.parse(fromBase64Url(encoded))
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null
    const strs = ['id', 'projectId', 'message', 'clientReply', 'createdAt', 'resolution']
    if (!strs.every(k => typeof d[k] === 'string' && d[k]) || Number.isNaN(Date.parse(d.createdAt))) return null
    if (!Array.isArray(d.clauseIds) || !Array.isArray(d.moduleIds) || !Array.isArray(d.tradedItemIds)) return null
    if (![d.hours, d.burnPkr].every(Number.isFinite)) return null
    if (!['finpay', 'medcare', 'zayka'].includes(d.projectId)) return null
    if (!['open', 'absorbed', 'paid-approved', 'swapped'].includes(d.resolution)) return null
    return d as ClientRequest
  } catch {
    return null
  }
}

export function buildPortalShareUrl(req: ClientRequest): string {
  return `${window.location.origin}/portal/${encodeURIComponent(req.id)}?payload=${encodeSharePayload(req)}`
}
