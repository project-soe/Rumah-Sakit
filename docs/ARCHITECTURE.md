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


## Public website

- Root `/` adalah halaman platform; website tenant memakai `/:hospitalSlug`.
- Route publik mencakup profil, layanan, dokter, berita, galeri, dan kontak di bawah prefix slug tenant.
- Query publik menggunakan publishable key dan mengandalkan policy RLS publik yang sudah ada; filter tenant tambahan tetap memakai `hospital_id`.
- Data JSON homepage ditampilkan sebagai teks/field yang diizinkan. Jangan merender HTML mentah atau URL dengan skema tidak aman.
- Bucket `hospital-assets` memang publik untuk aset website. Jangan pernah memuat dokumen pasien atau berkas klinis dari bucket tersebut.
- Metadata SEO pada SPA diperbarui di browser. Untuk crawling dan SEO produksi, diperlukan SSR/prerender atau rendering metadata di edge/server, ditambah robots.txt dan sitemap.xml.
