# Arsitektur

Public Website / Dashboard -> React -> Supabase Client -> Auth -> PostgreSQL + RLS -> Storage

## Multi-tenant

Shared database. Semua tabel tenant punya hospital_id. Isolasi dijamin RLS di database,
bukan di frontend. Tenant publik ditentukan dari URL: /:hospitalSlug.

## Struktur src/

- app/: router dan providers
- features/<modul>/: komponen, hooks, schema Zod, dan service milik satu modul
- components/ui/: komponen shadcn (jangan diedit tanpa alasan)
- components/shared, forms, data-display: komponen reusable lintas modul
- layouts/, pages/: layout dan halaman tipis yang merakit fitur
- services/, lib/: akses Supabase dan utilitas
- types/, config/, hooks/, styles/

## Konvensi

- Strict TypeScript, tanpa any.
- UI terpisah dari akses data (service layer + TanStack Query).
- Validasi input dengan Zod, error ditangani terpusat.
- Satu modul tidak mengimpor internal modul lain; bagikan lewat components/shared atau lib.
