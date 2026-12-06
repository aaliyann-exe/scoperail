import type { VercelRequest, VercelResponse } from '@vercel/node'
import { analyzeRequest, defaults } from '../src/utils/scopeEngine.js'
import { availableBacklog, signedClauses } from '../src/utils/serverInventory.js'
import { enrich } from '../src/utils/serverEnrichment.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.setHeader('Allow', 'POST').status(405).json({ error: 'POST required' })
  try {
    const data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid body')
    const id = data.id ?? 'preview'
    const goodwillCutoffHours = data.goodwillCutoffHours ?? defaults.goodwillCutoffHours
    const minMarginFloorPct = data.minMarginFloorPct ?? defaults.minMarginFloorPct
    if (typeof id !== 'string' || !id || id.length > 100 || !Number.isFinite(goodwillCutoffHours) ||
      goodwillCutoffHours < 0.5 || goodwillCutoffHours > 8 || !Number.isFinite(minMarginFloorPct) ||
      minMarginFloorPct < 25 || minMarginFloorPct > 50) throw new Error('Invalid parameters')
    const clauses = signedClauses(data.projectId, data.clauses)
    const backlog = availableBacklog(data.unavailableItemIds)
    const result = analyzeRequest(data, { ...defaults, goodwillCutoffHours, minMarginFloorPct, clauses, backlog }, id)
    const citations = clauses.filter(c => result.clauseIds.includes(c.id))
    const explanation = await enrich('Explain how the requested change relates to the supplied signed clauses in client-facing language.', { message: data.message, tone: data.tone, citations })
    return res.status(200).json({ ...result, clientReply: [explanation, result.clientReply].filter(Boolean).join(' '), citations })
  } catch { return res.status(400).json({ error: 'Invalid analysis input' }) }
}

