import type { BacklogSwapItem, ClientRequest, SwapBundleCandidate } from '../types/scope.js'

const MAX_ELIGIBLE = 16
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function matchSwaps(req: Pick<ClientRequest, 'projectId' | 'hours'>, backlog: BacklogSwapItem[]): SwapBundleCandidate[] {
  if (!req || !Number.isFinite(req.hours) || req.hours <= 0 || !Array.isArray(backlog)) return []
  const eligible = [...new Map(backlog.filter(item => item && item.projectId === req.projectId && item.status === 'unstarted' && Number.isFinite(item.hours) && item.hours > 0)
    .map(item => [item.id, item])).values()].sort((a, b) => byText(a.id, b.id)).slice(0, MAX_ELIGIBLE)
  const tolerance = req.hours * 0.2 + 1e-9
  const candidates: SwapBundleCandidate[] = []
  const picked: BacklogSwapItem[] = []
  function walk(start: number, total: number) {
    if (picked.length) {
      const deltaHours = Number((total - req.hours).toFixed(8))
      if (Math.abs(deltaHours) <= tolerance) candidates.push({ itemIds: picked.map(i => i.id), totalHours: Number(total.toFixed(8)), deltaHours })
    }
    for (let i = start; i < eligible.length; i++) {
      if (total + eligible[i].hours - req.hours > tolerance) continue
      picked.push(eligible[i])
      walk(i + 1, total + eligible[i].hours)
      picked.pop()
    }
  }
  walk(0, 0)
  const cmpIds = (a: string[], b: string[]) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = byText(a[i], b[i]); if (c) return c }
    return a.length - b.length
  }
  return candidates.sort((a, b) => Math.abs(a.deltaHours) - Math.abs(b.deltaHours) || cmpIds(a.itemIds, b.itemIds))
}
