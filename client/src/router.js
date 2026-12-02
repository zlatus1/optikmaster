// Клиентский роутинг SPA с защитой маршрутов по ролям
import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from './stores/auth';

const STAFF = ['admin', 'manager'];

const routes = [
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { guest: true, title: 'Вход' } },
  { path: '/register', name: 'register', component: () => import('./views/RegisterView.vue'), meta: { guest: true, title: 'Регистрация' } },
  { path: '/track', name: 'track', component: () => import('./views/TrackView.vue'), meta: { public: true, title: 'Статус заказа' } },
  {
    path: '/',
    component: () => import('./components/AppLayout.vue'),
    meta: { auth: true },
    children: [
      { path: '', name: 'dashboard', component: () => import('./views/DashboardView.vue'), meta: { title: 'Сводка' } },
      { path: 'orders', name: 'orders', component: () => import('./views/OrdersView.vue'), meta: { title: 'Заказы' } },
      { path: 'orders/new', name: 'order-new', component: () => import('./views/OrderFormView.vue'), meta: { title: 'Новый заказ', roles: STAFF } },
      { path: 'orders/:id', name: 'order', component: () => import('./views/OrderDetailView.vue'), meta: { title: 'Заказ' } },
      { path: 'orders/:id/edit', name: 'order-edit', component: () => import('./views/OrderFormView.vue'), meta: { title: 'Редактирование заказа', roles: STAFF } },
      { path: 'clients', name: 'clients', component: () => import('./views/ClientsView.vue'), meta: { title: 'Клиенты', roles: STAFF } },
      { path: 'prices', name: 'prices', component: () => import('./views/PricesView.vue'), meta: { title: 'Прайс-лист' } },
      { path: 'users', name: 'users', component: () => import('./views/UsersView.vue'), meta: { title: 'Сотрудники', roles: ['admin'] } },
      { path: 'profile', name: 'profile', component: () => import('./views/ProfileView.vue'), meta: { title: 'Профиль' } },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('./views/NotFoundView.vue'), meta: { public: true, title: 'Не найдено' } },
];

const router = createRouter({ history: createWebHistory(), routes, scrollBehavior: () => ({ top: 0 }) });

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.init();
  if (to.meta.public) return true;
  if (to.meta.guest) return auth.isAuthenticated ? { name: 'dashboard' } : true;
  if (!auth.isAuthenticated) return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined };
  const roles = to.matched.flatMap((r) => r.meta.roles || []);
  if (roles.length && !roles.includes(auth.role)) return { name: 'dashboard' };
  return true;
});

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · ОптикМастер` : 'ОптикМастер';
});

export default router;
