<script setup>
// Прайс-лист: закупочная цена в валюте поставщика → цена в рублях по курсу ЦБ РФ с наценкой.
// Просмотр — всем сотрудникам, редактирование позиций и категорий — администратору.
import { computed, onMounted, reactive, ref } from 'vue';
import { api } from '../api';
import { useAuthStore } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { fmtMoney, fmtCurrency, fmtDate, fmtDateTime } from '../format';
import Modal from '../components/Modal.vue';
import Icon from '../components/Icon.vue';

const auth = useAuthStore();
const toast = useToastStore();
const services = ref([]);
const categories = ref([]);
const rates = ref(null);
const filter = reactive({ search: '', categoryId: '', showInactive: false });
const editing = ref(null);
const form = reactive({});
const errors = ref({});
const catModal = ref(false);
const newCat = ref('');

async function load() {
  [services.value, categories.value] = await Promise.all([api.get('/services'), api.get('/categories')]);
}
async function loadRates(force = false) {
  try {
    rates.value = force ? await api.post('/rates/refresh') : await api.get('/rates');
    if (force) { toast.show(rates.value.warning || 'Курсы обновлены по данным ЦБ РФ', rates.value.warning ? 'error' : 'success'); await load(); }
  } catch (e) {
    toast.error(e);
  }
}

const visible = computed(() => services.value.filter((s) =>
  (filter.showInactive || s.is_active)
  && (!filter.categoryId || s.category_id === Number(filter.categoryId))
  && (!filter.search || s.name.toLowerCase().includes(filter.search.toLowerCase()))));
const grouped = computed(() => {
  const g = {};
  for (const s of visible.value) (g[s.category_name] ||= []).push(s);
  return g;
});

// Предпросмотр цены в рублях прямо в форме
const preview = computed(() => {
  const rate = form.currency === 'RUB' ? 1 : rates.value?.rates[form.currency];
  if (!rate || form.basePrice === '' || form.basePrice === undefined) return null;
  return Math.round(Number(form.basePrice) * rate * (1 + (Number(form.markupPercent) || 0) / 100));
});

function openEdit(s) {
  errors.value = {};
  Object.assign(form, s
    ? { categoryId: s.category_id, name: s.name, description: s.description || '', basePrice: s.base_price, currency: s.currency, markupPercent: s.markup_percent, durationDays: s.duration_days, isActive: !!s.is_active }
    : { categoryId: categories.value[0]?.id, name: '', description: '', basePrice: '', currency: 'RUB', markupPercent: 0, durationDays: 1, isActive: true });
  editing.value = s || {};
}

async function save() {
  errors.value = {};
  try {
    const body = { ...form, categoryId: Number(form.categoryId) };
    if (editing.value.id) await api.put(`/services/${editing.value.id}`, body);
    else await api.post('/services', body);
    toast.show('Позиция прайса сохранена');
    editing.value = null;
    load();
  } catch (e) {
    errors.value = e.fieldErrors;
    if (!e.details?.length) toast.error(e);
  }
}

async function remove(s) {
  if (!confirm(`Удалить «${s.name}» из прайса? В старых заказах позиция сохранится с прежней ценой.`)) return;
  try { await api.del(`/services/${s.id}`); toast.show('Позиция удалена'); load(); } catch (e) { toast.error(e); }
}

async function addCategory() {
  try { await api.post('/categories', { name: newCat.value }); newCat.value = ''; load(); } catch (e) { toast.error(e.details?.[0]?.message ? e.details[0].message : e); }
}
async function renameCategory(c) {
  const name = prompt('Новое название категории', c.name);
  if (!name || name === c.name) return;
  try { await api.put(`/categories/${c.id}`, { name }); load(); } catch (e) { toast.error(e); }
}
async function removeCategory(c) {
  if (!confirm(`Удалить категорию «${c.name}»?`)) return;
  try { await api.del(`/categories/${c.id}`); load(); } catch (e) { toast.error(e); }
}

onMounted(() => { load(); loadRates(); });
</script>

<template>
  <div class="page-head">
    <h1>Прайс-лист</h1>
    <div class="spacer" />
    <template v-if="auth.isAdmin">
      <button class="btn" @click="catModal = true">Категории</button>
      <button class="btn primary" @click="openEdit(null)"><Icon name="plus" /> Добавить позицию</button>
    </template>
  </div>

  <div class="grid with-aside">
    <section class="card">
      <div class="filters">
        <input v-model="filter.search" type="search" placeholder="Поиск по названию" aria-label="Поиск по прайсу" />
        <select v-model="filter.categoryId" aria-label="Категория">
          <option value="">Все категории</option>
          <option v-for="c in categories" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
        </select>
        <label v-if="auth.isAdmin" class="check small"><input v-model="filter.showInactive" type="checkbox" /> Показать скрытые</label>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Позиция</th><th class="num hide-sm">Закупка</th><th class="num hide-sm">Наценка</th><th class="num">Цена, ₽</th><th class="num hide-sm">Срок</th><th v-if="auth.isAdmin"></th></tr>
          </thead>
          <tbody v-for="(list, cat) in grouped" :key="cat">
            <tr><td :colspan="auth.isAdmin ? 6 : 5" style="background: var(--bg); font-weight: 650">{{ cat }}</td></tr>
            <tr v-for="s in list" :key="s.id" :style="s.is_active ? '' : 'opacity: .5'">
              <td>{{ s.name }}<div v-if="s.description" class="small muted">{{ s.description }}</div></td>
              <td class="num nowrap hide-sm">{{ s.currency === 'RUB' ? '—' : fmtCurrency(s.base_price, s.currency) }}</td>
              <td class="num hide-sm">{{ s.markup_percent ? `${s.markup_percent}%` : '—' }}</td>
              <td class="num nowrap"><b>{{ fmtMoney(s.price_rub) }}</b></td>
              <td class="num hide-sm nowrap">{{ s.duration_days ? `${s.duration_days} дн.` : 'сразу' }}</td>
              <td v-if="auth.isAdmin" class="right nowrap">
                <button class="btn ghost sm" :aria-label="`Изменить ${s.name}`" @click="openEdit(s)"><Icon name="edit" :size="16" /></button>
                <button class="btn ghost sm" :aria-label="`Удалить ${s.name}`" @click="remove(s)"><Icon name="trash" :size="16" /></button>
              </td>
            </tr>
          </tbody>
          <tbody v-if="!visible.length"><tr><td colspan="6" class="empty">Ничего не найдено</td></tr></tbody>
        </table>
      </div>
    </section>

    <aside class="card card-body stack" style="gap: 12px">
      <h2>Курсы ЦБ РФ</h2>
      <template v-if="rates">
        <p class="small muted" style="margin: 0">На {{ fmtDate(rates.date) }}, получены {{ fmtDateTime(rates.fetchedAt) }}</p>
        <div v-for="c in ['USD', 'EUR', 'CNY']" :key="c" class="row" style="justify-content: space-between">
          <span>{{ c }}</span><b>{{ rates.rates[c]?.toFixed(4) }} ₽</b>
        </div>
        <p v-if="rates.warning" class="alert-box small" style="margin: 0">{{ rates.warning }}</p>
      </template>
      <p v-else class="muted small">Курсы загружаются…</p>
      <p class="small muted" style="margin: 0">Цены на линзы и оправы от поставщиков в валюте пересчитываются по курсу ЦБ автоматически. В заказе цена фиксируется на момент приёма.</p>
      <button v-if="auth.isAdmin" class="btn" @click="loadRates(true)"><Icon name="refresh" :size="16" /> Обновить курсы</button>
    </aside>
  </div>

  <Modal v-if="editing" :title="editing.id ? 'Позиция прайса' : 'Новая позиция'" @close="editing = null">
    <form class="form-grid" novalidate @submit.prevent="save">
      <label class="field full"><span>Название</span><input v-model="form.name" :class="{ invalid: errors.name }" /><span v-if="errors.name" class="err">{{ errors.name }}</span></label>
      <label class="field"><span>Категория</span>
        <select v-model="form.categoryId"><option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option></select>
      </label>
      <label class="field"><span>Срок выполнения, дней</span><input v-model.number="form.durationDays" type="number" min="0" max="365" :class="{ invalid: errors.durationDays }" /></label>
      <label class="field"><span>Цена (закупочная для валюты)</span><input v-model.number="form.basePrice" type="number" min="0" step="0.01" :class="{ invalid: errors.basePrice }" /><span v-if="errors.basePrice" class="err">{{ errors.basePrice }}</span></label>
      <label class="field"><span>Валюта</span>
        <select v-model="form.currency"><option value="RUB">RUB — рубль</option><option value="USD">USD — доллар США</option><option value="EUR">EUR — евро</option><option value="CNY">CNY — юань</option></select>
      </label>
      <label class="field"><span>Наценка, %</span><input v-model.number="form.markupPercent" type="number" min="0" max="1000" :class="{ invalid: errors.markupPercent }" /></label>
      <div class="field"><span>Цена для клиента</span><div style="height: 38px; display: flex; align-items: center; font-size: 1.15rem; font-weight: 700">{{ preview === null ? '—' : fmtMoney(preview) }}</div></div>
      <label class="field full"><span>Описание</span><textarea v-model="form.description" rows="2" /></label>
      <label class="check full"><input v-model="form.isActive" type="checkbox" /> Показывать в прайсе и при приёме заказа</label>
      <div class="form-actions full" style="margin: 0">
        <button type="button" class="btn" @click="editing = null">Отмена</button>
        <button class="btn primary">Сохранить</button>
      </div>
    </form>
  </Modal>

  <Modal v-if="catModal" title="Категории прайса" @close="catModal = false">
    <div class="stack" style="gap: 10px">
      <div v-for="c in categories" :key="c.id" class="row" style="justify-content: space-between">
        <span>{{ c.name }} <span class="muted small">({{ c.services_count }})</span></span>
        <span>
          <button class="btn ghost sm" @click="renameCategory(c)"><Icon name="edit" :size="16" /></button>
          <button class="btn ghost sm" :disabled="c.services_count > 0" :title="c.services_count ? 'В категории есть позиции' : 'Удалить'" @click="removeCategory(c)"><Icon name="trash" :size="16" /></button>
        </span>
      </div>
      <form class="input-group" @submit.prevent="addCategory">
        <input v-model="newCat" placeholder="Новая категория" aria-label="Название новой категории" />
        <button class="btn primary" :disabled="newCat.trim().length < 2">Добавить</button>
      </form>
    </div>
  </Modal>
</template>
