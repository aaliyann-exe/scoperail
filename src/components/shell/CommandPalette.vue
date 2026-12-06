<script setup lang="ts">
import { computed, onMounted, ref, watch, nextTick } from 'vue'
import { Search, CornerDownLeft } from 'lucide-vue-next'
const props = defineProps<{ commands: { id: string; label: string; group: string; run: () => void }[] }>()
const emit = defineEmits<{close: []}>()
const dialog = ref<HTMLDialogElement>()
const query = ref('')
const active = ref(0)
const matches = computed(() => props.commands.filter(c => (c.group+' '+c.label).toLowerCase().includes(query.value.trim().toLowerCase())))
watch(query, () => active.value = 0)
function move(n: number) {
  active.value = (active.value + n + matches.value.length) % (matches.value.length || 1)
  nextTick(() => document.getElementById('cmd-'+active.value)?.scrollIntoView({block:'nearest'}))
}
function choose(i: number) {
  const cmd = matches.value[i]
  if (cmd) { emit('close'); cmd.run() }
}
onMounted(() => dialog.value?.showModal())
</script>
<template>
  <dialog ref="dialog" class="sr-modal command-dialog" aria-label="Command palette" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="command-search"><Search :size="19"/><input v-model="query" autofocus role="combobox" aria-label="Search commands and requests" aria-controls="command-list" aria-expanded="true" :aria-activedescendant="matches.length ? 'cmd-'+active : undefined" placeholder="Search requests or commands…" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="choose(active)"><button @click="emit('close')">Esc</button></div>
    <div id="command-list" role="listbox" aria-label="Commands" class="cmd-list">
      <button v-for="(cmd,i) in matches" :id="'cmd-'+i" :key="cmd.id" role="option" :aria-selected="active===i" tabindex="-1" @click="choose(i)"><small>{{ cmd.group }}</small><span>{{ cmd.label }}</span><CornerDownLeft v-if="active===i" :size="14"/></button>
      <p v-if="!matches.length" class="empty">No matching commands or requests.</p>
    </div>
  </dialog>
</template>
