import { useEffect, useMemo, useState } from 'react'
import { Search, UserRoundCheck, UserRoundX, ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type PatientOption = { id: string; patient_number: string; full_name: string; birth_date: string; phone: string }
type DoctorOption = { id: string; full_name: string; academic_title: string | null }
type DoctorAccount = { doctor_id: string; user_id: string; verification_status: 'verified' | 'revoked' }
type Assignment = { id: string; doctor_id: string; assigned_at: string }

export function HospitalPatientCareAssignmentManager({ hospitalId }: { hospitalId: string }) {
  const [query, setQuery] = useState('')
  const [patients, setPatients] = useState<PatientOption[]>([])
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null)
  const [doctors, setDoctors] = useState<DoctorOption[]>([])
  const [verifiedDoctorIds, setVerifiedDoctorIds] = useState<string[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [doctorId, setDoctorId] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    void Promise.all([
      supabase.from('doctors').select('id,full_name,academic_title').eq('hospital_id', hospitalId).eq('is_active', true).is('deleted_at', null).order('full_name'),
      supabase.from('hospital_doctor_accounts').select('doctor_id,verification_status').eq('hospital_id', hospitalId).eq('verification_status', 'verified'),
    ]).then(([doctorResult, accountResult]) => {
      if (!active) return
      if (doctorResult.error || accountResult.error) {
        setError('Daftar dokter terverifikasi gagal dimuat.')
        return
      }
      setDoctors((doctorResult.data ?? []) as DoctorOption[])
      setVerifiedDoctorIds((accountResult.data ?? []).map((item) => item.doctor_id))
    })
    return () => { active = false }
  }, [hospitalId])

  useEffect(() => {
    let active = true
    const term = query.trim()
    if (term.length < 2) {
      const timer = window.setTimeout(() => { setPatients([]); setLoading(false) }, 0)
      return () => { active = false; window.clearTimeout(timer) }
    }
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true)
        setError('')
        const { data, error: searchError } = await supabase.rpc('search_patients_for_care_assignment', {
          p_hospital_id: hospitalId,
          p_query: term,
        })
        if (!active) return
        if (searchError) {
          setError('Pencarian pasien gagal. Pastikan Anda Hospital Admin.')
          setPatients([])
        } else {
          setPatients((data ?? []) as PatientOption[])
        }
        setLoading(false)
      })()
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [hospitalId, query])

  const availableDoctors = useMemo(
    () => doctors.filter((doctor) => verifiedDoctorIds.includes(doctor.id)),
    [doctors, verifiedDoctorIds],
  )

  async function selectPatient(patient: PatientOption) {
    setSelectedPatient(patient)
    setAssignments([])
    setNotice('')
    setError('')
    const { data, error: assignmentError } = await supabase
      .from('patient_care_assignments')
      .select('id,doctor_id,assigned_at')
      .eq('hospital_id', hospitalId)
      .eq('patient_id', patient.id)
      .eq('assignment_status', 'active')
      .order('assigned_at', { ascending: false })
    if (assignmentError) setError('Penugasan dokter pasien gagal dimuat.')
    else setAssignments((data ?? []) as Assignment[])
  }

  async function assignDoctor() {
    if (!selectedPatient || !doctorId || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    const { error: assignError } = await supabase.rpc('assign_patient_care', {
      p_hospital_id: hospitalId,
      p_patient_id: selectedPatient.id,
      p_doctor_id: doctorId,
    })
    setSaving(false)
    if (assignError) {
      setError(assignError.message.includes('verified')
        ? 'Akun dokter belum terverifikasi atau tidak aktif.'
        : 'Penugasan dokter gagal. Periksa status rumah sakit dan hak akses.')
      return
    }
    setDoctorId('')
    setNotice('Dokter berhasil ditugaskan. Dokter kini dapat membuka riwayat pasien sesuai kewenangannya.')
    await selectPatient(selectedPatient)
  }

  async function endAssignment(assignment: Assignment) {
    if (saving || !window.confirm('Akhiri penugasan dokter ini? Akses dokter ke riwayat pasien akan dihentikan.')) return
    setSaving(true)
    setError('')
    const { error: endError } = await supabase.rpc('end_patient_care_assignment', { p_assignment_id: assignment.id })
    setSaving(false)
    if (endError) {
      setError('Penugasan gagal diakhiri.')
      return
    }
    setNotice('Penugasan berhasil diakhiri dan akses riwayat melalui penugasan ini dihentikan.')
    if (selectedPatient) await selectPatient(selectedPatient)
  }

  const doctorName = (id: string) => {
    const doctor = doctors.find((item) => item.id === id)
    return doctor ? `${doctor.academic_title ? `${doctor.academic_title} ` : ''}${doctor.full_name}` : 'Dokter tidak tersedia'
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-100 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">Penugasan layanan klinis</p>
        <h2 className="mt-2 text-xl font-semibold text-slate-900">Penugasan dokter ke pasien</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">Hospital Admin mengatur dokter penanggung jawab berdasarkan kebutuhan layanan. Pengaturan ini tidak memberikan akses untuk membaca catatan atau riwayat medis.</p>
      </header>
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3">
            <Search className="size-4 text-slate-400" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nama atau nomor RM..." className="min-w-0 flex-1 text-sm outline-none" />
          </label>
          <p className="text-xs text-slate-400">Masukkan minimal 2 karakter. Hasil hanya berisi identitas dasar pasien.</p>
          {loading && <p className="text-sm text-slate-500">Mencari pasien...</p>}
          {patients.map((patient) => (
            <button key={patient.id} type="button" onClick={() => void selectPatient(patient)} className={`block w-full rounded-xl border p-3 text-left transition ${selectedPatient?.id === patient.id ? 'border-teal-400 bg-teal-50' : 'border-slate-200 hover:border-slate-300'}`}>
              <span className="block font-semibold text-slate-900">{patient.full_name}</span>
              <span className="mt-1 block text-xs text-slate-500">RM {patient.patient_number} · {patient.birth_date} · {patient.phone}</span>
            </button>
          ))}
          {!loading && query.trim().length >= 2 && patients.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">Pasien tidak ditemukan.</p>}
        </div>
        <div className="space-y-4">
          {selectedPatient ? (
            <>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Pasien terpilih</p>
                <p className="mt-1 font-semibold text-slate-900">{selectedPatient.full_name}</p>
                <p className="mt-1 font-mono text-xs text-slate-500">RM {selectedPatient.patient_number}</p>
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-slate-700">Dokter terverifikasi</span>
                <select value={doctorId} onChange={(event) => setDoctorId(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
                  <option value="">Pilih dokter penanggung jawab</option>
                  {availableDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.academic_title ? `${doctor.academic_title} ` : ''}{doctor.full_name}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => void assignDoctor()} disabled={saving || !doctorId} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50">
                <UserRoundCheck className="size-4" /> {saving ? 'Memproses...' : 'Tugaskan dokter'}
              </button>
              <div className="border-t border-slate-100 pt-4">
                <h3 className="font-semibold text-slate-900">Dokter aktif ({assignments.length})</h3>
                <div className="mt-3 space-y-2">
                  {assignments.map((assignment) => (
                    <div key={assignment.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                      <div className="min-w-0"><p className="text-sm font-medium text-slate-800">{doctorName(assignment.doctor_id)}</p><p className="mt-1 text-xs text-slate-400">Ditugaskan {new Date(assignment.assigned_at).toLocaleDateString('id-ID')}</p></div>
                      <button type="button" onClick={() => void endAssignment(assignment)} disabled={saving} aria-label="Akhiri penugasan" className="rounded-lg p-2 text-rose-700 hover:bg-rose-50 disabled:opacity-50"><UserRoundX className="size-4" /></button>
                    </div>
                  ))}
                  {assignments.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">Belum ada dokter yang ditugaskan.</p>}
                </div>
              </div>
            </>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center">
              <ShieldCheck className="size-8 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">Pilih pasien untuk mengatur dokter</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">Hospital Admin hanya mengatur penugasan dan tidak dapat membaca riwayat klinis.</p>
            </div>
          )}
        </div>
      </div>
      {(error || notice) && <div className="px-5 pb-5 sm:px-6">{error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}</div>}
    </section>
  )
}
