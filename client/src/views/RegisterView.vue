<script setup>
// Регистрация сотрудника: заявка создаёт неактивную учётную запись, администратор подтверждает её в разделе «Сотрудники»
import { reactive, ref, watch } from 'vue';
import { api } from '../api';
import Icon from '../components/Icon.vue';
import EyeChart from '../components/EyeChart.vue';

const f = reactive({ fullName: '', email: '', phone: '', password: '', repeat: '' });
const errors = ref({});
const error = ref('');
const done = ref(null);
const loading = ref(false);

// Ошибка поля исчезает, как только поле исправляют
watch(() => ({ ...f }), (now, before) => {
  for (const k of Object.keys(now)) if (now[k] !== before[k] && errors.value[k]) delete errors.value[k];
});

async function submit() {
  errors.value = {};
  error.value = '';
  if (f.password !== f.repeat) { errors.value = { repeat: 'Пароли не совпадают' }; return; }
  loading.value = true;
  try {
    const { user } = await api.post('/auth/register', { fullName: f.fullName, email: f.email, phone: f.phone, password: f.password });
    done.value = user;
  } catch (e) {
    errors.value = e.fieldErrors;
    if (!e.details?.length) error.value = e.status === 409 ? 'Этот email уже зарегистрирован' : e.message;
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
      <p class="lead"><b>Регистрация сотрудника.</b> После заявки администратор мастерской подтвердит учётную запись и назначит роль.</p>
    </section>
    <section class="auth-form">
      <div v-if="done" class="panel" role="status">
        <h1>Заявка отправлена</h1>
        <div class="alert-box ok">
          {{ done.full_name }}, учётная запись <b>{{ done.email }}</b> создана и ждёт подтверждения администратором.
          После подтверждения войдите со своим паролем.
        </div>
        <RouterLink to="/login" class="btn dark" style="height: 42px">Перейти ко входу</RouterLink>
      </div>
      <form v-else novalidate @submit.prevent="submit">
        <h1>Регистрация</h1>
        <p class="muted" style="margin: 0">Для сотрудников мастерской.</p>
        <label class="field">
          <span>ФИО</span>
          <input v-model="f.fullName" autocomplete="name" :class="{ invalid: errors.fullName }" />
          <span v-if="errors.fullName" class="err">{{ errors.fullName }}</span>
        </label>
        <label class="field">
          <span>Email</span>
          <input v-model="f.email" type="email" autocomplete="email" :class="{ invalid: errors.email }" />
          <span v-if="errors.email" class="err">{{ errors.email }}</span>
        </label>
        <label class="field">
          <span>Телефон</span>
          <input v-model="f.phone" type="tel" autocomplete="tel" placeholder="+7 (900) 000-00-00" :class="{ invalid: errors.phone }" />
          <span v-if="errors.phone" class="err">{{ errors.phone }}</span>
        </label>
        <label class="field">
          <span>Пароль</span>
          <input v-model="f.password" type="password" autocomplete="new-password" :class="{ invalid: errors.password }" />
          <span v-if="errors.password" class="err">{{ errors.password }}</span>
          <span v-else class="hint">Не короче 8 символов, буквы и цифры</span>
        </label>
        <label class="field">
          <span>Повторите пароль</span>
          <input v-model="f.repeat" type="password" autocomplete="new-password" :class="{ invalid: errors.repeat }" />
          <span v-if="errors.repeat" class="err">{{ errors.repeat }}</span>
        </label>
        <div v-if="error" class="alert-box error" role="alert">{{ error }}</div>
        <button class="btn dark" style="height: 42px" :disabled="loading || !f.email || !f.password || !f.fullName">
          {{ loading ? 'Отправка…' : 'Отправить заявку' }}
        </button>
        <RouterLink to="/login" class="switch-link">Уже есть учётная запись? Войти</RouterLink>
      </form>
    </section>
  </div>
</template>
