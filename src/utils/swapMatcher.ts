import type { BacklogSwapItem, ClientRequest, SwapBundleCandidate } from '../types/scope.js'

export function matchSwaps(req: Pick<ClientRequest, 'projectId' | 'hours'>, backlog: BacklogSwapItem[]): SwapBundleCandidate[] {
  if (!Number.isFinite(req.hours) || req.hours <= 0) return []
  const eligible = [...new Map(backlog.filter(item => item.projectId === req.projectId && item.status === 'unstarted' && item.hours > 0)
    .map(item => [item.id, item])).values()].sort((a, b) => a.id.localeCompare(b.id))
  const candidates: SwapBundleCandidate[] = []
  function consider(items: BacklogSwapItem[]) {
    const totalHours = items.reduce((sum, item) => sum + item.hours, 0)
    const deltaHours = Number((totalHours - req.hours).toFixed(8))
    if (Math.abs(deltaHours) <= req.hours * 0.2) candidates.push({ itemIds: items.map(i => i.id), totalHours, deltaHours })
  }
  eligible.forEach((item, i) => {
    consider([item])
    for (let j = i + 1; j < eligible.length; j++) consider([item, eligible[j]])
  })
  return candidates.sort((a, b) => Math.abs(a.deltaHours) - Math.abs(b.deltaHours) || a.itemIds.join(',').localeCompare(b.itemIds.join(',')))
}

