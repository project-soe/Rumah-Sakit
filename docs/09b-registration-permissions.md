# Phase 9B — Permission petugas pendaftaran

## Tujuan
Membatasi kotak masuk pendaftaran pasien dengan izin eksplisit per anggota dan per rumah sakit. Keanggotaan, role hospital_admin, maupun role superadmin tidak otomatis memberikan akses ke data pendaftaran pasien.

## Permission yang tersedia
- `registration.read`: melihat antrean dan detail pendaftaran non-klinis.
- `registration.manage`: memperbarui status pendaftaran.
- `patient.identity.read`: izin identitas pasien untuk modul lanjutan.
- `billing.read` / `billing.manage`: izin keuangan terpisah.
- `clinical.records.read` / `clinical.records.write`: izin rekam medis; tidak dapat didelegasikan melalui kebijakan admin umum ini.

## Batas keamanan
- Izin selalu terikat pada `hospital_id` dan anggota aktif.
- Hospital Admin hanya dapat memberikan atau mencabut izin non-klinis kepada anggota lain; tidak dapat memberi izin kepada dirinya sendiri melalui kebijakan ini.
- Superadmin tidak mendapat bypass untuk data pendaftaran.
- Petugas dengan `registration.read` hanya dapat membaca antrean; perubahan status membutuhkan `registration.manage`.
- Tidak ada INSERT publik atau akses `anon` ke tabel pendaftaran.
- Data klinis/diagnosis/riwayat penyakit tidak termasuk dalam pendaftaran awal.

## Aktivasi
Inbox belum boleh diaktifkan di UI sampai pengelolaan permission yang aman tersedia dan Edge Function intake diverifikasi. Pengaturan online registration tetap default `false`.

## Pengujian
Jalankan `supabase/tests/patient_registration_permissions.sql` pada database uji. Tes ini memeriksa RLS, grants, kebijakan, serta fungsi pemeriksaan permission. Pengujian lintas-tenant dan simulasi role JWT tetap diperlukan sebelum inbox dipublikasikan.
