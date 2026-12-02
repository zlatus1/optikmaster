// Замер времени ответа API: N запросов к основным методам, среднее и 95-й перцентиль.
// Запуск при работающем сервере: npm run bench  (BASE_URL по умолчанию http://localhost:3000/api)
const BASE = process.env.BASE_URL || 'http://localhost:3000/api';
const N = Number(process.env.N || 200);

async function timeIt(fn) {
  const t = process.hrtime.bigint();
  const res = await fn();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await res.arrayBuffer();
  return Number(process.hrtime.bigint() - t) / 1e6;
}
const pct = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };

(async () => {
  const login = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@optik.local', password: 'Optik2026' }) });
  const { token } = await login.json();
  const h = { Authorization: `Bearer ${token}` };
  const cases = [
    ['GET /orders (стр. 1, 20 шт.)', () => fetch(`${BASE}/orders?limit=20`, { headers: h })],
    ['GET /orders?search=очки&status=issued', () => fetch(`${BASE}/orders?search=${encodeURIComponent('очки')}&status=issued`, { headers: h })],
    ['GET /orders/:id', () => fetch(`${BASE}/orders/10`, { headers: h })],
    ['GET /clients?search=ива', () => fetch(`${BASE}/clients?search=${encodeURIComponent('ива')}`, { headers: h })],
    ['GET /services (с пересчётом по курсу)', () => fetch(`${BASE}/services`, { headers: h })],
    ['GET /dashboard', () => fetch(`${BASE}/dashboard`, { headers: h })],
    ['GET /rates (кэш)', () => fetch(`${BASE}/rates`, { headers: h })],
  ];
  const rows = [];
  for (const [name, fn] of cases) {
    for (let i = 0; i < 10; i++) await timeIt(fn); // прогрев
    const times = [];
    for (let i = 0; i < N; i++) times.push(await timeIt(fn));
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    rows.push({ name, avg: avg.toFixed(2), p95: pct(times, 95).toFixed(2), max: Math.max(...times).toFixed(2) });
  }
  console.log(`Запросов на метод: ${N}, время в мс`);
  console.table(rows);
  console.log('BENCH_JSON ' + JSON.stringify(rows));
})().catch((e) => { console.error(e.message); process.exit(1); });
