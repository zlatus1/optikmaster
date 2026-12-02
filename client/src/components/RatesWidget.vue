<script setup>
// Курсы валют ЦБ РФ в шапке (сторонний API через сервер)
import { onMounted, ref } from 'vue';
import { api } from '../api';
import { fmtDate } from '../format';

const data = ref(null);
const failed = ref(false);
onMounted(async () => {
  try { data.value = await api.get('/rates'); } catch { failed.value = true; }
});
</script>

<template>
  <div class="rates" :title="data ? `Курсы ЦБ РФ на ${fmtDate(data.date)}` : ''">
    <template v-if="data">
      <span class="muted small hide-sm">ЦБ РФ, {{ fmtDate(data.date) }}</span>
      <span v-for="c in ['USD', 'EUR', 'CNY']" :key="c"><span class="cur">{{ c }}</span><b>{{ data.rates[c]?.toFixed(2) }}</b></span>
    </template>
    <span v-else-if="failed" class="muted small">Курсы ЦБ недоступны</span>
  </div>
</template>
