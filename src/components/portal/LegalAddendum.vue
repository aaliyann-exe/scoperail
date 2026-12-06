<script setup lang="ts">
import { useScopeStore } from '@/stores/scopeStore'
import type { ClientRequest, ProjectId } from '@/types/scope'
import { money, projects } from './workspace'

defineProps<{ project: ProjectId; records: ClientRequest[] }>()
const store = useScopeStore()
</script>

<template>
  <Teleport to="body">
    <article class="sr-addendum">
      <p>ScopeRail · {{ projects[project] }} · Statement of work</p>
      <h1>Legal Change-Order Addendum</h1>
      <p v-if="!records.length">No approved change orders or scope swaps are recorded for this project.</p>
      <section v-for="r in records" :key="r.id">
        <h2>{{ r.resolution === 'swapped' ? 'Scope-Swap Addendum' : 'Paid Change Order' }}</h2>
        <p class="ref">{{ r.id }} · Request dated {{ r.createdAt.slice(0,10) }} UTC</p>
        <blockquote>{{ r.message }}</blockquote>
        <p>Referenced clauses: {{ r.clauseIds.join(', ') || 'None recorded' }}</p>
        <p>Additional work: {{ r.hours }} h · Fee adjustment: {{ money(r.resolution === 'swapped' ? 0 : r.burnPkr) }} · Delivery extension: {{ r.resolution === 'swapped' ? 0 : r.slipDays }} days</p>
        <template v-if="r.resolution === 'swapped'"><h3>Backlog work exchanged</h3>
          <ul><li v-for="id in r.tradedItemIds" :key="id">{{ store.backlog.find(i => i.id === id)?.title ?? id }} ({{ id }})</li></ul>
        </template>
        <p>Client decision recorded · {{ r.resolution === 'swapped' ? 'Scope swap confirmed' : 'Paid change order approved' }}</p>
      </section>
    </article>
  </Teleport>
</template>

<style>
.sr-addendum { display: none; }
@media print {
  body:has(.sr-addendum) > :not(.sr-addendum) { display: none !important; }
  body:has(.sr-addendum), .sr-addendum { background: white !important; color: black !important; }
  .sr-addendum { display: block; padding: 8mm; font: 11pt/1.5 Georgia, serif; overflow-wrap: anywhere; }
  .sr-addendum h1,.sr-addendum h2 { font: 400 32pt/1.1 "Instrument Serif",Georgia,serif; margin: 12pt 0; }
  .sr-addendum h2 { font-size: 22pt; }
  .sr-addendum section { border-top: 1px solid #555; margin-top: 16pt; break-inside: avoid; }
  .sr-addendum p { color: black; margin: 6pt 0; }
  .sr-addendum blockquote { white-space: pre-wrap; font-style: italic; }
  .sr-addendum .ref { font-family: "JetBrains Mono",monospace; font-variant-numeric: tabular-nums; }
}
</style>
