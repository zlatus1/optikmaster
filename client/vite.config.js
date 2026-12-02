import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// В режиме разработки запросы /api проксируются на Express-сервер
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
});
