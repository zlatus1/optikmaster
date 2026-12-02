<script setup>
import EyeChart from '../components/EyeChart.vue';
</script>

<template>
  <div style="min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--surface)">
    <div class="stack" style="align-items: center; text-align: center; max-width: 420px">
      <EyeChart style="font-size: 9px; margin: 0; width: 100%" />
      <h1>Такой страницы нет</h1>
      <p class="muted" style="margin: 0">Проверьте адрес или вернитесь на главную.</p>
      <RouterLink to="/" class="btn dark">На главную</RouterLink>
    </div>
  </div>
</template>
