# .env.example

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Server only. Prefer a modern Supabase secret key (sb_secret_...).
SUPABASE_SECRET_KEY=

# Legacy server-only fallback. Never expose either key to browser code.
SUPABASE_SERVICE_ROLE_KEY=

NEXT_PUBLIC_APP_URL=http://localhost:3000

# Safe JSON performance events in server logs and browser Web Vitals reporting.
# Enable both values in staging when collecting a baseline.
PERFORMANCE_TELEMETRY_ENABLED=false
NEXT_PUBLIC_PERFORMANCE_TELEMETRY_ENABLED=false

# Server only. Apply 20260912160000_perf015_async_scoring_jobs.sql before enabling.
# Keeps completion responsive by queueing scoring. Configure the protected drain route
# in a scheduler so retries do not depend on another browser request. Use 32+ random characters.
ASSESSMENT_ASYNC_SCORING_V2=false
SCORING_WORKER_SECRET=

# Reserved for a later email invitation milestone.
RESEND_API_KEY=
EMAIL_FROM=

