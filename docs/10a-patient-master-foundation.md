# Phase 10A — Fondasi Master Data Pasien

## Tujuan

Menyediakan satu identitas pasien permanen untuk setiap rumah sakit (tenant), terpisah dari formulir pendaftaran online dan terpisah dari data klinis/RME.

## Struktur

Tabel `public.patients` menyimpan:
- nomor pasien/rekam medis lokal yang unik di dalam satu rumah sakit;
- nama, tanggal lahir, gender, telepon;
- email dan alamat opsional;
- pembuat dan waktu pencatatan.

Nomor pasien belum dibuat otomatis pada tahap ini. Fitur penerbitan nomor dan alur konversi pendaftaran ke pasien akan dibuat setelah fondasi dan izin diuji.

## Hak akses

- `patient.identity.read`: membaca identitas pasien.
- `patient.identity.manage`: membaca, membuat, dan memperbarui identitas pasien.
- `billing.read` / `billing.manage`: dapat membaca identitas untuk kebutuhan penagihan.
- `clinical.records.read` / `clinical.records.write`: dapat membaca identitas yang diperlukan dalam alur klinis.
- Tidak ada akses implisit berdasarkan role `hospital_admin` atau Superadmin.
- Tidak ada akses `anon` atau `PUBLIC`; tidak ada izin hapus untuk `authenticated`.
- Semua kebijakan tetap dibatasi oleh `hospital_id` dan keanggotaan aktif melalui `has_hospital_permission`.

## Batasan keselamatan

- Tidak ada pencocokan atau penggabungan pasien otomatis berdasarkan nama/nomor telepon.
- Tabel master tidak menyimpan diagnosis, alergi, obat, atau riwayat penyakit.
- Pendaftaran online tetap tidak dapat membaca atau menulis tabel master pasien.
- Data pendaftaran lama tidak dimigrasikan otomatis menjadi pasien.
- Jangan gunakan data pasien nyata sebelum tinjauan infrastruktur, keamanan, pencadangan, lokasi data, dan kewajiban hukum/privasi layanan kesehatan selesai.

## Pengujian

Jalankan `supabase/tests/patient_master_foundation.sql` pada database pengujian yang telah menerapkan migrasi. Pengujian memeriksa RLS, grant, larangan DELETE, izin granular, dan keunikan nomor pasien per rumah sakit.
