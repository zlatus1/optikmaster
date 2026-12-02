<script setup>
// Список заказов: поиск, фильтры (сохраняются в адресной строке), сортировка, пагинация
import { onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { useAuthStore } from '../stores/auth';
import { fmtDate, fmtMoney, ORDER_TYPES } from '../format';
import StatusBadge from '../components/StatusBadge.vue';
import Pagination from '../components/Pagination.vue';
import Icon from '../components/Icon.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const statuses = ref([]);
const masters = ref([]);
const result = ref(null);
const loading = ref(false);
const error = ref('');

const KEYS = ['search', 'status', 'type', 'masterId', 'overdue', 'active', 'sort', 'page'];
const f = reactive(Object.fromEntries(KEYS.map((k) => [k, route.query[k] || ''])));

let timer;
async function load() {
  loading.value = true;
  error.value = '';
  try {
    result.value = await api.get('/orders', { ...f, limit: 15 });
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

// Синхронизация фильтров с URL — ссылку на отфильтрованный список можно сохранить или отправить коллеге
function sync(delay = 0) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    router.replace({ query: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) });
    load();
  }, delay);
}
// Смена любого фильтра возвращает на первую страницу; поиск — с задержкой, чтобы не слать запрос на каждую букву
watch(() => KEYS.filter((k) => k !== 'page').map((k) => f[k]), (val, old) => {
  f.page = '';
  sync(val[0] !== old[0] ? 300 : 0);
});
watch(() => f.page, () => sync());

function reset() { for (const k of KEYS) f[k] = ''; }

onMounted(async () => {
  load();
  statuses.value = await api.get('/statuses');
  if (auth.isStaff) masters.value = await api.get('/users/masters');
});
</script>

<template>
  <div class="page-head">
    <h1>{{ auth.role === 'master' ? 'Мои заказы' : 'Заказы' }}</h1>
    <div class="spacer" />
    <RouterLink v-if="auth.isStaff" to="/orders/new" class="btn primary"><Icon name="plus" /> Новый заказ</RouterLink>
  </div>

  <section class="card">
    <div class="filters">
      <input v-model="f.search" type="search" placeholder="Номер, клиент, телефон или описание" aria-label="Поиск" />
      <select v-model="f.status" aria-label="Статус">
        <option value="">Все статусы</option>
        <option v-for="s in statuses" :key="s.code" :value="s.code">{{ s.name }}</option>
      </select>
      <select v-model="f.type" aria-label="Тип">
        <option value="">Все типы</option>
        <option value="repair">Ремонт</option>
        <option value="manufacture">Изготовление</option>
      </select>
      <select v-if="auth.isStaff" v-model="f.masterId" aria-label="Мастер">
        <option value="">Все мастера</option>
        <option v-for="m in masters" :key="m.id" :value="String(m.id)">{{ m.full_name }}</option>
      </select>
      <select v-model="f.sort" aria-label="Сортировка">
        <option value="">Сначала новые</option>
        <option value="created_asc">Сначала старые</option>
        <option value="due_asc">По сроку ↑</option>
        <option value="due_desc">По сроку ↓</option>
      </select>
      <label class="check small"><input v-model="f.overdue" type="checkbox" true-value="true" false-value="" /> Просроченные</label>
      <label class="check small"><input v-model="f.active" type="checkbox" true-value="true" false-value="" /> Только активные</label>
      <button class="btn ghost sm" @click="reset">Сбросить</button>
    </div>

    <div v-if="error" class="alert-box error" style="margin: 16px">{{ error }}</div>
    <div class="table-wrap" :style="{ opacity: loading ? 0.6 : 1 }">
      <table>
        <thead>
          <tr>
            <th>Номер</th><th>Клиент</th><th class="hide-sm">Описание</th><th>Статус</th>
            <th class="hide-sm">Мастер</th><th class="hide-sm">Срок</th><th class="num hide-sm">Сумма</th>
          </tr>
        </thead>
        <tbody v-if="result">
          <tr v-for="o in result.items" :key="o.id" class="clickable" :class="{ overdue: o.is_overdue }" @click="router.push(`/orders/${o.id}`)">
            <td><RouterLink :to="`/orders/${o.id}`" class="mono" @click.stop>{{ o.number }}</RouterLink><div class="small muted">{{ fmtDate(o.created_at) }}</div></td>
            <td><div>{{ o.client_name }}</div><div class="small muted">{{ ORDER_TYPES[o.type] }}</div><div class="small show-sm" :style="o.is_overdue ? 'color: var(--danger)' : ''">до {{ fmtDate(o.due_date) }}, {{ fmtMoney(o.total) }}</div></td>
            <td class="hide-sm" style="max-width: 260px"><span class="small">{{ o.description }}</span></td>
            <td><StatusBadge :code="o.status" :name="o.status_name" /></td>
            <td class="hide-sm small">{{ o.master_name || '—' }}</td>
            <td class="nowrap hide-sm">{{ fmtDate(o.due_date) }}<div v-if="o.is_overdue" class="badge tag-overdue plain" style="margin-top: 3px">просрочен</div></td>
            <td class="num nowrap hide-sm">{{ fmtMoney(o.total) }}</td>
          </tr>
          <tr v-if="!result.items.length"><td colspan="7" class="empty">Заказы не найдены. Измените условия поиска.</td></tr>
        </tbody>
      </table>
    </div>
    <Pagination v-if="result" :page="result.page" :pages="result.pages" :total="result.total" @change="(p) => (f.page = String(p))" />
  </section>
</template>
