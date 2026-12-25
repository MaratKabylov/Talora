-- Scoring rebuild, stage A (docs/40_SCORING_REBUILD_PLAN.md): a package is a list
-- of tests. Test weights, the package overall score, Fit, Composite, automatic
-- recommendations, risk levels and their policies are removed together with every
-- table that stored them. Per-test results and optional per-test minimums stay.
--
-- Destructive by design: the 2026-12-25 inventory found no packages, sessions or
-- results. The guard below stops the migration if that is no longer true.
-- Deploy together with the application version that stops reading these columns.

begin;

do $$
begin
  if exists (select 1 from public.test_results)
     or exists (select 1 from public.employee_assessment_test_results)
  then
    raise exception 'Stage A expects a database without scored results; review the data first';
  end if;
end;
$$;

-- 1. Read models that expose the removed scores.
drop view public.job_comparison_summary;
drop view public.employee_assessment_list;

-- 2. Session snapshot trigger: its column list names the removed columns.
drop trigger prevent_test_session_package_snapshot_update on public.test_sessions;

-- 3. Tables that only stored package-level scores, competency summaries and
-- generated conclusions. Their policies, triggers and indexes go with them.
drop table public.application_comparison_scores;
drop table public.candidate_reports;
drop table public.employee_assessment_reports;
drop table public.candidate_risk_flags;
drop table public.employee_assessment_risk_flags;
drop table public.job_competency_weights;
drop table public.employee_assessment_competency_weights;
drop table public.application_competency_summary;
drop table public.employee_assessment_competency_summary;
drop table public.competency_scores;
drop table public.employee_assessment_competency_scores;

-- Trigger functions that only served those tables.
-- The three from 20260525100000 are optional: production never received that file.
drop function public.validate_job_competency_weight_tenant();
drop function public.validate_employee_assessment_weight_tenant();
drop function if exists public.validate_comparison_score_scope();
drop function if exists public.validate_competency_score_scope();
drop function public.validate_employee_assessment_competency_score_scope();
drop function if exists public.validate_candidate_report_scope();
drop function public.validate_employee_assessment_report_scope();

-- 4. Columns. Single-column checks and indexes are dropped with the column.
alter table public.assessment_package_tests
  drop column weight,
  drop column contributes_to_overall;

alter table public.test_sessions
  drop column package_weight,
  drop column package_contributes_to_overall;

alter table public.employee_assessment_sessions
  drop column package_weight,
  drop column package_contributes_to_overall;

alter table public.candidate_applications
  drop column overall_score,
  drop column fit_score,
  drop column motivation_fit,
  drop column behavior_fit,
  drop column composite_score,
  drop column composite_result_json,
  drop column recommendation,
  drop column risk_level;

alter table public.employee_assessment_participants
  drop column overall_score,
  drop column fit_score,
  drop column recommendation,
  drop column risk_level;

alter table public.jobs
  drop column passing_score,
  drop column motivation_target_profile_json,
  drop column behavior_target_profile_json,
  drop column composite_scoring_config_json,
  drop column recommendation_policy_json,
  drop column interpretation_policy_json;

alter table public.employee_assessments
  drop column passing_score,
  drop column recommendation_policy_json,
  drop column interpretation_policy_json;

-- 5. Package editing without weights.
create or replace function public.replace_assessment_package_tests(
  target_package_id uuid,
  package_tests jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_company_id uuid;
  test_count integer;
  distinct_test_count integer;
begin
  select package.company_id
  into target_company_id
  from public.assessment_packages package
  where package.id = target_package_id
    and package.is_system = false
    and package.company_id is not null
    and public.can_manage_company_resources(package.company_id)
  for update;

  if target_company_id is null then
    raise exception 'User cannot manage this assessment package';
  end if;

  if jsonb_typeof(package_tests) is distinct from 'array' then
    raise exception 'Package tests must be an array';
  end if;

  select count(*), count(distinct entry.test_version_id)
  into test_count, distinct_test_count
  from jsonb_to_recordset(package_tests) as entry(test_version_id uuid);

  if test_count = 0 then
    raise exception 'Assessment package must include at least one test';
  end if;

  if distinct_test_count <> test_count then
    raise exception 'Assessment package cannot include the same test version twice';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(package_tests) as entry(
      test_version_id uuid,
      order_index integer,
      passing_score numeric
    )
    where entry.test_version_id is null
      or entry.order_index is null
      or entry.order_index < 0
      or (entry.passing_score is not null and (entry.passing_score < 0 or entry.passing_score > 100))
      or not public.package_can_use_test_version(target_package_id, entry.test_version_id)
  ) then
    raise exception 'Assessment package contains unavailable or invalid test settings';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(package_tests) as entry(
      test_version_id uuid,
      passing_score numeric
    )
    join public.test_versions version on version.id = entry.test_version_id
    where entry.passing_score is not null
      and version.result_shape = 'profile'
  ) then
    raise exception 'Profile tests cannot have a minimum score';
  end if;

  delete from public.assessment_package_tests
  where package_id = target_package_id;

  insert into public.assessment_package_tests (
    package_id,
    test_version_id,
    order_index,
    is_required,
    passing_score
  )
  select
    target_package_id,
    entry.test_version_id,
    entry.order_index,
    coalesce(entry.is_required, true),
    entry.passing_score
  from jsonb_to_recordset(package_tests) as entry(
    test_version_id uuid,
    order_index integer,
    is_required boolean,
    passing_score numeric
  );
end;
$$;

create or replace function public.replace_system_assessment_package_tests(
  target_package_id uuid,
  package_tests jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  selected_package_id uuid;
  test_count integer;
  distinct_test_count integer;
begin
  select package.id
  into selected_package_id
  from public.assessment_packages package
  where package.id = target_package_id
    and package.is_system = true
    and package.company_id is null
  for update;

  if selected_package_id is null then
    raise exception 'System assessment package was not found';
  end if;

  if jsonb_typeof(package_tests) is distinct from 'array' then
    raise exception 'Package tests must be an array';
  end if;

  select count(*), count(distinct entry.test_version_id)
  into test_count, distinct_test_count
  from jsonb_to_recordset(package_tests) as entry(test_version_id uuid);

  if test_count = 0 then
    raise exception 'Assessment package must include at least one test';
  end if;

  if distinct_test_count <> test_count then
    raise exception 'Assessment package cannot include the same test version twice';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(package_tests) as entry(
      test_version_id uuid,
      order_index integer,
      passing_score numeric
    )
    where entry.test_version_id is null
      or entry.order_index is null
      or entry.order_index < 0
      or (entry.passing_score is not null and (entry.passing_score < 0 or entry.passing_score > 100))
      or not public.package_can_use_test_version(target_package_id, entry.test_version_id)
  ) then
    raise exception 'Assessment package contains unavailable or invalid system test settings';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(package_tests) as entry(
      test_version_id uuid,
      passing_score numeric
    )
    join public.test_versions version on version.id = entry.test_version_id
    where entry.passing_score is not null
      and version.result_shape = 'profile'
  ) then
    raise exception 'Profile tests cannot have a minimum score';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(package_tests) as entry(test_version_id uuid)
    join public.test_versions version on version.id = entry.test_version_id
    group by version.test_template_id
    having count(*) > 1
  ) then
    raise exception 'Assessment package cannot include multiple versions of the same test';
  end if;

  delete from public.assessment_package_tests
  where package_id = target_package_id;

  insert into public.assessment_package_tests (
    package_id,
    test_version_id,
    order_index,
    is_required,
    passing_score
  )
  select
    target_package_id,
    entry.test_version_id,
    entry.order_index,
    coalesce(entry.is_required, true),
    entry.passing_score
  from jsonb_to_recordset(package_tests) as entry(
    test_version_id uuid,
    order_index integer,
    is_required boolean,
    passing_score numeric
  );

  update public.assessment_packages
  set updated_at = now()
  where id = target_package_id;
end;
$$;

-- 6. Frozen package settings of a session: order, obligation and minimum.
create or replace function public.prepare_employee_assessment_sessions(
  target_participant_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_employee_id uuid;
  selected_package_id uuid;
begin
  select
    participant.employee_id,
    assessment.assessment_package_id
  into
    selected_employee_id,
    selected_package_id
  from public.employee_assessment_participants participant
  join public.employee_assessments assessment
    on assessment.id = participant.employee_assessment_id
  where participant.id = target_participant_id
    and participant.status in ('invited', 'in_progress')
  for update of participant;

  if selected_employee_id is null or selected_package_id is null then
    raise exception 'Employee assessment participant is unavailable for session preparation';
  end if;

  perform 1
  from public.assessment_packages package
  where package.id = selected_package_id
  for key share;

  if exists (
    select 1
    from public.employee_assessment_sessions session
    where session.participant_id = target_participant_id
  ) then
    return;
  end if;

  insert into public.employee_assessment_sessions (
    participant_id,
    employee_id,
    test_version_id,
    status,
    package_id,
    package_order_index,
    package_is_required,
    package_passing_score
  )
  select
    target_participant_id,
    selected_employee_id,
    package_test.test_version_id,
    'not_started',
    selected_package_id,
    package_test.order_index,
    package_test.is_required,
    package_test.passing_score
  from public.assessment_package_tests package_test
  join public.test_versions version
    on version.id = package_test.test_version_id
  where package_test.package_id = selected_package_id
    and version.status = 'published'
  order by package_test.order_index, package_test.test_version_id;

  if not found then
    raise exception 'Employee assessment package has no published tests';
  end if;
end;
$$;

create or replace function public.freeze_test_session_package_configuration()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select
    package_test.package_id,
    package_test.order_index,
    package_test.is_required,
    package_test.passing_score
  into
    new.package_id,
    new.package_order_index,
    new.package_is_required,
    new.package_passing_score
  from public.candidate_applications application
  join public.jobs job on job.id = application.job_id
  join public.assessment_packages package on package.id = job.assessment_package_id
  join public.assessment_package_tests package_test
    on package_test.package_id = job.assessment_package_id
   and package_test.test_version_id = new.test_version_id
  where application.id = new.application_id
    and application.candidate_id = new.candidate_id
  for key share of package;

  if new.package_id is null then
    raise exception 'Test session has no package configuration to freeze';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_test_session_package_snapshot_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.package_id is not null and (
    new.package_id is distinct from old.package_id or
    new.package_order_index is distinct from old.package_order_index or
    new.package_is_required is distinct from old.package_is_required or
    new.package_passing_score is distinct from old.package_passing_score
  ) then
    raise exception 'Candidate package session snapshot is immutable';
  end if;
  return new;
end;
$$;

create trigger prevent_test_session_package_snapshot_update
before update of package_id, package_order_index, package_is_required, package_passing_score
on public.test_sessions
for each row execute function public.prevent_test_session_package_snapshot_update();

-- 7. Snapshot persistence: answers, sessions, per-test results, the review flag,
-- the revision and the audit row, still in one transaction. The caller-facing
-- wrappers (try_persist_*) keep their signatures and grants.
create or replace function public.persist_scoring_snapshot(
  p_scope text,
  p_parent_id uuid,
  p_expected_revision integer,
  p_snapshot jsonb,
  p_audit jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry jsonb;
  target_result jsonb;
  affected integer;
  current_revision integer;
  next_revision integer;
  parent_company_id uuid;
  parent_candidate_id uuid;
  parent_employee_id uuid;
  audit_id uuid;
begin
  if p_scope not in ('candidate', 'employee') then
    raise exception 'Invalid scoring persistence scope';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid expected scoring revision';
  end if;
  if jsonb_typeof(p_snapshot) is distinct from 'object' then
    raise exception 'Scoring snapshot must be an object';
  end if;
  if jsonb_typeof(p_snapshot -> 'aggregate') is distinct from 'object' then
    raise exception 'Scoring snapshot aggregate must be an object';
  end if;
  if exists (
    select 1
    from unnest(array['answers', 'sessions', 'results']) field_name
    where jsonb_typeof(p_snapshot -> field_name) is distinct from 'array'
  ) then
    raise exception 'Scoring snapshot collections must be arrays';
  end if;
  if jsonb_array_length(p_snapshot -> 'sessions') = 0
     or jsonb_array_length(p_snapshot -> 'sessions')
        <> jsonb_array_length(p_snapshot -> 'results')
     or (
       select count(distinct session_item.value ->> 'id')
       from jsonb_array_elements(p_snapshot -> 'sessions') session_item(value)
     ) <> jsonb_array_length(p_snapshot -> 'sessions')
     or (
       select count(distinct result_item.value ->> 'session_id')
       from jsonb_array_elements(p_snapshot -> 'results') result_item(value)
     ) <> jsonb_array_length(p_snapshot -> 'results')
     or exists (
       select 1
       from jsonb_array_elements(p_snapshot -> 'sessions') session_item(value)
       where not exists (
         select 1
         from jsonb_array_elements(p_snapshot -> 'results') result_item(value)
         where result_item.value ->> 'session_id' = session_item.value ->> 'id'
       )
     )
     or exists (
       select 1
       from jsonb_array_elements(p_snapshot -> 'results') result_item(value)
       where not exists (
         select 1
         from jsonb_array_elements(p_snapshot -> 'sessions') session_item(value)
         where session_item.value ->> 'id' = result_item.value ->> 'session_id'
       )
     )
  then
    raise exception 'Scoring snapshot sessions and results must form the same non-empty set';
  end if;
  if p_audit is not null and jsonb_typeof(p_audit) is distinct from 'object' then
    raise exception 'Scoring audit must be an object';
  end if;
  if p_audit is not null
     and (p_audit ->> 'previous_revision')::integer is distinct from p_expected_revision
  then
    raise exception 'Scoring audit revision does not match expected revision';
  end if;

  if p_scope = 'candidate' then
    select application.company_id, application.candidate_id,
           application.scoring_revision
    into parent_company_id, parent_candidate_id, current_revision
    from public.candidate_applications application
    where application.id = p_parent_id
    for update;

    if not found then
      raise exception 'Candidate application was not found';
    end if;
    if current_revision <> p_expected_revision then
      raise exception 'Scoring revision conflict: expected %, found %',
        p_expected_revision, current_revision using errcode = '40001';
    end if;
    next_revision := current_revision + 1;

    for entry in
      select item.value
      from jsonb_array_elements(coalesce(p_snapshot -> 'answers', '[]'::jsonb)) item(value)
    loop
      update public.candidate_answers answer
      set is_correct = (entry ->> 'is_correct')::boolean,
          points_awarded = (entry ->> 'points_awarded')::numeric,
          raw_score = (entry ->> 'raw_score')::numeric
      where answer.id = (entry ->> 'id')::uuid
        and exists (
          select 1 from public.test_sessions session
          where session.id = answer.session_id
            and session.application_id = p_parent_id
        );
      get diagnostics affected = row_count;
      if affected <> 1 then
        raise exception 'Candidate answer does not belong to scoring parent';
      end if;
    end loop;

    for entry in
      select item.value
      from jsonb_array_elements(coalesce(p_snapshot -> 'sessions', '[]'::jsonb)) item(value)
    loop
      update public.test_sessions session
      set score = (entry ->> 'score')::numeric,
          max_score = (entry ->> 'max_score')::numeric,
          percentage = (entry ->> 'percentage')::numeric
      where session.id = (entry ->> 'id')::uuid
        and session.application_id = p_parent_id;
      get diagnostics affected = row_count;
      if affected <> 1 then
        raise exception 'Candidate session does not belong to scoring parent';
      end if;
    end loop;

    for entry in
      select item.value
      from jsonb_array_elements(coalesce(p_snapshot -> 'results', '[]'::jsonb)) item(value)
    loop
      insert into public.test_results (
        session_id, candidate_id, application_id, test_version_id,
        raw_score, max_score, percentage, level, summary, requires_review,
        scoring_result_json, scoring_engine_version, scoring_schema_version,
        scored_at, recalculated_at, scoring_revision
      )
      select session.id, parent_candidate_id, p_parent_id,
             (entry ->> 'test_version_id')::uuid,
             (entry ->> 'raw_score')::numeric,
             (entry ->> 'max_score')::numeric,
             (entry ->> 'percentage')::numeric,
             entry ->> 'level', entry ->> 'summary',
             coalesce((entry ->> 'requires_review')::boolean, false),
             nullif(entry -> 'scoring_result_json', 'null'::jsonb),
             entry ->> 'scoring_engine_version',
             entry ->> 'scoring_schema_version',
             (entry ->> 'scored_at')::timestamptz,
             case when p_audit is null then null else now() end,
             next_revision
      from public.test_sessions session
      where session.id = (entry ->> 'session_id')::uuid
        and session.application_id = p_parent_id
      on conflict (session_id) do update
      set raw_score = excluded.raw_score,
          max_score = excluded.max_score,
          percentage = excluded.percentage,
          level = excluded.level,
          summary = excluded.summary,
          requires_review = excluded.requires_review,
          scoring_result_json = excluded.scoring_result_json,
          scoring_engine_version = excluded.scoring_engine_version,
          scoring_schema_version = excluded.scoring_schema_version,
          scored_at = coalesce(public.test_results.scored_at, excluded.scored_at),
          recalculated_at = case
            when p_audit is null then public.test_results.recalculated_at
            else now()
          end,
          scoring_revision = next_revision;
      get diagnostics affected = row_count;
      if affected <> 1 then
        raise exception 'Candidate result session does not belong to scoring parent';
      end if;
    end loop;

    update public.candidate_applications application
    set requires_review = coalesce(
          (p_snapshot -> 'aggregate' ->> 'requires_review')::boolean, false
        ),
        scoring_revision = next_revision
    where application.id = p_parent_id;
  else
    select participant.company_id, participant.employee_id,
           participant.scoring_revision
    into parent_company_id, parent_employee_id, current_revision
    from public.employee_assessment_participants participant
    where participant.id = p_parent_id
    for update;

    if not found then
      raise exception 'Employee assessment participant was not found';
    end if;
    if current_revision <> p_expected_revision then
      raise exception 'Scoring revision conflict: expected %, found %',
        p_expected_revision, current_revision using errcode = '40001';
    end if;
    next_revision := current_revision + 1;

    for entry in
      select item.value
      from jsonb_array_elements(coalesce(p_snapshot -> 'answers', '[]'::jsonb)) item(value)
    loop
      update public.employee_assessment_answers answer
      set is_correct = (entry ->> 'is_correct')::boolean,
          points_awarded = (entry ->> 'points_awarded')::numeric,
          raw_score = (entry ->> 'raw_score')::numeric
      where answer.id = (entry ->> 'id')::uuid
        and exists (
          select 1 from public.employee_assessment_sessions session
          where session.id = answer.session_id
            and session.participant_id = p_parent_id
        );
      get diagnostics affected = row_count;
      if affected <> 1 then
        raise exception 'Employee answer does not belong to scoring parent';
      end if;
    end loop;

    for entry in
      select item.value
      from jsonb_array_elements(coalesce(p_snapshot -> 'sessions', '[]'::jsonb)) item(value)
    loop
      update public.employee_assessment_sessions session
      set score = (entry ->> 'score')::numeric,
          max_score = (entry ->> 'max_score')::numeric,
          percentage = (entry ->> 'percentage')::numeric
      where session.id = (entry ->> 'id')::uuid
        and session.participant_id = p_parent_id;
      get diagnostics affected = row_count;
      if affected <> 1 then
        raise exception 'Employee session does not belong to scoring parent';
      end if;
    end loop;

    for entry in
      select item.value
      from jsonb_array_elements(coalesce(p_snapshot -> 'results', '[]'::jsonb)) item(value)
    loop
      insert into public.employee_assessment_test_results (
        session_id, participant_id, employee_id, test_version_id,
        raw_score, max_score, percentage, level, summary, requires_review,
        scoring_result_json, scoring_engine_version, scoring_schema_version,
        scored_at, recalculated_at, scoring_revision
      )
      select session.id, p_parent_id, parent_employee_id,
             (entry ->> 'test_version_id')::uuid,
             (entry ->> 'raw_score')::numeric,
             (entry ->> 'max_score')::numeric,
             (entry ->> 'percentage')::numeric,
             entry ->> 'level', entry ->> 'summary',
             coalesce((entry ->> 'requires_review')::boolean, false),
             nullif(entry -> 'scoring_result_json', 'null'::jsonb),
             entry ->> 'scoring_engine_version',
             entry ->> 'scoring_schema_version',
             (entry ->> 'scored_at')::timestamptz,
             case when p_audit is null then null else now() end,
             next_revision
      from public.employee_assessment_sessions session
      where session.id = (entry ->> 'session_id')::uuid
        and session.participant_id = p_parent_id
      on conflict (session_id) do update
      set raw_score = excluded.raw_score,
          max_score = excluded.max_score,
          percentage = excluded.percentage,
          level = excluded.level,
          summary = excluded.summary,
          requires_review = excluded.requires_review,
          scoring_result_json = excluded.scoring_result_json,
          scoring_engine_version = excluded.scoring_engine_version,
          scoring_schema_version = excluded.scoring_schema_version,
          scored_at = coalesce(
            public.employee_assessment_test_results.scored_at, excluded.scored_at
          ),
          recalculated_at = case
            when p_audit is null
              then public.employee_assessment_test_results.recalculated_at
            else now()
          end,
          scoring_revision = next_revision;
      get diagnostics affected = row_count;
      if affected <> 1 then
        raise exception 'Employee result session does not belong to scoring parent';
      end if;
    end loop;

    update public.employee_assessment_participants participant
    set requires_review = coalesce(
          (p_snapshot -> 'aggregate' ->> 'requires_review')::boolean, false
        ),
        scoring_revision = next_revision
    where participant.id = p_parent_id;
  end if;

  if p_audit is not null then
    select item.value into target_result
    from jsonb_array_elements(coalesce(p_snapshot -> 'results', '[]'::jsonb)) item(value)
    where item.value ->> 'session_id' = p_audit ->> 'session_id';
    if target_result is null then
      raise exception 'Recalculation audit session is absent from scoring snapshot';
    end if;

    insert into public.scoring_recalculation_history (
      company_id, session_id, scope, reason, actor_id, status,
      previous_engine_version, new_engine_version,
      previous_schema_version, new_schema_version,
      previous_result_json, new_result_json,
      previous_aggregate_json, new_aggregate_json,
      previous_revision, new_revision, recalculated_at, completed_at
    ) values (
      parent_company_id, (p_audit ->> 'session_id')::uuid, p_scope,
      p_audit ->> 'reason', (p_audit ->> 'actor_id')::uuid, 'completed',
      p_audit ->> 'previous_engine_version',
      target_result ->> 'scoring_engine_version',
      p_audit ->> 'previous_schema_version',
      target_result ->> 'scoring_schema_version',
      nullif(p_audit -> 'previous_result_json', 'null'::jsonb),
      nullif(target_result -> 'scoring_result_json', 'null'::jsonb),
      nullif(p_audit -> 'previous_aggregate_json', 'null'::jsonb),
      p_snapshot -> 'aggregate',
      (p_audit ->> 'previous_revision')::integer,
      next_revision, now(), now()
    ) returning id into audit_id;
  end if;

  return jsonb_build_object('revision', next_revision, 'audit_id', audit_id);
end;
$$;

comment on column public.candidate_applications.requires_review is
  'At least one test of the package has answers waiting for a manual review.';
comment on column public.employee_assessment_participants.requires_review is
  'At least one test of the package has answers waiting for a manual review.';

-- 8. Read models without averages of unrelated scores.
create view public.employee_assessment_list with (security_invoker = true) as
select a.id, a.company_id, a.title, a.status, a.updated_at,
  p.title as assessment_package_title, s.participant_count, s.completed_count
from public.employee_assessments a
left join public.assessment_packages p on p.id = a.assessment_package_id
left join lateral (
  select count(*) as participant_count,
    count(*) filter (where status = 'completed') as completed_count
  from public.employee_assessment_participants
  where employee_assessment_id = a.id and company_id = a.company_id
) s on true;

create view public.job_comparison_summary with (security_invoker = true) as
select j.id, j.company_id, s.*
from public.jobs j
left join lateral (
  select count(*) as participant_count,
    count(*) filter (where status in ('completed', 'shortlisted')) as completed_count,
    count(*) filter (where status = 'shortlisted') as shortlisted_count
  from public.candidate_applications
  where job_id = j.id and company_id = j.company_id
) s on true;

-- Tests that were actually assigned within one vacancy or employee assessment.
-- One row per immutable version: results of different versions are not comparable.
create view public.job_comparison_tests with (security_invoker = true) as
select application.company_id, application.job_id, session.test_version_id,
  version.title, version.version_number, version.result_shape,
  min(session.package_order_index) as order_index
from public.candidate_applications application
join public.test_sessions session on session.application_id = application.id
join public.test_versions version on version.id = session.test_version_id
group by application.company_id, application.job_id, session.test_version_id,
  version.title, version.version_number, version.result_shape;

create view public.employee_comparison_tests with (security_invoker = true) as
select participant.company_id, participant.employee_assessment_id,
  session.test_version_id, version.title, version.version_number,
  version.result_shape, min(session.package_order_index) as order_index
from public.employee_assessment_participants participant
join public.employee_assessment_sessions session on session.participant_id = participant.id
join public.test_versions version on version.id = session.test_version_id
group by participant.company_id, participant.employee_assessment_id,
  session.test_version_id, version.title, version.version_number, version.result_shape;

revoke all on public.employee_assessment_list, public.job_comparison_summary,
  public.job_comparison_tests, public.employee_comparison_tests
  from public, anon, authenticated, service_role;
grant select on public.employee_assessment_list, public.job_comparison_summary,
  public.job_comparison_tests, public.employee_comparison_tests
  to authenticated, service_role;

-- 9. Comparison rows. The optional test version supplies the score to sort by, so
-- the page can be ordered in the database. Row level security of the caller applies.
create function public.job_comparison_rows(
  target_job_id uuid,
  target_test_version_id uuid default null
)
returns table (
  id uuid,
  company_id uuid,
  status text,
  requires_review boolean,
  completed_at timestamptz,
  candidate_id uuid,
  full_name text,
  email text,
  percentage numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select application.id, application.company_id, application.status,
    application.requires_review, application.completed_at,
    candidate.id, candidate.full_name, candidate.email,
    -- A test that still waits for a manual review has no final percentage.
    case when result.requires_review then null else result.percentage end
  from public.candidate_applications application
  join public.candidates candidate on candidate.id = application.candidate_id
  left join public.test_results result
    on result.application_id = application.id
   and result.test_version_id = target_test_version_id
  where application.job_id = target_job_id;
$$;

create function public.employee_comparison_rows(
  target_assessment_id uuid,
  target_test_version_id uuid default null
)
returns table (
  id uuid,
  company_id uuid,
  status text,
  requires_review boolean,
  completed_at timestamptz,
  scoring_revision integer,
  employee_id uuid,
  full_name text,
  email text,
  department text,
  role_title text,
  percentage numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  select participant.id, participant.company_id, participant.status,
    participant.requires_review, participant.completed_at, participant.scoring_revision,
    employee.id, employee.full_name, employee.email, employee.department,
    employee.role_title,
    case when result.requires_review then null else result.percentage end
  from public.employee_assessment_participants participant
  join public.employees employee on employee.id = participant.employee_id
  left join public.employee_assessment_test_results result
    on result.participant_id = participant.id
   and result.test_version_id = target_test_version_id
  where participant.employee_assessment_id = target_assessment_id;
$$;

revoke all on function public.job_comparison_rows(uuid, uuid),
  public.employee_comparison_rows(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.job_comparison_rows(uuid, uuid),
  public.employee_comparison_rows(uuid, uuid)
  to authenticated, service_role;

create index candidate_applications_company_job_completed_id
  on public.candidate_applications (company_id, job_id, completed_at desc nulls last, id);
create index employee_participants_company_assessment_completed_id
  on public.employee_assessment_participants
    (company_id, employee_assessment_id, completed_at desc nulls last, id);

notify pgrst, 'reload schema';

commit;
