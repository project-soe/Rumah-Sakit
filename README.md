# Rumah-Sakit

Platform website rumah sakit multi-tenant (SaaS). Satu aplikasi melayani banyak rumah sakit,
dengan data terisolasi per `hospital_id` melalui Supabase PostgreSQL + RLS.

**Stack:** React, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, Supabase. Hosting: Cloudflare Pages.

## Lanjut dari mana?

Baca `docs/PROGRESS.md` (status fase), lalu `docs/DECISIONS.md` dan `docs/ARCHITECTURE.md`.

## Setup dari nol

Prasyarat: Node >= 20.19, pnpm 12.21.0 (dikunci lewat `packageManager`), Git.

```bash
git clone https://github.com/project-soe/Rumah-Sakit.git
cd Rumah-Sakit
pnpm install
cp .env.example .env.local   # isi VITE_SUPABASE_PUBLISHABLE_KEY
pnpm dev
```

Hanya publishable key yang boleh ada di frontend. Jangan pernah memakai `service_role` key di sini.

Di Kali PRoot/Android, jika muncul `spawn ENOEXEC`, lihat `docs/TROUBLESHOOTING.md`.

## Perintah harian

| Perintah         | Fungsi                                          |
| ---------------- | ----------------------------------------------- |
| `pnpm dev`       | Dev server (jalankan satu saja untuk hemat RAM) |
| `pnpm typecheck` | Cek tipe TypeScript                             |
| `pnpm lint`      | ESLint                                          |
| `pnpm build`     | Build produksi                                  |

## Batas free tier

Supabase Free dan Cloudflare Pages Free punya batas storage, bandwidth, dan jumlah build,
serta project Supabase Free dapat dijeda saat tidak aktif. Periksa angka terbaru di halaman
harga resmi masing-masing sebelum produksi.

## Dokumentasi

`docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/TROUBLESHOOTING.md`, `CONTRIBUTING.md`.
