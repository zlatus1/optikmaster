<script setup>
import { onMounted, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
defineProps({ title: String });
const emit = defineEmits(['close']);
const onKey = (e) => { if (e.key === 'Escape') emit('close'); };
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="modal-backdrop" @mousedown.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="title">
      <div class="modal-head">
        <h2>{{ title }}</h2>
        <button class="btn ghost sm" aria-label="Закрыть" @click="emit('close')"><Icon name="close" /></button>
      </div>
      <div class="modal-body"><slot /></div>
    </div>
  </div>
</template>
