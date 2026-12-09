# Progress Proyek

Perbarui file ini di akhir setiap fase atau fitur.

## Status Fase

| Fase | Nama                               | Status   |
| ---- | ---------------------------------- | -------- |
| 1    | Project Foundation                 | Selesai  |
| 2    | Database Foundation                | Berjalan |
| 3    | Authentication                     | Berjalan |
| 4    | Superadmin                         | Belum    |
| 5    | Hospital CMS                       | Belum    |
| 6    | Public Website                     | Belum    |
| 7    | Security & Testing                 | Belum    |
| 8    | Deployment                         | Belum    |
| 9    | Registrasi Online (spesifikasi 09) | Belum    |
| 10   | Pasien dan RME (spesifikasi 10)    | Belum    |

## Selesai (Fase 1)

- Scaffold Vite + React + TypeScript
- Tailwind CSS v4 dan alias `@/`
- shadcn/ui (komponen: button)
- Struktur folder sesuai rencana
- `.env.example`
- README, CONTRIBUTING, ARCHITECTURE, EditorConfig, template PR
- Prettier + eslint-config-prettier
- Supabase client + validasi env Zod (`src/config/env.ts`, `src/lib/supabase.ts`), belum diuji runtime

## Belum (Fase 1)

- Uji runtime validasi env dan koneksi Supabase (dikerjakan di Fase 2)

## Migration

- `20261208090000_core_tables.sql`: profiles, hospitals, user_roles, hospital_members, platform_settings. Sudah diterapkan di Supabase (dicek: 5 tabel, RLS aktif). Policy RLS belum ada.
- `20261208091000_rls_core.sql`: helper (is_superadmin, is_hospital_member, is_hospital_admin, is_admin_of_user), grant minimum, 23 policy. Sudah diterapkan, 17 skenario isolasi tenant lolos (2026-12-08).
- `20261208092000_hospital_profile_contact_theme.sql`: hospital_profiles, hospital_contacts, hospital_themes, helper is_hospital_public. Sudah diterapkan, 15 skenario isolasi lolos.
- `20261208093000_staff_content.sql`: departments, doctors, doctor_schedules, doctor_credentials (STR terpisah, admin-only), nurses. Kunci komposit (id, hospital_id). Sudah diterapkan, 22 skenario lolos.
- `20261208094000_infrastructure_content.sql`: room_categories, hospital_rooms (publik), hospital_room_operations (internal), hospital_facilities, hospital_services, hospital_operating_hours. Sudah diterapkan, 26 skenario lolos.
- `20261208095000_content_management.sql`: news_categories, news, gallery_albums, gallery_images, testimonials, hospital_pages, homepage_sections. Sudah diterapkan, 27 skenario lolos.
- `20261208096000_audit_logs.sql`: audit_logs append-only, trigger audit pada 22 tabel, write_audit_log.
- `20261208096100_fix_audit_redaction_triggers.sql`: perbaikan penyamaran str_number (bug ditemukan tes, tidak ada data bocor). Keduanya sudah diterapkan, 25 skenario lolos.
- `20261208097000_navigation_seo_media.sql`: navigation_menus, navigation_items, hospital_seo, media_assets (+ retrofit namespace path tabel lama). Sudah diterapkan, 39 skenario lolos.
- `20261208098000_invitations_subscriptions.sql`: subscription_plans (4 paket), tenant_subscriptions, invitations, penegakan batas paket di database, create_invitation, accept_invitation, tenant_usage. Sudah diterapkan, 50 skenario lolos (balapan serentak belum teruji).
- `20261208099000_storage_hospital_assets.sql`: bucket hospital-assets (publik, gambar, 5 MB), policy Storage per tenant, path kanonik, selaras dengan media_assets. Sudah diterapkan, 34 skenario lolos (via SQL, belum via Storage API).

## Bug / Catatan Diketahui

- Lihat `docs/TROUBLESHOOTING.md`.

## Status Database / Migrasi (verifikasi 2026-12-09)

- Riwayat migrasi lokal dan remote telah sinkron: 13/13 versi.
- Dua migrasi fondasi `20261208090000` dan `20261208091000` ditandai applied pada riwayat remote menggunakan `supabase migration repair`; SQL tidak dieksekusi ulang pada production.
- Seluruh 13 file migrasi kanonis berada di `supabase/migrations/` dengan versi yang sama seperti remote.
- Inventaris live: 34 tabel publik dan RLS aktif pada seluruh 34 tabel.
- Belum ada tabel registrasi pasien maupun RME.

## Sisa Fase 2

- Seed data demo yang aman (data sintetis).
- Tes isolasi tenant yang dapat diulang sebagai file di `tests/`.
- Uji restore dari schema-only export pada database disposable; jangan reset project production.

## Modul Lanjutan (spesifikasi 09 dan 10)

Dikerjakan setelah MVP (Fase 9 dan 10). Permission granular dirancang sejak Fase 3. Jangan memakai
data pasien nyata sebelum keputusan hosting, keamanan, dan regulasi diverifikasi.


## Fase 3 — Authentication (implementasi awal, menunggu uji lokal)

- Login email/kata sandi melalui Supabase Auth.
- Session persistence dan pemantauan perubahan sesi melalui `onAuthStateChange`.
- Password reset melalui email dan halaman pengaturan ulang kata sandi.
- Profil aktif, role Superadmin, dan membership rumah sakit dimuat dari tabel database.
- Proteksi route dashboard, superadmin, login, dan no-access.
- Role tidak diambil dari user metadata atau nilai yang dikendalikan browser.
- Belum diverifikasi dengan `pnpm typecheck`, `pnpm lint`, `pnpm build`, atau uji browser.
- Belum diuji dengan akun Superadmin dan akun Hospital Admin nyata/sandbox.

Catatan keamanan: RLS tetap menjadi otoritas akses data. Proteksi route hanya UX, bukan pengganti kebijakan database.
