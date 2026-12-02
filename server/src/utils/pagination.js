// Пагинация: из page/limit получаем LIMIT/OFFSET и формируем ответ
function paginate(page = 1, limit = 20) {
  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(100, Math.max(1, Number(limit) || 20));
  return { page: p, limit: l, offset: (p - 1) * l };
}

const pageResult = (items, total, { page, limit }) => ({
  items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)),
});

module.exports = { paginate, pageResult };
