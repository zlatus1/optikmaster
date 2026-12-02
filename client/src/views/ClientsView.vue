<script setup>
// Справочник клиентов: поиск, фильтр по типу, пагинация, создание/редактирование/удаление
import { onMounted, reactive, ref, watch } from 'vue';
import { api } from '../api';
import { useAuthStore } from '../stores/auth';
import { useToastStore } from '../stores/toast';
import { fmtDate, fmtPhone } from '../format';
import Pagination from '../components/Pagination.vue';
import Modal from '../components/Modal.vue';
import ClientForm from '../components/ClientForm.vue';
import Icon from '../components/Icon.vue';

const auth = useAuthStore();
const toast = useToastStore();
const f = reactive({ search: '', type: '', page: 1 });
const result = ref(null);
const editing = ref(null); // null — закрыто, {} — новый клиент, объект — редактирование
const error = ref('');

async function load() {
  try {
    result.value = await api.get('/clients', { ...f, limit: 15 });
    error.value = '';
  } catch (e) {
    error.value = e.message;
  }
}

let timer;
watch(() => [f.search, f.type], () => {
  clearTimeout(timer);
  timer = setTimeout(() => { f.page = 1; load(); }, 300);
});
watch(() => f.page, load);

async function remove(c) {
  if (!confirm(`Удалить клиента «${c.name}»?`)) return;
  try {
    await api.del(`/clients/${c.id}`);
    toast.show('Клиент удалён');
    load();
  } catch (e) {
    toast.error(e);
  }
}

function onSaved() {
  editing.value = null;
  load();
}

onMounted(load);
</script>

<template>
  <div class="page-head">
    <h1>Клиенты</h1>
    <div class="spacer" />
    <button class="btn primary" @click="editing = {}"><Icon name="plus" /> Добавить клиента</button>
  </div>

  <section class="card">
    <div class="filters">
      <input v-model="f.search" type="search" placeholder="Имя, название, телефон, ИНН или email" aria-label="Поиск клиентов" />
      <div class="segmented" role="group" aria-label="Тип клиента">
        <button :class="{ on: f.type === '' }" @click="f.type = ''">Все</button>
        <button :class="{ on: f.type === 'person' }" @click="f.type = 'person'">Частные</button>
        <button :class="{ on: f.type === 'company' }" @click="f.type = 'company'">Организации</button>
      </div>
    </div>
    <div v-if="error" class="alert-box error" style="margin: 16px">{{ error }}</div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Клиент</th><th>Телефон</th><th class="hide-sm">Email / ИНН</th><th class="num">Заказов</th><th class="hide-sm">Добавлен</th><th></th></tr>
        </thead>
        <tbody v-if="result">
          <tr v-for="c in result.items" :key="c.id">
            <td>
              <div>{{ c.name }} <span v-if="c.type === 'company'" class="badge tag-company plain">организация</span></div>
              <div v-if="c.comment" class="small muted">{{ c.comment }}</div>
            </td>
            <td class="nowrap">{{ fmtPhone(c.phone) }}</td>
            <td class="hide-sm small">{{ c.email || '' }}<div v-if="c.inn" class="muted">ИНН {{ c.inn }}</div></td>
            <td class="num"><RouterLink v-if="c.orders_count" :to="`/orders?search=${encodeURIComponent(c.phone)}`">{{ c.orders_count }}</RouterLink><span v-else class="muted">0</span></td>
            <td class="hide-sm small muted">{{ fmtDate(c.created_at) }}</td>
            <td class="right nowrap">
              <button class="btn ghost sm" :aria-label="`Изменить ${c.name}`" @click="editing = c"><Icon name="edit" :size="16" /></button>
              <button v-if="auth.isAdmin" class="btn ghost sm" :aria-label="`Удалить ${c.name}`" :disabled="c.orders_count > 0"
                      :title="c.orders_count ? 'У клиента есть заказы' : 'Удалить'" @click="remove(c)"><Icon name="trash" :size="16" /></button>
            </td>
          </tr>
          <tr v-if="!result.items.length"><td colspan="6" class="empty">Клиенты не найдены. Добавьте нового клиента или измените запрос.</td></tr>
        </tbody>
      </table>
    </div>
    <Pagination v-if="result" :page="result.page" :pages="result.pages" :total="result.total" @change="(p) => (f.page = p)" />
  </section>

  <Modal v-if="editing" :title="editing.id ? 'Карточка клиента' : 'Новый клиент'" @close="editing = null">
    <ClientForm :client="editing.id ? editing : null" @saved="onSaved" @cancel="editing = null" />
  </Modal>
</template>
