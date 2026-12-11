import { useEffect, useState } from 'react'
import { CheckCircle2, Link2, Plus, Search, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type RegistrationForConversion = {
  id: string
  patient_name: string
  birth_date: string
  gender: string
  phone: string
  email: string | null
  address: string | null
  patient_id?: string | null
}

type PatientOption = {
  id: string
  patient_number: string
  full_name: string
  birth_date: string
  phone: string
}

type Props = {
  hospitalId: string
  registration: RegistrationForConversion
  onClose: () => void
  onConverted: (patientNumber: string, created: boolean) => void
}

export function RegistrationPatientLinker({ hospitalId, registration, onClose, onConverted }: Props) {
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [search, setSearch] = useState('')
  const [patients, setPatients] = useState<PatientOption[]>([])
  const [selectedPatientId, setSelectedPatientId] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const query = search.trim()
    if (mode !== 'existing' || query.length < 2) {
      setPatients([])
      return
    }
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true)
        const { data, error: searchError } = await supabase
          .from('patients')
          .select('id,patient_number,full_name,birth_date,phone')
          .eq('hospital_id', hospitalId)
          .or(`full_name.ilike.%${query.replace(/[,%()]/g, ' ')}%,patient_number.ilike.%${query.replace(/[,%()]/g, ' ')}%`)
          .order('full_name')
          .limit(20)
        if (!active) return
        setLoading(false)
        if (searchError) {
          setError('Pencarian pasien gagal. Pastikan izin Identitas Pasien tersedia.')
          setPatients([])
          return
        }
        setError('')
        setPatients((data ?? []) as PatientOption[])
      })()
    }, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [hospitalId, mode, search])

  async function convert() {
    if (saving) return
    if (mode === 'existing' && !selectedPatientId) {
      setError('Pilih pasien yang benar terlebih dahulu.')
      return
    }
    setSaving(true)
    setError('')
    const { data, error: conversionError } = await supabase.rpc('convert_patient_registration', {
      p_registration_id: registration.id,
      p_existing_patient_id: mode === 'existing' ? selectedPatientId : null,
    })
    setSaving(false)
    if (conversionError || !data?.[0]?.patient_number) {
      setError(conversionError?.message?.includes('already linked')
        ? 'Pendaftaran ini sudah terhubung dengan pasien.'
        : 'Konversi gagal. Pastikan izin Kelola Pendaftaran dan Kelola Identitas Pasien aktif.')
      return
    }
    onConverted(data[0].patient_number as string, data[0].created_new_patient as boolean)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-labelledby="registration-link-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-wider text-teal-700">Data induk pasien</p><h2 id="registration-link-title" className="mt-1 text-xl font-semibold text-slate-900">Hubungkan pendaftaran</h2><p className="mt-1 text-sm text-slate-500">{registration.patient_name} · {registration.phone}</p></div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="size-5" /></button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button type="button" onClick={() => { setMode('new'); setError('') }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}><Plus className="mr-1 inline size-4" /> Buat pasien baru</button>
          <button type="button" onClick={() => { setMode('existing'); setError('') }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${mode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}><Search className="mr-1 inline size-4" /> Pasien sudah ada</button>
        </div>
        {mode === 'new' ? (
          <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm leading-6 text-sky-900">
            Sistem akan membuat data identitas dari pendaftaran ini dan menghasilkan nomor rekam medis secara otomatis. Pastikan belum ada pasien yang sama sebelum melanjutkan.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-sm font-medium text-slate-700">Cari nama atau nomor rekam medis
              <span className="mt-1 flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="size-4 text-slate-400" /><input value={search} onChange={(event) => { setSearch(event.target.value); setSelectedPatientId('') }} placeholder="Ketik minimal 2 karakter" className="min-w-0 flex-1 text-sm outline-none" /></span>
            </label>
            {loading && <p className="text-sm text-slate-500">Mencari pasien...</p>}
            {!loading && search.trim().length >= 2 && patients.length === 0 && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Tidak ditemukan pasien dengan kata kunci tersebut.</p>}
            <div className="max-h-56 space-y-2 overflow-y-auto">
              {patients.map((patient) => <label key={patient.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${selectedPatientId === patient.id ? 'border-teal-400 bg-teal-50' : 'border-slate-200'}`}><input type="radio" name="existing-patient" checked={selectedPatientId === patient.id} onChange={() => setSelectedPatientId(patient.id)} className="mt-1 accent-teal-700" /><span className="min-w-0"><span className="block text-sm font-semibold text-slate-800">{patient.full_name}</span><span className="mt-0.5 block text-xs text-slate-500">{patient.patient_number} · Lahir {patient.birth_date} · {patient.phone}</span></span></label>)}
            </div>
            <p className="text-xs leading-5 text-amber-700">Pilih berdasarkan identitas yang sudah diverifikasi petugas. Nama atau nomor telepon yang mirip tidak otomatis dianggap orang yang sama.</p>
          </div>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600">Batal</button>
          <button type="button" onClick={() => void convert()} disabled={saving || (mode === 'existing' && !selectedPatientId)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white disabled:opacity-50"><Link2 className="size-4" />{saving ? 'Memproses...' : mode === 'new' ? 'Buat & hubungkan pasien' : 'Hubungkan pasien terpilih'}</button>
        </div>
      </section>
    </div>
  )
}
