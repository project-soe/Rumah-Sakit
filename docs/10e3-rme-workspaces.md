# Phase 10E-3 — RME workspaces

## Hospital Admin: penugasan dokter
- Search patient identity by name or MR number through `search_patients_for_care_assignment`.
- This RPC returns only patient number, name, date of birth, and phone.
- Hospital Admin selects a verified doctor account and calls `assign_patient_care`.
- Existing assignments can be ended through `end_patient_care_assignment`.
- This administrative assignment workflow does not expose encounter or clinical note content.

## Doctor: RME workspace
- The doctor searches patient name or MR number. Patient RLS limits results to active care assignments of their verified doctor profile.
- The doctor opens longitudinal history through `get_patient_clinical_history`; each read is audited.
- The doctor can create an encounter, write a draft SOAP note, sign the note, and complete the encounter.
- Signed notes are immutable. A future addendum workflow is required for corrections.
- Clinical UI is rendered only when the account has clinical.records.read. Database RPC checks remain authoritative.

## Clinical content
SOAP fields:
- Subjective: keluhan/anamnesis.
- Objective: hasil pemeriksaan.
- Assessment: asesmen/diagnosis.
- Plan: rencana terapi/tindak lanjut.

This is a technical foundation only. Do not enter real patient data before compliance, hosting, security, backups, retention, and legal reviews are complete.
