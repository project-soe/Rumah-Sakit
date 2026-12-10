import { useEffect, useState, type FormEvent } from 'react'
import { Plus, Search, ShieldCheck, Users, X } from 'lucide-react'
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

type PatientForm = {
  full_name: string
  birth_date: string
  gender: string
  phone: string
  email: string
  address: string
}

const emptyForm: PatientForm = {
  full_name: '',
  birth_date: '',
  gender: '',
  phone: '',
  email: '',
  address: '',
}

const genderLabels: Record<string, string> = {
  male: 'Laki-laki',
  female: 'Perempuan',
  other: 'Lainnya',
  undisclosed: 'Tidak disebutkan',
}

export function StaffPatientDirectory({ hospitalId, permissions }: { hospitalId: string; permissions: string[] }) {
  const canRead = permissions.includes('patient.identity.read')
    || permissions.includes('patient.identity.manage')
    || permissions.includes('billing.read')
    || permissions.includes('billing.manage')
    || permissions.includes('clinical.records.read')
    || permissions.includes('clinical.records.write')
  const canManage = permissions.includes('patient.identity.manage')
  const [search, setSearch] = useState('')
  const [patients, setPatients] = useState<PatientRow[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<PatientForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [possibleMatches, setPossibleMatches] = useState<PatientRow[]>([])
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false)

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

  function updateForm(field: keyof PatientForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
    setPossibleMatches([])
    setDuplicateConfirmed(false)
  }

  async function createPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManage || saving) return
    setSaving(true)
    setError('')
    setNotice('')

    if (!duplicateConfirmed) {
      const { data, error: matchError } = await supabase.from('patients')
        .select('id,patient_number,full_name,birth_date,gender,phone,email')
        .eq('hospital_id', hospitalId)
        .eq('phone', form.phone.trim())
        .eq('birth_date', form.birth_date)
        .limit(5)
      if (matchError) {
        setSaving(false)
        setError('Pemeriksaan kemungkinan pasien yang sama gagal. Data belum disimpan.')
        return
      }
      if (data?.length) {
        setPossibleMatches(data as PatientRow[])
        setSaving(false)
        return
      }
    }

    const { data, error: insertError } = await supabase.from('patients')
      .insert({
        hospital_id: hospitalId,
        full_name: form.full_name.trim(),
        birth_date: form.birth_date,
        gender: form.gender,
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        address: form.address.trim() || null,
      })
      .select('id,patient_number,full_name,birth_date,gender,phone,email')
      .single()

    setSaving(false)
    if (insertError || !data) {
      setError('Pasien gagal disimpan. Periksa izin Kelola Identitas Pasien dan coba kembali.')
      return
    }

    setPatients((current) => [data as PatientRow, ...current.filter((item) => item.id !== data.id)])
    setSearch(data.patient_number)
    setSearched(true)
    setShowForm(false)
    setForm(emptyForm)
    setPossibleMatches([])
    setDuplicateConfirmed(false)
    setNotice(`Pasien berhasil dibuat dengan nomor ${data.patient_number}.`)
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Users className="size-5 text-teal-700" />
          <div><h3 className="font-semibold text-slate-900">Direktori pasien</h3><p className="mt-1 text-xs text-slate-500">Cari identitas master berdasarkan nama atau nomor rekam medis.</p></div>
        </div>
        {canManage && <button type="button" onClick={() => { setShowForm((value) => !value); setError(''); setPossibleMatches([]) }} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white hover:bg-[#0c3039]">{showForm ? <X className="size-4" /> : <Plus className="size-4" />}{showForm ? 'Tutup formulir' : 'Tambah pasien'}</button>}
      </div>
      <div className="space-y-5 p-5">
        {notice && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

        {showForm && canManage && (
          <form onSubmit={(event) => void createPatient(event)} className="space-y-4 rounded-2xl border border-teal-100 bg-teal-50/40 p-4">
            <div><h4 className="font-semibold text-slate-900">Identitas pasien baru</h4><p className="mt-1 text-xs leading-5 text-slate-500">Nomor rekam medis akan dibuat otomatis oleh database setelah data disimpan.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">Nama lengkap *<input required minLength={2} maxLength={160} value={form.full_name} onChange={(event) => updateForm('full_name', event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-teal-700" /></label>
              <label className="text-sm font-medium text-slate-700">Tanggal lahir *<input required type="date" value={form.birth_date} onChange={(event) => updateForm('birth_date', event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-teal-700" /></label>
              <label className="text-sm font-medium text-slate-700">Jenis kelamin *<select required value={form.gender} onChange={(event) => updateForm('gender', event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-teal-700"><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option><option value="other">Lainnya</option><option value="undisclosed">Tidak disebutkan</option></select></label>
              <label className="text-sm font-medium text-slate-700">Nomor telepon *<input required minLength={5} maxLength={32} value={form.phone} onChange={(event) => updateForm('phone', event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-teal-700" /></label>
              <label className="text-sm font-medium text-slate-700">Email (opsional)<input type="email" maxLength={254} value={form.email} onChange={(event) => updateForm('email', event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-teal-700" /></label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">Alamat (opsional)<textarea maxLength={500} value={form.address} onChange={(event) => updateForm('address', event.target.value)} rows={2} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-teal-700" /></label>
            </div>

            {possibleMatches.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-900">Ada kemungkinan pasien yang sama</p>
                <p className="mt-1 text-xs leading-5 text-amber-800">Ditemukan pasien dengan nomor telepon dan tanggal lahir yang sama. Periksa dahulu agar tidak membuat rekam pasien ganda.</p>
                <div className="mt-3 space-y-2">{possibleMatches.map((patient) => <div key={patient.id} className="rounded-lg bg-white/80 p-3 text-sm"><p className="font-semibold text-slate-800">{patient.full_name}</p><p className="mt-1 font-mono text-xs text-slate-500">{patient.patient_number}</p></div>)}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setShowForm(false); setSearch(possibleMatches[0].patient_number); setPossibleMatches([]) }} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900">Periksa pasien yang ada</button>
                  <button type="button" onClick={() => setDuplicateConfirmed(true)} className="rounded-lg bg-amber-800 px-3 py-2 text-xs font-semibold text-white">Saya sudah memeriksa, lanjutkan</button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">Data klinis tidak diminta pada formulir identitas ini.</p>
              <button type="submit" disabled={saving} className="rounded-xl bg-[#123b46] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : duplicateConfirmed ? 'Konfirmasi buat pasien' : 'Periksa & simpan pasien'}</button>
            </div>
          </form>
        )}

        <div>
          <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3">
            <Search className="size-4 shrink-0 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Masukkan minimal 2 karakter..." className="min-w-0 flex-1 text-sm outline-none" />
          </label>
          <p className="mt-2 text-xs text-slate-400">Hasil dibatasi maksimal 40 pasien dan hanya dari rumah sakit yang sedang dipilih.</p>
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
                    <p>Jenis kelamin: {genderLabels[patient.gender] ?? patient.gender}</p>
                    <p>Telepon: {patient.phone}</p>
                    {patient.email && <p>Email: {patient.email}</p>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-start gap-2 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500"><ShieldCheck className="mt-0.5 size-4 shrink-0" /><p>Nomor pasien dibuat database. Kemungkinan duplikasi hanya ditandai untuk pemeriksaan petugas; sistem tidak menggabungkan atau menimpa pasien otomatis.</p></div>
      </div>
    </section>
  )
}
