<script setup>
// Поле ввода с подсказками (используется для DaData: организации и адреса).
// Запросы отправляются с задержкой 350 мс и не чаще, чем пользователь печатает.
import { ref, watch } from 'vue';

const model = defineModel({ type: String, default: '' });
const props = defineProps({
  fetcher: { type: Function, required: true }, // async (query) => [{ label, sub, value }]
  minChars: { type: Number, default: 3 },
  invalid: Boolean,
  placeholder: String,
  id: String,
});
const emit = defineEmits(['pick']);

const items = ref([]);
const open = ref(false);
const active = ref(-1);
const note = ref('');
let timer;
let skipNext = false;
let seq = 0;
const inputEl = ref(null);

watch(model, (q) => {
  if (skipNext) { skipNext = false; return; }
  clearTimeout(timer);
  // Подсказки нужны только когда человек печатает; программное заполнение (например, по ИНН) их не открывает
  if (document.activeElement !== inputEl.value) return;
  if (!q || q.trim().length < props.minChars) { items.value = []; open.value = false; return; }
  timer = setTimeout(async () => {
    const my = ++seq;
    try {
      const res = await props.fetcher(q.trim());
      if (my !== seq) return; // пришёл ответ на устаревший запрос
      items.value = res;
      note.value = '';
      open.value = res.length > 0;
      active.value = -1;
    } catch (e) {
      if (my !== seq) return;
      items.value = [];
      note.value = e.message;
      open.value = false;
    }
  }, 350);
});

function pick(item) {
  skipNext = true;
  model.value = item.value;
  open.value = false;
  emit('pick', item);
}

const onBlur = () => setTimeout(() => { open.value = false; }, 150);

function onKey(e) {
  if (!open.value) return;
  if (e.key === 'ArrowDown') { active.value = Math.min(items.value.length - 1, active.value + 1); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { active.value = Math.max(0, active.value - 1); e.preventDefault(); }
  else if (e.key === 'Enter' && active.value >= 0) { pick(items.value[active.value]); e.preventDefault(); }
  else if (e.key === 'Escape') open.value = false;
}
</script>

<template>
  <div class="suggest">
    <input :id="id" ref="inputEl" v-model="model" :class="{ invalid }" :placeholder="placeholder" autocomplete="off"
           role="combobox" :aria-expanded="open" @keydown="onKey" @blur="onBlur" />
    <ul v-if="open" class="suggest-list" role="listbox">
      <li v-for="(it, i) in items" :key="i" :class="{ on: i === active }" role="option" @mousedown.prevent="pick(it)">
        {{ it.label }}<small v-if="it.sub">{{ it.sub }}</small>
      </li>
    </ul>
    <span v-if="note" class="hint">Подсказки недоступны: {{ note }}</span>
  </div>
</template>
