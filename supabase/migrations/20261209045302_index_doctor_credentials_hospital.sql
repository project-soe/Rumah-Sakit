-- Aturan proyek: setiap tabel bertenant memiliki index yang diawali hospital_id.
-- Ditemukan oleh tes struktur (S7): doctor_credentials belum punya.
create index doctor_credentials_hospital_idx on public.doctor_credentials (hospital_id);
