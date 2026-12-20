-- Rebuild stage 2: every test version is scored by the versioned v2 definition.
--
-- The legacy scorer selected by `scoring_type` is gone. Versions authored in the
-- builder or imported in the simple JSON format carry no explicit question scoring:
-- the v2 engine derives a criterion item from each question's content (see
-- lib/scoring/derived-items.ts), and the version-level definition below maps the
-- overall score to the criterion point total. `result_shape` replaces
-- `scoring_type` (points -> score, competency_profile -> profile, mixed -> hybrid;
-- manual -> score, since open-text answers already require review).
--
-- Backfilling published versions only adds scoring metadata implied by their
-- immutable content, so the publication guard is suspended for that statement.

alter table public.test_versions disable trigger protect_published_test_version;

update public.test_versions
set
  scoring_schema_version = '2.0',
  assessment_domain = 'other',
  result_shape = case scoring_type
    when 'competency_profile' then 'profile'
    when 'mixed' then 'hybrid'
    else 'score'
  end,
  scoring_config_json = '{"composites":[],"normAssignments":[],"overallScore":{"sourceId":"criterion_total","sourceType":"criterion"},"scales":[],"schemaVersion":"2.0","thresholds":[]}'::jsonb
where scoring_schema_version is null;

alter table public.test_versions enable trigger protect_published_test_version;

alter table public.test_versions
  drop constraint if exists test_versions_v2_definition_fields_check,
  alter column scoring_schema_version set default '2.0',
  alter column scoring_schema_version set not null,
  alter column assessment_domain set default 'other',
  alter column assessment_domain set not null,
  alter column result_shape set default 'score',
  alter column result_shape set not null,
  alter column scoring_config_json set default '{"composites":[],"normAssignments":[],"overallScore":{"sourceId":"criterion_total","sourceType":"criterion"},"scales":[],"schemaVersion":"2.0","thresholds":[]}'::jsonb,
  alter column scoring_config_json set not null,
  add constraint test_versions_v2_definition_fields_check
    check (scoring_config_json ->> 'schemaVersion' = '2.0');

comment on column public.test_versions.scoring_schema_version is
  'Versioned scoring definition schema; every version uses 2.0.';

-- Functions that wrote scoring_type now write result_shape or rely on the defaults.

create or replace function public.import_company_test_v1(
  target_company_id uuid,
  target_created_by uuid,
  import_document jsonb
)
returns table (created_template_id uuid, created_version_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  test_data jsonb;
begin
  if not exists (
    select 1
    from public.company_users membership
    join public.companies company on company.id = membership.company_id
    where membership.company_id = target_company_id
      and membership.user_id = target_created_by
      and membership.status = 'active'
      and membership.role in ('owner', 'admin', 'recruiter', 'super_admin')
      and company.status = 'active'
  ) then
    raise exception 'Importer cannot manage this company';
  end if;
  if not exists (
    select 1 from public.company_test_permissions permissions
    where permissions.company_id = target_company_id
      and permissions.can_create_custom_tests = true
  ) then
    raise exception 'Company cannot create custom tests';
  end if;
  if import_document is null
     or jsonb_typeof(import_document) <> 'object'
     or import_document ->> 'schema_version' <> 'talvia.test.v1'
     or jsonb_typeof(import_document -> 'test') <> 'object'
  then
    raise exception 'Invalid Talvia test import document';
  end if;

  test_data := import_document -> 'test';
  insert into public.test_templates (
    company_id, title, description, category, is_system, created_by, status
  ) values (
    target_company_id,
    btrim(test_data ->> 'title'),
    nullif(btrim(test_data ->> 'description'), ''),
    btrim(test_data ->> 'category'),
    false,
    target_created_by,
    'active'
  ) returning id into created_template_id;

  insert into public.test_versions (
    test_template_id, version_number, title, description, instructions,
    duration_minutes, result_shape, status, settings_json, published_at
  ) values (
    created_template_id,
    1,
    'v.1 от ' || to_char(current_date, 'DD-MM-YYYY'),
    nullif(btrim(test_data ->> 'description'), ''),
    nullif(btrim(test_data ->> 'instructions'), ''),
    (test_data ->> 'duration_minutes')::integer,
    case test_data ->> 'scoring_type' when 'competency_profile' then 'profile' when 'mixed' then 'hybrid' else 'score' end,
    'draft',
    jsonb_build_object(
      'presentationMode', test_data -> 'presentation' ->> 'mode',
      'allowBack', (test_data -> 'presentation' ->> 'allow_back')::boolean,
      'captureQuestionTime', (test_data -> 'presentation' ->> 'capture_question_time')::boolean
    ),
    null
  ) returning id into created_version_id;

  perform public.insert_talvia_test_content_v1(created_version_id, test_data);
  return next;
end;
$$;

create or replace function public.import_system_test_v1(
  target_template_id uuid,
  target_created_by uuid,
  import_document jsonb
)
returns table (created_template_id uuid, created_version_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  test_data jsonb;
  importer_role text;
  target_category text;
  next_version_number integer;
begin
  select platform_user.role
  into importer_role
  from public.platform_users platform_user
  where platform_user.user_id = target_created_by
    and platform_user.status = 'active'
    and platform_user.role in ('platform_owner', 'platform_admin');
  if importer_role is null then
    raise exception 'Importer cannot manage system tests';
  end if;
  if import_document is null
     or jsonb_typeof(import_document) <> 'object'
     or import_document ->> 'schema_version' <> 'talvia.test.v1'
     or jsonb_typeof(import_document -> 'test') <> 'object'
  then
    raise exception 'Invalid Talvia test import document';
  end if;

  test_data := import_document -> 'test';
  select template.id, template.category
  into created_template_id, target_category
  from public.test_templates template
  where template.id = target_template_id
    and template.is_system = true
    and template.company_id is null
    and template.status = 'active'
  for update;
  if created_template_id is null then
    raise exception 'System test target is unavailable';
  end if;
  if target_category is distinct from (test_data ->> 'category') then
    raise exception 'Import category does not match system test';
  end if;
  if exists (
    select 1 from public.test_versions version
    where version.test_template_id = created_template_id and version.status = 'draft'
  ) then
    raise exception 'System test already has a draft';
  end if;

  select coalesce(max(version.version_number), 0) + 1
  into next_version_number
  from public.test_versions version
  where version.test_template_id = created_template_id;

  insert into public.test_versions (
    test_template_id, version_number, title, description, instructions,
    duration_minutes, result_shape, status, settings_json, published_at
  ) values (
    created_template_id,
    next_version_number,
    'v.' || next_version_number || ' от ' || to_char(current_date, 'DD-MM-YYYY'),
    nullif(btrim(test_data ->> 'description'), ''),
    nullif(btrim(test_data ->> 'instructions'), ''),
    (test_data ->> 'duration_minutes')::integer,
    case test_data ->> 'scoring_type' when 'competency_profile' then 'profile' when 'mixed' then 'hybrid' else 'score' end,
    'draft',
    jsonb_build_object(
      'presentationMode', test_data -> 'presentation' ->> 'mode',
      'allowBack', (test_data -> 'presentation' ->> 'allow_back')::boolean,
      'captureQuestionTime', (test_data -> 'presentation' ->> 'capture_question_time')::boolean
    ),
    null
  ) returning id into created_version_id;

  perform public.insert_talvia_test_content_v1(created_version_id, test_data);

  insert into public.platform_audit_logs (
    actor_user_id, actor_role, action, target_type, target_id,
    company_id, reason, metadata_json
  ) values (
    target_created_by,
    importer_role,
    'import_system_test_version',
    'test_version',
    created_version_id,
    null,
    null,
    jsonb_build_object(
      'schemaVersion', 'talvia.test.v1',
      'testTemplateId', created_template_id,
      'versionNumber', next_version_number
    )
  );
  return next;
end;
$$;

create or replace function public.save_builder_delta_v2(
  target_template_id uuid, target_version_id uuid, acting_user_id uuid,
  target_company_id uuid, expected_revision bigint, request_id uuid, delta jsonb
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  template public.test_templates%rowtype;
  version public.test_versions%rowtype;
  receipt public.builder_save_state%rowtype;
  entity_group text;
  entry jsonb;
  allowed_keys text[];
  payload_hash text;
  acknowledged_at timestamptz;
  result_revision bigint;
  affected_rows integer;
begin
  if target_template_id is null or target_version_id is null or acting_user_id is null
    or expected_revision is null or expected_revision < 0 or request_id is null then
    raise exception 'Invalid builder save identity' using errcode = '22023';
  end if;
  select * into template from public.test_templates where id = target_template_id for share;
  if not found or template.status <> 'active' then
    raise exception 'Builder target unavailable' using errcode = '42501';
  end if;
  if target_company_id is null then
    if not template.is_system or template.company_id is not null then
      raise exception 'Builder scope mismatch' using errcode = '42501';
    end if;
    perform 1 from public.platform_users where user_id = acting_user_id and status = 'active'
      and role in ('platform_owner', 'platform_admin') for share;
    if not found then raise exception 'Cannot manage system tests' using errcode = '42501'; end if;
  else
    if template.is_system or template.company_id is distinct from target_company_id then
      raise exception 'Builder scope mismatch' using errcode = '42501';
    end if;
    perform 1 from public.companies where id = target_company_id and status = 'active' for share;
    if not found then raise exception 'Company unavailable' using errcode = '42501'; end if;
    perform 1 from public.company_users where company_id = target_company_id
      and user_id = acting_user_id and status = 'active'
      and role in ('owner', 'admin', 'recruiter', 'super_admin') for share;
    if not found then raise exception 'Cannot manage company tests' using errcode = '42501'; end if;
  end if;
  select * into version from public.test_versions where id = target_version_id
    and test_template_id = target_template_id for update;
  if not found or version.status <> 'draft' or version.published_at is not null then
    raise exception 'Builder target must be a draft' using errcode = '55000';
  end if;
  if jsonb_typeof(delta) is distinct from 'object' or octet_length(delta::text) > 8388608
    or delta - array['version','sections','questions','options','deletedSections','deletedQuestions','deletedOptions'] <> '{}'::jsonb then
    raise exception 'Invalid builder delta' using errcode = '22023';
  end if;
  foreach entity_group in array array['sections','questions','options','deletedSections','deletedQuestions','deletedOptions'] loop
    if jsonb_typeof(delta -> entity_group) is distinct from 'array'
      or jsonb_array_length(delta -> entity_group) > (case
        when entity_group in ('sections','deletedSections') then 100
        when entity_group in ('questions','deletedQuestions') then 30000 else 3000000 end) then
      raise exception 'Invalid builder entity array' using errcode = '22023';
    end if;
  end loop;
  if not (delta ? 'version') or jsonb_typeof(delta -> 'version') not in ('object','null') then
    raise exception 'Invalid builder version patch' using errcode = '22023';
  end if;
  -- Full replacement of editable fields on each dirty entity; unchanged rows absent.
  foreach entity_group in array array['version','sections','questions','options'] loop
    allowed_keys := case entity_group
      when 'version' then array['title','description','instructions','duration_minutes','result_shape','settings_json']
      when 'sections' then array['id','title','description','order_index','time_limit_minutes','settings_json']
      when 'questions' then array['id','section_id','question_type','text','description','order_index','points','competency_key','difficulty','settings_json']
      else array['id','question_id','text','order_index','is_correct','points','competency_effect_json','explanation','match_text'] end;
    for entry in select value from jsonb_array_elements(case when entity_group = 'version'
      then case when delta -> 'version' = 'null'::jsonb then '[]'::jsonb else jsonb_build_array(delta -> 'version') end
      else delta -> entity_group end) loop
      if jsonb_typeof(entry) is distinct from 'object' or not (entry ?& allowed_keys)
        or entry - allowed_keys <> '{}'::jsonb then
        raise exception 'Invalid builder entity fields' using errcode = '22023';
      end if;
      if entity_group <> 'options' then
        if jsonb_typeof(entry -> 'settings_json') is distinct from 'object'
          or (entry -> 'settings_json') - (case entity_group
            when 'version' then array['allowBack','captureQuestionTime','presentationMode']
            when 'sections' then array['contentBlocks']
            else array['incorrectFeedback','matchingScoringMode','max','min','mode','orderingScoringMode',
              'remediationQuestionId','required','shuffleOptions','structuredResponseVersion'] end) <> '{}'::jsonb then
          raise exception 'Invalid builder settings fields' using errcode = '22023';
        end if;
      elsif jsonb_typeof(entry -> 'competency_effect_json') is distinct from 'object' then
        raise exception 'Invalid builder competency effects' using errcode = '22023';
      end if;
    end loop;
  end loop;
  -- Reject duplicates, null IDs, and contradictory upsert/delete instructions.
  foreach entity_group in array array['sections','questions','options'] loop
    if exists (select 1 from jsonb_array_elements(delta -> entity_group) x
      group by (x ->> 'id')::uuid having (x ->> 'id')::uuid is null or count(*) > 1)
      or exists (select 1 from jsonb_array_elements_text(delta -> ('deleted' || initcap(entity_group))) x
        group by x::uuid having x::uuid is null or count(*) > 1)
      or exists (select 1 from jsonb_array_elements(delta -> entity_group) x
        join jsonb_array_elements_text(delta -> ('deleted' || initcap(entity_group))) y on (x ->> 'id')::uuid = y::uuid) then
      raise exception 'Duplicate or contradictory builder IDs' using errcode = '22023';
    end if;
  end loop;
  payload_hash := md5(delta::text);
  select * into receipt from public.builder_save_state where version_id = target_version_id;
  if receipt.last_request_id = request_id then
    if receipt.last_actor_id is distinct from acting_user_id
      or receipt.last_expected_revision is distinct from expected_revision
      or receipt.last_payload_hash is distinct from payload_hash then
      raise exception 'Builder request ID reused' using errcode = '22023';
    end if;
    if receipt.last_revision = version.builder_revision then
      return jsonb_build_object('revision', receipt.last_revision::text, 'savedAt', receipt.saved_at, 'replayed', true);
    end if;
  end if;
  if version.builder_revision <> expected_revision then
    raise exception 'Builder revision conflict: reload or merge local changes' using errcode = '40001';
  end if;
  -- Validate existing IDs before any upsert, even for the service-role caller.
  if exists (select 1 from public.test_sections s where s.test_version_id <> target_version_id
    and (s.id in (select (x ->> 'id')::uuid from jsonb_array_elements(delta -> 'sections') x)
      or s.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedSections') x)))
    or exists (select 1 from public.questions q join public.test_sections s on s.id = q.section_id
      where s.test_version_id <> target_version_id and
      (q.id in (select (x ->> 'id')::uuid from jsonb_array_elements(delta -> 'questions') x)
        or q.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedQuestions') x)))
    or exists (select 1 from public.answer_options o join public.questions q on q.id = o.question_id
      join public.test_sections s on s.id = q.section_id where s.test_version_id <> target_version_id and
      (o.id in (select (x ->> 'id')::uuid from jsonb_array_elements(delta -> 'options') x)
        or o.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedOptions') x))) then
    raise exception 'Builder entity belongs to another version' using errcode = '42501';
  end if;
  if (select count(*) from public.test_sections s where s.test_version_id = target_version_id
      and s.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedSections') x))
      <> jsonb_array_length(delta -> 'deletedSections')
    or (select count(*) from public.questions q join public.test_sections s on s.id = q.section_id
      where s.test_version_id = target_version_id
      and q.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedQuestions') x))
      <> jsonb_array_length(delta -> 'deletedQuestions')
    or (select count(*) from public.answer_options o join public.questions q on q.id = o.question_id
      join public.test_sections s on s.id = q.section_id where s.test_version_id = target_version_id
      and o.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedOptions') x))
      <> jsonb_array_length(delta -> 'deletedOptions') then
    raise exception 'Builder deleted entity unavailable' using errcode = '22023';
  end if;
  insert into public.builder_save_state(version_id, write_transaction)
    values (target_version_id, txid_current())
    on conflict (version_id) do update set write_transaction = excluded.write_transaction;

  insert into public.test_sections(id, test_version_id, title, description, order_index, time_limit_minutes, settings_json)
    select x.id, target_version_id, x.title, x.description, x.order_index, x.time_limit_minutes, x.settings_json
    from jsonb_to_recordset(delta -> 'sections') x(id uuid, title text, description text, order_index integer, time_limit_minutes integer, settings_json jsonb)
    on conflict (id) do update set title = excluded.title, description = excluded.description,
      order_index = excluded.order_index, time_limit_minutes = excluded.time_limit_minutes,
      settings_json = (public.test_sections.settings_json - 'contentBlocks') || excluded.settings_json
      where public.test_sections.test_version_id = target_version_id;
  get diagnostics affected_rows = row_count;
  if affected_rows <> jsonb_array_length(delta -> 'sections') then
    raise exception 'Builder section ID conflict' using errcode = '40001';
  end if;

  if exists (select 1 from jsonb_array_elements(delta -> 'questions') x
    left join public.test_sections s on s.id = (x ->> 'section_id')::uuid
    where s.test_version_id is distinct from target_version_id
      or s.id in (select v::uuid from jsonb_array_elements_text(delta -> 'deletedSections') v)) then
    raise exception 'Builder question parent unavailable' using errcode = '42501';
  end if;
  insert into public.questions(id, section_id, question_type, text, description, order_index, points, competency_key, difficulty, settings_json)
    select x.id, x.section_id, x.question_type, x.text, x.description, x.order_index, x.points, x.competency_key, x.difficulty, x.settings_json
    from jsonb_to_recordset(delta -> 'questions') x(id uuid, section_id uuid, question_type text, text text,
      description text, order_index integer, points numeric, competency_key text, difficulty text, settings_json jsonb)
    on conflict (id) do update set section_id = excluded.section_id, question_type = excluded.question_type,
      text = excluded.text, description = excluded.description, order_index = excluded.order_index,
      points = excluded.points, competency_key = excluded.competency_key, difficulty = excluded.difficulty,
      settings_json = (public.questions.settings_json - array['incorrectFeedback','matchingScoringMode','max','min',
        'mode','orderingScoringMode','remediationQuestionId','required','shuffleOptions','structuredResponseVersion']) || excluded.settings_json;

  if exists (select 1 from jsonb_array_elements(delta -> 'options') x
    left join public.questions q on q.id = (x ->> 'question_id')::uuid
    left join public.test_sections s on s.id = q.section_id
    where s.test_version_id is distinct from target_version_id
      or s.id in (select v::uuid from jsonb_array_elements_text(delta -> 'deletedSections') v)
      or q.id in (select v::uuid from jsonb_array_elements_text(delta -> 'deletedQuestions') v)) then
    raise exception 'Builder option parent unavailable' using errcode = '42501';
  end if;
  insert into public.answer_options(id, question_id, text, order_index, is_correct, points, competency_effect_json, explanation, match_text)
    select x.id, x.question_id, x.text, x.order_index, x.is_correct, x.points, x.competency_effect_json, x.explanation, x.match_text
    from jsonb_to_recordset(delta -> 'options') x(id uuid, question_id uuid, text text, order_index integer,
      is_correct boolean, points numeric, competency_effect_json jsonb, explanation text, match_text text)
    on conflict (id) do update set question_id = excluded.question_id, text = excluded.text,
      order_index = excluded.order_index, is_correct = excluded.is_correct, points = excluded.points,
      competency_effect_json = excluded.competency_effect_json, explanation = excluded.explanation, match_text = excluded.match_text;
  -- Move surviving children BEFORE deleting parents (otherwise ON DELETE CASCADE loses them).
  delete from public.answer_options o using public.questions q, public.test_sections s
    where o.question_id = q.id and q.section_id = s.id and s.test_version_id = target_version_id
    and o.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedOptions') x);
  delete from public.questions q using public.test_sections s
    where q.section_id = s.id and s.test_version_id = target_version_id
    and q.id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedQuestions') x);
  delete from public.test_sections where test_version_id = target_version_id
    and id in (select x::uuid from jsonb_array_elements_text(delta -> 'deletedSections') x);

  update public.test_versions v set
    title = case when delta -> 'version' = 'null'::jsonb then v.title else delta #>> '{version,title}' end,
    description = case when delta -> 'version' = 'null'::jsonb then v.description else delta #>> '{version,description}' end,
    instructions = case when delta -> 'version' = 'null'::jsonb then v.instructions else delta #>> '{version,instructions}' end,
    duration_minutes = case when delta -> 'version' = 'null'::jsonb then v.duration_minutes else (delta #>> '{version,duration_minutes}')::integer end,
    result_shape = case when delta -> 'version' = 'null'::jsonb then v.result_shape else delta #>> '{version,result_shape}' end,
    settings_json = case when delta -> 'version' = 'null'::jsonb then v.settings_json else
      (v.settings_json - array['allowBack','captureQuestionTime','presentationMode']) || (delta #> '{version,settings_json}') end,
    builder_revision = v.builder_revision + 1
    where v.id = target_version_id returning builder_revision into result_revision;
  acknowledged_at := clock_timestamp();
  update public.builder_save_state set write_transaction = null, last_request_id = request_id,
    last_actor_id = acting_user_id, last_expected_revision = expected_revision,
    last_payload_hash = payload_hash, last_revision = result_revision, saved_at = acknowledged_at
    where version_id = target_version_id;
  return jsonb_build_object('revision', result_revision::text, 'savedAt', acknowledged_at, 'replayed', false);
end;
$$;

create or replace function public.clone_published_test_version(
  target_template_id uuid, source_version_id uuid, acting_user_id uuid, target_company_id uuid
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  template public.test_templates%rowtype;
  source public.test_versions%rowtype;
  draft_id uuid;
  next_number integer;
  platform_role text;
  version_scoring jsonb;
begin
  if target_template_id is null or source_version_id is null or acting_user_id is null then
    raise exception 'TEST_CLONE_INVALID_IDENTITY' using errcode = '22023';
  end if;
  -- Serialize clones/number allocation and block template archival during the copy.
  select * into template from public.test_templates where id = target_template_id for update;
  if not found or template.status <> 'active' then
    raise exception 'TEST_CLONE_UNAVAILABLE' using errcode = '42501';
  end if;
  if target_company_id is null then
    if not template.is_system or template.company_id is not null then
      raise exception 'TEST_CLONE_FORBIDDEN' using errcode = '42501';
    end if;
    select role into platform_role from public.platform_users
      where user_id = acting_user_id and status = 'active'
      and role in ('platform_owner', 'platform_admin') for share;
    if not found then raise exception 'TEST_CLONE_FORBIDDEN' using errcode = '42501'; end if;
  else
    if template.is_system or template.company_id is distinct from target_company_id then
      raise exception 'TEST_CLONE_FORBIDDEN' using errcode = '42501';
    end if;
    perform 1 from public.companies where id = target_company_id and status = 'active' for share;
    if not found then raise exception 'TEST_CLONE_FORBIDDEN' using errcode = '42501'; end if;
    perform 1 from public.company_users where company_id = target_company_id
      and user_id = acting_user_id and status = 'active'
      and role in ('owner', 'admin', 'recruiter', 'super_admin') for share;
    if not found then raise exception 'TEST_CLONE_FORBIDDEN' using errcode = '42501'; end if;
  end if;
  -- Publication/revert/archive and all content writers lock this row as well.
  select * into source from public.test_versions where id = source_version_id
    and test_template_id = target_template_id for update;
  if not found or source.status <> 'published' then
    raise exception 'TEST_CLONE_SOURCE_NOT_PUBLISHED' using errcode = '55000';
  end if;
  select id into draft_id from public.test_versions
    where test_template_id = target_template_id and status = 'draft'
    order by version_number desc limit 1 for update;
  if found then return jsonb_build_object('versionId', draft_id, 'created', false); end if;

  -- Private transaction-local mapping relation. Never reuse a caller-created table.
  create temporary table builder_clone_ids (
    kind text not null, old_id uuid not null, new_id uuid not null,
    parent_id uuid, new_target_id uuid, primary key(kind, old_id)
  ) on commit drop;
  insert into pg_temp.builder_clone_ids(kind, old_id, new_id, parent_id, new_target_id)
    select 'section', s.id, gen_random_uuid(), s.test_version_id, null::uuid
      from public.test_sections s where s.test_version_id = source.id
    union all
    select 'question', q.id, gen_random_uuid(), q.section_id, null::uuid
      from public.questions q join public.test_sections s on s.id = q.section_id
      where s.test_version_id = source.id
    union all
    select 'option', o.id, gen_random_uuid(), o.question_id, gen_random_uuid()
      from public.answer_options o join public.questions q on q.id = o.question_id
      join public.test_sections s on s.id = q.section_id where s.test_version_id = source.id;

  -- Broken/external references must fail, never retain a link to another version.
  if exists (
    select 1 from public.questions q join pg_temp.builder_clone_ids m
      on m.kind = 'question' and m.old_id = q.id
    left join pg_temp.builder_clone_ids target on target.kind = 'question'
      and target.old_id::text = q.settings_json ->> 'remediationQuestionId'
      and target.parent_id = q.section_id
    where q.settings_json ->> 'remediationQuestionId' is not null and target.old_id is null
  ) then raise exception 'TEST_CLONE_INVALID_REFERENCE' using errcode = '22023'; end if;
  if exists (
    select 1 from public.questions q join pg_temp.builder_clone_ids m
      on m.kind = 'question' and m.old_id = q.id
    cross join lateral jsonb_array_elements(case q.scoring_model
      when 'sjt' then q.scoring_config_json -> 'options'
      when 'forced_choice' then q.scoring_config_json -> 'statements'
      else '[]'::jsonb end) entry
    left join pg_temp.builder_clone_ids target on target.kind = 'option' and target.parent_id = q.id
      and target.old_id::text = entry ->> case q.scoring_model when 'sjt' then 'optionId' else 'statementId' end
    where target.old_id is null
  ) then raise exception 'TEST_CLONE_INVALID_REFERENCE' using errcode = '22023'; end if;

  -- Item criterion IDs may appear in composite/overall mappings. Stable scale,
  -- composite, derived criterion and external norm-set identifiers remain unchanged.
  version_scoring := source.scoring_config_json;
  if jsonb_typeof(version_scoring -> 'composites') = 'array' then
    version_scoring := jsonb_set(version_scoring, '{composites}', (
      select coalesce(jsonb_agg(jsonb_set(c.value, '{inputs}', (
        select coalesce(jsonb_agg(case when m.new_id is not null
          then jsonb_set(i.value, '{scoreId}', to_jsonb(m.new_id)) else i.value end order by i.ordinality), '[]'::jsonb)
        from jsonb_array_elements(c.value -> 'inputs') with ordinality i(value, ordinality)
        left join pg_temp.builder_clone_ids m on m.kind = 'question'
          and m.old_id::text = i.value ->> 'scoreId' and i.value ->> 'source' = 'criterion'
      )) order by c.ordinality), '[]'::jsonb)
      from jsonb_array_elements(version_scoring -> 'composites') with ordinality c(value, ordinality)
    ));
  end if;
  select coalesce((select jsonb_set(version_scoring, '{overallScore,sourceId}', to_jsonb(m.new_id))
    from pg_temp.builder_clone_ids m where m.kind = 'question'
      and m.old_id::text = version_scoring #>> '{overallScore,sourceId}'
      and version_scoring #>> '{overallScore,sourceType}' = 'criterion'), version_scoring) into version_scoring;

  select coalesce(max(version_number), 0) + 1 into next_number
    from public.test_versions where test_template_id = target_template_id;
  insert into public.test_versions(test_template_id, version_number, title, description, instructions,
    duration_minutes, settings_json, scoring_schema_version, assessment_domain,
    result_shape, scoring_config_json, status)
    select target_template_id, next_number, 'v.' || next_number || ' от ' || to_char(current_date, 'DD-MM-YYYY'),
      source.description, source.instructions, source.duration_minutes, source.settings_json,
      source.scoring_schema_version, source.assessment_domain, source.result_shape, version_scoring, 'draft'
    returning id into draft_id;
  insert into public.test_sections(id, test_version_id, title, description, order_index, time_limit_minutes, settings_json)
    select m.new_id, draft_id, s.title, s.description, s.order_index, s.time_limit_minutes, s.settings_json
    from public.test_sections s join pg_temp.builder_clone_ids m on m.kind = 'section' and m.old_id = s.id;
  insert into public.questions(id, section_id, question_type, text, description, media_url, order_index,
    points, competency_key, difficulty, settings_json, scoring_model, scoring_config_json)
    select m.new_id, parent.new_id, q.question_type, q.text, q.description, q.media_url, q.order_index,
      q.points, q.competency_key, q.difficulty,
      case when target.new_id is null then q.settings_json
        else jsonb_set(q.settings_json, '{remediationQuestionId}', to_jsonb(target.new_id)) end,
      q.scoring_model,
      case when q.scoring_model in ('sjt', 'forced_choice') then jsonb_set(q.scoring_config_json,
        array[case q.scoring_model when 'sjt' then 'options' else 'statements' end], (
          select coalesce(jsonb_agg(jsonb_set(entry.value,
            array[case q.scoring_model when 'sjt' then 'optionId' else 'statementId' end],
            to_jsonb(o.new_id)) order by entry.ordinality), '[]'::jsonb)
          from jsonb_array_elements(q.scoring_config_json -> case q.scoring_model when 'sjt' then 'options' else 'statements' end)
            with ordinality entry(value, ordinality)
          join pg_temp.builder_clone_ids o on o.kind = 'option' and o.parent_id = q.id
            and o.old_id::text = entry.value ->> case q.scoring_model when 'sjt' then 'optionId' else 'statementId' end
        )) else q.scoring_config_json end
    from public.questions q join pg_temp.builder_clone_ids m on m.kind = 'question' and m.old_id = q.id
    join pg_temp.builder_clone_ids parent on parent.kind = 'section' and parent.old_id = q.section_id
    left join pg_temp.builder_clone_ids target on target.kind = 'question'
      and target.old_id::text = q.settings_json ->> 'remediationQuestionId';
  insert into public.answer_options(id, question_id, text, order_index, is_correct, points,
    competency_effect_json, explanation, match_text, match_target_id)
    select m.new_id, parent.new_id, o.text, o.order_index, o.is_correct, o.points,
      o.competency_effect_json, o.explanation, o.match_text, m.new_target_id
    from public.answer_options o join pg_temp.builder_clone_ids m on m.kind = 'option' and m.old_id = o.id
    join pg_temp.builder_clone_ids parent on parent.kind = 'question' and parent.old_id = o.question_id;

  if target_company_id is null then
    insert into public.platform_audit_logs(actor_user_id, actor_role, action, target_type, target_id, metadata_json)
      values (acting_user_id, platform_role, 'create_system_test_draft_from_published', 'test_version', draft_id,
        jsonb_build_object('testTemplateId', target_template_id, 'sourceVersionId', source.id));
  end if;
  drop table pg_temp.builder_clone_ids;
  return jsonb_build_object('versionId', draft_id, 'created', true);
end;
$$;

alter table public.test_versions drop column scoring_type;
