# Security and database maintenance

- Do not run `supabase/schema.sql`: the old bootstrap is retired and deliberately contains no executable SQL. The production database uses the reviewed Supabase migration history.
- Keep the public booking and catalog API separate from private management data. Require an active administrator session for privileged actions and preserve existing RLS protections.
- Browser code must use only a public/publishable or anonymous key. Keep privileged keys and messaging credentials server-side; never commit secrets or customer records.
- Before a database migration, verify the current schema and take an appropriate secure backup. Test authorization and normal behavior; do not send real test messages or create real customer records during automated security checks.
- Recent hardening migrations: `restrict_application_table_privileges`, `index_foreign_keys_and_consolidate_catalog_policies`, `bound_public_payloads_and_close_rate_limit_fallback`.
- Verify service status, notification delivery, RLS, privilege grants and database advisors after each change. Review any advisor warnings in context; do not disable required public RPCs or remove managed extensions just to silence warnings.
- Recovery requires a current verified backup and migration history. The historical bootstrap is not a recovery image.
