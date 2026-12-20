-- Rebuild stage 2: retire the «Универсальная карта потенциала» system test.
--
-- The template was a seed placeholder: its only published version has five
-- empty sections and no questions, so it never produced a meaningful score.
-- Published versions stay immutable, so the test is archived instead of deleted.
-- Once no package or session references it, a platform admin can remove it with
-- public.delete_unused_archived_system_test.
--
-- Packages that contained it keep their other tests; the weights of tests that
-- contribute to overall are renormalized proportionally to sum to exactly 1.0000
-- (the first row takes the rounding remainder, as in the overall-contribution
-- migration). Profile tests that do not contribute keep weight 0.

with retired_map_versions as (
  select version.id
  from public.test_versions version
  where version.test_template_id = '00000000-0000-4000-8000-000000000101'
),
contributing as (
  select
    package_test.id,
    package_test.package_id,
    package_test.weight,
    row_number() over (
      partition by package_test.package_id
      order by package_test.order_index, package_test.id
    ) as row_number,
    sum(package_test.weight) over (partition by package_test.package_id) as total_weight
  from public.assessment_package_tests package_test
  where package_test.contributes_to_overall = true
    and package_test.test_version_id not in (select id from retired_map_versions)
    and package_test.package_id in (
      select retired.package_id
      from public.assessment_package_tests retired
      where retired.test_version_id in (select id from retired_map_versions)
    )
),
normalized as (
  select
    contributing.id,
    contributing.package_id,
    contributing.row_number,
    round(contributing.weight / contributing.total_weight, 4) as normalized_weight
  from contributing
  where contributing.total_weight > 0
),
adjusted as (
  select
    normalized.id,
    normalized.normalized_weight,
    normalized.row_number,
    sum(normalized.normalized_weight) over (partition by normalized.package_id) as rounded_total
  from normalized
)
update public.assessment_package_tests package_test
set weight = adjusted.normalized_weight + case
  when adjusted.row_number = 1 then 1 - adjusted.rounded_total
  else 0
end
from adjusted
where adjusted.id = package_test.id;

delete from public.assessment_package_tests package_test
using public.test_versions version
where version.id = package_test.test_version_id
  and version.test_template_id = '00000000-0000-4000-8000-000000000101';

update public.test_templates
set status = 'archived'
where id = '00000000-0000-4000-8000-000000000101'
  and is_system = true
  and company_id is null;
