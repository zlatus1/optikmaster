<script setup>
// Гостевая страница: клиент проверяет статус заказа по номеру квитанции и телефону
import { ref } from 'vue';
import { api } from '../api';
import { fmtDate, fmtDateTime, fmtMoney, ORDER_TYPES } from '../format';
import StatusBadge from '../components/StatusBadge.vue';
import Icon from '../components/Icon.vue';
import EyeChart from '../components/EyeChart.vue';

const number = ref('');
const phone = ref('');
const result = ref(null);
const error = ref('');
const loading = ref(false);

async function submit() {
  error.value = '';
  result.value = null;
  loading.value = true;
  try {
    result.value = await api.post('/public/track', { number: number.value.trim(), phone: phone.value });
  } catch (e) {
    error.value = e.details?.length ? e.details.map((d) => d.message).join('; ') : e.message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="auth-page">
    <section class="auth-hero">
      <div class="brand-line"><Icon name="glasses" :size="28" /> ОптикМастер</div>
      <EyeChart />
      <p class="lead"><b>Где мои очки?</b> Номер квитанции и телефон, который вы оставили при сдаче заказа, покажут статус и дату готовности.</p>
    </section>
    <section class="auth-form">
      <div class="panel">
        <form class="stack" style="gap: 14px" @submit.prevent="submit">
          <h1>Статус заказа</h1>
          <label class="field">
            <span>Номер квитанции</span>
            <input v-model="number" placeholder="ОМ-000045" required />
          </label>
          <label class="field">
            <span>Телефон</span>
            <input v-model="phone" type="tel" placeholder="+7 (900) 000-00-00" required />
          </label>
          <button class="btn dark" style="height: 42px" :disabled="loading || !number || !phone">Показать статус</button>
          <RouterLink to="/login" class="switch-link">Вход для сотрудников</RouterLink>
        </form>
        <div v-if="error" class="alert-box error" role="alert">{{ error }}</div>
        <div v-if="result" class="card card-body stack" style="gap: 10px">
          <div class="row">
            <h2 class="mono">{{ result.number }}</h2>
            <StatusBadge :code="result.status" :name="result.status_name" />
          </div>
          <dl class="dl">
            <dt>Тип</dt><dd>{{ ORDER_TYPES[result.type] }}</dd>
            <dt>Принят</dt><dd>{{ fmtDate(result.created_at) }}</dd>
            <dt>Готовность</dt><dd>{{ fmtDate(result.due_date) }}</dd>
            <dt>К оплате</dt><dd>{{ fmtMoney(Math.max(0, result.total - result.prepayment)) }}</dd>
          </dl>
          <ul class="timeline small">
            <li v-for="(h, i) in result.history" :key="i"><b>{{ h.status_name }}</b> <span class="muted">— {{ fmtDateTime(h.created_at) }}</span></li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>
