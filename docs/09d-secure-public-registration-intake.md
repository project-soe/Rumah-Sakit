# Phase 9D — Secure public registration intake

## Endpoint
Supabase Edge Function `patient-registration`, with JWT verification disabled because the endpoint is public and performs its own Turnstile verification. It accepts POST JSON actions:
- `config`: public, non-sensitive configuration and active department/doctor options for a tenant slug.
- `submit`: validates Turnstile server-side, checks tenant/settings/date/catalog membership/consent, applies HMAC-keyed rate limits, stores the non-clinical request, and returns a one-time status token.
- `status`: validates Turnstile and the registration code plus 256-bit status token; only the SHA-256 token hash is stored.

## Security
- The Supabase secret/service-role API key is read only from the Edge Function environment and never from browser code.
- Turnstile secret is stored encrypted in Supabase Vault under `rumah-sakit-registration-turnstile`. A SECURITY DEFINER accessor is executable only by `service_role`.
- Siteverify must succeed and its hostname/action must match the production host and `patient_registration`.
- IP and phone rate-limit identifiers are HMAC hashes; raw IP/phone are not written to the rate-limit table.
- Rate limits: 10 requests per IP per 15 minutes (when the gateway supplies an IP), 3 requests per phone per 24 hours.
- The endpoint fails closed when Vault secret is missing.
- The function only stores non-clinical registration data. Do not include symptoms, diagnoses, allergies, medication, or medical history.
- The requested date is not a confirmed appointment.
- Public table grants remain revoked; only the server-side function uses the secret API key.

## Activation
Online registration remains disabled by default. Do not enable tenant settings until the public form, status lookup UI, staff inbox, and cross-tenant tests are complete.
