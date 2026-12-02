<script setup>
// Каркас приложения: боковое меню (с учётом роли), верхняя панель с курсами ЦБ
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore, ROLE_NAMES } from '../stores/auth';
import Icon from './Icon.vue';
import RatesWidget from './RatesWidget.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const menuOpen = ref(false);
watch(() => route.fullPath, () => { menuOpen.value = false; });

const nav = computed(() => [
  { to: '/', label: 'Сводка', icon: 'dashboard' },
  { to: '/orders', label: auth.role === 'master' ? 'Мои заказы' : 'Заказы', icon: 'orders' },
  { to: '/clients', label: 'Клиенты', icon: 'clients', roles: ['admin', 'manager'] },
  { to: '/prices', label: 'Прайс-лист', icon: 'prices' },
  { to: '/users', label: 'Сотрудники', icon: 'users', roles: ['admin'] },
  { to: '/profile', label: 'Профиль', icon: 'profile' },
].filter((i) => !i.roles || i.roles.includes(auth.role)));

const isSection = (to) => to !== '/' && route.path.startsWith(to + '/');

function logout() {
  auth.logout();
  router.push('/login');
}
</script>

<template>
  <div class="layout">
    <aside class="sidebar" :class="{ open: menuOpen }">
      <RouterLink to="/" class="brand">
        <Icon name="glasses" :size="28" />
        <span>ОптикМастер<small>мастерская очков</small></span>
      </RouterLink>
      <nav class="nav" aria-label="Основное меню">
        <RouterLink v-for="i in nav" :key="i.to" :to="i.to" :class="{ 'active-section': isSection(i.to) }">
          <Icon :name="i.icon" /> {{ i.label }}
        </RouterLink>
      </nav>
      <div class="sidebar-footer">
        <div class="who">{{ auth.user.full_name }}</div>
        <div class="role">{{ ROLE_NAMES[auth.role] }}</div>
        <button class="btn sm" @click="logout"><Icon name="logout" :size="15" /> Выйти</button>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="btn ghost menu-btn" aria-label="Открыть меню" @click="menuOpen = !menuOpen"><Icon name="menu" /></button>
        <strong>{{ route.meta.title }}</strong>
        <div class="spacer" />
        <RatesWidget />
      </header>
      <main class="content">
        <RouterView />
      </main>
    </div>
  </div>
</template>
