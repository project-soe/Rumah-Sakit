# Cloudflare deployment

The public React/Vite application is deployed as a Cloudflare Worker with Static
Assets. The Vite production build is written to `dist/`, and the Worker serves
the SPA entry point for unknown paths so tenant routes such as
`/:hospitalSlug/doctors` can be loaded directly.

## Worker configuration

The repository root contains `wrangler.jsonc`:

- Worker name: `rumah-sakit`
- Static asset directory: `dist/`
- Missing-path handling: `single-page-application`
- Workers.dev: enabled

Do not add a custom domain until the domain is registered and its DNS is
configured in this Cloudflare account.

## Workers Builds

Configure the production build for this repository:

| Setting | Value |
| --- | --- |
| Repository | `project-soe/Rumah-Sakit` |
| Production branch | `main` |
| Root directory | `/` |
| Build command | `pnpm run build` |
| Deploy command | `npx wrangler deploy` |

Wrangler reads the repository's `wrangler.jsonc` and deploys the generated
`dist/` directory as Worker Static Assets.

## Build environment variables

Set these under the Worker's production build environment variables before
the first deployment:

- `VITE_SUPABASE_URL`: the project's Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: the Supabase publishable (public) key.

The publishable key is intended for browser use; database access must remain
protected by Supabase RLS. Never set a Supabase `service_role` key or other
privileged secret as a `VITE_*` variable.

If preview deployments are enabled, configure the same two variables in the
preview build environment as appropriate for the intended Supabase project.

## Before the first deployment

1. Confirm the GitHub repository and production branch in Workers Builds.
2. Set both production build environment variables.
3. Confirm the build and deploy commands above.
4. Trigger the first deployment only after reviewing the proposed changes
   and confirming that replacing the current `rumah-sakit` Worker is intended.
5. Test the home page, a tenant URL, and a nested tenant route by opening each
   URL directly in a fresh browser tab.

This project is a client-rendered SPA. The SPA fallback supports client-side
routing; it does not provide server-side rendering or crawler-specific
pre-rendered metadata.
