# Phase 10D — Integrasi Pendaftaran ke Data Induk Pasien

## Alur staf
- Pendaftaran online tetap menjadi antrean non-klinis.
- Staf dengan izin `registration.manage` dan `patient.identity.manage` dapat menghubungkan pendaftaran.
- Petugas memilih secara eksplisit: membuat pasien baru atau memilih pasien yang sudah ada di rumah sakit yang sama.
- Tidak ada pencocokan otomatis atau auto-merge berdasarkan nama, telepon, atau tanggal lahir.
- Pembuatan pasien menggunakan trigger nomor rekam medis yang sudah tersedia.
- Satu pendaftaran hanya dapat dihubungkan satu kali. Beberapa pendaftaran berbeda boleh menunjuk pasien master yang sama.

## Keamanan dan audit
- Konversi dilakukan melalui RPC atomik `convert_patient_registration`; browser tidak menulis langsung ke tabel pendaftaran.
- RPC memeriksa sesi aktif, `registration.manage`, `patient.identity.manage`, status pendaftaran, dan tenant.
- FK komposit memastikan pasien dan pendaftaran berasal dari rumah sakit yang sama.
- Audit internal menyimpan rumah sakit, ID pendaftaran, ID pasien, aktor, jenis tindakan, dan waktu; tidak menyalin identitas ke log.
- Audit berada pada schema `private` tanpa akses Data API.
- Tidak ada perubahan status menjadi `scheduled`; tanggal permintaan tetap bukan janji temu terkonfirmasi.

## Batasan tahap ini
- Tidak membuat kunjungan, encounter, tagihan, atau rekam medis.
- Tidak membuka akses klinis kepada Hospital Admin, Superadmin, atau kasir.
- Form pendaftaran publik tetap nonaktif sampai seluruh kontrol operasional dan pengujian end-to-end siap.
