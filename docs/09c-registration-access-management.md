# Phase 9C — Pengelolaan akses pendaftaran

Hospital Admin dapat memberikan dua izin non-klinis kepada anggota dengan role `hospital_staff` yang aktif:
- `registration.read`: melihat antrean dan detail pendaftaran awal.
- `registration.manage`: melihat antrean dan mengubah status pendaftaran.

Akses tidak otomatis diberikan kepada Hospital Admin atau Superadmin. Kebijakan database membatasi pemberian/pencabutan izin kepada anggota staf, dan UI hanya menampilkan staf rumah sakit. Menonaktifkan anggota akan membuat fungsi pemeriksaan permission mengembalikan false.

Menu tersedia di Hospital Admin → Workspace → Akses pendaftaran. Pengaturan ini belum membuka formulir publik atau mengaktifkan pendaftaran online. Permission untuk identitas pasien, billing, dan rekam medis tetap belum terhubung ke tabel klinis/keuangan; tidak boleh dianggap sebagai akses aktif.
