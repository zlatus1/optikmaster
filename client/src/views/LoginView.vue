<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import Icon from '../components/Icon.vue';
import EyeChart from '../components/EyeChart.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const email = ref('');
const password = ref('');
const error = ref(route.query.expired ? 'Сеанс истёк, войдите снова' : '');
const loading = ref(false);

// Демо-учётные записи из seed-данных (для проверки курсовой)
const demo = [
  ['admin@optik.local', 'Администратор'],
  ['manager@optik.local', 'Приёмщик'],
  ['master1@optik.local', 'Мастер'],
];
function fillDemo(e) { email.value = e; password.value = 'Optik2026'; }

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    await auth.login(email.value.trim(), password.value);
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') ? route.query.redirect : '/';
    router.push(redirect);
  } catch (e) {
    error.value = e.message;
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
      <p class="lead"><b>Учёт заказов мастерской очков.</b> Приём в ремонт и на изготовление, мастера и сроки, прайс с пересчётом по курсу ЦБ РФ.</p>
    </section>
    <section class="auth-form">
      <form novalidate @submit.prevent="submit">
        <h1>Вход для сотрудников</h1>
        <p class="muted" style="margin: 0">Войдите под рабочим email.</p>
        <label class="field">
          <span>Email</span>
          <input v-model="email" type="email" autocomplete="username" required autofocus />
        </label>
        <label class="field">
          <span>Пароль</span>
          <input v-model="password" type="password" autocomplete="current-password" required />
        </label>
        <div v-if="error" class="alert-box error" role="alert">{{ error }}</div>
        <button class="btn dark" style="height: 42px" :disabled="loading || !email || !password">
          {{ loading ? 'Вход…' : 'Войти' }}
        </button>
        <div class="demo">
          Демо-доступ (пароль <span class="mono">Optik2026</span>):
          <span v-for="([e, r], i) in demo" :key="e"><template v-if="i">, </template><button type="button" @click="fillDemo(e)">{{ r }}</button></span>
        </div>
        <RouterLink to="/register" class="switch-link">Нет учётной записи? Регистрация</RouterLink>
        <RouterLink to="/track" class="switch-link">Я клиент: узнать статус заказа</RouterLink>
      </form>
    </section>
  </div>
</template>
