import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const migration = readFileSync(
  new URL("../supabase/migrations/20261220100000_remove_universal_potential_map.sql", import.meta.url),
  "utf8",
);
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("retiring the potential map archives it and renormalizes contributing package weights", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create table public.test_templates (
        id uuid primary key, company_id uuid, is_system boolean not null, status text not null
      );
      create table public.test_versions (id uuid primary key, test_template_id uuid not null);
      create table public.assessment_package_tests (
        id uuid primary key default gen_random_uuid(), package_id uuid not null,
        test_version_id uuid not null, order_index integer not null, weight numeric(5,4) not null,
        contributes_to_overall boolean not null default true
      );
      insert into public.test_templates values
        ('${id(101)}', null, true, 'active'), ('${id(102)}', null, true, 'active'),
        ('${id(103)}', null, true, 'active'), ('${id(104)}', null, true, 'active'),
        ('${id(105)}', null, true, 'active');
      insert into public.test_versions values
        ('${id(201)}', '${id(101)}'), ('${id(202)}', '${id(102)}'), ('${id(203)}', '${id(103)}'),
        ('${id(204)}', '${id(104)}'), ('${id(205)}', '${id(105)}');
      -- Weights as left by the overall-contribution migration (profile excluded).
      insert into public.assessment_package_tests
        (package_id, test_version_id, order_index, weight, contributes_to_overall) values
        ('${id(301)}', '${id(202)}', 1, 0.3158, true),
        ('${id(301)}', '${id(203)}', 2, 0.2105, true),
        ('${id(301)}', '${id(204)}', 3, 0.2632, true),
        ('${id(301)}', '${id(205)}', 4, 0.0000, false),
        ('${id(301)}', '${id(201)}', 5, 0.2105, true),
        ('${id(302)}', '${id(202)}', 1, 1.0000, true);
    `);

    await db.exec(migration);

    const rows = (await db.query<{ package_id: string; test_version_id: string; weight: string }>(
      `select package_id, test_version_id, weight::text weight
       from public.assessment_package_tests order by package_id, order_index`,
    )).rows;
    assert.deepEqual(
      rows.map((row) => [row.package_id, row.test_version_id, row.weight]),
      [
        [id(301), id(202), "0.4000"],
        [id(301), id(203), "0.2666"],
        [id(301), id(204), "0.3334"],
        [id(301), id(205), "0.0000"],
        [id(302), id(202), "1.0000"],
      ],
    );
    const status = (await db.query<{ id: string; status: string }>(
      "select id, status from public.test_templates where status = 'archived'",
    )).rows;
    assert.deepEqual(status, [{ id: id(101), status: "archived" }]);
  } finally {
    await db.close();
  }
});
