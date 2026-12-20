// Regenerates types/database.types.ts from the linked Supabase project's public schema.
// Requires `npx supabase login` once on this machine. The project ref comes from
// SUPABASE_PROJECT_REF or from NEXT_PUBLIC_SUPABASE_URL (environment or .env.local).
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

function envValue(name) {
  if (process.env[name]) return process.env[name];
  if (!existsSync(".env.local")) return undefined;
  const line = readFileSync(".env.local", "utf8").split(/\r?\n/).find((entry) => entry.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim();
}

const ref = envValue("SUPABASE_PROJECT_REF")
  ?? envValue("NEXT_PUBLIC_SUPABASE_URL")?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
if (!ref) {
  console.error("Set SUPABASE_PROJECT_REF or NEXT_PUBLIC_SUPABASE_URL.");
  process.exit(1);
}

// The ref is restricted to [a-z0-9] above, so it is safe inside the shell command.
const output = execSync(`npx supabase gen types typescript --project-id ${ref} --schema public`, {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});
writeFileSync("types/database.types.ts", output);
console.log("types/database.types.ts updated.");
