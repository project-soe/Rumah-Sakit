# Catatan Keputusan Arsitektur

| #   | Keputusan                                                                           | Alasan                                                         |
| --- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | pnpm 12.21.0 dikunci via `packageManager`                                           | Versi seragam antar developer                                  |
| 2   | Tailwind CSS v4 via `@tailwindcss/vite`                                             | Tanpa file config, sesuai shadcn terbaru                       |
| 3   | Alias `@/` lewat `paths` tanpa `baseUrl`                                            | `baseUrl` deprecated di TypeScript 6                           |
| 4   | Rule `react-refresh/only-export-components` dimatikan hanya di `src/components/ui/` | Pola standar shadcn mengekspor komponen dan variants sekaligus |
| 5   | Multi-tenant: shared database, isolasi `hospital_id` + RLS                          | Lihat instruksi proyek bagian 03                               |
| 6   | Pemilihan font final ditunda ke Fase 6                                              | Font default shadcn memuat banyak subset                       |
