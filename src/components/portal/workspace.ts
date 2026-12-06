import type { ClientRequest, ProjectId } from '@/types/scope'

export const projects: Record<ProjectId, string> = { finpay: 'FinPay', medcare: 'MedCare', zayka: 'Zayka' }
export const money = (value: number) => 'Rs. ' + value.toLocaleString('en-PK')
export const usd = (value: number) => 'USD ' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** Seed clause IDs read FINPAY-1; user-added clauses carry UUIDs, shown as a short NEW-XXXXXX tag. */
export const clauseLabel = (id: string) => id.length > 14 ? 'NEW-' + id.replace(/-/g, '').slice(0, 6).toUpperCase() : id
const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'not', 'will', 'all', 'any', 'per', 'its', 'has', 'have', 'into', 'upon', 'than', 'then', 'shall'])
/** Distinct, lowercase, 3+ character keywords from clause title and terms (title first), capped at 8. */
export function keywordsFrom(title: string, terms: string) {
  const words = (title + ' ' + terms).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []
  return [...new Set(words.filter(w => !stop.has(w) && !/^\d+$/.test(w)))].slice(0, 8)
}
type PortalRequest = ClientRequest & { workflowStatus?: string }
const awaitingSignoff = (r: PortalRequest) => r.workflowStatus === 'needs_signoff' || r.workflowStatus === 'halted'
export function canResolve(r: PortalRequest) {
  return r.resolution === 'open' && (awaitingSignoff(r) || r.verdict !== 'courtesy-absorb')
}
export function openRequests(requests: PortalRequest[], project?: ProjectId) {
  return requests.filter(r => canResolve(r) && (!project || r.projectId === project))
    .sort((a, b) => Number(awaitingSignoff(b)) - Number(awaitingSignoff(a))
      || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
}
export function printAddendum() { window.print() }

/** Cross-device share payload: base64url(JSON(ClientRequest)). */
export function encodePayload(r: ClientRequest): string {
  const bytes = new TextEncoder().encode(JSON.stringify(r))
  let bin = ''
  bytes.forEach(b => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const PROJECT_IDS = Object.keys(projects)
const VERDICTS = ['courtesy-absorb', 'zero-cost-swap', 'paid-change-order']
const RESOLUTIONS = ['open', 'absorbed', 'paid-approved', 'swapped']
/** Safely decode and shape-check a share payload; returns null on any failure. */
export function decodePayload(raw: unknown): ClientRequest | null {
  if (typeof raw !== 'string' || !raw || raw.length > 20000) return null
  try {
    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4))
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))))
    const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
    const arr = (v: unknown) => Array.isArray(v) && v.every(x => typeof x === 'string')
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !d.id || d.id.length > 80 || !PROJECT_IDS.includes(d.projectId) ||
      typeof d.message !== 'string' || typeof d.createdAt !== 'string' || Number.isNaN(Date.parse(d.createdAt)) ||
      !VERDICTS.includes(d.verdict) || !RESOLUTIONS.includes(d.resolution) || !arr(d.clauseIds) || !arr(d.moduleIds) ||
      !arr(d.tradedItemIds ?? []) || !num(d.hours) || !num(d.burnPkr) || !num(d.burnUsd) || !num(d.slipDays) || !num(d.projectedMarginPct)) return null
    return { channel: 'whatsapp', tone: 'neutral', clientReply: '', ...d, tradedItemIds: d.tradedItemIds ?? [] } as ClientRequest
  } catch { return null }
}

export interface Seal { name: string; signedAt: string; hash: string }
const sealKey = (id: string) => 'scoperail:seal:' + id
export function loadSeal(id: string): Seal | null {
  try {
    const v = JSON.parse(localStorage.getItem(sealKey(id)) ?? 'null')
    return v && typeof v.name === 'string' && typeof v.signedAt === 'string' && typeof v.hash === 'string' ? v : null
  } catch { return null }
}
export function saveSeal(id: string, s: Seal) { try { localStorage.setItem(sealKey(id), JSON.stringify(s)) } catch { /* storage unavailable */ } }
/** Short SHA-256 verification hash over request id, signer and UTC timestamp. */
export async function sealHash(id: string, name: string, signedAt: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return 'UNAVAILABLE'
  const data = new TextEncoder().encode([id, name.trim().toLowerCase(), signedAt].join('|'))
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16).toUpperCase()
}
export const utcStamp = (iso: string) => iso.replace('T', ' ').slice(0, 19) + ' UTC'
