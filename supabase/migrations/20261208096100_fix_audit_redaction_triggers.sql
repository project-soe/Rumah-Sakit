-- Perbaikan: daftar kolom yang disamarkan pada trigger audit bergeser satu tabel.
-- str_number harus disamarkan pada doctor_credentials, bukan doctor_schedules.
drop trigger audit_row_change on public.doctor_schedules;
create trigger audit_row_change after insert or update or delete on public.doctor_schedules
  for each row execute function public.audit_row_change();

drop trigger audit_row_change on public.doctor_credentials;
create trigger audit_row_change after insert or update or delete on public.doctor_credentials
  for each row execute function public.audit_row_change('str_number');
