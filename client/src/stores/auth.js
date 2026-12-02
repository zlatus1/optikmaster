// Хранилище состояния авторизации (Pinia)
import { defineStore } from 'pinia';
import { api, tokenStorage } from '../api';

export const ROLE_NAMES = { admin: 'Администратор', manager: 'Приёмщик', master: 'Мастер' };

export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, loaded: false }),
  getters: {
    isAuthenticated: (s) => Boolean(s.user),
    role: (s) => s.user?.role,
    isAdmin: (s) => s.user?.role === 'admin',
    isStaff: (s) => ['admin', 'manager'].includes(s.user?.role),
  },
  actions: {
    async init() {
      if (this.loaded) return;
      if (tokenStorage.get()) {
        try { this.user = await api.get('/auth/me'); } catch { tokenStorage.clear(); }
      }
      this.loaded = true;
    },
    async login(email, password) {
      const { token, user } = await api.post('/auth/login', { email, password });
      tokenStorage.set(token);
      this.user = user;
    },
    logout() {
      tokenStorage.clear();
      this.user = null;
    },
    hasRole(...roles) {
      return roles.includes(this.user?.role);
    },
  },
});
