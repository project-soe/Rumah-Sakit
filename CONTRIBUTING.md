# Panduan Kontribusi

## Branch

- main: stabil, hanya berisi yang sudah diuji.
- develop: integrasi.
- feature/nama-fitur dan fix/nama-perbaikan: dibuat dari develop, di-merge ke develop dengan --no-ff.

## Commit

Awalan: feat:, fix:, refactor:, docs:, chore:, test:
Contoh: feat: add hospital profile management

## Aturan keamanan

- Dilarang meng-commit .env* (kecuali .env.example) atau key rahasia.
- Semua perubahan schema lewat supabase/migrations/, bukan edit manual di dashboard.
- Setiap tabel tenant wajib punya hospital_id, RLS aktif, dan policy yang diuji.

## Definition of Done

- [ ] pnpm typecheck, pnpm lint, pnpm build lolos
- [ ] Input tervalidasi (Zod), ada loading/empty/error state
- [ ] RLS dan isolasi tenant diperiksa jika menyangkut data tenant
- [ ] Tampilan responsif
- [ ] docs/PROGRESS.md diperbarui (fitur, migration, bug diketahui)
