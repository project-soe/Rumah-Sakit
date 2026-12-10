# Phase 9F — Workspace staf dan inbox pendaftaran

Anggota dengan role `hospital_staff` diarahkan ke `/staff` setelah login. Workspace ini tidak memberi akses hanya berdasarkan keanggotaan:
- `registration.read` atau `registration.manage` diperlukan untuk membaca antrean.
- `registration.manage` diperlukan untuk mengubah status menjadi ditinjau atau dibatalkan.
- Akses dibatasi oleh `hospital_id` dan RLS di database.
- Pengguna tanpa izin melihat halaman penjelasan tanpa data pasien.

Inbox hanya menampilkan data pendaftaran awal non-klinis. Fitur ini belum menampilkan master pasien, rekam medis, diagnosis, resep, atau riwayat penyakit. Status `scheduled` belum dapat ditetapkan melalui inbox ini karena modul janji temu/konfirmasi jadwal belum tersedia.
