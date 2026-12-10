# Phase 9E — Formulir pendaftaran publik

## Rute publik
Setiap website tenant yang pendaftarannya diaktifkan akan menampilkan tautan `Daftar Online` dan halaman `/{hospitalSlug}/daftar`.

## Formulir
Data yang dikumpulkan:
- Nama lengkap, tanggal lahir, jenis kelamin, nomor telepon.
- Email dan alamat bersifat opsional.
- Departemen, dokter, dan tanggal kunjungan yang diminta.
- Persetujuan pemrosesan data identitas.

Formulir tidak meminta gejala, diagnosis, alergi, obat, atau riwayat penyakit. Tanggal yang dipilih bukan jadwal yang telah dikonfirmasi.

## Perlindungan
- Widget Turnstile memakai sitekey publik yang dibatasi ke hostname produksi.
- Token Turnstile diverifikasi oleh Edge Function, bukan oleh browser.
- Formulir tidak melakukan insert langsung ke Supabase Data API.
- Kode pendaftaran dan token status ditampilkan setelah berhasil; token status harus disimpan oleh pemohon.
- Halaman status meminta kode + token dan verifikasi Turnstile.

## Aktivasi
Pendaftaran tetap tidak tersedia bagi tenant yang belum mengaktifkan pengaturan. Jangan mengaktifkan tenant sebelum inbox petugas, uji lintas-tenant, dan pengujian browser selesai.
