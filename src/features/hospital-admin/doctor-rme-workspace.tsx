import { useEffect, useState } from 'react'
import { ClipboardList, FileText, Search, ShieldCheck, Stethoscope } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type AssignedPatient = {
  id: string
  patient_number: string
  full_name: string
  birth_date: string
  gender: string
  phone: string
}
type ClinicalNote = {
  id: string
  subjective: string
  objective: string
  assessment: string
  plan: string
  note_status: 'draft' | 'signed'
  signed_at: string | null
  created_at: string
  updated_at: string
}
type Encounter = {
  id: string
  visit_type: 'outpatient' | 'inpatient' | 'emergency' | 'telemedicine'
  encounter_status: 'open' | 'completed' | 'cancelled'
  started_at: string
  ended_at: string | null
  note: ClinicalNote | null
}
type NoteDraft = { subjective: string; objective: string; assessment: string; plan: string }

const emptyNote: NoteDraft = { subjective: '', objective: '', assessment: '', plan: '' }
const visitLabels = { outpatient: 'Rawat jalan', inpatient: 'Rawat inap', emergency: 'Gawat darurat', telemedicine: 'Telemedis' }

export function DoctorRmeWorkspace({ hospitalId, permissions }: { hospitalId: string; permissions: string[] }) {
  const canRead = permissions.includes('clinical.records.read')
  const canWrite = permissions.includes('clinical.records.write')
  const [query, setQuery] = useState('')
  const [patients, setPatients] = useState<AssignedPatient[]>([])
  const [selectedPatient, setSelectedPatient] = useState<AssignedPatient | null>(null)
  const [history, setHistory] = useState<Encounter[]>([])
  const [drafts, setDrafts] = useState<Record<string, NoteDraft>>({})
  const [visitType, setVisitType] = useState<Encounter['visit_type']>('outpatient')
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    const term = query.trim()
    if (!canRead || term.length < 2) {
      const timer = window.setTimeout(() => { setPatients([]); setLoading(false) }, 0)
      return () => { active = false; window.clearTimeout(timer) }
    }
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true)
        setError('')
        const pattern = `%${term}%`
        const [nameResult, numberResult] = await Promise.all([
          supabase.from('patients').select('id,patient_number,full_name,birth_date,gender,phone')
            .eq('hospital_id', hospitalId).ilike('full_name', pattern).order('full_name').limit(30),
          supabase.from('patients').select('id,patient_number,full_name,birth_date,gender,phone')
            .eq('hospital_id', hospitalId).ilike('patient_number', pattern).order('patient_number').limit(30),
        ])
        if (!active) return
        if (nameResult.error || numberResult.error) {
          setError('Pencarian pasien gagal. Pastikan penugasan aktif dan izin klinis tersedia.')
          setPatients([])
        } else {
          const merged = new Map<string, AssignedPatient>()
          for (const patient of [...(nameResult.data ?? []), ...(numberResult.data ?? [])]) merged.set(patient.id, patient as AssignedPatient)
          setPatients([...merged.values()].slice(0, 30))
        }
        setLoading(false)
      })()
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [canRead, hospitalId, query])

  if (!canRead) return null

  async function loadHistory(patient: AssignedPatient) {
    setHistoryLoading(true)
    setError('')
    const { data, error: historyError } = await supabase.rpc('get_patient_clinical_history', { p_patient_id: patient.id })
    setHistoryLoading(false)
    if (historyError) {
      setError(historyError.code === '42501'
        ? 'Akses riwayat ditolak. Pastikan pasien masih ditugaskan kepada akun dokter ini.'
        : 'Riwayat klinis gagal dimuat.')
      setHistory([])
      return
    }
    setHistory((data ?? []) as Encounter[])
    setDrafts({})
  }

  async function openPatient(patient: AssignedPatient) {
    setSelectedPatient(patient)
    setHistory([])
    setNotice('')
    await loadHistory(patient)
  }

  async function createEncounter() {
    if (!selectedPatient || !canWrite || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    const { error: createError } = await supabase.rpc('create_patient_encounter', {
      p_patient_id: selectedPatient.id,
      p_visit_type: visitType,
    })
    setBusy(false)
    if (createError) {
      setError('Kunjungan baru gagal dibuat. Pastikan penugasan pasien masih aktif.')
      return
    }
    setNotice('Kunjungan klinis berhasil dibuat. Lengkapi catatan SOAP sebelum menandatangani.')
    await loadHistory(selectedPatient)
  }

  function getDraft(encounter: Encounter): NoteDraft {
    if (drafts[encounter.id]) return drafts[encounter.id]
    if (encounter.note) return {
      subjective: encounter.note.subjective,
      objective: encounter.note.objective,
      assessment: encounter.note.assessment,
      plan: encounter.note.plan,
    }
    return emptyNote
  }

  function updateDraft(encounterId: string, field: keyof NoteDraft, value: string) {
    setDrafts((current) => ({ ...current, [encounterId]: { ...(current[encounterId] ?? emptyNote), [field]: value } }))
  }

  async function saveNote(encounter: Encounter) {
    if (!canWrite || busy || encounter.encounter_status !== 'open' || encounter.note?.note_status === 'signed') return
    const draft = getDraft(encounter)
    setBusy(true)
    setError('')
    setNotice('')
    const { error: saveError } = await supabase.rpc('save_clinical_note', {
      p_encounter_id: encounter.id,
      p_subjective: draft.subjective,
      p_objective: draft.objective,
      p_assessment: draft.assessment,
      p_plan: draft.plan,
    })
    setBusy(false)
    if (saveError) {
      setError('Catatan klinis gagal disimpan. Periksa status kunjungan dan kewenangan dokter.')
      return
    }
    setNotice('Draf catatan klinis berhasil disimpan.')
    if (selectedPatient) await loadHistory(selectedPatient)
  }

  async function signNote(encounter: Encounter) {
    if (!canWrite || busy || !encounter.note || encounter.note.note_status !== 'draft') return
    if (!window.confirm('Tandatangani catatan klinis? Catatan yang sudah ditandatangani tidak dapat diedit.')) return
    setBusy(true)
    setError('')
    const { error: signError } = await supabase.rpc('sign_clinical_note', { p_encounter_id: encounter.id })
    setBusy(false)
    if (signError) {
      setError('Catatan gagal ditandatangani. Simpan draf terlebih dahulu dan periksa kewenangan.')
      return
    }
    setNotice('Catatan berhasil ditandatangani dan dikunci.')
    if (selectedPatient) await loadHistory(selectedPatient)
  }

  async function completeEncounter(encounter: Encounter) {
    if (!canWrite || busy || encounter.encounter_status !== 'open') return
    if (!window.confirm('Selesaikan kunjungan ini?')) return
    setBusy(true)
    setError('')
    const { error: completeError } = await supabase.rpc('complete_patient_encounter', { p_encounter_id: encounter.id })
    setBusy(false)
    if (completeError) {
      setError('Kunjungan gagal diselesaikan.')
      return
    }
    setNotice('Kunjungan berhasil diselesaikan.')
    if (selectedPatient) await loadHistory(selectedPatient)
  }

  const field = (encounter: Encounter, key: keyof NoteDraft, label: string, hint: string) => (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <textarea
        rows={3}
        maxLength={12000}
        disabled={!canWrite || encounter.encounter_status !== 'open' || encounter.note?.note_status === 'signed'}
        value={getDraft(encounter)[key]}
        onChange={(event) => updateDraft(encounter.id, key, event.target.value)}
        placeholder={hint}
        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal leading-6 outline-none focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-500"
      />
    </label>
  )

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-100 p-5 sm:p-6">
        <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Stethoscope className="size-5" /></span><div><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">Khusus dokter terverifikasi</p><h2 className="mt-1 text-xl font-semibold text-slate-900">Rekam Medis Elektronik</h2></div></div>
        <p className="mt-3 text-sm leading-6 text-slate-500">Pencarian dan riwayat hanya tersedia untuk pasien yang sedang ditugaskan kepada profil dokter Anda. Setiap pembukaan riwayat dicatat.</p>
      </header>
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(260px,.8fr)_minmax(0,1.5fr)]">
        <aside className="space-y-3">
          <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="size-4 text-slate-400" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nama atau nomor RM..." className="min-w-0 flex-1 text-sm outline-none" /></label>
          <p className="text-xs text-slate-400">Hanya pasien dengan penugasan aktif yang akan muncul.</p>
          {loading && <p className="text-sm text-slate-500">Mencari pasien...</p>}
          {patients.map((patient) => <button key={patient.id} type="button" onClick={() => void openPatient(patient)} className={`block w-full rounded-xl border p-3 text-left ${selectedPatient?.id === patient.id ? 'border-teal-400 bg-teal-50' : 'border-slate-200 hover:border-slate-300'}`}><span className="block font-semibold text-slate-900">{patient.full_name}</span><span className="mt-1 block text-xs text-slate-500">RM {patient.patient_number} · {patient.birth_date}</span></button>)}
          {!loading && query.trim().length >= 2 && patients.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Tidak ada pasien dalam penugasan aktif.</p>}
        </aside>
        <div className="min-w-0 space-y-4">
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {notice && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}
          {selectedPatient ? (
            <>
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Pasien terpilih</p><h3 className="mt-1 text-lg font-semibold text-slate-900">{selectedPatient.full_name}</h3><p className="mt-1 font-mono text-xs text-slate-500">RM {selectedPatient.patient_number}</p><p className="mt-2 text-xs text-slate-500">Tanggal lahir {selectedPatient.birth_date} · {selectedPatient.gender} · {selectedPatient.phone}</p></div>
              {canWrite && <div className="flex flex-col gap-2 rounded-xl border border-teal-100 bg-teal-50/40 p-4 sm:flex-row sm:items-end"><label className="flex-1 text-sm font-medium text-slate-700">Jenis kunjungan<select value={visitType} onChange={(event) => setVisitType(event.target.value as Encounter['visit_type'])} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="outpatient">Rawat jalan</option><option value="inpatient">Rawat inap</option><option value="emergency">Gawat darurat</option><option value="telemedicine">Telemedis</option></select></label><button type="button" onClick={() => void createEncounter()} disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50"><ClipboardList className="size-4" /> Buat kunjungan</button></div>}
              {historyLoading ? <p className="py-8 text-center text-sm text-slate-500">Memuat riwayat medis...</p> : history.length === 0 ? <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center"><FileText className="mx-auto size-8 text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-700">Belum ada riwayat kunjungan</p><p className="mt-1 text-xs text-slate-500">Kunjungan baru dapat dibuat setelah pasien ditugaskan.</p></div> : <div className="space-y-4"><h3 className="font-semibold text-slate-900">Riwayat kunjungan ({history.length})</h3>{history.map((encounter) => <article key={encounter.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-slate-900">{visitLabels[encounter.visit_type]}</p><p className="mt-1 text-xs text-slate-500">{new Date(encounter.started_at).toLocaleString('id-ID')}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${encounter.encounter_status === 'open' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{encounter.encounter_status === 'open' ? 'Berlangsung' : encounter.encounter_status === 'completed' ? 'Selesai' : 'Dibatalkan'}</span></div>
                {encounter.note?.note_status === 'signed' && <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700"><ShieldCheck className="size-3.5" /> Ditandatangani {encounter.note.signed_at ? new Date(encounter.note.signed_at).toLocaleString('id-ID') : ''}</p>}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">{field(encounter,'subjective','Subjective / Anamnesis','Keluhan dan riwayat yang relevan...')}{field(encounter,'objective','Objective / Pemeriksaan','Temuan pemeriksaan fisik dan penunjang...')}{field(encounter,'assessment','Assessment / Diagnosis','Asesmen klinis dan diagnosis...')}{field(encounter,'plan','Plan / Rencana','Rencana terapi dan tindak lanjut...')}</div>
                {canWrite && encounter.encounter_status === 'open' && <div className="mt-4 flex flex-wrap justify-end gap-2">{encounter.note?.note_status !== 'signed' && <button type="button" onClick={() => void saveNote(encounter)} disabled={busy} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">Simpan draf</button>}{encounter.note?.note_status === 'draft' && <button type="button" onClick={() => void signNote(encounter)} disabled={busy} className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Tandatangani catatan</button>}{encounter.note?.note_status === 'signed' && <button type="button" onClick={() => void completeEncounter(encounter)} disabled={busy} className="rounded-lg bg-[#123b46] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Selesaikan kunjungan</button>}</div>}
              </article>)}</div>}
            </>
          ) : <div className="flex min-h-72 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center"><ShieldCheck className="size-9 text-slate-300" /><p className="mt-3 font-semibold text-slate-800">Pilih pasien yang ditugaskan</p><p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">Riwayat medis tidak ditampilkan kepada kasir, Hospital Admin, Superadmin, atau staf tanpa verifikasi dokter.</p></div>}
        </div>
      </div>
    </section>
  )
}
