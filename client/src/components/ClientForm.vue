<script setup>
// Форма клиента. Для организаций реквизиты заполняются из DaData по ИНН или по названию,
// адрес — по подсказкам DaData. Данные проверяются на сервере (ИНН с контрольной суммой, телефон).
import { reactive, ref } from 'vue';
import { api } from '../api';
import { useToastStore } from '../stores/toast';
import SuggestInput from './SuggestInput.vue';

const props = defineProps({ client: { type: Object, default: null } });
const emit = defineEmits(['saved', 'cancel']);
const toast = useToastStore();

const f = reactive({
  type: props.client?.type || 'person',
  name: props.client?.name || '',
  phone: props.client?.phone || '',
  email: props.client?.email || '',
  inn: props.client?.inn || '',
  kpp: props.client?.kpp || '',
  ogrn: props.client?.ogrn || '',
  address: props.client?.address || '',
  comment: props.client?.comment || '',
});
const errors = ref({});
const saving = ref(false);
const lookup = ref({ loading: false, message: '', kind: '' });

function applyParty(p) {
  Object.assign(f, {
    name: p.name,
    inn: p.inn || f.inn,
    kpp: p.kpp || '',
    ogrn: p.ogrn || '',
    address: p.address || f.address,
    phone: f.phone || p.phone || '',
    email: f.email || p.email || '',
  });
  const closed = p.status && p.status !== 'ACTIVE';
  lookup.value = {
    loading: false,
    kind: closed ? 'error' : 'ok',
    message: closed ? 'Внимание: организация ликвидирована или ликвидируется' : `Реквизиты заполнены из ЕГРЮЛ (DaData)${p.management ? `. ${p.management}` : ''}`,
  };
}

async function fillByInn() {
  lookup.value = { loading: true, message: '', kind: '' };
  try {
    applyParty(await api.get(`/dadata/party/${f.inn.trim()}`));
  } catch (e) {
    lookup.value = { loading: false, kind: 'error', message: e.message };
  }
}

const partyFetcher = async (q) => (await api.get('/dadata/suggest/party', { q }))
  .map((p) => ({ label: p.name, sub: [p.inn && `ИНН ${p.inn}`, p.address].filter(Boolean).join(', '), value: p.name, party: p }));
const addressFetcher = async (q) => (await api.get('/dadata/suggest/address', { q }))
  .map((a) => ({ label: a.value, sub: a.postalCode ? `индекс ${a.postalCode}` : '', value: a.fullValue || a.value }));

async function save() {
  errors.value = {};
  saving.value = true;
  try {
    const body = { ...f };
    if (body.type === 'person') Object.assign(body, { inn: '', kpp: '', ogrn: '' });
    const saved = props.client
      ? await api.put(`/clients/${props.client.id}`, body)
      : await api.post('/clients', body);
    toast.show(props.client ? 'Клиент сохранён' : 'Клиент добавлен');
    emit('saved', saved);
  } catch (e) {
    errors.value = e.fieldErrors || {};
    if (!e.details?.length) toast.error(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <form novalidate @submit.prevent="save">
    <div class="form-grid">
      <div class="full">
        <div class="segmented" role="group" aria-label="Тип клиента">
          <button type="button" :class="{ on: f.type === 'person' }" @click="f.type = 'person'">Частное лицо</button>
          <button type="button" :class="{ on: f.type === 'company' }" @click="f.type = 'company'">Организация</button>
        </div>
      </div>

      <template v-if="f.type === 'company'">
        <label class="field full">
          <span>ИНН</span>
          <div class="input-group">
            <input v-model="f.inn" inputmode="numeric" maxlength="12" placeholder="10 или 12 цифр" :class="{ invalid: errors.inn }" />
            <button type="button" class="btn dark" :disabled="lookup.loading || !/^\d{10}$|^\d{12}$/.test(f.inn.trim())" @click="fillByInn">
              {{ lookup.loading ? 'Ищем…' : 'Заполнить по ИНН' }}
            </button>
          </div>
          <span v-if="errors.inn" class="err">{{ errors.inn }}</span>
          <span v-else-if="lookup.message" :class="lookup.kind === 'error' ? 'err' : 'hint'" :style="lookup.kind === 'ok' ? 'color: var(--ok)' : ''">{{ lookup.message }}</span>
          <span v-else class="hint">Название, КПП, ОГРН и адрес подтянутся из ЕГРЮЛ через DaData</span>
        </label>
        <label class="field full">
          <span>Название организации</span>
          <SuggestInput v-model="f.name" :fetcher="partyFetcher" :invalid="!!errors.name" placeholder="Начните вводить название" @pick="(it) => applyParty(it.party)" />
          <span v-if="errors.name" class="err">{{ errors.name }}</span>
        </label>
        <label class="field"><span>КПП</span><input v-model="f.kpp" inputmode="numeric" maxlength="9" :class="{ invalid: errors.kpp }" /><span v-if="errors.kpp" class="err">{{ errors.kpp }}</span></label>
        <label class="field"><span>ОГРН</span><input v-model="f.ogrn" inputmode="numeric" maxlength="15" :class="{ invalid: errors.ogrn }" /><span v-if="errors.ogrn" class="err">{{ errors.ogrn }}</span></label>
      </template>
      <label v-else class="field full">
        <span>ФИО</span>
        <input v-model="f.name" autocomplete="off" :class="{ invalid: errors.name }" placeholder="Иванов Иван Иванович" />
        <span v-if="errors.name" class="err">{{ errors.name }}</span>
      </label>

      <label class="field">
        <span>Телефон</span>
        <input v-model="f.phone" type="tel" placeholder="+7 (900) 000-00-00" :class="{ invalid: errors.phone }" />
        <span v-if="errors.phone" class="err">{{ errors.phone }}</span>
      </label>
      <label class="field">
        <span>Email</span>
        <input v-model="f.email" type="email" :class="{ invalid: errors.email }" />
        <span v-if="errors.email" class="err">{{ errors.email }}</span>
      </label>
      <label class="field full">
        <span>Адрес</span>
        <SuggestInput v-model="f.address" :fetcher="addressFetcher" placeholder="Город, улица, дом" />
      </label>
      <label class="field full">
        <span>Комментарий</span>
        <textarea v-model="f.comment" rows="2" maxlength="1000" />
      </label>
    </div>
    <div class="form-actions">
      <button type="button" class="btn" @click="emit('cancel')">Отмена</button>
      <button class="btn primary" :disabled="saving">{{ saving ? 'Сохранение…' : props.client ? 'Сохранить' : 'Добавить клиента' }}</button>
    </div>
  </form>
</template>
