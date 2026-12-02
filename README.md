# ОптикМастер

Веб-приложение (SPA) для мастерской по ремонту и изготовлению очков. Курсовая работа по теме
«Разработка веб-приложения (SPA) для автоматизации работы компании с применением стороннего API».

Автор: Алябьева Злата Ильинична.

Работающая версия: https://optikmaster.45-151-180-19.sslip.io (вход `admin@optik.local` / `Optik2026`).
Она развёрнута на VPS: Ubuntu, Node.js 22, systemd, nginx и сертификат Let’s Encrypt.

[![CI](https://github.com/zlatus1/optikmaster/actions/workflows/ci.yml/badge.svg)](https://github.com/zlatus1/optikmaster/actions/workflows/ci.yml)

Приложение ведёт заказ от приёма до выдачи: клиенты и организации, мастера, статусы и сроки, рецепты,
прайс-лист. Сторонние API:

- DaData: реквизиты организации по ИНН (ЕГРЮЛ), подсказки названий и адресов;
- ЦБ РФ: курсы USD, EUR, CNY, по ним цены поставщиков линз и оправ пересчитываются в рубли.

## Стек

| Часть | Технологии |
|---|---|
| Клиент | Vue 3, Vue Router, Pinia, Vite, собственный CSS (адаптивная вёрстка), шрифт Golos Text |
| Сервер | Node.js 22.13+ (проверено на 26), Express 5, JWT, bcryptjs, zod, helmet, express-rate-limit |
| База данных | SQLite (встроенный модуль `node:sqlite`), миграции SQL, seed-данные |
| API | REST, документация OpenAPI 3 (Swagger UI), Postman-коллекция |
| Тесты | `node:test` + supertest (58 юнит- и интеграционных тестов), Playwright (14 E2E-сценариев), CI в GitHub Actions |

## Быстрый запуск

Нужен только [Node.js](https://nodejs.org) версии 22.13 или новее. Отдельная СУБД не нужна.

```bash
npm run setup   # установка зависимостей, сборка клиента, наполнение БД тестовыми данными
npm start       # http://localhost:3000
```

Swagger UI: http://localhost:3000/api/docs

Тестовые учётные записи (пароль у всех `Optik2026`):

| Роль | Email | Что может |
|---|---|---|
| Администратор | `admin@optik.local` | всё: сотрудники, прайс, удаление |
| Приёмщик | `manager@optik.local` | клиенты, приём и выдача заказов |
| Мастер | `master1@optik.local` (также `master2`, `master3`) | только свои заказы, смена статуса |
| Гость | — | `/register` — заявка на регистрацию сотрудника (активирует администратор), `/track` — статус заказа по номеру и телефону |

Для гостевой проверки статуса подойдёт любой заказ из списка, например номер `ОМ-000045` и телефон клиента из его карточки.

## Переменные окружения

Файл `server/.env` (образец — `server/.env.example`):

| Переменная | Назначение | По умолчанию |
|---|---|---|
| `PORT` | порт сервера | `3000` |
| `JWT_SECRET` | секрет подписи токенов, в production обязателен | dev-значение |
| `JWT_EXPIRES_IN` | срок жизни токена | `8h` |
| `DB_PATH` | путь к файлу SQLite | `server/data/optik.db` |
| `DADATA_API_KEY` | API-ключ DaData (бесплатно на dadata.ru) | пусто — автозаполнение по ИНН отключено |
| `NODE_ENV` | `development` или `production` | `development` |

Курсы ЦБ работают без ключа.

## Размещение на хостинге (VPS)

Приложение работает одним процессом Node.js, который отдаёт и собранный клиент, и API, поэтому отдельный веб-сервер для статики не нужен.

1. Установить Node.js 22.13+ и скопировать проект на сервер.
2. Выполнить `npm run setup`: установка зависимостей, сборка клиента, база с тестовыми данными.
3. Создать `server/.env`: `NODE_ENV=production`, длинный случайный `JWT_SECRET`, `DADATA_API_KEY`.
4. Запустить как службу (systemd или `pm2 start server/src/index.js --name optikmaster`).
5. Поставить перед приложением nginx с сертификатом Let’s Encrypt и проксировать запросы на `http://127.0.0.1:3000`.
6. Резервная копия — файл `server/data/optik.db`.

## Режим разработки

```bash
npm run dev:server   # API на :3000 с перезапуском при изменениях
npm run dev:client   # Vite на :5173, запросы /api проксируются на :3000
```

## Тесты

```bash
npm test                              # юнит- и интеграционные тесты сервера
npm run test:coverage --prefix server # то же с отчётом о покрытии
npm install --prefix e2e
npm run test:e2e                      # E2E в Microsoft Edge (Playwright, channel msedge)
```

E2E поднимают отдельный сервер на порту 3100 с чистой БД и заглушкой DaData, а заодно сохраняют
скриншоты в папку `screenshots/` (описание сценариев — `screenshots/README.md`). Для Chrome: `PW_CHANNEL=chrome npm run test:e2e`.

## Прочие команды

```bash
npm run reset-db                  # пересоздать БД с тестовыми данными
npm run docs --prefix server      # выгрузить schema.sql, seed.sql, Postman-коллекцию
npm run diagrams --prefix e2e     # отрисовать ER-диаграмму и схемы в PNG
npm run bench --prefix server     # замер времени ответа API (сервер должен быть запущен)
```

## Структура

```
client/                 SPA на Vue 3
  src/views/            экраны: вход, регистрация, сводка, заказы, клиенты, прайс, сотрудники, профиль, статус заказа
  src/components/       каркас, модальные окна, поле с подсказками DaData, пагинация
  src/api.js            HTTP-клиент с JWT
server/
  src/routes/           маршруты REST API и права доступа
  src/services/         бизнес-логика, интеграции DaData и ЦБ РФ
  src/repositories/     SQL-запросы (паттерн Repository)
  src/migrations/       миграции схемы БД
  src/validation/       схемы валидации входных данных (zod)
  src/seed.js           тестовые данные
  tests/                юнит- и интеграционные тесты
  openapi.yaml          спецификация API
e2e/                    E2E-тесты Playwright, рендер диаграмм
docs/                   ER-диаграмма, схемы, SQL-скрипты, OpenAPI, Postman, пояснительная записка
screenshots/            скриншоты ключевых сценариев (отдельно от кода)
```

## Безопасность

- пароли хранятся как bcrypt-хеши, вход защищён от перебора (20 попыток за 15 минут);
- все SQL-запросы параметризованы, входные данные проверяются схемами zod;
- права проверяются на сервере для каждого маршрута, мастер видит только свои заказы;
- заголовки helmet (CSP, X-Frame-Options, nosniff), Vue экранирует вывод (защита от XSS);
- JWT передаётся в заголовке `Authorization`, а не в cookie, поэтому CSRF-атака неприменима;
- ключ DaData хранится только на сервере;
- ограничения целостности в БД: внешние ключи, `UNIQUE`, `CHECK`, `NOT NULL`.
