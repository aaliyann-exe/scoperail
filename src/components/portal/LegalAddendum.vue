<script setup lang="ts">
import { computed } from 'vue'
import { useScopeStore } from '@/stores/scopeStore'
import type { ClientRequest, ProjectId } from '@/types/scope'
import { clauseLabel, money, projects, usd, utcStamp, type Seal } from './workspace'

const props = defineProps<{ project: ProjectId; records: ClientRequest[]; seals?: Record<string, Seal | null> }>()
const sealed = (r: ClientRequest) => props.seals?.[r.id] ?? null
const store = useScopeStore()
const swapped = (r: ClientRequest) => r.resolution === 'swapped'
const fee = (r: ClientRequest) => swapped(r) ? 0 : r.burnPkr
const feeUsd = (r: ClientRequest) => swapped(r) ? 0 : r.burnUsd
const days = (r: ClientRequest) => swapped(r) ? 0 : r.slipDays
const totals = computed(() => ({
  pkr: props.records.reduce((s, r) => s + fee(r), 0),
  usd: props.records.reduce((s, r) => s + feeUsd(r), 0),
  days: props.records.reduce((s, r) => s + days(r), 0),
  hours: props.records.reduce((s, r) => s + r.hours, 0),
}))
const clauseRows = (r: ClientRequest) => r.clauseIds.map(id => ({ id, title: store.clauses.find(c => c.id === id)?.title ?? '' }))
const itemRows = (r: ClientRequest) => r.tradedItemIds.map(id => ({ id, item: store.backlog.find(i => i.id === id) }))
</script>

<template>
  <Teleport to="body">
    <article class="sr-addendum" aria-hidden="true">
      <p class="eyebrow">ScopeRail · {{ projects[project] }} · Statement of Work</p>
      <h1>Change-Order Addendum</h1>
      <p v-if="!records.length">No approved change orders or scope swaps are recorded for this project.</p>
      <template v-else>
        <section v-for="(r, n) in records" :key="r.id">
          <h2>{{ swapped(r) ? 'Scope-Swap Addendum' : 'Paid Change Order' }} <span class="ref">No. {{ n + 1 }} / {{ r.id }}</span></h2>
          <p class="ref">Request dated {{ r.createdAt.slice(0,10) }} UTC via {{ r.channel }}</p>
          <blockquote>{{ r.message }}</blockquote>
          <h3>Referenced clauses</h3>
          <ul v-if="r.clauseIds.length"><li v-for="c in clauseRows(r)" :key="c.id"><span class="ref">{{ clauseLabel(c.id) }}</span><template v-if="c.title"> · {{ c.title }}</template></li></ul>
          <p v-else>None recorded</p>
          <table>
            <tbody>
              <tr><th scope="row">Additional work</th><td class="ref">{{ r.hours }} h</td></tr>
              <tr><th scope="row">Fee adjustment (PKR)</th><td class="ref">{{ money(fee(r)) }}</td></tr>
              <tr><th scope="row">Fee adjustment (USD)</th><td class="ref">{{ usd(feeUsd(r)) }}</td></tr>
              <tr><th scope="row">Delivery extension</th><td class="ref">{{ days(r) }} days</td></tr>
            </tbody>
          </table>
          <template v-if="swapped(r)">
            <h3>Backlog work exchanged</h3>
            <ul><li v-for="row in itemRows(r)" :key="row.id"><span class="ref">{{ row.id }}</span> · {{ row.item?.title ?? 'Backlog item' }}<template v-if="row.item"> <span class="ref">(Sprint {{ row.item.sprint }}, {{ row.item.hours }} h)</span></template></li></ul>
          </template>
          <p>Client decision recorded: {{ swapped(r) ? 'Scope swap confirmed' : 'Paid change order approved' }}.</p>
        </section>
        <section class="totals">
          <h2>Totals</h2>
          <table>
            <tbody>
              <tr><th scope="row">Orders in this addendum</th><td class="ref">{{ records.length }}</td></tr>
              <tr><th scope="row">Additional work</th><td class="ref">{{ totals.hours }} h</td></tr>
              <tr><th scope="row">Total fee (PKR)</th><td class="ref">{{ money(totals.pkr) }}</td></tr>
              <tr><th scope="row">Total fee (USD)</th><td class="ref">{{ usd(totals.usd) }}</td></tr>
              <tr><th scope="row">Total delivery extension</th><td class="ref">{{ totals.days }} days</td></tr>
            </tbody>
          </table>
        </section>
        <section class="signoff">
          <h2>Sign-off</h2>
          <div class="sig">
            <div v-if="records.length === 1 && sealed(records[0])" class="sealed">
              <p class="signed">{{ sealed(records[0])!.name }}</p><span class="line"></span>
              <p>Client stakeholder · {{ projects[project] }}</p>
              <p class="ref">{{ utcStamp(sealed(records[0])!.signedAt) }} · SEAL {{ sealed(records[0])!.hash }}</p></div>
            <div v-else><span class="line"></span><p>Client stakeholder · {{ projects[project] }}</p><p class="ref">Date: ____ / ____ / ________</p></div>
            <div><span class="line"></span><p>Agency project manager · ScopeRail</p><p class="ref">Date: ____ / ____ / ________</p></div>
          </div>
        </section>
      </template>
    </article>
  </Teleport>
</template>

<style>
.sr-addendum { display: none; }
@media print {
  @page { size: A4; margin: 16mm; }
  html, body:has(.sr-addendum) { background: #FFFFFF !important; color: #111111 !important; }
  body:has(.sr-addendum) > :not(.sr-addendum) { display: none !important; }
  .sr-addendum { display: block !important; color: #111111; background: #FFFFFF; font: 10.5pt/1.5 "Plus Jakarta Sans", Georgia, sans-serif; overflow-wrap: anywhere; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sr-addendum h1, .sr-addendum h2 { font-family: "Instrument Serif", Georgia, serif; font-weight: 400; letter-spacing: -.025em; color: #111111; }
  .sr-addendum h1 { font-size: 34pt; line-height: 1.05; margin: 4pt 0 14pt; }
  .sr-addendum h2 { font-size: 20pt; line-height: 1.15; margin: 0 0 6pt; }
  .sr-addendum h3 { font-size: 10pt; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; margin: 10pt 0 4pt; color: #111111; }
  .sr-addendum .eyebrow { font: 500 8.5pt "JetBrains Mono", monospace; text-transform: uppercase; letter-spacing: .09em; }
  .sr-addendum section { border-top: 1.5pt solid #111111; padding-top: 10pt; margin-top: 16pt; break-inside: avoid; }
  .sr-addendum p, .sr-addendum li { color: #111111; margin: 4pt 0; }
  .sr-addendum ul { margin: 0; padding-left: 16pt; }
  .sr-addendum blockquote { margin: 8pt 0; padding-left: 10pt; border-left: 2pt solid #111111; white-space: pre-wrap; font-style: italic; }
  .sr-addendum .ref { font-family: "JetBrains Mono", monospace; font-size: 9.5pt; font-variant-numeric: tabular-nums; }
  .sr-addendum h2 .ref { font-size: 9pt; letter-spacing: 0; margin-left: 6pt; }
  .sr-addendum table { width: 100%; border-collapse: collapse; margin: 8pt 0; }
  .sr-addendum th, .sr-addendum td { border-bottom: .5pt solid #BBBBBB; padding: 4pt 0; text-align: left; font-weight: 400; }
  .sr-addendum td { text-align: right; }
  .sr-addendum .totals th, .sr-addendum .totals td { font-weight: 700; }
  .sr-addendum .signed { font: italic 28pt/1.1 "Instrument Serif", Georgia, serif; margin: 0; color: #111111; }
  .sr-addendum .sealed .line { height: 0; }
  .sr-addendum .sig { display: grid; grid-template-columns: 1fr 1fr; gap: 24pt; margin-top: 40pt; }
  .sr-addendum .line { display: block; border-bottom: 1pt solid #111111; height: 28pt; }
}
</style>
