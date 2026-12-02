<script setup>
// Таблица Сивцева для проверки остроты зрения — фирменный элемент экранов входа.
// Последняя строка вместо случайных букв читается как название мастерской.
const props = defineProps({ caption: { type: String, default: '' } });
const ROWS = [
  ['Ш Б', '0.1'],
  ['М Н К', '0.2'],
  ['Ы М Б Ш', '0.3'],
  ['Б Ы Н К М', '0.4'],
  ['И Н Ш М К', '0.5'],
  ['Н Ш Ы И К Б', '0.6'],
  ['Ш И Н Б К Ы', '0.7'],
  ['К Н Ш М Ы Б И', '0.8'],
  ['О П Т И К М А С Т Е Р', '1.0'],
];
</script>

<template>
  <figure class="eye-chart" aria-label="Таблица для проверки зрения">
    <div v-for="([letters, v], i) in ROWS" :key="i" class="eye-row" :style="{ '--s': 1 - i * 0.094 }">
      <span class="eye-letters" aria-hidden="true">{{ letters }}</span>
      <span class="eye-v">V={{ v }}</span>
    </div>
    <figcaption v-if="props.caption">{{ props.caption }}</figcaption>
  </figure>
</template>
