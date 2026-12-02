<script setup>
// Профиль: данные текущего сотрудника и смена пароля
import { reactive, ref } from 'vue';
import { api } from '../api';
import { useAuthStore, ROLE_NAMES } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { fmtPhone, fmtDate } from '../format';

const auth = useAuthStore();
const toast = useToastStore();
const f = reactive({ currentPassword: '', newPassword: '', repeat: '' });
const errors = ref({});

async function changePassword() {
  errors.value = {};
  if (f.newPassword !== f.repeat) { errors.value = { repeat: 'Пароли не совпадают' }; return; }
  try {
    await api.put('/auth/password', { currentPassword: f.currentPassword, newPassword: f.newPassword });
    toast.show('Пароль изменён');
    Object.assign(f, { currentPassword: '', newPassword: '', repeat: '' });
  } catch (e) {
    errors.value = e.fieldErrors;
    if (!e.details?.length) errors.value = { currentPassword: e.message };
  }
}
</script>

<template>
  <div class="page-head"><h1>Профиль</h1></div>
  <div class="grid grid-2" style="align-items: start">
    <section class="card card-body">
      <dl class="dl">
        <dt>ФИО</dt><dd>{{ auth.user.full_name }}</dd>
        <dt>Роль</dt><dd>{{ ROLE_NAMES[auth.role] }}</dd>
        <dt>Email</dt><dd>{{ auth.user.email }}</dd>
        <dt>Телефон</dt><dd>{{ fmtPhone(auth.user.phone) }}</dd>
        <dt>В системе с</dt><dd>{{ fmtDate(auth.user.created_at) }}</dd>
      </dl>
    </section>
    <section class="card">
      <div class="card-head"><h2>Смена пароля</h2></div>
      <form class="card-body stack" style="gap: 12px" novalidate @submit.prevent="changePassword">
        <label class="field"><span>Текущий пароль</span><input v-model="f.currentPassword" type="password" autocomplete="current-password" :class="{ invalid: errors.currentPassword }" /><span v-if="errors.currentPassword" class="err">{{ errors.currentPassword }}</span></label>
        <label class="field"><span>Новый пароль</span><input v-model="f.newPassword" type="password" autocomplete="new-password" :class="{ invalid: errors.newPassword }" /><span v-if="errors.newPassword" class="err">{{ errors.newPassword }}</span><span v-else class="hint">Не короче 8 символов, буквы и цифры</span></label>
        <label class="field"><span>Повторите новый пароль</span><input v-model="f.repeat" type="password" autocomplete="new-password" :class="{ invalid: errors.repeat }" /><span v-if="errors.repeat" class="err">{{ errors.repeat }}</span></label>
        <div><button class="btn dark" :disabled="!f.currentPassword || !f.newPassword">Сменить пароль</button></div>
      </form>
    </section>
  </div>
</template>
