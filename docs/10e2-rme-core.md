# Phase 10E-2 — RME core and patient care assignments

## Clinical access model
- A verified doctor account is linked to one active doctor profile per hospital.
- Hospital Admin may assign an existing patient to a verified doctor using an RPC. The admin can manage assignments but cannot read clinical notes or history.
- A doctor can search only patients with an active assignment to the doctor's verified profile.
- A doctor can read the patient's longitudinal history only while that assignment is active.
- Superadmin, anonymous users, cashiers, and ordinary staff have no clinical read/write bypass.

## RME model
- `patient_encounters`: outpatient, inpatient, emergency, or telemedicine encounter with open/completed/cancelled status.
- `clinical_notes`: one structured SOAP-style note per encounter: subjective, objective, assessment, and plan.
- Notes begin as draft. Signing locks the note; amendments require a future addendum workflow rather than editing signed content.
- A doctor may create encounters and notes only for patients actively assigned to their verified doctor profile.

## Audited access
- Clinical note table has no direct Data API grants.
- History is returned through `get_patient_clinical_history`, which records `history_viewed`.
- Create/update/sign/complete/assign/end-assignment operations record audit actions in a non-exposed private table.
- Audit data is not directly readable by API roles.

## RPCs
- `assign_patient_care`: Hospital Admin assigns a patient to a verified doctor.
- `end_patient_care_assignment`: Hospital Admin ends an assignment.
- `get_patient_clinical_history`: assigned verified doctor reads history and creates access audit.
- `create_patient_encounter`, `save_clinical_note`, `sign_clinical_note`, `complete_patient_encounter`: doctor-only encounter lifecycle.

## Scope and cautions
This is the RME authorization and data foundation, not a declaration of healthcare regulatory compliance. Do not use real patient data until hosting, backup/restore, access review, incident response, retention, legal/privacy, and regulatory obligations are assessed. Public registration remains disabled.
