# Текущее состояние Talvia

Обновлено: 2026-12-20.

## Перестройка (план `docs/39_REBUILD_PLAN.md`, аудит `docs/38_TECHNICAL_AUDIT.md`)

- Исходное условие: живых данных нет (MVP); схему и код можно перестраивать. Удалённые миграции — только по явному разрешению.
- Этап 0 (`8d2970d`), 1a (`b07584f`), 1b (`e132404`) закоммичены и запушены, CI зелёный. Флаги V2 удалены; прохождение теста разбито на `components/assessment/test-session/`; флаг `ASSESSMENT_ASYNC_SCORING` (на Vercel не задан → синхронный скоринг). Устаревшие V2-флаги удалены из env Vercel (2026-12-20).
- Vercel деплоит main автоматически: этапы 1a/1b уже в Production.
- **Этап 2 (2026-12-20, `7b50566`, запушен, в Production, CI зелёный):**
  - Скоринг только V2: legacy-ветка удалена; legacy-движок стал арифметикой модели `criterion` (`lib/scoring/models/criterion-engine.ts`); вопросы без явной конфигурации (конструктор, простой JSON-импорт) получают её из содержимого (`lib/scoring/derived-items.ts`); `criterion` поддерживает forced choice и пункты без баллов; неактивные recovery-вопросы не входят в `criterion_total`.
  - `scoring_type` → `result_shape` во всём коде и UI; «Ручная проверка» убрана (открытые ответы и так требуют проверки).
  - Миграции: `20261220100000_remove_universal_potential_map.sql` (карта архивирована, убрана из пакетов, веса перенормированы), `20261220110000_v2_scoring_for_all_versions.sql` (бэкфилл V2 всех версий, NOT NULL, 4 RPC обновлены, колонка `scoring_type` удалена).
  - Оставлены сознательно: простой JSON-импорт (v1) — формат конструктора, пишет V2; `lib/assessment-results/legacy-*` — показ компетенций для V2-результатов.
- Проверки этапа 2 локально: lint, typecheck, `npm test` 536/536 (DB-тесты на PGlite применяют обе миграции), build, browser builder-editor 7/7, builder-import 8/8. Navigation не перезапускался (прохождение не менялось).
- **Миграции этапа 2 применены на удалённой БД** (2026-12-20, пользователем через SQL Editor, одной транзакцией; в историю миграций Supabase не записаны). Read-only проверка после применения: `scoring_type` отсутствует; все 21 версия имеют `scoring_schema_version=2.0`, `result_shape` и V2-конфиг; карта потенциала `archived` (2 исторические сессии — удалить нельзя); системный пакет ссылается на 4 V2-версии (веса 0,33/0,34/0,33, мотивация 0, вне overall); новая `clone_published_test_version` отвечает.
- Деплой: push в main сразу уходит в Production (автодеплой Vercel). Supabase-проект был на паузе и запущен 2026-12-20.
- Перенесено в этап 5: V2-seed системных тестов (четыре V2-версии на удалённой БД уже опубликованы и стоят в пакете).
- **Этап 3 (2026-12-20, не закоммичен):** `types/database.types.ts` сгенерирован с удалённой БД (`npm run db:types`, нужен `npx supabase login`); клиенты `admin/server/client` типизированы `Database`. Разрывы генератора (NULL в аргументах SQL-функций, jsonb, bigint-строки) помечены хелперами `lib/supabase/rpc-args.ts`. Запросы к парам candidate/employee-таблиц разведены по веткам (типобезопасно). `as unknown as` 81 → 23: оставшиеся — динамические select-строки (PII-варианты, list-пагинация) и разбор jsonb. Ручные типы строк ещё не удалены — переводятся по мере этапа 4.
- Проверки этапа 3: lint, typecheck, `npm test` 536/536, build. Browser-сценарии не запускались (клиентские компоненты не менялись).
- Этап 3 запушен (`7c93539`), CI зелёный, в Production. Smoke Production (пользователь): кандидат и сотрудник проходят.
- **Правки по smoke (2026-12-20):** (1) отчёты кандидата/сотрудника: счётчики «верных/неверных» и полнота считаются по всем ответам, а не по странице; у теста ссылки на страницы с его ответами; сквозная нумерация; подпись «Записи 101–109 из 109». (2) Закрытая вкладка освобождает lease (`pagehide` → операция `release`), повторное открытие не ждёт 90 с. Миграция `20261221100000_assessment_session_lease_release.sql` применена на удалённой БД (SQL Editor, 2026-12-20; release RPC проверен read-only). Проверки: lint, typecheck, `npm test` 544/544, build, browser navigation 22/22.
- **Чистая БД (2026-12-20, применено):** по решению пользователя удалены все тесты (системные и свои), пакеты, вакансии, кандидаты, сотрудники, оценки, журналы аудита и 2 аккаунта без роли. Остались компания «HR», её владелец, аккаунт платформы (2 auth-пользователя с профилями), 90 городов. Выполнено агентом через `supabase db query --remote` с разрешения пользователя: одна транзакция, `truncate` без CASCADE и удаление auth-пользователей без роли; затем read-only сверка всех таблиц. На замену подготовлены три отладочных теста `artifacts/talvia-debug-tests/` (все типы вопросов и модели; обучаемость; внимательность) для импорта через админку. Их проверяет `tests/scoring-v2-system-imports.test.ts` (7/7). Локальные миграции по-прежнему сидируют прежние системные тесты; это решается в этапе 5 (baseline).
- Порядок этапов: 3 → 4 → 5 → 7 → 6 → 8. Следующий шаг: импорт отладочных тестов через админку, пакет и доступ компании (заодно пункты 3–4 smoke: импорт, публикация, пакеты, админка); затем проектирование этапа 4.

## Предыдущий этап (2026-09-27)

Этап 1 `Talvia_Scoring_V2_TZ.md` технически подготовлен: код отчётов, четыре определения и четыре удалённых V2 draft-версии созданы. Опубликованные версии и исторические результаты не изменялись; новые версии не публиковались.

### Детали этапа Scoring V2

- **V2-определения:** `scripts/build-scoring-v2-imports.mjs` воспроизводимо строит четыре `talvia.test.v2` из read-only audit export. Готовые файлы находятся в `artifacts/talvia-scoring-v2-imports/`: Learning 4/28/121, Attention 4/32/128, Work Behavior 2/24/78, Motivation 1/27/81 (секции/вопросы/варианты).
- **Удалённые drafts:** Attention v3 `0609ee34-6882-4171-8647-2a03e54a2eed`; Motivation v3 `24b5945a-ff0c-4fdf-9701-ef2029febef7`; Learning v8 `fd88fdf5-3d28-4880-8754-7742a2232b30`; Work Behavior v4 `34c14f4f-cf51-4fdd-9242-8972f074672e`. Все четыре имеют `status=draft`, `scoring_schema_version=2.0` и ожидаемые domain/result shape.
- **Learning:** `assessment_domain=learning`, `result_shape=score`, criterion items, веса `0.8/0.2`, overall `learning_final`; сохранены 6 recovery-связей и два промежуточных блока изменения правил.
- **Attention:** `assessment_domain=attention`, overall `attention_accuracy`, 32 criterion items, четыре исходные секции, `shuffle_options=true`; время остаётся наблюдаемой метрикой и не входит в score.
- **Work Behavior:** 18 ipsative Forced Choice по шести исходным dimensions и 6 SJT с сохранёнными баллами; overall только `sjt_total`. Название показателя в отчёте — «Качество решений в рабочих ситуациях». В `docs/04_BACKLOG.md` добавлена неблокирующая задача `WB-SJT-02`.
- **Motivation:** 27 ipsative Forced Choice по девяти исходным dimensions, `result_shape=profile`, `overall_score=null`, без норм.
- **Импорт контента:** parser разрешает criterion single-choice без legacy `competency_key`, что нужно для опубликованной «Обучаемости». Опциональные `content_blocks` проходят строгую проверку ключей/позиций. Миграции `20260927100000_test_import_content_blocks.sql` и `20260927110000_scoring_v2_import_remediation.sql` применены пользователем. Доступность remediation RPC подтверждена безопасным пустым вызовом; будущий V2-импорт материализует `remediation_question_key` в UUID и сохраняет feedback. Текущий Learning v8 также прошёл повторный полный read-back с 2 блоками и 6 связями.
- **Remote import:** `scripts/import-scoring-v2-drafts.mjs` имеет явный `--execute`, проверяет migration/RPC, published source, единственность draft, counts, overall/scales, scoring models, option UUID mappings и audit. Повторный запуск идемпотентно переиспользует готовые drafts.
- **Отчёты:** мотивация использует competition ranks (`1, 1, 3, 3`) без позиционных групп; ipsative шкалы помечены `within_person_only`. Learning показывает initial/recovery/gain/post-feedback/final, Attention — correct/errors/omissions/completion/time. Profile-результаты показывают «Ответов / Полнота» без correct/incorrect и баллов.
- **Fit/recommendation:** мотивационные шкалы исключены из обычного competency `fit_score`; отсутствующие измерения не считаются нулём. Recommendation policy не менялась.

### Данные и безопасность (Scoring V2)

- Актуальный read-only экспорт создан из локального `.env.local`: `artifacts/talvia-tests-audit.zip`, 5 шаблонов / 7 версий / 21 секция / 140 вопросов / 532 варианта; обе проверки manifest — `true`.
- «Универсальная карта потенциала» не преобразовывалась и не изменялась.
- Источником новых файлов служат последние опубликованные версии, а не черновики. Legacy draft Learning v7 `af1b72f9-e7c3-4fdc-b00f-c52254d655d0` переведён в архив с platform audit event; он не удалён.
- Remote RPC импортировал Learning без шести remediation settings, несмотря на валидный JSON. Скрипт остановил приёмку, восстановил ровно 6 связей по совпавшим секции/позиции/тексту и записал отдельный `repair_system_test_v2_remediation` audit event. Финальный повторный read-back подтвердил 6/6 links/feedback без дополнительных записей.
- Production flags не менялись. Service-role credentials не сериализуются и не логируются.
- PERF-012 индексы и PERF-015 durable scoring queue остаются в ранее принятом состоянии; `ASSESSMENT_ASYNC_SCORING` (ранее `ASSESSMENT_ASYNC_SCORING_V2`) по умолчанию выключен.

### Проверки (Scoring V2)

- Четыре generated JSON проходят production `parseTalviaTestImportV2` и `validateQuestionsForPublication`.
- Профильная проверка V2 import/content-block/remediation migration: **6/6**; полный `npm test`: **536/536**.
- `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build`, JSON schema parse, generator syntax check и `git diff --check` — успешно.
- Remote final read-back: четыре ожидаемых drafts, 9 motivation + 6 behavior dimensions, 28/32 criterion, 18 FC, 6 SJT, 6 Learning remediation links, 32 Attention shuffle settings, 2 Learning content blocks; все import/audit events найдены, published source IDs сохранили `published`.
- Визуальный admin preview в этом сеансе не выполнен: подключённая browser session отсутствует. Это не меняет database validation, но UI smoke остаётся перед публикацией.
- Production build использовал `.env.local`; ожидаемые auth-context failure-события появились только во время static page generation, сборка завершилась успешно.

### Отложенный шаг Scoring V2

Выполнить визуальный preview smoke четырёх drafts в admin UI (включая последовательное появление Learning content blocks и recovery). Публикацию выполнять только по отдельному подтверждению; до него drafts и действующие published-версии оставить без изменений.
