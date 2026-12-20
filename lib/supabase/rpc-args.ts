import type { Json } from "@/types/database.types";

// Generated Supabase types describe SQL function arguments more narrowly than
// Postgres accepts them. These helpers mark the gaps explicitly at call sites.

/** Every SQL function argument may be NULL, but generated types cannot express that. */
export function nullableArg<T>(value: T | null | undefined): T {
  return (value ?? null) as T;
}

/** A JSON-serializable value sent as a jsonb argument or column. */
export function jsonArg(value: object): NonNullable<Json>;
export function jsonArg(value: object | null | undefined): Json;
export function jsonArg(value: object | null | undefined): Json {
  return (value ?? null) as Json;
}

/** bigint values travel as decimal strings to keep precision; PostgREST casts them. */
export function bigintArg(value: string): number {
  return value as unknown as number;
}
