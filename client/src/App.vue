<script setup>
import { useToastStore } from './stores/toast';
const toast = useToastStore();
</script>

<template>
  <RouterView />
  <div class="toasts" aria-live="polite">
    <div v-for="t in toast.items" :key="t.id" class="toast" :class="t.type" role="status" @click="toast.dismiss(t.id)">
      {{ t.text }}
    </div>
  </div>
</template>
