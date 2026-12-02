<script setup>
import { computed } from 'vue';
const props = defineProps({ page: Number, pages: Number, total: Number });
const emit = defineEmits(['change']);
// Компактный список страниц: 1 … 4 5 6 … 12
const list = computed(() => {
  const out = [];
  for (let p = 1; p <= props.pages; p++) {
    if (p === 1 || p === props.pages || Math.abs(p - props.page) <= 1) out.push(p);
    else if (out.at(-1) !== '…') out.push('…');
  }
  return out;
});
</script>

<template>
  <div class="pagination">
    <span class="muted small">Всего: {{ total }}</span>
    <div v-if="pages > 1" class="pages">
      <button :disabled="page <= 1" aria-label="Предыдущая страница" @click="emit('change', page - 1)">‹</button>
      <template v-for="(p, i) in list" :key="i">
        <button v-if="p !== '…'" :class="{ on: p === page }" @click="emit('change', p)">{{ p }}</button>
        <span v-else class="muted">…</span>
      </template>
      <button :disabled="page >= pages" aria-label="Следующая страница" @click="emit('change', page + 1)">›</button>
    </div>
  </div>
</template>
