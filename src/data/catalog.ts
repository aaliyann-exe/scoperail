import type { BacklogSwapItem, ModuleNode, ProjectId, ScopeProject, SowClause } from '../types/scope.js'

export const projects: ScopeProject[] = [
  { id: 'finpay', name: 'FinPay Checkout Revamp', hourlyRatePkr: 4500, baseMarginPct: 42, contractValuePkr: 1350000 },
  { id: 'medcare', name: 'MedCare Telehealth Portal', hourlyRatePkr: 5200, baseMarginPct: 45, contractValuePkr: 1560000 },
  { id: 'zayka', name: 'Zayka Fleet Ops', hourlyRatePkr: 3800, baseMarginPct: 38, contractValuePkr: 1140000 },
]
export function projectFor(id: ProjectId) {
  const project = projects.find(entry => entry.id === id)
  if (!project) throw new Error('Unknown project')
  return project
}

const nodes: [string, string, string, string[], number][] = [
  ['auth', 'Auth', 'login|otp|permission|access|role|password|ijazat|cnic|nadra|kyc', [], 2],
  ['db', 'DB Schema', 'ledger|schema|gps|geofence|route replay|live location|xml|tax qr|record|history|database|audit|retention', [], 3],
  ['webhooks', 'Payment Webhooks', 'payout|payment|jazzcash|easypaisa|whatsapp|pos|refund|settlement|cash on delivery', ['auth', 'db'], 5],
  ['admin', 'Admin UI', 'dashboard|filter|export|report|pdf|map|toggle|screen|button|label|watermark', [], 1],
  ['rtl', 'RTL/i18n', 'urdu|rtl|translation|tarjuma|zabaan', ['admin'], 3],
  ['qa', 'QA', 'regression|testing|qa', [], 1],
]
export const modules: ModuleNode[] = projects.flatMap(({ id }) => nodes.map(([key, name, words, deps, effortHours]) => ({
  id: id + '-' + key, projectId: id, name, keywords: words.split('|'),
  dependsOn: deps.map(dep => id + '-' + dep), effortHours,
})))

type ClauseRow = [string, string, boolean, string]
const terms: Record<ProjectId, ClauseRow[]> = {
  finpay: [
    ['Hosted checkout', 'Maintain checkout labels, receipt copy and standard decline messages.', true, 'label|receipt copy|decline message|button text'],
    ['Merchant reporting', 'Provide daily dashboard totals and CSV ledger export.', true, 'daily totals|csv|dashboard totals'],
    ['Settlement integrations', 'Split payouts, new payment rails and refund hooks require a signed change order.', false, 'split payout|jazzcash|easypaisa|pos|refund|settlement'],
    ['Tax documents', 'FBR QR encoding and XML tax submissions are excluded.', false, 'fbr|tax qr|xml'],
  ],
  medcare: [
    ['Visit workflow', 'Support appointment reminders, consultation labels and standard prescription PDF download.', true, 'appointment reminder|consultation label|prescription pdf'],
    ['Portal access', 'Support patient OTP login and standard clinician roles.', true, 'otp|clinician login'],
    ['Localized documents', 'RTL localization and watermarked prescriptions require separate approval.', false, 'rtl|urdu|watermark|tarjuma'],
    ['Clinical governance', 'Delegated access and custom retention or audit exports are excluded.', false, 'delegated|retention|audit|guardian|cnic|nadra'],
  ],
  zayka: [
    ['Dispatch board', 'Display rider assignments, delivery labels and route filters.', true, 'route filter|delivery label|rider assignment'],
    ['Daily dispatch export', 'Provide daily CSV summaries of delivered orders.', true, 'daily csv|delivered orders'],
    ['Live fleet tracking', 'Live GPS, geofencing and route replay require separate approval.', false, 'gps|geofence|route replay|live location'],
    ['Cash reconciliation', 'Cash reconciliation, split settlements and rider payout automation are excluded.', false, 'cash on delivery|settlement|payout|reconciliation'],
  ],
}
export const clauses: SowClause[] = projects.flatMap(({ id }) => terms[id].map(([title, text, included, words], index) => ({
  id: id.toUpperCase() + '-' + (index + 1), projectId: id, title, text, included, keywords: words.split('|'),
})))
const titles: Record<ProjectId, string[]> = {
  finpay: ['Receipt preview', 'Merchant ledger filters', 'Settlement digest', 'Checkout analytics'],
  medcare: ['Visit summary header', 'Clinician search filters', 'Appointment digest', 'Clinic usage report'],
  zayka: ['Rider status badges', 'Dispatch saved filters', 'Depot shift digest', 'Weekly fleet report'],
}
export const backlog: BacklogSwapItem[] = projects.flatMap(({ id }) => titles[id].map((title, i) => ({
  id: id + '-b' + (i + 1), projectId: id, title, sprint: i < 2 ? 4 : 5, hours: [2, 4, 7, 11][i], status: 'unstarted',
})))

