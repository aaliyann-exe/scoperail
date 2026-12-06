import type { VercelRequest, VercelResponse } from '@vercel/node'
import { projectFor } from '../src/data/catalog.js'
import { availableBacklog } from '../src/utils/serverInventory.js'
import { matchSwaps } from '../src/utils/swapMatcher.js'
import { enrich } from '../src/utils/serverEnrichment.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.setHeader('Allow', 'POST').status(405).json({ error: 'POST required' })
  try {
    const data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid body')
    projectFor(data.projectId)
    if (typeof data.hours !== 'number' || !Number.isFinite(data.hours) || data.hours <= 0 || data.hours > 1000) throw new Error('Invalid hours')
    const backlog = availableBacklog(data.unavailableItemIds)
    const candidates = matchSwaps(data, backlog)
    const explanation = candidates.length ? await enrich('Describe the proposed backlog deferral for a client.', {
      items: backlog.filter(i => candidates[0].itemIds.includes(i.id)).map(i => i.title),
    }) : ''
    return res.status(200).json({ candidates, explanation })
  } catch { return res.status(400).json({ error: 'Invalid swap input' }) }
}

