# API

Базова адреса — `http://localhost:3001`; інтерфейс звертається через `/api`. Інтерактивний опис (Swagger) — `/api/docs`. Усі маршрути `/analytics` потребують заголовка `Authorization: Bearer <accessToken>`.

## Автентифікація

| Маршрут | Тіло | Результат |
|---|---|---|
| `POST /auth/register` | `email`, `password` (8–64), за бажанням `name`, `firstName`, `lastName` | пара токенів |
| `POST /auth/login` | `email`, `password` | пара токенів |
| `POST /auth/refresh` | `refreshToken` | нова пара |
| `POST /auth/logout` | `refreshToken` | `{ success: true }` |
| `GET`, `PATCH /auth/me` | профіль | профіль |
| `GET`, `PATCH /auth/preferences` | налаштування | налаштування |

Типовий строк: access — 15 хвилин, refresh — 7 днів.

## Аналітика

| Маршрут | Призначення |
|---|---|
| `GET /analytics/registry` | області, показники, доступні періоди, джерела, каталог чинників |
| `GET /analytics/analysis` | повний розрахунок для області: ряд, прогноз, сценарії, чинники, висновки |
| `GET /analytics/compare` | те саме для 2–6 областей: додатковий параметр `ids=lviv,odesa` |
| `GET /analytics/map` | останні значення всіх областей |
| `GET /analytics/factors` | чинники області |
| `GET /analytics/multifactor` | багатофакторний експеримент на квартальних даних |
| `GET /analytics/coverage`, `/health` | покриття даних, стан служб |
| `GET /analytics/runs/:id` | збережений розрахунок; `/csv` і `/pdf` — вивантаження |
| `GET /analytics/multifactor-runs/:id`, `/csv` | збережений експеримент |
| `GET`, `POST /analytics/reports` | перелік звітів; збереження: `runId`, `title` |
| `DELETE /analytics/reports/:id` | видалення власного звіту |

### Параметри розрахунку

| Параметр | Значення | Типово |
|---|---|---|
| `regionId` | `lviv`, `kyiv-city`, `ukraine-total`… (повний перелік у `registry`) | `lviv` |
| `metric` | `arrivals`, `overnight_stays`, `establishments`, `bed_places`, `rooms`, `taxable_accommodation_nights`, `tourism_index` | `overnight_stays` |
| `granularity` | `annual`, `quarterly`, `monthly` | `annual` |
| `mode` | `historical`, `nowcast`, `projection`, `forecast`, `scenarios` | `historical` |
| `horizon` | 1–12 періодів | 1 |
| `from`, `to` | `РРРР-ММ-ДД`, лише для показу | увесь ряд |
| `scenario` | `baseline`, `optimistic`, `pessimistic` | `baseline` |

### Приклад

```bash
API=http://localhost:3001
TOKEN=$(curl -s $API/auth/login -H 'content-type: application/json' \
  -d '{"email":"you@example.org","password":"your-password"}' | jq -r .accessToken)
curl -s "$API/analytics/analysis?regionId=lviv&metric=arrivals&mode=projection&horizon=1" \
  -H "Authorization: Bearer $TOKEN" | jq '.forecast | {modelId, points, backtest}'
```

Точка прогнозу (значення округлено):

```json
{ "periodStart": "2027-01-01", "value": 630013, "status": "FORECAST",
  "lowerBound": 413238, "upperBound": 1242964, "intervalLevel": 0.8 }
```

### Статуси значень

`OBSERVED` — опубліковано; `ESTIMATED` — оцінка; `FORECAST`, `SCENARIO` — розраховано; `MISSING`, `SUPPRESSED`, `NOT_APPLICABLE` — значення немає, поле `value` порожнє.

### Помилки

| Код | Коли |
|---|---|
| 400 | невідомий параметр, неправильне значення, `from` пізніше за `to` |
| 401 | немає токена або він прострочений |
| 404 | невідома область або чужий розрахунок чи звіт |
| 409 | така пошта вже зареєстрована |
| 502 | служба прогнозу повернула некоректний результат |
| 503 | служба прогнозу недоступна; `historical` працює далі |

## Служба прогнозу (внутрішня)

`GET /health`, `POST /forecast`, `POST /multifactor`. Назовні її не відкривають.
