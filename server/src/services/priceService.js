// Сервис прайс-листа: цены в валюте поставщика пересчитываются в рубли по курсу ЦБ РФ
const repo = require('../repositories/servicesRepository');
const rates = require('./ratesService');
const { priceInRub } = require('./domain');
const { AppError, notFound } = require('../utils/errors');

const withRubPrice = (s, r) => ({ ...s, price_rub: priceInRub(s.base_price, s.currency, s.markup_percent, r) });

async function list(filter) {
  const r = await rates.getRatesSafe();
  return repo.list(filter).map((s) => withRubPrice(s, r));
}

async function get(id) {
  const s = repo.findById(id);
  if (!s) throw notFound('Позиция прайса');
  return withRubPrice(s, await rates.getRatesSafe());
}

function ensureCategory(categoryId) {
  if (!repo.findCategory(categoryId)) throw new AppError(400, 'Категория не найдена');
}

async function create(data) {
  ensureCategory(data.categoryId);
  return get(repo.create(data));
}

async function update(id, data) {
  if (!repo.findById(id)) throw notFound('Позиция прайса');
  ensureCategory(data.categoryId);
  repo.update(id, data);
  return get(id);
}

function remove(id) {
  if (!repo.remove(id)) throw notFound('Позиция прайса');
}

function removeCategory(id) {
  const cat = repo.categories().find((c) => c.id === id);
  if (!cat) throw notFound('Категория');
  if (cat.services_count > 0) throw new AppError(409, 'В категории есть позиции прайса — сначала перенесите или удалите их');
  repo.removeCategory(id);
}

module.exports = {
  list, get, create, update, remove, removeCategory,
  categories: repo.categories,
  createCategory: (name) => repo.createCategory(name),
  updateCategory: (id, name) => { if (!repo.updateCategory(id, name)) throw notFound('Категория'); },
};
