<script setup>
// Сводка: показатели по статусам, просрочка, выручка, загрузка мастеров, ближайшие сроки
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api';
import { useAuthStore } from '../stores/auth';
import { fmtDate, fmtMoney, daysLeft, ORDER_TYPES } from '../format';
import StatusBadge from '../components/StatusBadge.vue';
import Icon from '../components/Icon.vue';

const auth = useAuthStore();
const router = useRouter();
const data = ref(null);
const error = ref('');

onMounted(async () => {
  try { data.value = await api.get('/dashboard'); } catch (e) { error.value = e.message; }
});

const count = (code) => data.value?.byStatus.find((s) => s.code === code)?.count ?? 0;
const active = computed(() => data.value?.byStatus.filter((s) => !['issued', 'cancelled'].includes(s.code)).reduce((a, s) => a + s.count, 0) ?? 0);
const maxRevenue = computed(() => Math.max(1, ...(data.value?.revenue.map((r) => r.revenue) ?? [])));
const maxLoad = computed(() => Math.max(1, ...(data.value?.mastersLoad.map((m) => m.active_orders) ?? [])));
const monthName = (m) => new Date(m + '-01T00:00:00').toLocaleDateString('ru-RU', { month: 'short' });
const dueLabel = (o) => {
  const d = daysLeft(o.due_date);
  return d < 0 ? `просрочен на ${-d} дн.` : d === 0 ? 'сегодня' : `через ${d} дн.`;
};
</script>

<template>
  <div class="page-head">
    <div>
      <h1>Добрый день, {{ auth.user.full_name.split(' ')[1] || auth.user.full_name }}</h1>
      <p class="muted" style="margin: 4px 0 0">{{ new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }) }}</p>
    </div>
    <div class="spacer" />
    <RouterLink v-if="auth.isStaff" to="/orders/new" class="btn primary"><Icon name="plus" /> Новый заказ</RouterLink>
  </div>

  <div v-if="error" class="alert-box error">{{ error }}</div>
  <div v-else-if="data" class="stack">
    <div class="grid grid-4">
      <div class="card kpi"><RouterLink to="/orders?active=true"><div class="label">Активные заказы</div><div class="value">{{ active }}</div></RouterLink></div>
      <div class="card kpi"><RouterLink to="/orders?status=in_work"><div class="label">В работе</div><div class="value">{{ count('in_work') }}</div></RouterLink></div>
      <div class="card kpi"><RouterLink to="/orders?status=ready"><div class="label">Готовы к выдаче</div><div class="value">{{ count('ready') }}</div></RouterLink></div>
      <div class="card kpi" :class="{ alert: data.overdue }"><RouterLink to="/orders?overdue=true"><div class="label">Просрочены</div><div class="value">{{ data.overdue }}</div></RouterLink></div>
    </div>

    <div class="grid" :class="auth.role === 'master' ? '' : 'grid-2'">
      <section class="card">
        <div class="card-head"><h2>Ближайшие сроки</h2><div class="spacer" /><RouterLink to="/orders?active=true&sort=due_asc" class="small">Все</RouterLink></div>
        <div class="table-wrap">
          <table>
            <tbody>
              <tr v-for="o in data.upcoming" :key="o.id" class="clickable" :class="{ overdue: o.is_overdue }" @click="router.push(`/orders/${o.id}`)">
                <td><div class="mono">{{ o.number }}</div><div class="small muted">{{ ORDER_TYPES[o.type] }}</div><StatusBadge style="margin-top: 4px" :code="o.status" :name="o.status_name" /></td>
                <td><div>{{ o.client_name }}</div><div class="small muted hide-sm">{{ o.master_name || 'мастер не назначен' }}</div><div class="small show-sm" :style="o.is_overdue ? 'color: var(--danger)' : ''">до {{ fmtDate(o.due_date) }}, {{ dueLabel(o) }}</div></td>
                                <td class="right nowrap hide-sm"><div>{{ fmtDate(o.due_date) }}</div><div class="small" :class="o.is_overdue ? '' : 'muted'" :style="o.is_overdue ? 'color: var(--danger)' : ''">{{ dueLabel(o) }}</div></td>
              </tr>
              <tr v-if="!data.upcoming.length"><td class="empty">Активных заказов нет</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <div v-if="auth.role !== 'master'" class="stack">
        <section class="card">
          <div class="card-head"><h2>Выручка по выданным заказам</h2></div>
          <div class="card-body">
            <div class="bars">
              <div v-for="r in data.revenue" :key="r.month" class="bar" :title="`${r.orders} заказов`">
                <span class="v">{{ fmtMoney(r.revenue) }}</span>
                <div class="fill" :style="{ height: (r.revenue / maxRevenue) * 130 + 'px' }" />
                <span class="m">{{ monthName(r.month) }}</span>
              </div>
              <p v-if="!data.revenue.length" class="muted">Пока нет выданных заказов</p>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Загрузка мастеров</h2></div>
          <div class="card-body stack" style="gap: 12px">
            <div v-for="m in data.mastersLoad" :key="m.id">
              <div class="row" style="justify-content: space-between"><span>{{ m.full_name }}</span><b>{{ m.active_orders }}</b></div>
              <div class="meter"><div :style="{ width: (m.active_orders / maxLoad) * 100 + '%' }" /></div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
  <p v-else class="muted">Загрузка…</p>
</template>
