import { useEffect, useState } from 'react'
import { Search, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type PatientRow = {
  id: string
  patient_number: string
  full_name: string
  birth_date: string
  gender: string
  phone: string
  email: string | null
}

export function StaffPatientDirectory({ hospitalId, permissions }: { hospitalId: string; permissions: string[] }) {
  const canRead = permissions.includes('patient.identity.read')
    || permissions.includes('patient.identity.manage')
    || permissions.includes('billing.read')
    || permissions.includes('billing.manage')
    || permissions.includes('clinical.records.read')
    || permissions.includes('clinical.records.write')
  const [search, setSearch] = useState('')
  const [patients, setPatients] = useState<PatientRow[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const term = search.trim()
    if (!canRead || !hospitalId || term.length < 2) {
      const resetTimer = window.setTimeout(() => {
        setPatients([])
        setLoading(false)
        setSearched(false)
        setError('')
      }, 0)
      return () => {
        active = false
        window.clearTimeout(resetTimer)
      }
    }

    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true)
        setError('')
        const pattern = `%${term}%`
        const [nameResult, numberResult] = await Promise.all([
          supabase.from('patients')
            .select('id,patient_number,full_name,birth_date,gender,phone,email')
            .eq('hospital_id', hospitalId)
            .ilike('full_name', pattern)
            .order('full_name')
            .limit(25),
          supabase.from('patients')
            .select('id,patient_number,full_name,birth_date,gender,phone,email')
            .eq('hospital_id', hospitalId)
            .ilike('patient_number', pattern)
            .order('patient_number')
            .limit(25),
        ])
        if (!active) return
        if (nameResult.error || numberResult.error) {
          setError('Data pasien tidak dapat dicari. Periksa izin identitas pasien.')
          setPatients([])
        } else {
          const merged = new Map<string, PatientRow>()
          for (const row of [...(nameResult.data ?? []), ...(numberResult.data ?? [])]) {
            merged.set(row.id, row as PatientRow)
          }
          setPatients([...merged.values()].slice(0, 40))
        }
        setSearched(true)
        setLoading(false)
      })()
    }, 300)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [canRead, hospitalId, search])

  if (!canRead) return null

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 p-5">
        <Users className="size-5 text-teal-700" />
        <div><h3 className="font-semibold text-slate-900">Direktori pasien</h3><p className="mt-1 text-xs text-slate-500">Cari identitas master pasien berdasarkan nama atau nomor rekam medis.</p></div>
      </div>
      <div className="p-5">
        <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3">
          <Search className="size-4 shrink-0 text-slate-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Masukkan minimal 2 karakter..." className="min-w-0 flex-1 text-sm outline-none" />
        </label>
        <p className="mt-2 text-xs text-slate-400">Hasil dibatasi maksimal 40 pasien dan hanya dari rumah sakit yang sedang dipilih.</p>
        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {loading && <p className="py-8 text-center text-sm text-slate-500">Mencari pasien...</p>}
        {!loading && searched && patients.length === 0 && !error && <p className="py-8 text-center text-sm text-slate-500">Tidak ditemukan pasien yang cocok.</p>}
        {!loading && patients.length > 0 && (
          <div className="mt-4 divide-y divide-slate-100">
            {patients.map((patient) => (
              <article key={patient.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-slate-900">{patient.full_name}</h4>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-600">{patient.patient_number}</span>
                </div>
                <div className="mt-2 grid gap-1 text-sm text-slate-600 sm:grid-cols-2">
                  <p>Tanggal lahir: {patient.birth_date}</p>
                  <p>Gender: {patient.gender}</p>
                  <p>Telepon: {patient.phone}</p>
                  {patient.email && <p>Email: {patient.email}</p>}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
