# Progress Proyek

Perbarui file ini di akhir setiap fase atau fitur.

## Status Fase

| Fase | Nama                | Status  |
| ---- | ------------------- | ------- |
| 1    | Project Foundation  | Selesai |
| 2    | Database Foundation | Belum   |
| 3    | Authentication      | Belum   |
| 4    | Superadmin          | Belum   |
| 5    | Hospital CMS        | Belum   |
| 6    | Public Website      | Belum   |
| 7    | Security & Testing  | Belum   |
| 8    | Deployment          | Belum   |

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

Belum ada.

## Bug / Catatan Diketahui

- Lihat `docs/TROUBLESHOOTING.md`.

## Langkah Berikutnya

Mulai Fase 2: ERD dan migration pertama (core schema, tenant membership, RLS).
