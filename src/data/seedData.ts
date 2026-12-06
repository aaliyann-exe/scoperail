import { analyzeRequest, defaults } from '../utils/scopeEngine.js'
import { matchSwaps } from '../utils/swapMatcher.js'
import { modules, clauses, backlog } from './catalog.js'
import type { LedgerRequest, ProjectId, RequestChannel, WorkflowStatus } from '../types/scope.js'
export { projects, modules, clauses, backlog } from './catalog.js'

type Row = [ProjectId, RequestChannel, string, WorkflowStatus]
const rows: Row[] = [
  ['finpay','whatsapp','Yaar checkout pe JazzCash split payout bhi add kar do Friday demo se pehle','needs_signoff'],
  ['finpay','slack','Quick 20-min tweak: export ledger to XML with FBR tax QR. Finance needs a sample before close.','halted'],
  ['finpay','email','Please change the decline message label to “Try another card” before merchant training.','courtesy_absorbed'],
  ['finpay','loom','At 01:14 the dashboard totals need a filter for the night shift. Can we trade a Sprint 4 item?','swapped'],
  ['finpay','email','Treasury signed off on the refund webhook for cancelled orders. Please include QA evidence.','approved_co'],
  ['finpay','whatsapp','Khata export mein daily totals bhi dikha dein, reconciliation call kal hai.','in_review'],
  ['finpay','slack','Can the merchant role download a settlement report scoped to one shop? Our pilot has three outlets.','needs_signoff'],
  ['finpay','loom','The receipt copy in the closing frame still says staging. Please fix the label for launch.','in_review'],
  ['medcare','whatsapp','Urdu RTL toggle aur doctor prescription PDF watermark bhi daal dein','needs_signoff'],
  ['medcare','email','Our compliance lead needs an audit export of delegated guardian access before onboarding.','approved_co'],
  ['medcare','loom','At 02:08 please shorten the consultation label so the nurse can read it on a tablet.','courtesy_absorbed'],
  ['medcare','slack','Add a filter to the appointment reminder dashboard for missed visits. We can defer the header.','swapped'],
  ['medcare','whatsapp','Nuskha pe clinic ki mohar chahiye, sample patient ke liye preview bhej dein.','in_review'],
  ['medcare','email','Please hold the record retention change until the hospital signs the revised policy.','halted'],
  ['medcare','slack','Can OTP login handle the night clinician role? The on-call doctor shares two clinics.','in_review'],
  ['zayka','whatsapp','Rider kahan hai? Dispatch ko live location map aur geofence alert chahiye.','needs_signoff'],
  ['zayka','email','We approved rider payout reconciliation for cash on delivery orders at the Clifton depot.','approved_co'],
  ['zayka','loom','At 00:35 the delivery label says Dinner twice. Please remove the duplicate before dispatch.','courtesy_absorbed'],
  ['zayka','slack','Please add a route filter to the shift dashboard for our Korangi riders.','swapped'],
  ['zayka','whatsapp','Naqad wasooli ka hisaab daily csv mein daal do, accounts ko har rider ka total chahiye.','in_review'],
  ['zayka','loom','At 03:10 show route replay on the map for delayed orders across all hubs.','halted'],
  ['zayka','email','Could the delivered orders report include rider assignment and a depot filter for the morning standup?','in_review'],
]
export function createSeedData(now = new Date()) {
  const inventory = structuredClone(backlog)
  const requests = rows.map(([projectId, channel, message, workflowStatus], index): LedgerRequest => {
    const id = projectId + '-' + String(index + 1).padStart(3, '0')
    const input = { projectId, channel, message, tone: (['warm','neutral','firm'] as const)[index % 3] }
    const result = analyzeRequest(input, { ...defaults, backlog: inventory }, id)
    const resolution = workflowStatus === 'swapped' ? 'swapped' : workflowStatus === 'approved_co' ? 'paid-approved'
      : workflowStatus === 'courtesy_absorbed' ? 'absorbed' : 'open'
    const tradedItemIds = resolution === 'swapped' ? matchSwaps({ projectId, hours: result.hours }, inventory)[0].itemIds : []
    for (const item of inventory) if (tradedItemIds.includes(item.id)) item.status = 'traded'
    const createdAt = new Date(now.getTime() - Math.floor(index * 83 / 21) * 86400000).toISOString()
    return { ...input, ...result, id, createdAt, resolution, tradedItemIds, workflowStatus }
  })
  for (const row of requests) {
    if (row.resolution === 'open') Object.assign(row, analyzeRequest(row, { ...defaults, backlog: inventory }, row.id))
  }
  return { requests, modules: structuredClone(modules), clauses: structuredClone(clauses), backlog: inventory }
}

