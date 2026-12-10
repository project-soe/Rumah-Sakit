# Phase 10C — Pembuatan Master Pasien

## Nomor rekam medis otomatis
- Nomor dibuat oleh trigger database, bukan browser.
- Format: `RM-YYYY-000001`.
- Counter terpisah per rumah sakit dan tahun.
- Alokasi atomik sehingga dua pendaftaran bersamaan tidak mendapatkan nomor yang sama.
- Klien tidak memiliki hak INSERT untuk kolom `patient_number`.

## Pembuatan pasien
- Hanya anggota aktif dengan `patient.identity.manage` yang dapat membuat pasien.
- Pembuatan pasien harus berasal dari sesi terautentikasi dan `created_by` harus sama dengan pengguna aktif.
- Tabel counter berada di schema `private`, tanpa grant API.
- Fungsi allocator hanya dipanggil trigger dan tidak dapat dieksekusi langsung oleh anon/authenticated.

## Pencegahan duplikasi
Antarmuka memeriksa kandidat dengan nomor telepon dan tanggal lahir yang sama sebelum menyimpan. Kandidat hanya ditampilkan sebagai peringatan; petugas harus menilai sendiri. Sistem tidak menggabungkan atau menimpa pasien secara otomatis.

## Batasan
Tahap ini hanya menangani identitas master. Tidak membuat kunjungan, janji temu, tagihan, atau catatan klinis.
