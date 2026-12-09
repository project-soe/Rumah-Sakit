# Catatan Keputusan Arsitektur

| #   | Keputusan                                                                                 | Alasan                                                                                                |
| --- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | pnpm 12.21.0 dikunci via `packageManager`                                                 | Versi seragam antar developer                                                                         |
| 2   | Tailwind CSS v4 via `@tailwindcss/vite`                                                   | Tanpa file config, sesuai shadcn terbaru                                                              |
| 3   | Alias `@/` lewat `paths` tanpa `baseUrl`                                                  | `baseUrl` deprecated di TypeScript 6                                                                  |
| 4   | Rule `react-refresh/only-export-components` dimatikan hanya di `src/components/ui/`       | Pola standar shadcn mengekspor komponen dan variants sekaligus                                        |
| 5   | Multi-tenant: shared database, isolasi `hospital_id` + RLS                                | Lihat instruksi proyek bagian 03                                                                      |
| 6   | Pemilihan font final ditunda ke Fase 6                                                    | Font default shadcn memuat banyak subset                                                              |
| 7   | public_availability kamar default hidden                                                  | Ketersediaan publik harus diaktifkan sengaja oleh admin, tidak otomatis mengikuti status internal     |
| 8   | Jam operasional tidak mendukung rentang lewat tengah malam                                | Pakai is_24_hours atau dua baris                                                                      |
| 9   | Tabel pasien dan klinis dilarang memakai is_superadmin() atau is_hospital_admin()         | Spesifikasi 10: admin dan superadmin tidak otomatis boleh membaca data klinis. Pakai has_permission() |
| 10  | Pendaftaran publik lewat fungsi terkontrol atau Edge Function, bukan insert anon langsung | Spesifikasi 09: validasi slot, anti spam, token cek-status berupa hash                                |
| 11  | Data pasien nyata tidak boleh di Supabase Free (usulan, menunggu persetujuan developer)   | Risiko backup, jeda otomatis, dan lokasi data. Pengembangan memakai data sintetis                     |
| 12  | Permission tulis Hospital Staff ditunda ke Fase 3 dan 4                                   | Matriks permission dirancang bersama role klinis                                                      |
| 13  | Kolom path media wajib berawalan hospital_id dan tanpa dua titik                          | Isolasi namespace storage. Tabel lama diretrofit bersama kebijakan Storage                            |
| 14  | Isi JSON homepage hanya divalidasi bentuk dan ukuran di database                          | Frontend wajib sanitasi, jangan render HTML mentah atau URL javascript:                               |
| 15  | audit_logs tanpa foreign key ke hospitals dan users                                       | Riwayat tetap ada saat tenant atau user dihapus                                                       |
| 16  | Log bersensitivitas clinical tidak terbaca admin maupun superadmin lewat policy standar   | Spesifikasi 10. Akses dirancang bersama has_permission() di modul klinis                              |
| 17  | Kolom sensitif disamarkan di audit (str_number, internal_notes)                           | Log tidak boleh menjadi jalan pintas membaca data yang dibatasi                                       |
| 18  | Retensi dan pembersihan audit_logs belum ada                                              | Butuh fungsi khusus yang mengizinkan hapus terkontrol, dikerjakan terpisah                            |
| 19  | SVG tidak diizinkan sebagai unggahan                                                      | SVG dapat memuat skrip (XSS). Pakai JPEG, PNG, WebP, AVIF, PDF                                        |
| 20  | Menu navigasi maksimal dua tingkat, tautan divalidasi di database                         | Mencegah javascript:, //host, dan http:// pada menu                                                   |
| 21  | SEO baru tingkat situs. Meta per halaman (berita, halaman) belum ada                      | Ditambahkan sebagai kolom di fase CMS jika dibutuhkan                                                 |
| 22  | media_assets hanya registri. Tampilan publik memakai kolom path pada tabel konten         | Menjaga RLS publik sederhana, kuota storage dihitung dari registri                                    |
