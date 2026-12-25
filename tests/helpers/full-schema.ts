import { readdirSync, readFileSync } from "node:fs";

import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const migrations = new URL("../../supabase/migrations/", import.meta.url);

/** Local stand-ins for what Supabase provides before the first migration. */
const platform = `
  create role authenticated; create role anon; create role service_role bypassrls;
  create role supabase_auth_admin; create schema auth; create schema extensions;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb,
    created_at timestamptz default now(), last_sign_in_at timestamptz);
  create schema storage; grant usage on schema storage to authenticated, anon;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select string_to_array(name, '/') $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_setting('test.role', true) $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  grant usage on schema auth to authenticated, anon, service_role;
  grant usage on schema public to authenticated, anon, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;

export function readMigration(name: string) {
  return readFileSync(new URL(name, migrations), "utf8");
}

/** Runs every real migration in order; `before` stops ahead of the named file. */
export async function createFullSchema(before?: string) {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(platform);
  for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()) {
    if (before && file >= before) break;
    try {
      await db.exec(readMigration(file));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
  }
  return db;
}
