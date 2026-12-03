-- Proposal only: execute ONLY after explicit user authorization to override
-- INSERT-only for the password field of the 115 accounts created by this seed.
-- $1: JSON array of at most 50 exact {id,email} pairs from this manifest.
-- $2: staged private bcrypt hash. Never interpolate or log this parameter.
-- Run preflight first; no other columns or pre-existing accounts may change.
UPDATE public.users AS u
SET password = $2
FROM jsonb_to_recordset($1::jsonb) AS expected(id uuid, email text)
WHERE u.id = expected.id
  AND u.email = expected.email
  AND u.email ~ '^perf_(tenant_[0-9]{3}|landlord_[0-9]{2})@rentify[.]test$'
RETURNING u.id;
