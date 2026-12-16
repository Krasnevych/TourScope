# Запуск і розробка

## Вимоги

Node.js 24, Python 3.12 або новіший, PostgreSQL 16. Для запуску в контейнерах вистачить Docker із Compose: див. [README](../README.md).

## Локальний запуск

```bash
npm ci --ignore-scripts
python3 -m venv .venv
.venv/bin/pip install -r ml-service/requirements.lock.txt
cp backend/.env.example backend/.env      # впишіть пароль бази та два секрети
npm run build -w shared

# окремі термінали
.venv/bin/python -m uvicorn main:app --app-dir ml-service --port 8001
npm run dev
```

Інтерфейс — <http://localhost:5173>, API — <http://localhost:3001>. Схема бази створюється під час першого старту.

## Змінні середовища

| Змінна | Обов'язкова | Типово |
|---|---|---|
| `DATABASE_URL` | так | — |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | так, від 32 символів | — |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | ні | 15 хвилин, 7 днів |
| `ML_SERVICE_URL` | ні | `http://127.0.0.1:8001` |
| `ML_SERVICE_TIMEOUT_MS` | ні | 60000 |
| `ML_MODEL_VERSION` | ні | 3.4.0; входить у ключ кешу |
| `CORS_ORIGIN` | ні | `http://localhost:5173` |
| `PORT` | ні | 3001 |
| `VITE_API_PROXY_TARGET` | ні | `http://localhost:3001` |

Файл `.env` не потрапляє в Git.

## Перевірки

```bash
npm test            # backend, frontend, Python
npm run lint
npm run typecheck
npm run build
```

| Набір | Тестів | Що перевіряє |
|---|---|---|
| backend (Jest) | 51 | контрольні суми, імпорт, індекс туризму, зведення, чинники |
| frontend (Vitest) | 30 | екрани, фільтри періоду, карта, графіки |
| ml-service (unittest) | 63 | моделі, діапазони, сценарії, відсутність підглядання в майбутнє |
| scripts (unittest) | 11 | підготовка чинників і податкових даних |

Наскрізні перевірки на окремому розгортанні: `scripts/verify_runtime.py` (API, PDF, CSV) і `scripts/verify_database.cjs` (повторний імпорт, відкат, обмеження). Вони створюють тестові записи, тому не запускайте їх на робочій базі. Ті самі перевірки описано в `.github/workflows/`.

## Оновлення даних

```bash
npm run data:refresh                          # Держстат: завантажити й нормалізувати
.venv/bin/python scripts/fetch_factors.py     # курс, інфляція, погода: нова папка в data/raw/factors/
.venv/bin/python scripts/prepare_factors.py \
  --manifest <manifest.json чинників> --context <manifest.json контексту>
python3 scripts/prepare_tax_dashboard.py      # обраний знімок податкових даних
```

`--context` додає тривоги, зарплати, торгівлю, пальне й транспорт (`scripts/context_factors.py`). Без нього набір матиме лише п'ять чинників, і індекс туризму зміниться.

1. Перегляньте, що змінилося в джерелі: охоплення, методика, переглянуті значення.
2. Запустіть тести.
3. Перезапустіть сервер: він імпортує набір як нову версію.

Помилка завантаження зупиняє команду й не чіпає наявних файлів.

## Як додати показник

1. Додайте його до `Metric` у `shared/src/analytics.ts` і виконайте `npm run build -w shared`.
2. Дозвольте його в `AnalysisQueryDto` та міграцією в обмеженні `supported_tourism_metric`.
3. Додайте адаптер джерела в `backend/src/analytics/` за зразком `tax-dashboard-source.ts`.
4. Опишіть назву в реєстрі показників і додайте тест.
