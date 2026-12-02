import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import { setUnauthorizedHandler } from './api';
import { useAuthStore } from './stores/auth';
import '@fontsource-variable/golos-text';
import './styles.css';

const app = createApp(App);
app.use(createPinia());
app.use(router);

// Истёкший токен — выход и переход на страницу входа
setUnauthorizedHandler(() => {
  useAuthStore().logout();
  router.push({ name: 'login', query: { expired: '1' } });
});

app.mount('#app');
