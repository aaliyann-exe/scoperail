import { createSeedData } from '../data/seedData.js'
import type { SowClause } from '../types/scope.js'

const seed = createSeedData()
export function availableBacklog(unavailable: unknown = []) {
  if (!Array.isArray(unavailable) || !unavailable.every(id => typeof id === 'string')) throw new Error('Invalid inventory')
  return seed.backlog.filter(item => item.status === 'unstarted' && !unavailable.includes(item.id))
}
export function signedClauses(projectId: string, supplied: unknown = seed.clauses.filter(c => c.projectId === projectId)): SowClause[] {
  if (!Array.isArray(supplied) || supplied.length > 250 || !supplied.every(c =>
    c && c.projectId === projectId && typeof c.id === 'string' && typeof c.title === 'string' &&
    typeof c.text === 'string' && typeof c.included === 'boolean' && Array.isArray(c.keywords) &&
    c.keywords.every((k: unknown) => typeof k === 'string'))) throw new Error('Invalid clauses')
  return supplied
}

