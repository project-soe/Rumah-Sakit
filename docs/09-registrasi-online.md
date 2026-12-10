# Fase 9 — Pendaftaran Pasien Online

## Tujuan
Memungkinkan calon pasien mengajukan pendaftaran dari website rumah sakit, lalu petugas yang memiliki izin memproses permintaan tersebut. Pendaftaran online adalah permintaan kunjungan, bukan konfirmasi slot atau janji temu otomatis.

## Batas fase
Fase ini hanya mengumpulkan data minimum untuk permintaan pendaftaran:
- Nama lengkap, tanggal lahir, jenis kelamin, nomor telepon.
- Email dan alamat bersifat opsional.
- Poli/departemen, dokter (opsional), dan tanggal kunjungan yang diminta.
- Persetujuan pemrosesan data dengan versi pemberitahuan privasi yang tercatat.

Form publik tidak boleh meminta diagnosis, gejala rinci, obat, alergi, atau riwayat penyakit. Informasi klinis dicatat dokter pada modul RME terpisah.

## Keamanan
- Isolasi setiap baris dengan hospital_id.
- Tabel patient_registrations tidak memiliki akses langsung melalui Supabase Data API untuk anon maupun authenticated.
- Penulisan publik hanya melalui Supabase Edge Function yang memverifikasi Cloudflare Turnstile di server, memvalidasi rumah sakit aktif, pilihan poli/dokter, tanggal, consent, dan batas permintaan.
- Token pemeriksaan status dibuat acak, token mentah hanya dikirim satu kali, database hanya menyimpan hash.
- Akses inbox pendaftaran diberikan melalui permission khusus, bukan otomatis kepada Superadmin atau Hospital Admin.
- Data pendaftaran tidak boleh masuk ke bucket publik hospital-assets.
- Jangan gunakan data pasien nyata pada Supabase Free. Gunakan data sintetis sampai hosting, backup, lokasi pemrosesan, keamanan, dan kewajiban regulasi dinilai layak.

## Status implementasi
- [x] Skema pengaturan pendaftaran per rumah sakit (default nonaktif).
- [x] Skema data pendaftaran awal non-klinis dan isolasi tenant.
- [x] Tidak ada grant Data API langsung untuk tabel pendaftaran.
- [ ] Edge Function publik + verifikasi Turnstile + anti-abuse.
- [ ] Halaman formulir pendaftaran pada website tenant.
- [ ] Inbox pendaftaran dan permission petugas.
- [ ] Status check menggunakan token hash.
- [ ] Pengujian lintas-tenant dan alur browser end-to-end.

## Catatan
requested_visit_date adalah tanggal yang diminta pasien. Petugas harus meninjau dan mengonfirmasi ketersediaan jadwal secara terpisah. Jangan menampilkan permintaan sebagai janji temu yang sudah terkonfirmasi.
