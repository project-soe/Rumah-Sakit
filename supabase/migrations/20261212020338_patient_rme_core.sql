-- Phase 10E-2: patient care assignment and audited RME core.
-- Clinical history is only readable through an audited RPC by the verified doctor
-- currently assigned to the patient. Hospital Admin manages assignments but cannot
-- read clinical content. Superadmin and public roles receive no clinical access.

create table public.patient_care_assignments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  patient_id uuid not null,
  doctor_id uuid not null,
  assignment_status text not null default 'active'
    check (assignment_status in ('active', 'ended')),
  assigned_by uuid not null references auth.users(id) on delete restrict,
  assigned_at timestamptz not null default now(),
  ended_by uuid references auth.users(id) on delete restrict,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint patient_care_assignments_patient_fk
    foreign key (patient_id, hospital_id)
    references public.patients(id, hospital_id) on delete restrict,
  constraint patient_care_assignments_doctor_fk
    foreign key (doctor_id, hospital_id)
    references public.doctors(id, hospital_id) on delete restrict,
  constraint patient_care_assignments_state_check check (
    (assignment_status = 'active' and ended_by is null and ended_at is null)
    or (assignment_status = 'ended' and ended_by is not null and ended_at is not null)
  )
);

create unique index patient_care_assignments_one_active_doctor
  on public.patient_care_assignments (hospital_id, patient_id, doctor_id)
  where assignment_status = 'active';
create index patient_care_assignments_doctor_active
  on public.patient_care_assignments (hospital_id, doctor_id, patient_id)
  where assignment_status = 'active';
create index patient_care_assignments_patient_active
  on public.patient_care_assignments (hospital_id, patient_id)
  where assignment_status = 'active';

alter table public.patient_care_assignments enable row level security;
revoke all on table public.patient_care_assignments from public, anon, authenticated;
grant select on table public.patient_care_assignments to authenticated;

create policy patient_care_assignments_select_admin_or_assigned_doctor
  on public.patient_care_assignments
  for select to authenticated
  using (
    public.is_hospital_admin(hospital_id)
    or exists (
      select 1 from public.hospital_doctor_accounts da
      where da.hospital_id = patient_care_assignments.hospital_id
        and da.doctor_id = patient_care_assignments.doctor_id
        and da.user_id = (select auth.uid())
        and da.verification_status = 'verified'
        and public.has_hospital_permission(patient_care_assignments.hospital_id, 'clinical.records.read')
    )
  );

create table public.patient_encounters (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  patient_id uuid not null,
  doctor_id uuid not null,
  visit_type text not null default 'outpatient'
    check (visit_type in ('outpatient', 'inpatient', 'emergency', 'telemedicine')),
  encounter_status text not null default 'open'
    check (encounter_status in ('open', 'completed', 'cancelled')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint patient_encounters_patient_fk
    foreign key (patient_id, hospital_id)
    references public.patients(id, hospital_id) on delete restrict,
  constraint patient_encounters_doctor_fk
    foreign key (doctor_id, hospital_id)
    references public.doctors(id, hospital_id) on delete restrict,
  constraint patient_encounters_id_hospital_unique unique (id, hospital_id),
  constraint patient_encounters_state_check check (
    (encounter_status = 'open' and ended_at is null)
    or (encounter_status in ('completed', 'cancelled') and ended_at is not null)
  )
);

create index patient_encounters_patient_timeline
  on public.patient_encounters (hospital_id, patient_id, started_at desc);
create index patient_encounters_doctor_timeline
  on public.patient_encounters (hospital_id, doctor_id, started_at desc);

alter table public.patient_encounters enable row level security;
revoke all on table public.patient_encounters from public, anon, authenticated;
-- Encounter metadata is returned only by the audited history RPC; no direct SELECT grant.

create policy patient_encounters_select_assigned_doctor
  on public.patient_encounters
  for select to authenticated
  using (
    public.has_hospital_permission(hospital_id, 'clinical.records.read')
    and exists (
      select 1
      from public.hospital_doctor_accounts da
      join public.patient_care_assignments ca
        on ca.hospital_id = da.hospital_id
       and ca.doctor_id = da.doctor_id
       and ca.patient_id = patient_encounters.patient_id
       and ca.assignment_status = 'active'
      where da.hospital_id = patient_encounters.hospital_id
        and da.user_id = (select auth.uid())
        and da.doctor_id = patient_encounters.doctor_id
        and da.verification_status = 'verified'
    )
  );

create table public.clinical_notes (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  encounter_id uuid not null,
  subjective text not null default '',
  objective text not null default '',
  assessment text not null default '',
  plan text not null default '',
  note_status text not null default 'draft'
    check (note_status in ('draft', 'signed')),
  authored_by uuid not null references auth.users(id) on delete restrict,
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clinical_notes_one_per_encounter unique (encounter_id),
  constraint clinical_notes_encounter_fk
    foreign key (encounter_id, hospital_id)
    references public.patient_encounters(id, hospital_id) on delete restrict,
  constraint clinical_notes_signature_check check (
    (note_status = 'draft' and signed_at is null)
    or (note_status = 'signed' and signed_at is not null)
  ),
  constraint clinical_notes_text_limits check (
    char_length(subjective) <= 12000
    and char_length(objective) <= 12000
    and char_length(assessment) <= 12000
    and char_length(plan) <= 12000
  )
);

alter table public.clinical_notes enable row level security;
revoke all on table public.clinical_notes from public, anon, authenticated;
-- No direct SELECT/INSERT/UPDATE grants. RME content is accessed only through audited RPCs.

create table private.clinical_record_access_audit (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals(id) on delete restrict,
  patient_id uuid not null,
  encounter_id uuid,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in (
    'history_viewed', 'encounter_created', 'note_created',
    'note_updated', 'note_signed', 'encounter_completed',
    'patient_assigned', 'assignment_ended'
  )),
  created_at timestamptz not null default now(),
  constraint clinical_record_access_audit_patient_fk
    foreign key (patient_id, hospital_id)
    references public.patients(id, hospital_id) on delete restrict,
  constraint clinical_record_access_audit_encounter_fk
    foreign key (encounter_id, hospital_id)
    references public.patient_encounters(id, hospital_id) on delete restrict
);

alter table private.clinical_record_access_audit enable row level security;
revoke all on table private.clinical_record_access_audit from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

-- Restrict patient identity search for verified doctors to patients currently assigned to them.
drop policy if exists patients_select_identity_permission on public.patients;
create policy patients_select_identity_permission
  on public.patients
  for select to authenticated
  using (
    (
      (
        public.has_hospital_permission(hospital_id, 'patient.identity.read')
        and not exists (
          select 1 from public.hospital_doctor_accounts da
          where da.hospital_id = patients.hospital_id
            and da.user_id = (select auth.uid())
            and da.verification_status = 'verified'
        )
      )
      or public.has_hospital_permission(hospital_id, 'patient.identity.manage')
      or public.has_hospital_permission(hospital_id, 'billing.read')
      or public.has_hospital_permission(hospital_id, 'billing.manage')
    )
    or (
      public.has_hospital_permission(hospital_id, 'clinical.records.read')
      and exists (
        select 1
        from public.hospital_doctor_accounts da
        join public.patient_care_assignments ca
          on ca.hospital_id = da.hospital_id
         and ca.doctor_id = da.doctor_id
         and ca.patient_id = patients.id
         and ca.assignment_status = 'active'
        where da.hospital_id = patients.hospital_id
          and da.user_id = (select auth.uid())
          and da.verification_status = 'verified'
      )
    )
  );

create or replace function public.assign_patient_care(
  p_hospital_id uuid,
  p_patient_id uuid,
  p_doctor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_assignment_id uuid;
begin
  if v_actor is null
     or not public.is_hospital_admin(p_hospital_id)
     or public.is_superadmin() then
    raise exception 'Only Hospital Admin can assign a treating doctor'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.patients p
    where p.id = p_patient_id and p.hospital_id = p_hospital_id
  ) then
    raise exception 'Patient not found in this hospital' using errcode = 'P0002';
  end if;

  if not exists (
    select 1
    from public.doctors d
    join public.hospital_doctor_accounts da
      on da.hospital_id = d.hospital_id and da.doctor_id = d.id
    join public.hospital_members hm
      on hm.hospital_id = da.hospital_id and hm.user_id = da.user_id
    join public.profiles pr on pr.id = da.user_id
    where d.id = p_doctor_id
      and d.hospital_id = p_hospital_id
      and d.is_active
      and d.deleted_at is null
      and da.verification_status = 'verified'
      and hm.is_active
      and hm.role = 'hospital_staff'
      and pr.is_active
    ) then
    raise exception 'Doctor account must be verified and active'
      using errcode = '42501';
  end if;

  insert into public.patient_care_assignments (
    hospital_id, patient_id, doctor_id, assigned_by
  )
  values (p_hospital_id, p_patient_id, p_doctor_id, v_actor)
  on conflict (hospital_id, patient_id, doctor_id) where assignment_status = 'active'
  do update set assigned_by = excluded.assigned_by, assigned_at = now(), updated_at = now()
  returning id into v_assignment_id;

  insert into private.clinical_record_access_audit (
    hospital_id, patient_id, actor_user_id, action
  ) values (p_hospital_id, p_patient_id, v_actor, 'patient_assigned');

  return v_assignment_id;
end;
$function$;

revoke all on function public.assign_patient_care(uuid, uuid, uuid) from public, anon;
grant execute on function public.assign_patient_care(uuid, uuid, uuid) to authenticated;

create or replace function public.end_patient_care_assignment(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_assignment public.patient_care_assignments%rowtype;
begin
  select * into v_assignment
  from public.patient_care_assignments
  where id = p_assignment_id
  for update;

  if not found then
    raise exception 'Assignment not found' using errcode = 'P0002';
  end if;

  if v_actor is null
     or not public.is_hospital_admin(v_assignment.hospital_id)
     or public.is_superadmin() then
    raise exception 'Only Hospital Admin can end a patient care assignment'
      using errcode = '42501';
  end if;

  if v_assignment.assignment_status <> 'active' then
    raise exception 'Assignment is already ended' using errcode = '22023';
  end if;

  update public.patient_care_assignments
     set assignment_status = 'ended',
         ended_by = v_actor,
         ended_at = now(),
         updated_at = now()
   where id = p_assignment_id;

  insert into private.clinical_record_access_audit (
    hospital_id, patient_id, actor_user_id, action
  ) values (v_assignment.hospital_id, v_assignment.patient_id, v_actor, 'assignment_ended');
end;
$function$;

revoke all on function public.end_patient_care_assignment(uuid) from public, anon;
grant execute on function public.end_patient_care_assignment(uuid) to authenticated;

create or replace function public.get_patient_clinical_history(p_patient_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_hospital_id uuid;
  v_doctor_id uuid;
  v_history jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select p.hospital_id into v_hospital_id
  from public.patients p where p.id = p_patient_id;

  if v_hospital_id is null then
    raise exception 'Patient not found' using errcode = 'P0002';
  end if;

  if not public.has_hospital_permission(v_hospital_id, 'clinical.records.read') then
    raise exception 'Clinical read permission required' using errcode = '42501';
  end if;

  select da.doctor_id into v_doctor_id
  from public.hospital_doctor_accounts da
  join public.hospital_members hm
    on hm.hospital_id = da.hospital_id and hm.user_id = da.user_id
  join public.doctors d
    on d.hospital_id = da.hospital_id and d.id = da.doctor_id
  where da.hospital_id = v_hospital_id
    and da.user_id = v_actor
    and da.verification_status = 'verified'
    and hm.is_active
    and hm.role = 'hospital_staff'
    and d.is_active
    and d.deleted_at is null;

  if v_doctor_id is null or not exists (
    select 1 from public.patient_care_assignments ca
    where ca.hospital_id = v_hospital_id
      and ca.patient_id = p_patient_id
      and ca.doctor_id = v_doctor_id
      and ca.assignment_status = 'active'
  ) then
    raise exception 'Patient is not currently assigned to this doctor'
      using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'visit_type', e.visit_type,
      'encounter_status', e.encounter_status,
      'started_at', e.started_at,
      'ended_at', e.ended_at,
      'doctor_id', e.doctor_id,
      'note', case when n.id is null then null else jsonb_build_object(
        'id', n.id,
        'subjective', n.subjective,
        'objective', n.objective,
        'assessment', n.assessment,
        'plan', n.plan,
        'note_status', n.note_status,
        'signed_at', n.signed_at,
        'created_at', n.created_at,
        'updated_at', n.updated_at
      ) end
    ) order by e.started_at desc
  ), '[]'::jsonb)
  into v_history
  from public.patient_encounters e
  left join public.clinical_notes n
    on n.encounter_id = e.id and n.hospital_id = e.hospital_id
  where e.hospital_id = v_hospital_id
    and e.patient_id = p_patient_id;

  insert into private.clinical_record_access_audit (
    hospital_id, patient_id, actor_user_id, action
  ) values (v_hospital_id, p_patient_id, v_actor, 'history_viewed');

  return v_history;
end;
$function$;

revoke all on function public.get_patient_clinical_history(uuid) from public, anon;
grant execute on function public.get_patient_clinical_history(uuid) to authenticated;

create or replace function public.create_patient_encounter(
  p_patient_id uuid,
  p_visit_type text default 'outpatient'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_hospital_id uuid;
  v_doctor_id uuid;
  v_encounter_id uuid;
begin
  select p.hospital_id into v_hospital_id
  from public.patients p where p.id = p_patient_id;

  if v_actor is null or v_hospital_id is null
     or not public.has_hospital_permission(v_hospital_id, 'clinical.records.write') then
    raise exception 'Clinical write permission required' using errcode = '42501';
  end if;

  if p_visit_type not in ('outpatient', 'inpatient', 'emergency', 'telemedicine') then
    raise exception 'Invalid encounter type' using errcode = '22023';
  end if;

  select da.doctor_id into v_doctor_id
  from public.hospital_doctor_accounts da
  join public.hospital_members hm
    on hm.hospital_id = da.hospital_id and hm.user_id = da.user_id
  join public.doctors d
    on d.hospital_id = da.hospital_id and d.id = da.doctor_id
  where da.hospital_id = v_hospital_id
    and da.user_id = v_actor
    and da.verification_status = 'verified'
    and hm.is_active and hm.role = 'hospital_staff'
    and d.is_active and d.deleted_at is null;

  if v_doctor_id is null or not exists (
    select 1 from public.patient_care_assignments ca
    where ca.hospital_id = v_hospital_id
      and ca.patient_id = p_patient_id
      and ca.doctor_id = v_doctor_id
      and ca.assignment_status = 'active'
  ) then
    raise exception 'Patient is not currently assigned to this doctor'
      using errcode = '42501';
  end if;

  insert into public.patient_encounters (
    hospital_id, patient_id, doctor_id, visit_type, created_by
  ) values (
    v_hospital_id, p_patient_id, v_doctor_id, p_visit_type, v_actor
  ) returning id into v_encounter_id;

  insert into private.clinical_record_access_audit (
    hospital_id, patient_id, encounter_id, actor_user_id, action
  ) values (v_hospital_id, p_patient_id, v_encounter_id, v_actor, 'encounter_created');

  return v_encounter_id;
end;
$function$;

revoke all on function public.create_patient_encounter(uuid, text) from public, anon;
grant execute on function public.create_patient_encounter(uuid, text) to authenticated;

create or replace function public.save_clinical_note(
  p_encounter_id uuid,
  p_subjective text,
  p_objective text,
  p_assessment text,
  p_plan text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_encounter public.patient_encounters%rowtype;
  v_note_id uuid;
  v_action text;
begin
  select * into v_encounter
  from public.patient_encounters
  where id = p_encounter_id
  for update;

  if not found or v_actor is null then
    raise exception 'Encounter not found' using errcode = 'P0002';
  end if;

  if not public.has_hospital_permission(v_encounter.hospital_id, 'clinical.records.write')
     or v_encounter.encounter_status <> 'open'
     or not exists (
       select 1 from public.hospital_doctor_accounts da
       where da.hospital_id = v_encounter.hospital_id
         and da.doctor_id = v_encounter.doctor_id
         and da.user_id = v_actor
         and da.verification_status = 'verified'
     )
     or not exists (
       select 1 from public.patient_care_assignments ca
       where ca.hospital_id = v_encounter.hospital_id
         and ca.patient_id = v_encounter.patient_id
         and ca.doctor_id = v_encounter.doctor_id
         and ca.assignment_status = 'active'
     ) then
    raise exception 'Only the assigned verified doctor can write this encounter'
      using errcode = '42501';
  end if;

  if length(coalesce(p_subjective, '')) > 12000
     or length(coalesce(p_objective, '')) > 12000
     or length(coalesce(p_assessment, '')) > 12000
     or length(coalesce(p_plan, '')) > 12000 then
    raise exception 'Clinical note field exceeds 12000 characters'
      using errcode = '22001';
  end if;

  select id into v_note_id
  from public.clinical_notes
  where encounter_id = p_encounter_id
  for update;

  if found then
    if exists (select 1 from public.clinical_notes where id = v_note_id and note_status = 'signed') then
      raise exception 'Signed notes are immutable' using errcode = '55000';
    end if;

    update public.clinical_notes
       set subjective = coalesce(p_subjective, ''),
           objective = coalesce(p_objective, ''),
           assessment = coalesce(p_assessment, ''),
           plan = coalesce(p_plan, ''),
           updated_at = now()
     where id = v_note_id;
    v_action := 'note_updated';
  else
    insert into public.clinical_notes (
      hospital_id, encounter_id, subjective, objective, assessment, plan, authored_by
    ) values (
      v_encounter.hospital_id, p_encounter_id,
      coalesce(p_subjective, ''), coalesce(p_objective, ''),
      coalesce(p_assessment, ''), coalesce(p_plan, ''), v_actor
    ) returning id into v_note_id;
    v_action := 'note_created';
  end if;

  insert into private.clinical_record_access_audit (
    hospital_id, patient_id, encounter_id, actor_user_id, action
  ) values (v_encounter.hospital_id, v_encounter.patient_id, p_encounter_id, v_actor, v_action);

  return v_note_id;
end;
$function$;

revoke all on function public.save_clinical_note(uuid, text, text, text, text) from public, anon;
grant execute on function public.save_clinical_note(uuid, text, text, text, text) to authenticated;

create or replace function public.sign_clinical_note(p_encounter_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_encounter public.patient_encounters%rowtype;
  v_note_id uuid;
begin
  select * into v_encounter from public.patient_encounters
  where id = p_encounter_id for update;

  if not found or v_actor is null
     or not public.has_hospital_permission(v_encounter.hospital_id, 'clinical.records.write')
     or v_encounter.encounter_status <> 'open'
     or not exists (
       select 1 from public.hospital_doctor_accounts da
       where da.hospital_id = v_encounter.hospital_id
         and da.doctor_id = v_encounter.doctor_id
         and da.user_id = v_actor
         and da.verification_status = 'verified'
     )
     or not exists (
       select 1 from public.patient_care_assignments ca
       where ca.hospital_id = v_encounter.hospital_id
         and ca.patient_id = v_encounter.patient_id
         and ca.doctor_id = v_encounter.doctor_id
         and ca.assignment_status = 'active'
     ) then
    raise exception 'Only the assigned verified doctor can sign this note'
      using errcode = '42501';
  end if;

  update public.clinical_notes
     set note_status = 'signed', signed_at = now(), updated_at = now()
   where encounter_id = p_encounter_id
     and hospital_id = v_encounter.hospital_id
     and authored_by = v_actor
     and note_status = 'draft'
  returning id into v_note_id;

  if v_note_id is null then
    raise exception 'Draft clinical note not found' using errcode = 'P0002';
  end if;

  insert into private.clinical_record_access_audit (
    hospital_id, patient_id, encounter_id, actor_user_id, action
  ) values (v_encounter.hospital_id, v_encounter.patient_id, p_encounter_id, v_actor, 'note_signed');
end;
$function$;

revoke all on function public.sign_clinical_note(uuid) from public, anon;
grant execute on function public.sign_clinical_note(uuid) to authenticated;

create or replace function public.complete_patient_encounter(p_encounter_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_encounter public.patient_encounters%rowtype;
begin
  select * into v_encounter from public.patient_encounters
  where id = p_encounter_id for update;

  if not found or v_actor is null
     or not public.has_hospital_permission(v_encounter.hospital_id, 'clinical.records.write')
     or v_encounter.encounter_status <> 'open'
     or not exists (
       select 1 from public.hospital_doctor_accounts da
       where da.hospital_id = v_encounter.hospital_id
         and da.doctor_id = v_encounter.doctor_id
         and da.user_id = v_actor
         and da.verification_status = 'verified'
     )
     or not exists (
       select 1 from public.patient_care_assignments ca
       where ca.hospital_id = v_encounter.hospital_id
         and ca.patient_id = v_encounter.patient_id
         and ca.doctor_id = v_encounter.doctor_id
         and ca.assignment_status = 'active'
     ) then
    raise exception 'Only the assigned verified doctor can complete this encounter'
      using errcode = '42501';
  end if;

  update public.patient_encounters
     set encounter_status = 'completed', ended_at = now(), updated_at = now()
   where id = p_encounter_id;

  insert into private.clinical_record_access_audit (
    hospital_id, patient_id, encounter_id, actor_user_id, action
  ) values (v_encounter.hospital_id, v_encounter.patient_id, p_encounter_id, v_actor, 'encounter_completed');
end;
$function$;

revoke all on function public.complete_patient_encounter(uuid) from public, anon;
grant execute on function public.complete_patient_encounter(uuid) to authenticated;

comment on table public.patient_care_assignments is
  'Explicit patient-to-doctor assignment. Hospital Admin can manage assignment but has no permission to read clinical content.';
comment on table public.patient_encounters is
  'Tenant-scoped clinical encounters. Read access is restricted to the currently assigned verified doctor.';
comment on table public.clinical_notes is
  'Structured SOAP-style clinical note. Direct Data API access is revoked; use audited RPCs.';
comment on table private.clinical_record_access_audit is
  'Private audit trail for clinical history views, note creation/signing, encounter changes, and patient assignment.';
comment on function public.get_patient_clinical_history(uuid) is
  'Audited clinical history read. Requires verified doctor, clinical.records.read, and active patient assignment.';
