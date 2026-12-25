import assert from "node:assert/strict";
import test from "node:test";

import { createFullSchema, readMigration } from "./helpers/full-schema.ts";

const MIGRATION = "20261225120000_scoring_rebuild_package_level.sql";
const id = (n: number) => `fa400000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ownerA = id(1), ownerB = id(2), companyA = id(3), companyB = id(4);
const scoreVersion = id(20), profileVersion = id(21), systemVersion = id(22);
const packageA = id(30), systemPackage = id(31), job = id(40), assessment = id(41);

type Db = Awaited<ReturnType<typeof createFullSchema>>;
const rows = async <T>(db: Db, sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

async function as<T>(db: Db, role: string, user: string, task: () => Promise<T>) {
  await db.exec(`set test.uid = '${user}'; set role ${role};`);
  try {
    return await task();
  } finally {
    await db.exec("reset role; set test.uid = '';");
  }
}

const version = (n: string, template: string, title: string, shape: string, question: string, section: string) => `
  insert into test_versions(id, test_template_id, title, duration_minutes, result_shape) values ('${n}', '${template}', '${title}', 5, '${shape}');
  insert into test_sections(id, test_version_id, title) values ('${section}', '${n}', 'Section');
  insert into questions(id, section_id, question_type, text) values ('${question}', '${section}', 'open_text', 'Question');
  update test_versions set status = 'published' where id = '${n}';`;

const seed = `
  insert into auth.users(id, email) values ('${ownerA}', 'a@example.test'), ('${ownerB}', 'b@example.test');
  insert into profiles(id, email) values ('${ownerA}', 'a@example.test'), ('${ownerB}', 'b@example.test') on conflict do nothing;
  insert into companies(id, name) values ('${companyA}', 'A'), ('${companyB}', 'B');
  insert into company_users(company_id, user_id, role, status) values
    ('${companyA}', '${ownerA}', 'owner', 'active'), ('${companyB}', '${ownerB}', 'owner', 'active');
  insert into test_templates(id, company_id, title, is_system) values
    ('${id(10)}', '${companyA}', 'Knowledge', false), ('${id(11)}', '${companyA}', 'Profile', false),
    ('${id(12)}', null, 'System', true);
  ${version(scoreVersion, id(10), "Knowledge", "score", id(60), id(50))}
  ${version(profileVersion, id(11), "Profile", "profile", id(61), id(51))}
  ${version(systemVersion, id(12), "System", "score", id(62), id(52))}
  insert into assessment_packages(id, company_id, title, is_system) values
    ('${packageA}', '${companyA}', 'Package', false), ('${systemPackage}', null, 'System package', true);
  insert into jobs(id, company_id, title, assessment_package_id) values ('${job}', '${companyA}', 'Job', '${packageA}');
  insert into employee_assessments(id, company_id, title, assessment_package_id, status)
    values ('${assessment}', '${companyA}', 'Assessment', '${packageA}', 'active');`;

const packageTests = (minimum: number | null, profileMinimum: number | null = null) => JSON.stringify([
  { is_required: true, order_index: 0, passing_score: minimum, test_version_id: scoreVersion },
  { is_required: false, order_index: 1, passing_score: profileMinimum, test_version_id: profileVersion },
]);

function snapshot(input: { answers?: string[]; percentage: number | null; review?: boolean; sessions: [string, string][] }) {
  return {
    aggregate: { requires_review: input.review ?? false },
    answers: (input.answers ?? []).map((answer) => ({ id: answer, is_correct: null, points_awarded: 1, raw_score: 1 })),
    results: input.sessions.map(([session, testVersion]) => ({
      level: null, max_score: 10, percentage: input.percentage, raw_score: 8,
      requires_review: input.review ?? false, scored_at: null,
      scoring_engine_version: null, scoring_result_json: null, scoring_schema_version: null, session_id: session, summary: null, test_version_id: testVersion,
    })),
    sessions: input.sessions.map(([session]) => ({
      id: session, max_score: 10, percentage: input.percentage, score: 8,
    })),
  };
}

test("stage A migration keeps per-test results and removes package scores", async (t) => {
  const db = await createFullSchema(MIGRATION);
  try {
    await t.test("refuses to run while scored results exist", async () => {
      await db.exec(`set session_replication_role = replica;
        insert into test_results(session_id, candidate_id, application_id, test_version_id)
          values ('${id(900)}', '${id(901)}', '${id(902)}', '${id(903)}');
        set session_replication_role = origin;`);
      await assert.rejects(db.exec(readMigration(MIGRATION)), /without scored results/);
      await db.exec("rollback; delete from test_results;");
      await db.exec(readMigration(MIGRATION));
    });
    await db.exec(seed);

    const persist = async (scope: string, parent: string, revision: number, value: object, audit: object | null = null) =>
      (await rows<{ result: { audit_id: string | null; conflict?: boolean; revision: number } }>(db,
        "select try_persist_scoring_snapshot($1, $2::uuid, $3, $4::jsonb, $5::jsonb) as result",
        [scope, parent, revision, JSON.stringify(value), audit && JSON.stringify(audit)]))[0].result;

    await t.test("removed tables and columns are gone, kept ones stay", async () => {
      const columns = await rows<{ name: string }>(db, `select table_name || '.' || column_name as name
        from information_schema.columns where table_schema = 'public' and column_name in
        ('weight', 'contributes_to_overall', 'package_weight', 'package_contributes_to_overall', 'overall_score',
         'fit_score', 'composite_score', 'recommendation', 'risk_level', 'recommendation_policy_json')`);
      assert.deepEqual(columns, []);
      const tables = await rows<{ table_name: string }>(db, `select table_name from information_schema.tables
        where table_schema = 'public' and table_name ~ '(competency|_reports|_risk_flags|comparison_scores)'`);
      assert.deepEqual(tables, []);
    });

    await t.test("package RPC accepts optional minimums and rejects one for a profile", async () => {
      const save = (user: string, target: string, tests: string) => as(db, "authenticated", user, () =>
        db.query("select replace_assessment_package_tests($1::uuid, $2::jsonb)", [target, tests]));
      await assert.rejects(save(ownerA, packageA, packageTests(60, 50)), /Profile tests cannot have a minimum score/);
      await assert.rejects(save(ownerA, packageA, "[]"), /at least one test/);
      await assert.rejects(save(ownerA, packageA, packageTests(101)), /invalid test settings/);
      await assert.rejects(save(ownerB, packageA, packageTests(60)), /cannot manage/);
      await save(ownerA, packageA, packageTests(60));
      assert.deepEqual(await rows(db, `select test_version_id, order_index, is_required, passing_score::float8 as minimum
        from assessment_package_tests where package_id = $1 order by order_index`, [packageA]), [
        { is_required: true, minimum: 60, order_index: 0, test_version_id: scoreVersion },
        { is_required: false, minimum: null, order_index: 1, test_version_id: profileVersion },
      ]);
      const system = JSON.stringify([{ is_required: true, order_index: 0, passing_score: null, test_version_id: systemVersion }]);
      await assert.rejects(as(db, "authenticated", ownerA, () =>
        db.query("select replace_system_assessment_package_tests($1::uuid, $2::jsonb)", [systemPackage, system])));
      await as(db, "service_role", "", () =>
        db.query("select replace_system_assessment_package_tests($1::uuid, $2::jsonb)", [systemPackage, system]));
    });

    // Candidates 0..2: scored, waiting for review, not started.
    const application = (n: number) => id(200 + n), session = (n: number) => id(300 + n), answer = (n: number) => id(400 + n);
    await t.test("candidate session freezes the package configuration", async () => {
      for (let n = 0; n < 3; n++) {
        await db.exec(`insert into candidates(id, company_id, full_name, email) values ('${id(100 + n)}', '${companyA}', 'Candidate ${n}', 'c${n}@example.test');
          insert into candidate_applications(id, company_id, job_id, candidate_id) values ('${application(n)}', '${companyA}', '${job}', '${id(100 + n)}');`);
      }
      for (let n = 0; n < 2; n++) {
        await db.exec(`insert into test_sessions(id, application_id, candidate_id, test_version_id, status)
            values ('${session(n)}', '${application(n)}', '${id(100 + n)}', '${scoreVersion}', 'in_progress');
          insert into candidate_answers(id, session_id, question_id, answer_text) values ('${answer(n)}', '${session(n)}', '${id(60)}', 'raw text');
          update test_sessions set status = 'completed', completed_at = now() where id = '${session(n)}';
          update candidate_applications set status = 'completed', completed_at = '2026-12-2${n}T10:00:00Z' where id = '${application(n)}';`);
      }
      await as(db, "authenticated", ownerA, () =>
        db.query("select replace_assessment_package_tests($1::uuid, $2::jsonb)", [packageA, packageTests(90)]));
      assert.deepEqual(await rows(db, `select package_id, package_order_index, package_is_required,
        package_passing_score::float8 as minimum from test_sessions where id = $1`, [session(0)]),
      [{ minimum: 60, package_id: packageA, package_is_required: true, package_order_index: 0 }]);
      await assert.rejects(db.query("update test_sessions set package_passing_score = 10 where id = $1", [session(0)]), /immutable/);
    });

    await t.test("candidate persistence is atomic, revisioned and audited", async () => {
      const value = snapshot({ answers: [answer(0)], percentage: 80, sessions: [[session(0), scoreVersion]] });
      assert.equal((await persist("candidate", application(0), 0, value)).revision, 1);
      assert.equal((await persist("candidate", application(0), 0, value)).conflict, true);
      const audit = { actor_id: null, previous_aggregate_json: {}, previous_engine_version: null, previous_result_json: null,
        previous_revision: 1, previous_schema_version: null, reason: "manual", session_id: session(0) };
      const changed = snapshot({ answers: [answer(0)], percentage: 70, sessions: [[session(0), scoreVersion]] });
      // The audit insert is the last statement: its failure must undo everything before it.
      await assert.rejects(persist("candidate", application(0), 1, changed, { ...audit, actor_id: id(999) }));
      await assert.rejects(persist("candidate", application(0), 1,
        snapshot({ percentage: 70, sessions: [[session(1), scoreVersion]] })), /does not belong/);
      const state = () => rows<object>(db, `select a.scoring_revision, a.requires_review, s.percentage::float8 as session,
        r.percentage::float8 as result, r.scoring_revision as result_revision, answer.answer_text
        from candidate_applications a join test_sessions s on s.application_id = a.id join test_results r on r.session_id = s.id
        join candidate_answers answer on answer.session_id = s.id where a.id = '${application(0)}'`);
      assert.deepEqual(await state(), [{ answer_text: "raw text", requires_review: false, result: 80, result_revision: 1, scoring_revision: 1, session: 80 }]);
      const recalculated = await persist("candidate", application(0), 1, changed, audit);
      assert.equal(recalculated.revision, 2); assert.ok(recalculated.audit_id);
      assert.deepEqual(await state(), [{ answer_text: "raw text", requires_review: false, result: 70, result_revision: 2, scoring_revision: 2, session: 70 }]);
      const history = await rows(db, "select previous_revision, new_revision, new_aggregate_json from scoring_recalculation_history");
      assert.deepEqual(history, [{ new_aggregate_json: { requires_review: false }, new_revision: 2, previous_revision: 1 }]);
      await persist("candidate", application(1), 0, snapshot({ percentage: 95, review: true, sessions: [[session(1), scoreVersion]] }));
    });

    const participant = id(500);
    await t.test("employee sessions are prepared once and persisted with dimensions", async () => {
      await db.exec(`insert into employees(id, company_id, full_name, email, department) values ('${id(501)}', '${companyA}', 'Employee', 'e@example.test', 'Sales');
        insert into employee_assessment_participants(id, company_id, employee_assessment_id, employee_id)
          values ('${participant}', '${companyA}', '${assessment}', '${id(501)}');`);
      const prepare = () => as(db, "service_role", "", () =>
        db.query("select prepare_employee_assessment_sessions($1::uuid)", [participant]));
      await prepare(); await prepare();
      const sessions = await rows<{ id: string; minimum: number | null; test_version_id: string }>(db, `select id, test_version_id,
        package_passing_score::float8 as minimum from employee_assessment_sessions where participant_id = $1 order by package_order_index`, [participant]);
      assert.deepEqual(sessions.map((row) => [row.test_version_id, row.minimum]), [[scoreVersion, 90], [profileVersion, null]]);
      const value = { ...snapshot({ percentage: 40, sessions: sessions.map((row) => [row.id, row.test_version_id]) }), dimensions: [{
        assessment_domain: "knowledge", dimension_id: "total", dimension_key: "criterion_total", display_order: 0,
        group_key: "knowledge_skills", interpretation_direction: "higher_better", percentage: 40, session_id: sessions[0].id,
        source_type: "criterion", test_version_id: scoreVersion, title: "Knowledge",
      }] };
      assert.equal((await persist("employee", participant, 0, value)).revision, 1);
      assert.equal((await rows(db, "select 1 from employee_assessment_test_results")).length, 2);
      assert.deepEqual(await rows(db, "select dimension_id, scoring_revision from employee_assessment_dimension_scores"),
        [{ dimension_id: "total", scoring_revision: 1 }]);
    });

    await t.test("comparison read models follow the caller's tenant and hide unreviewed scores", async () => {
      await as(db, "authenticated", ownerA, async () => {
        assert.deepEqual(await rows(db, `select id, percentage::float8 as percentage, requires_review
          from job_comparison_rows($1, $2) order by percentage desc nulls last, id`, [job, scoreVersion]), [
          { id: application(0), percentage: 70, requires_review: false },
          { id: application(1), percentage: null, requires_review: true },
          { id: application(2), percentage: null, requires_review: false },
        ]);
        assert.deepEqual((await rows<{ id: string; percentage: null }>(db,
          "select id, percentage from job_comparison_rows($1) order by completed_at desc nulls last, id", [job]))
          .map((row) => [row.id, row.percentage]), [[application(1), null], [application(0), null], [application(2), null]]);
        assert.deepEqual(await rows(db, "select test_version_id, title, result_shape from job_comparison_tests"),
          [{ result_shape: "score", test_version_id: scoreVersion, title: "Knowledge" }]);
        assert.deepEqual((await rows<{ result_shape: string }>(db,
          "select result_shape from employee_comparison_tests order by order_index")).map((row) => row.result_shape), ["score", "profile"]);
        assert.deepEqual(await rows(db, `select id, department, percentage::float8 as percentage
          from employee_comparison_rows($1, $2)`, [assessment, scoreVersion]), [{ department: "Sales", id: participant, percentage: 40 }]);
        assert.deepEqual((await rows<Record<string, unknown>>(db, "select participant_count, completed_count from job_comparison_summary"))
          .map((row) => [Number(row.participant_count), Number(row.completed_count)]), [[3, 2]]);
        assert.equal((await rows(db, "select 1 from test_results")).length, 2);
      });
      const reads = [`job_comparison_rows('${job}', '${scoreVersion}')`, `employee_comparison_rows('${assessment}', '${scoreVersion}')`,
        "job_comparison_tests", "employee_comparison_tests", "job_comparison_summary", "employee_assessment_list"];
      for (const source of reads) {
        assert.equal((await as(db, "authenticated", ownerB, () => rows(db, `select * from ${source}`))).length, 0, source);
        await assert.rejects(as(db, "anon", "", () => rows(db, `select * from ${source}`)), /permission denied/, source);
      }
      await assert.rejects(as(db, "authenticated", ownerA, () => persist("candidate", application(0), 2, {})), /permission denied/);
    });
  } finally {
    await db.close();
  }
});
