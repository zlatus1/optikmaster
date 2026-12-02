<script setup>
// Приём и редактирование заказа: клиент, мастер, позиции из прайса (цены по курсу ЦБ), рецепт, срок, предоплата
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { useToastStore } from '../stores/toast';
import { fmtMoney, fmtPhone, fmtCurrency } from '../format';
import SuggestInput from '../components/SuggestInput.vue';
import Modal from '../components/Modal.vue';
import ClientForm from '../components/ClientForm.vue';
import Icon from '../components/Icon.vue';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const editId = route.params.id ? Number(route.params.id) : null;

const masters = ref([]);
const services = ref([]);
const client = ref(null);
const clientQuery = ref('');
const showNewClient = ref(false);
const errors = ref({});
const saving = ref(false);
const loadError = ref('');
const dueTouched = ref(false);

const f = reactive({
  type: 'repair',
  masterId: '',
  description: '',
  dueDate: '',
  prepayment: 0,
  items: [],
  rx: { od_sph: '', od_cyl: '', od_axis: '', os_sph: '', os_cyl: '', os_axis: '', pd: '', note: '' },
});
const addServiceId = ref('');

const byCategory = computed(() => {
  const groups = {};
  for (const s of services.value) (groups[s.category_name] ||= []).push(s);
  return groups;
});
const total = computed(() => f.items.reduce((sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0));

// Плановая дата: сегодня + максимальный срок выбранных услуг (пока пользователь не задал дату сам)
const today = new Date().toISOString().slice(0, 10);
watch(() => f.items.map((i) => i.days), (days) => {
  if (editId || dueTouched.value) return;
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, ...days.filter((x) => Number.isFinite(x))));
  f.dueDate = d.toISOString().slice(0, 10);
}, { immediate: true });

function addService() {
  const s = services.value.find((x) => x.id === Number(addServiceId.value));
  if (!s) return;
  const existing = f.items.find((i) => i.serviceId === s.id);
  if (existing) existing.quantity++;
  else f.items.push({ serviceId: s.id, name: s.name, quantity: 1, unitPrice: s.price_rub, days: s.duration_days, source: s });
  addServiceId.value = '';
}
const addCustom = () => f.items.push({ serviceId: null, name: '', quantity: 1, unitPrice: 0, days: null });

const clientFetcher = async (q) => (await api.get('/clients', { search: q, limit: 8 })).items
  .map((c) => ({ label: c.name, sub: fmtPhone(c.phone) + (c.inn ? `, ИНН ${c.inn}` : ''), value: c.name, client: c }));

// Если текст в поле клиента изменили после выбора — выбор сбрасывается
watch(clientQuery, (q) => { if (client.value && q !== client.value.name) client.value = null; });

function onClientCreated(c) {
  client.value = c;
  clientQuery.value = c.name;
  showNewClient.value = false;
}

const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

async function save() {
  errors.value = {};
  if (!client.value) { errors.value = { clientId: 'Выберите клиента из списка или добавьте нового' }; return; }
  const body = {
    type: f.type,
    clientId: client.value.id,
    masterId: f.masterId ? Number(f.masterId) : null,
    description: f.description,
    dueDate: f.dueDate || undefined,
    prepayment: Number(f.prepayment) || 0,
    items: f.items.map((i) => ({ serviceId: i.serviceId, name: i.name, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })),
    prescription: f.type === 'manufacture'
      ? Object.fromEntries(Object.entries(f.rx).map(([k, v]) => [k, k === 'note' ? v : num(v)]))
      : null,
  };
  saving.value = true;
  try {
    const saved = editId ? await api.put(`/orders/${editId}`, body) : await api.post('/orders', body);
    toast.show(editId ? 'Заказ сохранён' : `Заказ ${saved.number} принят`);
    router.push(`/orders/${saved.id}`);
  } catch (e) {
    errors.value = e.fieldErrors;
    toast.error(e.details?.length ? `${e.message}: ${e.details.map((d) => d.message).join('; ')}` : e);
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  try {
    [masters.value, services.value] = await Promise.all([api.get('/users/masters'), api.get('/services', { active: 'true' })]);
    if (editId) {
      const o = await api.get(`/orders/${editId}`);
      if (o.is_final) { toast.show('Завершённый заказ нельзя изменить', 'error'); router.replace(`/orders/${editId}`); return; }
      client.value = await api.get(`/clients/${o.client_id}`);
      clientQuery.value = client.value.name;
      Object.assign(f, {
        type: o.type, masterId: o.master_id ? String(o.master_id) : '', description: o.description,
        dueDate: o.due_date, prepayment: o.prepayment,
        items: o.items.map((i) => ({ serviceId: i.service_id, name: i.name, quantity: i.quantity, unitPrice: i.unit_price, days: null })),
      });
      if (o.prescription) for (const k of Object.keys(f.rx)) f.rx[k] = o.prescription[k] ?? '';
    } else if (route.query.clientId) {
      client.value = await api.get(`/clients/${route.query.clientId}`);
      clientQuery.value = client.value.name;
    }
  } catch (e) {
    loadError.value = e.message;
  }
});
</script>

<template>
  <div class="page-head">
    <RouterLink :to="editId ? `/orders/${editId}` : '/orders'" class="btn ghost sm" aria-label="Назад"><Icon name="back" /></RouterLink>
    <h1>{{ editId ? 'Редактирование заказа' : 'Новый заказ' }}</h1>
  </div>
  <div v-if="loadError" class="alert-box error">{{ loadError }}</div>

  <form v-else class="grid grid-2" style="align-items: start" novalidate @submit.prevent="save">
    <div class="stack">
      <section class="card card-body form-grid">
        <div class="full">
          <div class="segmented" role="group" aria-label="Тип заказа">
            <button type="button" :class="{ on: f.type === 'repair' }" @click="f.type = 'repair'">Ремонт</button>
            <button type="button" :class="{ on: f.type === 'manufacture' }" @click="f.type = 'manufacture'">Изготовление</button>
          </div>
        </div>
        <div class="field full">
          <span>Клиент</span>
          <div class="input-group">
            <SuggestInput v-model="clientQuery" :fetcher="clientFetcher" :min-chars="2" :invalid="!!errors.clientId"
                          placeholder="Имя, телефон или ИНН" style="flex: 1" @pick="(it) => (client = it.client)" />
            <button type="button" class="btn" @click="showNewClient = true"><Icon name="plus" /> Новый</button>
          </div>
          <span v-if="errors.clientId" class="err">{{ errors.clientId }}</span>
          <span v-else-if="client" class="hint">Выбран: <b>{{ client.name }}</b>, {{ fmtPhone(client.phone) }}</span>
        </div>
        <label class="field full">
          <span>Что сделать</span>
          <textarea v-model="f.description" rows="3" maxlength="2000" :class="{ invalid: errors.description }"
                    placeholder="Например: сломана дужка у шарнира, заменить винты" />
          <span v-if="errors.description" class="err">{{ errors.description }}</span>
        </label>
        <label class="field">
          <span>Мастер</span>
          <select v-model="f.masterId">
            <option value="">Назначить позже</option>
            <option v-for="m in masters" :key="m.id" :value="String(m.id)">{{ m.full_name }}</option>
          </select>
        </label>
        <label class="field">
          <span>Срок готовности</span>
          <input v-model="f.dueDate" type="date" :min="editId ? undefined : today" @input="dueTouched = true" />
          <span class="hint">По умолчанию — самый долгий срок из выбранных услуг</span>
        </label>
      </section>

      <section v-if="f.type === 'manufacture'" class="card">
        <div class="card-head"><h2>Рецепт</h2><span class="muted small">из назначения окулиста</span></div>
        <div class="card-body">
          <div class="table-wrap">
            <table class="rx">
              <thead><tr><th></th><th>Sph</th><th>Cyl</th><th>Ax</th></tr></thead>
              <tbody>
                <tr v-for="eye in ['od', 'os']" :key="eye">
                  <th>{{ eye === 'od' ? 'OD (правый)' : 'OS (левый)' }}</th>
                  <td><input v-model="f.rx[`${eye}_sph`]" type="number" step="0.25" min="-30" max="30" style="width: 90px" :aria-label="`${eye} sph`" /></td>
                  <td><input v-model="f.rx[`${eye}_cyl`]" type="number" step="0.25" min="-10" max="10" style="width: 90px" :aria-label="`${eye} cyl`" /></td>
                  <td><input v-model="f.rx[`${eye}_axis`]" type="number" step="1" min="0" max="180" style="width: 80px" :aria-label="`${eye} axis`" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="form-grid" style="margin-top: 12px">
            <label class="field"><span>Межзрачковое расстояние, мм</span><input v-model="f.rx.pd" type="number" step="0.5" min="40" max="80" /></label>
            <label class="field"><span>Примечание</span><input v-model="f.rx.note" maxlength="500" placeholder="Для чтения, для дали…" /></label>
          </div>
          <p v-if="Object.keys(errors).some((k) => k.startsWith('prescription'))" class="err small">Проверьте значения рецепта: допустимые диапазоны Sph ±30, Cyl ±10, Ax 0–180, PD 40–80.</p>
        </div>
      </section>
    </div>

    <div class="stack">
      <section class="card">
        <div class="card-head"><h2>Работы и материалы</h2></div>
        <div class="card-body stack" style="gap: 12px">
          <div class="input-group">
            <select v-model="addServiceId" aria-label="Позиция из прайса" @change="addService">
              <option value="">Добавить из прайс-листа…</option>
              <optgroup v-for="(list, cat) in byCategory" :key="cat" :label="cat">
                <option v-for="s in list" :key="s.id" :value="s.id" :disabled="s.price_rub === null">
                  {{ s.name }} — {{ s.price_rub === null ? 'нет курса' : fmtMoney(s.price_rub) }}
                </option>
              </optgroup>
            </select>
            <button type="button" class="btn" @click="addCustom">Своя позиция</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Позиция</th><th style="width: 70px">Кол-во</th><th style="width: 110px" class="num">Цена, ₽</th><th></th></tr></thead>
              <tbody>
                <tr v-for="(it, idx) in f.items" :key="idx">
                  <td>
                    <input v-if="!it.serviceId" v-model="it.name" placeholder="Название" aria-label="Название позиции" />
                    <template v-else>{{ it.name }}</template>
                    <div v-if="it.source && it.source.currency !== 'RUB'" class="small muted">
                      {{ fmtCurrency(it.source.base_price, it.source.currency) }} по курсу ЦБ + {{ it.source.markup_percent }}%
                    </div>
                  </td>
                  <td><input v-model.number="it.quantity" type="number" min="1" max="1000" aria-label="Количество" /></td>
                  <td><input v-model.number="it.unitPrice" type="number" min="0" step="10" class="right" aria-label="Цена" /></td>
                  <td><button type="button" class="btn ghost sm" aria-label="Убрать позицию" @click="f.items.splice(idx, 1)"><Icon name="close" :size="16" /></button></td>
                </tr>
                <tr v-if="!f.items.length"><td colspan="4" class="empty">Выберите работы и материалы из прайс-листа</td></tr>
              </tbody>
            </table>
          </div>
          <div class="form-grid">
            <label class="field"><span>Предоплата, ₽</span><input v-model.number="f.prepayment" type="number" min="0" step="100" /></label>
            <div class="totals" style="align-self: end">
              <span>Итого</span><b class="right">{{ fmtMoney(total) }}</b>
              <span class="grand">К оплате</span><span class="grand right">{{ fmtMoney(Math.max(0, total - (f.prepayment || 0))) }}</span>
            </div>
          </div>
        </div>
      </section>
      <div class="form-actions" style="margin: 0">
        <RouterLink :to="editId ? `/orders/${editId}` : '/orders'" class="btn">Отмена</RouterLink>
        <button class="btn primary" :disabled="saving">{{ saving ? 'Сохранение…' : editId ? 'Сохранить заказ' : 'Принять заказ' }}</button>
      </div>
    </div>
  </form>

  <Modal v-if="showNewClient" title="Новый клиент" @close="showNewClient = false">
    <ClientForm @saved="onClientCreated" @cancel="showNewClient = false" />
  </Modal>
</template>
