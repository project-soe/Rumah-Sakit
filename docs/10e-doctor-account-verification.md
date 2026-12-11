# Phase 10E-1 — Verifikasi akun dokter

## Tujuan
Menghubungkan akun hospital_staff dengan profil dokter yang sudah memiliki kredensial STR. Status verifikasi adalah attestasi Hospital Admin setelah pemeriksaan dokumen/registri di luar aplikasi; sistem tidak mengklaim memvalidasi STR secara otomatis.

## Alur
1. Hospital Admin memeriksa STR/dokumen atau registri resmi.
2. Hospital Admin menghubungkan satu akun staf aktif dengan satu profil dokter aktif pada tenant yang sama.
3. RPC verify_hospital_doctor_account memvalidasi admin, staf, profil dokter, kredensial STR, dan status tenant.
4. Sistem memberi patient.identity.read, clinical.records.read, dan clinical.records.write secara eksplisit.
5. RPC revoke_hospital_doctor_account mencabut status verifikasi dan dua izin klinis.
6. Semua tindakan dicatat dalam tabel audit pada schema non-exposed private.

## Batas keamanan
- Hanya anggota hospital_admin pada tenant yang dapat memverifikasi atau mencabut; akun Superadmin tidak dapat menjalankan alur ini.
- Target harus anggota aktif dengan role hospital_staff, bukan Hospital Admin atau Superadmin.
- Satu profil dokter hanya dapat ditautkan ke satu akun staf per rumah sakit, dan sebaliknya.
- Nomor STR harus sudah tercatat di doctor_credentials; nomor STR tidak dikembalikan oleh RPC.
- has_hospital_permission hanya menganggap izin klinis efektif jika akun dokter masih terverifikasi dan profil dokter aktif.
- Tidak ada akses klinis otomatis untuk Hospital Admin, Superadmin, atau kasir.
- Tahap ini belum menyediakan halaman RME; itu akan dibangun setelah alur verifikasi akun diuji.
