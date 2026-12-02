<script setup>
// Админ-панель: сотрудники, роли, блокировка доступа, сброс пароля
import { onMounted, reactive, ref, watch } from 'vue';
import { api } from '../api';
import { useAuthStore, ROLE_NAMES } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { fmtDate, fmtPhone } from '../format';
import Modal from '../components/Modal.vue';
import Icon from '../components/Icon.vue';

const auth = useAuthStore();
const toast = useToastStore();
const users = ref([]);
const filter = reactive({ search: '', role: '' });
const editing = ref(null);
const form = reactive({});
const errors = ref({});

async function load() {
  const list = await api.get('/users', { search: filter.search, role: filter.role });
  // Неподтверждённые заявки на регистрацию и заблокированные — первыми, чтобы администратор их видел
  users.value = [...list.filter((u) => !u.is_active), ...list.filter((u) => u.is_active)];
}
let timer;
watch(() => [filter.search, filter.role], () => { clearTimeout(timer); timer = setTimeout(load, 250); });

function openEdit(u) {
  errors.value = {};
  Object.assign(form, u
    ? { email: u.email, fullName: u.full_name, phone: u.phone || '', role: u.role, isActive: !!u.is_active, password: '' }
    : { email: '', fullName: '', phone: '', role: 'master', isActive: true, password: '' });
  editing.value = u || {};
}

async function save() {
  errors.value = {};
  const body = { ...form };
  if (editing.value.id && !body.password) delete body.password;
  if (!editing.value.id) delete body.isActive;
  try {
    if (editing.value.id) await api.put(`/users/${editing.value.id}`, body);
    else await api.post('/users', body);
    toast.show(editing.value.id ? 'Данные сотрудника сохранены' : 'Сотрудник добавлен');
    editing.value = null;
    load();
  } catch (e) {
    errors.value = e.fieldErrors;
    if (!e.details?.length) toast.error(e);
  }
}

async function toggleActive(u) {
  try {
    await api.put(`/users/${u.id}`, { isActive: !u.is_active });
    toast.show(u.is_active ? 'Доступ заблокирован' : 'Учётная запись активирована');
    load();
  } catch (e) { toast.error(e); }
}

async function remove(u) {
  if (!confirm(`Удалить сотрудника ${u.full_name}? Его заказы останутся без назначенного мастера.`)) return;
  try { await api.del(`/users/${u.id}`); toast.show('Сотрудник удалён'); load(); } catch (e) { toast.error(e); }
}

onMounted(load);
</script>

<template>
  <div class="page-head">
    <h1>Сотрудники</h1>
    <div class="spacer" />
    <button class="btn primary" @click="openEdit(null)"><Icon name="plus" /> Добавить сотрудника</button>
  </div>
  <section class="card">
    <div class="filters">
      <input v-model="filter.search" type="search" placeholder="ФИО или email" aria-label="Поиск сотрудников" />
      <select v-model="filter.role" aria-label="Роль">
        <option value="">Все роли</option>
        <option v-for="(name, code) in ROLE_NAMES" :key="code" :value="code">{{ name }}</option>
      </select>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Сотрудник</th><th>Роль</th><th class="hide-sm">Телефон</th><th class="hide-sm">С нами с</th><th>Доступ</th><th></th></tr></thead>
        <tbody>
          <tr v-for="u in users" :key="u.id">
            <td>{{ u.full_name }}<div class="small muted">{{ u.email }}</div></td>
            <td>{{ u.role_name }}</td>
            <td class="hide-sm nowrap">{{ fmtPhone(u.phone) }}</td>
            <td class="hide-sm small muted">{{ fmtDate(u.created_at) }}</td>
            <td><span class="badge" :class="u.is_active ? 'st-ready' : 'st-waiting'">{{ u.is_active ? 'активен' : 'не активен' }}</span></td>
            <td class="right nowrap">
              <button class="btn ghost sm" :aria-label="`Изменить ${u.full_name}`" @click="openEdit(u)"><Icon name="edit" :size="16" /></button>
              <template v-if="u.id !== auth.user.id">
                <button class="btn sm" :class="{ primary: !u.is_active }" @click="toggleActive(u)">{{ u.is_active ? 'Заблокировать' : 'Активировать' }}</button>
                <button class="btn ghost sm" :aria-label="`Удалить ${u.full_name}`" @click="remove(u)"><Icon name="trash" :size="16" /></button>
              </template>
            </td>
          </tr>
          <tr v-if="!users.length"><td colspan="6" class="empty">Сотрудники не найдены</td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <Modal v-if="editing" :title="editing.id ? 'Сотрудник' : 'Новый сотрудник'" @close="editing = null">
    <form class="form-grid" novalidate @submit.prevent="save">
      <label class="field full"><span>ФИО</span><input v-model="form.fullName" :class="{ invalid: errors.fullName }" /><span v-if="errors.fullName" class="err">{{ errors.fullName }}</span></label>
      <label class="field"><span>Email (логин)</span><input v-model="form.email" type="email" autocomplete="off" :class="{ invalid: errors.email }" /><span v-if="errors.email" class="err">{{ errors.email }}</span></label>
      <label class="field"><span>Телефон</span><input v-model="form.phone" type="tel" :class="{ invalid: errors.phone }" /><span v-if="errors.phone" class="err">{{ errors.phone }}</span></label>
      <label class="field"><span>Роль</span>
        <select v-model="form.role"><option v-for="(name, code) in ROLE_NAMES" :key="code" :value="code">{{ name }}</option></select>
      </label>
      <label class="field">
        <span>{{ editing.id ? 'Новый пароль' : 'Пароль' }}</span>
        <input v-model="form.password" type="password" autocomplete="new-password" :placeholder="editing.id ? 'Оставьте пустым, чтобы не менять' : ''" :class="{ invalid: errors.password }" />
        <span v-if="errors.password" class="err">{{ errors.password }}</span>
        <span v-else class="hint">Не короче 8 символов, буквы и цифры</span>
      </label>
      <p class="small muted full" style="margin: 0">
        Приёмщик принимает и выдаёт заказы, ведёт клиентов. Мастер видит только назначенные ему заказы и меняет их статус. Администратор управляет прайсом и сотрудниками.
      </p>
      <div class="form-actions full" style="margin: 0">
        <button type="button" class="btn" @click="editing = null">Отмена</button>
        <button class="btn primary">Сохранить</button>
      </div>
    </form>
  </Modal>
</template>
