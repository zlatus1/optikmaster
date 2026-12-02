<script setup>
defineProps({ code: String, name: String });
</script>

<template>
  <span class="badge" :class="`st-${code}`">{{ name }}</span>
</template>
