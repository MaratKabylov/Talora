# Текущее состояние Talvia

Обновлено: 2026-12-19.

## Перестройка: этап 1 — удаление legacy-путей и разбиение прохождения теста (2026-12-19)

- План: `docs/39_REBUILD_PLAN.md` (этапы 0–8, статус и итог этапа 1). Аудит: `docs/38_TECHNICAL_AUDIT.md`.
- Исходное условие: живых данных нет (MVP); схему и код можно перестраивать без обратной совместимости. Удалённые миграции — только по явному разрешению.
- Этап 0 закоммичен и запушен (`8d2970d`): зависимости обновлены, CI на GitHub прошёл полностью. Осталась цепочка `exceljs` (3 high / 6 moderate).
- Этап 1a закоммичен и запушен (`b07584f`), CI прошёл: удалены флаги `SESSION_CONTROL_V2`, `ASSESSMENT_SECTION_READ_V2`, `ASSESSMENT_OVERVIEW_V2`, `ASSESSMENT_SOFT_NAVIGATION_V2`, `ASSESSMENT_SECTION_SAVE_V2`, `ASSESSMENT_SECTION_PREFETCH_V3`, `ASSESSMENT_COMPLETION_V2`, `BUILDER_SAVE_V2` и все legacy-ветки за ними (≈ −4,5 тыс. строк). Прохождение теста, сохранение, завершение и конструктор работают только через V2 RPC/API.
- Этап 1b (не закоммичен): `candidate-test-session.tsx` (≈1790 строк) разбит на `components/assessment/test-session/` — оркестратор `assessment-test-session.tsx` (навигация, отправка, завершение), хуки `use-session-lease` (claim, дедлайн, heartbeat), `use-question-timer`, `use-section-autosave`, `use-integrity-monitor`, `use-section-prefetch`, `use-flow-guards`, чистые `answer-draft`/`session-control-client` и компоненты отображения. Поведение не менялось.
- Флаг `ASSESSMENT_ASYNC_SCORING_V2` переименован в `ASSESSMENT_ASYNC_SCORING` (код, `.env.example`, тесты, staging-скрипт). Если старое имя задано в окружении деплоя — переименовать там же. Вторая эксплуатационная настройка: `PERFORMANCE_TELEMETRY_ENABLED`.
- Удалённая БД не менялась. Неизвестно, применены ли на удалённой БД V2-миграции, без которых код теперь не работает (session lease/answer v2, section read/save/prefetch, overview, completion v2, builder v2): до деплоя сверить с `supabase/migrations/`.
- Проверки локально после 1b: lint, typecheck, `npm test` 533/533, build, browser navigation 22/22 (builder-сценарии 7/7 и 8/8 — после 1a, конструктор в 1b не менялся). Staging smoke не выполнялся.
- Следующий шаг: коммит 1b; этап 2 — нужно решение по «Универсальной карте потенциала» (перевести на V2 или удалить).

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
