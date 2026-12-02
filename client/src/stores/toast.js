// Всплывающие уведомления
import { defineStore } from 'pinia';

let seq = 0;
export const useToastStore = defineStore('toast', {
  state: () => ({ items: [] }),
  actions: {
    show(text, type = 'success') {
      const id = ++seq;
      this.items.push({ id, text, type });
      setTimeout(() => this.dismiss(id), type === 'error' ? 6000 : 3500);
    },
    error(err) { this.show(err?.message || String(err), 'error'); },
    dismiss(id) { this.items = this.items.filter((t) => t.id !== id); },
  },
});
