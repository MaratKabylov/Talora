# План перестройки Talvia

Дата: 2026-12-19. Основание: `docs/38_TECHNICAL_AUDIT.md`.

## Исходные условия

- Живых данных нет (MVP). Схему и код можно перестраивать без миграции данных и обратной
  совместимости. Критерий — корректность.
- Применение удалённых миграций и сброс удалённой БД — только по явному разрешению владельца.
- Инварианты из `AGENTS.md` сохраняются: tenant-изоляция через RLS, доступ кандидата только
  по токену, неизменяемость опубликованных версий, результаты ссылаются на `test_version_id`,
  сравнение в рамках вакансии. Общий балл пакета и Fit отменены 2026-12-25 (`docs/40`).
- Каждый этап — отдельный коммит (или серия), после которого проходят lint, typecheck,
  `npm test`, build и CI.

## Этап 0 — срочное (выполнено)

`next` 16.5.3, `sanitize-html` 2.19.0, `zod` 4.6.7, CI `.github/workflows/ci.yml`.

## Этап 1 — удаление legacy-путей за feature-флагами

Целевое состояние: единственный путь — V2. Флаги удаляются из кода, `.env.example` и тестов.

Удаляются: `SESSION_CONTROL_V2`, `ASSESSMENT_SECTION_READ_V2`, `ASSESSMENT_OVERVIEW_V2`,
`ASSESSMENT_SOFT_NAVIGATION_V2`, `ASSESSMENT_SECTION_SAVE_V2`,
`ASSESSMENT_SECTION_PREFETCH_V3`, `ASSESSMENT_COMPLETION_V2`, `BUILDER_SAVE_V2`.

Остаются как эксплуатационные настройки (не legacy):
`ASSESSMENT_ASYNC_SCORING` (требует развёрнутого worker/scheduler; при `false` скоринг
синхронный; до этапа 1b назывался `ASSESSMENT_ASYNC_SCORING_V2`) и
`PERFORMANCE_TELEMETRY_ENABLED`.

### 1a. Сервер

- `lib/assessment/session-control.ts`: только RPC lease v2; удалить legacy claim/heartbeat/
  answer-ветки.
- `lib/assessment/section-data.ts`, `lib/assessment/test-overview.ts`: только V2 RPC; удалить
  legacy-fallback загрузчики.
- Builder: только атомарное сохранение V2 (`lib/tests/builder-v2-service.ts`), удалить
  ветки в `lib/tests/actions.ts`, `lib/admin/test-actions.ts`, страницах builder и тестов.

### 1b. Прохождение теста (UI)

- Страницы `app/assessment/[token]/test/[sessionId]` и
  `app/employee-assessment/[token]/test/[sessionId]`: всегда `AssessmentTestFlow`
  (soft navigation, section save, prefetch, completion V2).
- `components/assessment/candidate-test-session.tsx`: удалить ветки native Server Action
  (`legacySubmissionReadyRef`, `saveSectionAction`, `completeEmptyAction`), затем разбить
  компонент на хуки (lease, сохранение, навигация, prefetch, completion) и презентацию.
- Удалить неиспользуемые server actions `saveCandidateAnswerAction`,
  `saveCandidateSectionAction`, `completeEmptySessionAction` и employee-аналоги.
- API-маршруты `app/api/assessment/*`: убрать проверки флагов.

Проверки: профильные тесты, `npm run test:browser:navigation`, ручной smoke прохождения.

## Этап 2 — удаление legacy-скоринга и импорта v1

- Все версии тестов — `scoring_schema_version = '2.0'`; колонка `scoring_type` удаляется.
- Удалить `lib/tests/import-parser.ts` (v1), RPC `*_v1`, схему
  `docs/08_TALVIA_TEST_IMPORT_SCHEMA_V1.json`, `lib/scoring/models/legacy-session.ts`,
  `lib/assessment-results/legacy-*`, legacy-ветку в `lib/scoring/session.ts`.
- Системные тесты: опубликовать четыре V2-версии (Learning, Attention, Work Behavior,
  Motivation). **Решение владельца (2026-12-20):** «Универсальную карту потенциала» удалить.
- Seed системных тестов (`docs/03_SEED_SYSTEM_TESTS.json`, `supabase/seed`) — только V2.

Уточнение по ходу работы: legacy-движок оказался арифметикой модели `criterion` и считал
все тесты конструктора, поэтому он не удалён, а стал `lib/scoring/models/criterion-engine.ts`.
Простой JSON-формат импорта (v1) — это формат конструктора; он оставлен и пишет V2-версии.
`lib/assessment-results/legacy-*` — показ строк компетенций, нужен и V2-результатам; оставлен.
Четыре V2-версии системных тестов на удалённой БД уже опубликованы и стоят в системном пакете
(проверено 2026-12-20); V2-seed перенесён в этап 5 (пересоздание БД).

## Этап 3 — типы Supabase

- `types/database.types.ts` через `npm run db:types` (`supabase gen types typescript` по удалённому
  проекту; один раз `npx supabase login` у владельца). Сделано 2026-12-20.
- Клиенты `createClient<Database>` — сделано; разрывы генератора помечены `lib/supabase/rpc-args.ts`.
- `as unknown as` сокращены 81 → 23 (остались динамические select-строки и jsonb). Ручные типы
  строк удаляются вместе с переписыванием сервисов в этапе 4.
- CI: проверка, что типы соответствуют миграциям (после появления локальной БД в CI).

Этап 3 можно выполнять параллельно с 1–2; полностью типы стабилизируются после этапа 4.

## Этап 4 — единый контур «участник оценки»

Целевая модель (вместо пар candidate/employee таблиц):

- `assessment_assignments` — назначение пакета участнику: `subject_type`
  (`application` | `employee_participant`), ссылка на субъект, `company_id`, статус,
  заморозка конфигурации пакета.
- `assessment_invitations` — токен (хранится хеш), срок, статус.
- `assessment_sessions`, `assessment_answers`, `assessment_test_results`,
  `assessment_competency_scores`, `assessment_dimension_scores`,
  `assessment_competency_summary`, `assessment_risk_flags`, `assessment_reports`,
  `assessment_session_events`.
- Вакансии и кампании оценки сотрудников остаются отдельными сущностями-контекстами
  (сравнение по-прежнему строго в рамках контекста).

Код: один публичный flow `/assessment/[token]`, один сервис скоринга (без
`scoreCompletedApplication` / `scoreCompletedEmployeeAssessmentParticipant`), общие
компоненты отчёта и сравнения с адаптером контекста.

Порядок: проектирование схемы и RLS → миграция → сервисный слой → публичный flow →
отчёты/сравнение → удаление старых таблиц и кода.

## Этап 5 — baseline-миграция

После этапов 2 и 4: одна миграция, отражающая итоговую схему, вместо 72+ исторических.
Seed прежних системных тестов не нужен: они удалены 2026-12-20, новые импортируются в формате
`docs/41_SCORING_CONTRACT.md`.
**Требуется:** локальный Postgres/Supabase для сборки и проверки baseline и разрешение
владельца на пересоздание удалённой БД.

## Этап 6 — дедупликация admin / dashboard

Общие компоненты страниц тестов, builder, preview, импорта и пакетов с параметром контекста
(платформа / компания).

## Этап 7 — безопасность и эксплуатация

- Хеширование invitation tokens (в рамках этапа 4).
- Тесты tenant-изоляции (pgTAP) на полной схеме, запуск в CI.
- Error tracking с фильтрацией персональных данных и токенов.
- Отправка приглашений кандидатам по email (Resend) или удаление переменных.
- `exceljs`: замена чтения Excel или жёсткие лимиты; поднять CI-гейт аудита до `high`.

## Этап 8 — документация

- Перенести завершённые rollout-документы в `docs/archive/`.
- Добавить `docs/ARCHITECTURE.md`; обновить стек в `AGENTS.md` под реальность;
  переписать `docs/04_BACKLOG.md`.

## Статус

| Этап | Статус |
|---|---|
| 0 | выполнен |
| 1a | выполнен, `b07584f`, CI пройден |
| 1b | выполнен, `e132404`, CI пройден |
| 2 | выполнен, `7b50566`, миграции применены на удалённой БД, CI пройден; V2-seed — в этапе 5 |
| 3 | выполнен частично: типы и клиенты; ручные типы строк — в этапе 4; CI-проверка — в этапе 5 |
| 4–8 | не начаты |

Порядок дальнейших этапов: перестройка оценивания (`docs/40_SCORING_REBUILD_PLAN.md`,
утверждена 2026-12-25) → 4 → 5 → 7 → 6 → 8.

### Итог этапа 1 (2026-12-19)

- Восемь флагов удалены из кода, `.env.example` и тестов; V2 — единственный путь.
- Общая серверная страница `components/assessment/assessment-test-page.tsx` для кандидатов и
  сотрудников; маршруты `app/*/test/[sessionId]/page.tsx` — тонкие обёртки.
- Удалены legacy server actions сохранения/завершения, legacy-загрузчики секций и обзора,
  `lib/assessment/remediation.ts`, legacy CRUD конструктора и неиспользуемые формы
  `components/tests/builder/{section,question,answer-option}-fields.tsx`.
- Тесты, которые сравнивали V2 с удалённым V1-кодом, используют зафиксированные результаты V1:
  `tests/fixtures/answer-normalization-v1.json` (нормализация ответов) и порядок перемешивания
  в `tests/assessment-section-v2.test.ts`; проекция V1-обзора оставлена как оракул внутри теста.
- Браузерные фикстуры конструктора собирают документ из V2-дельт; фикстура навигации фиксирует
  быстрое соединение (prefetch пропускается на `2g`/data saver).
- Проверки: lint, typecheck, `npm test` 533/533, build; browser: navigation 22/22,
  builder-editor 7/7, builder-import 8/8. Ручной smoke прохождения на staging не выполнялся.

### Итог этапа 1b (2026-12-19)

- `components/assessment/candidate-test-session.tsx` заменён модулем `components/assessment/test-session/`:
  оркестратор `assessment-test-session.tsx` (≈675 строк: состояние секции, навигация,
  отправка вопроса/секции, завершение) и самостоятельные части —
  `use-session-lease.ts` (идентичность вкладки, claim, дедлайн и истечение, heartbeat),
  `use-question-timer.ts`, `use-section-autosave.ts`, `use-integrity-monitor.ts`,
  `use-section-prefetch.ts`, `use-flow-guards.ts`, `answer-draft.ts`,
  `session-control-client.ts`, `session-views.tsx`, `one-question-form.tsx`,
  `section-questions-form.tsx`. Поведение не менялось.
- `ASSESSMENT_ASYNC_SCORING_V2` → `ASSESSMENT_ASYNC_SCORING`.
- Проверки: lint, typecheck, `npm test` 533/533, build, browser navigation 22/22.

### Итог этапа 2 (2026-12-20)

- Скоринг: legacy-ветка в `lib/scoring/session.ts` удалена, каждая версия считается V2.
  Вопросы без явной конфигурации получают `criterion`-конфигурацию из содержимого
  (`lib/scoring/derived-items.ts`). `criterion` поддерживает forced choice
  (`forced_choice_effects`) и пункты без баллов (только эффекты компетенций); неактивные
  recovery-вопросы исключены из `criterion_total`. Арифметика тестов конструктора закреплена
  `tests/builder-scoring-regression.test.ts` (бывший legacy-регресс).
- Миграция `20261220110000_v2_scoring_for_all_versions.sql`: бэкфилл V2-описания всех версий
  (`scoring_type` → `result_shape`, `manual` → `score`), NOT NULL и значения по умолчанию,
  обновлены `import_*_test_v1`, `save_builder_delta_v2`, `clone_published_test_version`,
  колонка `scoring_type` удалена. Конструктор и формы выбирают `result_shape`.
- Миграция `20261220100000_remove_universal_potential_map.sql`: карта потенциала архивирована
  (опубликованные версии неизменяемы), убрана из пакетов, веса участвующих тестов
  перенормированы. Окончательно удаляется админом или исчезнет в baseline этапа 5.
- Проверки: lint, typecheck, `npm test` 536/536 (DB-тесты применяют обе новые миграции),
  build, browser builder-editor 7/7, builder-import 8/8.

