<script setup>
// Карточка заказа: состав, рецепт, оплата, смена статуса с учётом роли, история, печать квитанции
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../api';
import { useAuthStore } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { fmtDate, fmtDateTime, fmtMoney, fmtPhone, fmtDiopter, daysLeft, ORDER_TYPES } from '../format';
import StatusBadge from '../components/StatusBadge.vue';
import Icon from '../components/Icon.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const toast = useToastStore();
const order = ref(null);
const statuses = ref([]);
const error = ref('');
const comment = ref('');
const busy = ref(false);
const printReceipt = () => window.print();

const statusName = (code) => statuses.value.find((s) => s.code === code)?.name || code;
// Кнопки называют действие, а не статус
const ACTIONS = { new: 'Вернуть в «Принят»', diagnostics: 'На диагностику', waiting: 'Ждёт материалы', in_work: 'Взять в работу', ready: 'Готов к выдаче', issued: 'Выдать клиенту', cancelled: 'Отменить заказ' };
const actionName = (code) => ACTIONS[code] || statusName(code);

async function load() {
  try {
    order.value = await api.get(`/orders/${route.params.id}`);
  } catch (e) {
    error.value = e.message;
  }
}

async function setStatus(code) {
  if (code === 'cancelled' && !confirm('Отменить заказ? Отменённый заказ нельзя вернуть в работу.')) return;
  busy.value = true;
  try {
    order.value = await api.patch(`/orders/${order.value.id}/status`, { status: code, comment: comment.value });
    comment.value = '';
    toast.show(`Статус изменён: ${order.value.status_name}`);
  } catch (e) {
    toast.error(e);
  } finally {
    busy.value = false;
  }
}

async function remove() {
  if (!confirm(`Удалить заказ ${order.value.number} без возможности восстановления?`)) return;
  try {
    await api.del(`/orders/${order.value.id}`);
    toast.show('Заказ удалён');
    router.push('/orders');
  } catch (e) {
    toast.error(e);
  }
}

const dueInfo = computed(() => {
  if (!order.value || order.value.is_final) return '';
  const d = daysLeft(order.value.due_date);
  return d < 0 ? `просрочен на ${-d} дн.` : d === 0 ? 'сегодня' : `осталось ${d} дн.`;
});

onMounted(async () => {
  statuses.value = await api.get('/statuses');
  load();
});
</script>

<template>
  <div v-if="error" class="stack">
    <div class="alert-box error">{{ error }}</div>
    <div><RouterLink to="/orders" class="btn"><Icon name="back" /> К списку заказов</RouterLink></div>
  </div>
  <div v-else-if="order" class="stack">
    <div class="page-head" style="margin: 0">
      <RouterLink to="/orders" class="btn ghost sm no-print" aria-label="К списку"><Icon name="back" /></RouterLink>
      <h1 class="mono">{{ order.number }}</h1>
      <StatusBadge :code="order.status" :name="order.status_name" />
      <span v-if="order.is_overdue" class="badge tag-overdue plain">просрочен</span>
      <div class="spacer" />
      <div class="row no-print">
        <button class="btn" @click="printReceipt"><Icon name="print" /> Квитанция</button>
        <RouterLink v-if="auth.isStaff && !order.is_final" :to="`/orders/${order.id}/edit`" class="btn"><Icon name="edit" /> Изменить</RouterLink>
        <button v-if="auth.isAdmin" class="btn danger" @click="remove"><Icon name="trash" /> Удалить</button>
      </div>
    </div>

    <div class="grid grid-2" style="align-items: start">
      <div class="stack">
        <section class="card card-body">
          <dl class="dl">
            <dt>Тип</dt><dd>{{ ORDER_TYPES[order.type] }}</dd>
            <dt>Клиент</dt><dd>{{ order.client_name }}<div class="small muted">{{ fmtPhone(order.client_phone) }}</div></dd>
            <dt>Что сделать</dt><dd style="white-space: pre-line">{{ order.description }}</dd>
            <dt>Мастер</dt><dd>{{ order.master_name || 'не назначен' }}</dd>
            <dt>Принял</dt><dd>{{ order.manager_name || '—' }}, {{ fmtDateTime(order.created_at) }}</dd>
            <dt>Срок готовности</dt><dd>{{ fmtDate(order.due_date) }} <span class="small" :style="order.is_overdue ? 'color: var(--danger)' : 'color: var(--muted)'">{{ dueInfo }}</span></dd>
            <template v-if="order.completed_at"><dt>Завершён</dt><dd>{{ fmtDateTime(order.completed_at) }}</dd></template>
          </dl>
        </section>

        <section v-if="order.prescription" class="card">
          <div class="card-head"><h2>Рецепт</h2></div>
          <div class="card-body table-wrap">
            <table class="rx">
              <thead><tr><th></th><th>Sph</th><th>Cyl</th><th>Ax</th></tr></thead>
              <tbody>
                <tr><th>OD (правый)</th><td>{{ fmtDiopter(order.prescription.od_sph) }}</td><td>{{ fmtDiopter(order.prescription.od_cyl) }}</td><td>{{ order.prescription.od_axis ?? '—' }}</td></tr>
                <tr><th>OS (левый)</th><td>{{ fmtDiopter(order.prescription.os_sph) }}</td><td>{{ fmtDiopter(order.prescription.os_cyl) }}</td><td>{{ order.prescription.os_axis ?? '—' }}</td></tr>
              </tbody>
            </table>
            <p class="small" style="margin: 10px 0 0">Межзрачковое расстояние: <b>{{ order.prescription.pd ?? '—' }} мм</b><span v-if="order.prescription.note"> · {{ order.prescription.note }}</span></p>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>Состав заказа</h2></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Позиция</th><th class="num">Кол-во</th><th class="num">Цена</th><th class="num">Сумма</th></tr></thead>
              <tbody>
                <tr v-for="i in order.items" :key="i.id">
                  <td>{{ i.name }}</td><td class="num">{{ i.quantity }}</td>
                  <td class="num nowrap">{{ fmtMoney(i.unit_price) }}</td><td class="num nowrap">{{ fmtMoney(i.quantity * i.unit_price) }}</td>
                </tr>
                <tr v-if="!order.items.length"><td colspan="4" class="empty">Позиции не добавлены</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card-body">
            <div class="totals">
              <span>Итого</span><b class="right">{{ fmtMoney(order.totals.total) }}</b>
              <span class="muted">Предоплата</span><span class="right">{{ fmtMoney(order.totals.prepayment) }}</span>
              <span class="grand">К оплате</span><span class="grand right">{{ fmtMoney(order.totals.due) }}</span>
            </div>
          </div>
        </section>
      </div>

      <div class="stack">
        <section v-if="order.allowed_statuses.length" class="card no-print">
          <div class="card-head"><h2>Перевести заказ</h2></div>
          <div class="card-body stack" style="gap: 12px">
            <label class="field">
              <span>Комментарий к смене статуса</span>
              <input v-model="comment" maxlength="500" placeholder="Например: заказаны линзы у поставщика" />
            </label>
            <div class="row">
              <button v-for="s in order.allowed_statuses" :key="s" class="btn" :class="s === 'cancelled' ? 'danger' : s === 'issued' || s === 'ready' ? 'primary' : ''"
                      :disabled="busy" @click="setStatus(s)">
                {{ actionName(s) }}
              </button>
            </div>
          </div>
        </section>
        <p v-else-if="order.is_final" class="alert-box no-print">Заказ завершён, статус больше не меняется.</p>

        <section class="card">
          <div class="card-head"><h2>История</h2></div>
          <div class="card-body">
            <ul class="timeline">
              <li v-for="h in order.history" :key="h.id">
                <div><b>{{ h.status_name }}</b></div>
                <div class="small muted">{{ fmtDateTime(h.created_at) }}<template v-if="h.user_name">, {{ h.user_name }}</template></div>
                <div v-if="h.comment" class="small">{{ h.comment }}</div>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  </div>
  <p v-else class="muted">Загрузка…</p>
</template>
