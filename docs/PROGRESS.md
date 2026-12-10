# Progress Proyek

Perbarui file ini di akhir setiap fase atau fitur.

## Status Fase

| Fase | Nama                               | Status   |
| ---- | ---------------------------------- | -------- |
| 1    | Project Foundation                 | Selesai  |
| 2    | Database Foundation                | Berjalan |
| 3    | Authentication                     | Selesai |
| 4    | Superadmin                         | Selesai |
| 5    | Hospital Admin & Hospital CMS      | Selesai  |
| 6    | Public Website                     | Selesai  |
| 7    | Security & Testing                 | Berjalan |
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
- Supabase client + validasi env Zod (`src/config/env.ts`, `src/lib/supabase.ts`)

## Migration

- `20261208090000_core_tables.sql`: profiles, hospitals, user_roles, hospital_members, platform_settings. Sudah diterapkan di Supabase.
- `20261208091000_rls_core.sql`: helper (is_superadmin, is_hospital_member, is_hospital_admin, is_admin_of_user), grant minimum, 23 policy. Sudah diterapkan.
- `20261208092000_hospital_profile_contact_theme.sql`: hospital_profiles, hospital_contacts, hospital_themes, helper is_hospital_public. Sudah diterapkan.
- `20261208093000_staff_content.sql`: departments, doctors, doctor_schedules, doctor_credentials (STR terpisah, admin-only), nurses. Kunci komposit (id, hospital_id). Sudah diterapkan.
- `20261208094000_infrastructure_content.sql`: room_categories, hospital_rooms (publik), hospital_room_operations (internal), hospital_facilities, hospital_services, hospital_operating_hours. Sudah diterapkan.
- `20261208095000_content_management.sql`: news_categories, news, gallery_albums, gallery_images, testimonials, hospital_pages, homepage_sections. Sudah diterapkan.
- `20261208096000_audit_logs.sql`: audit_logs append-only, trigger audit pada 22 tabel, write_audit_log.
- `20261208096100_fix_audit_redaction_triggers.sql`: perbaikan penyamaran str_number. Keduanya sudah diterapkan.
- `20261208097000_navigation_seo_media.sql`: navigation_menus, navigation_items, hospital_seo, media_assets (+ retrofit namespace path tabel lama). Sudah diterapkan.
- `20261208098000_invitations_subscriptions.sql`: subscription_plans, tenant_subscriptions, invitations, penegakan batas paket di database, create_invitation, accept_invitation, tenant_usage. Sudah diterapkan.
- `20261208099000_storage_hospital_assets.sql`: bucket hospital-assets, policy Storage per tenant, path kanonik, selaras dengan media_assets. Sudah diterapkan.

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

## Fase 3 — Authentication

- Implementasi Supabase email/password sign-in dan sign-out.
- Session persistence dan pemantauan perubahan sesi melalui `onAuthStateChange`.
- Password reset melalui email dan halaman pengaturan ulang kata sandi.
- Profil aktif, role Superadmin, dan membership rumah sakit dimuat dari tabel database.
- Proteksi route dashboard, superadmin, login, dan no-access.
- Role tidak diambil dari user metadata atau nilai yang dikendalikan browser.
- PR #5 telah di-merge ke `main` setelah pengguna mengonfirmasi `pnpm lint`, `pnpm typecheck`, dan `pnpm build` lolos.
- Menunggu uji runtime/browser dengan akun sandbox Superadmin, Hospital Admin, dan akun tanpa akses.
- Password reset juga menunggu konfigurasi Redirect URLs Supabase Auth.

Catatan keamanan: RLS tetap menjadi otoritas akses data. Proteksi route hanya UX, bukan pengganti kebijakan database.

## Fase 4 — Superadmin

- Dashboard Superadmin responsif terintegrasi pada route `/superadmin`.
- Ringkasan jumlah tenant aktif/nonaktif dan jumlah keanggotaan.
- Daftar tenant dengan pencarian dan filter status.
- Pembuatan tenant baru (nama, slug, domain khusus opsional).
- Aktivasi/nonaktivasi tenant.
- PR #7 telah di-merge ke `main`; pengguna mengonfirmasi `pnpm lint`, `pnpm typecheck`, dan `pnpm build` lolos pada kode dashboard.
- Pengguna mengonfirmasi seluruh fungsi dashboard normal saat diuji di browser.
- Pengelolaan admin rumah sakit dan langganan platform dilanjutkan sebagai modul terpisah.
- Pengelolaan admin rumah sakit, langganan, dan audit log belum termasuk fitur fase ini.

## Fase 5 — Hospital Admin Workspace (berjalan)

- Dashboard Hospital Admin pada route `/dashboard`, terpisah dari Superadmin.
- Ringkasan pengguna, dokter, departemen, berita, identitas tenant, dan kuota paket.
- Workspace switcher untuk akun yang menjadi admin di beberapa rumah sakit.
- Daftar anggota tenant, pencarian, status, dan aktivasi/nonaktivasi staf. Peran Hospital Admin dilindungi dari perubahan oleh admin tenant.
- Daftar undangan dan pencabutan undangan tertunda.
- Semua query tenant menggunakan `hospital_id`; RLS dan helper database tetap menjadi batas keamanan.
- Superadmin dapat membuat undangan Hospital Admin melalui RPC database `create_invitation`; token mentah hanya ditampilkan satu kali sebagai tautan untuk disalin. Pengiriman email undangan otomatis belum dikonfigurasi.
- Calon admin dapat membuat akun lewat `/accept-invitation`; Supabase email confirmation mengembalikan pengguna ke halaman tersebut, lalu RPC `accept_invitation` memverifikasi token, email terkonfirmasi, profil aktif, tenant aktif, dan sekali pakai sebelum membuat membership.
- Uji end-to-end undangan masih menunggu konfigurasi redirect URL Auth dan pemeriksaan lokal/browser.
- PR fitur ini menunggu lint, typecheck, build, dan uji browser oleh pengguna.

## Modul Lanjutan (spesifikasi 09 dan 10)

Dikerjakan setelah MVP (Fase 9 dan 10). Permission granular dirancang sejak Fase 3. Jangan memakai data pasien nyata sebelum keputusan hosting, keamanan, dan regulasi diverifikasi.

## Bug / Catatan Diketahui

- Lihat `docs/TROUBLESHOOTING.md`.


## Fase 6 — Public Website (berjalan)

- PR #15 CMS konfigurasi website telah di-merge: tema, homepage sections, navigasi, dan SEO per tenant.
- PR #16 menambahkan halaman publik platform di `/` dan website tenant di `/:hospitalSlug`.
- Halaman publik awal: beranda, profil, layanan, dokter, berita/detail berita, galeri/detail album, dan kontak.
- Data publik dibaca menggunakan publishable key; kebijakan RLS dan status publik di database tetap menjadi batas akses.
- Gambar publik memakai bucket `hospital-assets`; tidak ada data pasien/klinis yang dimuat.
- Metadata title, description, robots, canonical, dan OG image diatur di browser berdasarkan konfigurasi SEO tenant.
- SSR/prerender, metadata SEO server-rendered, robots.txt, sitemap.xml, domain khusus, serta halaman detail dokter/layanan masih menjadi pekerjaan lanjutan.
- PR #16 menunggu lint, typecheck, build, dan uji browser.


## Fase 6 — Public Website (selesai)

- PR #15 CMS konfigurasi website telah di-merge: tema, homepage sections, navigasi, dan SEO per tenant.
- PR #16 website publik platform di `/` dan website tenant di `/:hospitalSlug` telah di-merge setelah seluruh tes terminal dan browser dikonfirmasi pengguna.
- Halaman publik awal: beranda, profil, layanan, dokter, berita/detail berita, galeri/detail album, dan kontak.
- Data publik dibaca menggunakan publishable key; RLS dan status publik database tetap menjadi batas akses.
- Metadata SEO title, description, robots, canonical, dan OG image diatur pada SPA.
- SSR/prerender, metadata SEO server-rendered, robots.txt, sitemap.xml, domain khusus, dan detail dokter/layanan masih merupakan peningkatan lanjutan.

## Fase 7 — Security & Testing (berjalan)

- Audit Supabase Security Advisor dilakukan pada 2026-12-10.
- Verifikasi katalog live: seluruh 34 tabel public mengaktifkan RLS; tidak ada tabel public tanpa RLS.
- SECURITY DEFINER functions yang ditemukan mengunci search_path; akses anon ke helper aktif-tenant yang hanya mengembalikan boolean adalah penggunaan yang disengaja untuk RLS publik.
- Hak SELECT anon pada tabel sensitif (audit_logs, doctor_credentials, hospital_members, hospital_room_operations, invitations, tenant_subscriptions, user_roles) tidak diberikan.
- `platform_settings` sengaja dapat dibaca publik hanya melalui policy `is_public`.
- PR #17 menambahkan read-only SQL security baseline dan GitHub Actions CI untuk lint, typecheck, dan build.
- Security Advisor memperingatkan leaked password protection belum aktif; aktifkan di Supabase Auth password/security settings sebelum produksi.
- Uji RLS lintas-tenant per role dan pengujian pemulihan backup masih harus dilengkapi.
