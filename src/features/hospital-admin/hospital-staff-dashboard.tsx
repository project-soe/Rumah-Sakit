import { useCallback, useEffect, useMemo, useState } from 'react'
import { LogOut, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { navigate } from '@/app/router/navigation'
import { useAuth } from '@/features/auth/use-auth'
import { StaffPatientDirectory } from '@/features/hospital-admin/staff-patient-directory'
import { RegistrationPatientLinker } from '@/features/hospital-admin/registration-patient-linker'
import { DoctorRmeWorkspace } from '@/features/hospital-admin/doctor-rme-workspace'
import { supabase } from '@/lib/supabase'

type RegistrationStatus = 'submitted' | 'reviewed' | 'scheduled' | 'cancelled'
type RegistrationRow = {
  id: string
  registration_code: string
  patient_name: string
  birth_date: string
  gender: string
  phone: string
  email: string | null
  address: string | null
  department_id: string | null
  doctor_id: string | null
  requested_visit_date: string
  status: RegistrationStatus
  patient_id: string | null
  created_at: string
}
type RegistrationItem = RegistrationRow & { department_name: string; doctor_name: string }
type HospitalOption = { id: string; name: string }

const statusLabels: Record<RegistrationStatus, string> = {
  submitted: 'Menunggu ditinjau',
  reviewed: 'Sudah ditinjau',
  scheduled: 'Dijadwalkan',
  cancelled: 'Dibatalkan',
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function formatDate(value: string) {
  return dateFormatter.format(new Date(`${value}T00:00:00.000Z`))
}

export function HospitalStaffDashboard() {
  const { fullName, session, memberships, signOut } = useAuth()
  const staffMemberships = useMemo(() => memberships.filter((item) => item.role === 'hospital_staff'), [memberships])
  const [selectedHospitalId, setSelectedHospitalId] = useState('')
  const hospitalId = selectedHospitalId || staffMemberships[0]?.hospitalId || ''
  const userId = session?.user.id
  const [hospitalOptions, setHospitalOptions] = useState<HospitalOption[]>([])
  const [permissions, setPermissions] = useState<string[]>([])
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | RegistrationStatus>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  const [activeRegistration, setActiveRegistration] = useState<RegistrationItem | null>(null)
  const [convertedNumbers, setConvertedNumbers] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    const ids = staffMemberships.map((item) => item.hospitalId)
    void Promise.resolve().then(async () => {
      if (!ids.length) return
      const { data, error: hospitalError } = await supabase.from('hospitals').select('id,name').in('id', ids)
      if (active && !hospitalError) setHospitalOptions((data ?? []) as HospitalOption[])
    })
    return () => { active = false }
  }, [staffMemberships])

  const loadData = useCallback(async () => {
    if (!hospitalId || !userId) {
      setPermissions([])
      setRegistrations([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    const permissionResult = await supabase
      .from('hospital_member_permissions')
      .select('permission_code')
      .eq('hospital_id', hospitalId)
      .eq('user_id', userId)

    if (permissionResult.error) {
      setError('Izin akses tidak dapat diperiksa. Silakan hubungi Hospital Admin.')
      setPermissions([])
      setRegistrations([])
      setLoading(false)
      return
    }

    const nextPermissions = (permissionResult.data ?? []).map((row) => row.permission_code as string)
    setPermissions(nextPermissions)
    const canRead = nextPermissions.includes('registration.read') || nextPermissions.includes('registration.manage')
    if (!canRead) {
      setRegistrations([])
      setLoading(false)
      return
    }

    let query = supabase
      .from('patient_registrations')
      .select('id,registration_code,patient_name,birth_date,gender,phone,email,address,department_id,doctor_id,requested_visit_date,status,patient_id,created_at')
      .eq('hospital_id', hospitalId)
      .order('created_at', { ascending: false })
      .limit(100)

    if (search.trim()) query = query.ilike('patient_name', `%${search.trim()}%`)
    if (statusFilter !== 'all') query = query.eq('status', statusFilter)

    const { data, error: registrationError } = await query
    if (registrationError) {
      setError('Antrean pendaftaran tidak dapat dimuat. Periksa izin akses dan kebijakan database.')
      setRegistrations([])
      setLoading(false)
      return
    }

    const rows = (data ?? []) as RegistrationRow[]
    const [departmentsResult, doctorsResult] = await Promise.all([
      supabase.from('departments').select('id,name').eq('hospital_id', hospitalId),
      supabase.from('doctors').select('id,full_name,academic_title').eq('hospital_id', hospitalId),
    ])
    const departments = new Map((departmentsResult.data ?? []).map((item) => [item.id, item.name]))
    const doctors = new Map((doctorsResult.data ?? []).map((item) => [item.id, `${item.full_name}${item.academic_title ? `, ${item.academic_title}` : ''}`]))
    setRegistrations(rows.map((row) => ({
      ...row,
      department_name: row.department_id ? departments.get(row.department_id) ?? 'Departemen tidak tersedia' : 'Belum dipilih',
      doctor_name: row.doctor_id ? doctors.get(row.doctor_id) ?? 'Dokter tidak tersedia' : 'Belum dipilih',
    })))
    setLoading(false)
  }, [hospitalId, userId, search, statusFilter])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const canRead = permissions.includes('registration.read') || permissions.includes('registration.manage')
  const canManage = permissions.includes('registration.manage')
  const canConvert = canManage && permissions.includes('patient.identity.manage')
  const hospitalName = hospitalOptions.find((item) => item.id === hospitalId)?.name ?? 'Workspace staf'
  const activeCount = registrations.filter((item) => item.status === 'submitted').length

  async function updateStatus(item: RegistrationItem, status: 'reviewed' | 'cancelled') {
    if (!canManage || busyId) return
    setBusyId(item.id)
    setError('')
    setNotice('')
    const { error: updateError } = await supabase
      .from('patient_registrations')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', item.id)
      .eq('hospital_id', hospitalId)
    setBusyId('')
    if (updateError) {
      setError('Status pendaftaran gagal diperbarui. Pastikan izin Kelola Pendaftaran aktif.')
      return
    }
    setNotice(`Status ${item.registration_code} berhasil diperbarui.`)
    await loadData()
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login', true)
  }

  if (staffMemberships.length === 0) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6"><section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-semibold text-slate-900">Akses staf tidak tersedia</h1><p className="mt-2 text-sm leading-6 text-slate-600">Akun ini belum memiliki keanggotaan staf rumah sakit yang aktif.</p></section></main>
  }

  return (
    <div className="min-h-screen bg-[#f5f7f8] text-slate-800">
      <header className="border-b border-slate-200 bg-white px-5 py-4 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">Rumah Sakit · Workspace staf</p><h1 className="mt-1 truncate text-xl font-semibold text-slate-900">{hospitalName}</h1><p className="mt-1 text-xs text-slate-500">Masuk sebagai {fullName || session?.user.email || 'Staf rumah sakit'}</p></div>
          <button onClick={() => void handleSignOut()} className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"><LogOut className="size-4" /><span className="hidden sm:inline">Keluar</span></button>
        </div>
        {staffMemberships.length > 1 && <div className="mx-auto mt-4 max-w-7xl"><label className="text-xs font-medium text-slate-500">Pilih rumah sakit</label><select value={hospitalId} onChange={(event) => setSelectedHospitalId(event.target.value)} className="mt-1 block w-full max-w-sm rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">{hospitalOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8 sm:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700">Penerimaan pasien</p><h2 className="mt-2 text-3xl font-semibold text-slate-900">Antrean pendaftaran</h2><p className="mt-2 text-sm text-slate-500">Data identitas dan permintaan kunjungan awal, bukan rekam medis.</p></div>
          <button onClick={() => void loadData()} disabled={loading} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Perbarui</button>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm leading-6 text-sky-900"><ShieldCheck className="mt-0.5 size-5 shrink-0" /><p>Akses ini hanya mencakup pendaftaran non-klinis. Riwayat penyakit, diagnosis, resep, dan rekam medis tidak ditampilkan di workspace ini.</p></div>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">{notice}</p>}

        <StaffPatientDirectory hospitalId={hospitalId} permissions={permissions} />
        <DoctorRmeWorkspace hospitalId={hospitalId} permissions={permissions} />

        {!loading && !canRead ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><ShieldCheck className="mx-auto size-9 text-slate-300" /><h3 className="mt-3 font-semibold text-slate-900">Izin pendaftaran belum diberikan</h3><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">Hubungi Hospital Admin rumah sakit ini untuk meminta izin Lihat Pendaftaran atau Kelola Pendaftaran. Keanggotaan staf saja tidak otomatis membuka data pasien.</p></section>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Total tampil</p><p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{loading ? '—' : registrations.length}</p></div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Menunggu ditinjau</p><p className="mt-2 text-3xl font-semibold tabular-nums text-slate-900">{loading ? '—' : activeCount}</p></div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Hak akses</p><p className="mt-2 text-sm font-semibold text-slate-900">{canManage ? 'Lihat & kelola' : 'Hanya lihat'}</p></div>
            </div>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div><h3 className="font-semibold text-slate-900">Pendaftaran terbaru</h3><p className="mt-1 text-xs text-slate-500">Maksimal 100 data terbaru pada rumah sakit yang dipilih.</p></div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="size-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama pasien" className="min-w-0 text-sm outline-none" /></label>
                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} aria-label="Filter status" className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="all">Semua status</option><option value="submitted">Menunggu</option><option value="reviewed">Ditinjau</option><option value="scheduled">Dijadwalkan</option><option value="cancelled">Dibatalkan</option></select>
                </div>
              </div>
              {loading ? <p className="p-10 text-center text-sm text-slate-500">Memuat antrean...</p> : registrations.length === 0 ? <p className="p-10 text-center text-sm text-slate-500">Tidak ada pendaftaran yang cocok dengan pencarian ini.</p> : (
                <div className="divide-y divide-slate-100">
                  {registrations.map((item) => (
                    <article key={item.id} className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_220px]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold text-slate-900">{item.patient_name}</h4><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">{statusLabels[item.status]}</span></div>
                        <p className="mt-1 font-mono text-xs text-slate-500">{item.registration_code}</p>
                        <div className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                          <p><span className="text-slate-400">Telepon:</span> <span className="font-medium text-slate-700">{item.phone}</span></p>
                          <p><span className="text-slate-400">Tanggal lahir:</span> <span className="text-slate-700">{formatDate(item.birth_date)}</span></p>
                          <p><span className="text-slate-400">Departemen:</span> <span className="text-slate-700">{item.department_name}</span></p>
                          <p><span className="text-slate-400">Dokter:</span> <span className="text-slate-700">{item.doctor_name}</span></p>
                          <p className="sm:col-span-2"><span className="text-slate-400">Tanggal kunjungan diminta:</span> <span className="font-medium text-slate-700">{formatDate(item.requested_visit_date)}</span></p>
                        </div>
                      </div>
                      {(canManage || canConvert || item.patient_id) && (
                        <div className="flex flex-col justify-center gap-2 border-t border-slate-100 pt-3 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                          {item.patient_id ? (
                            <p className="rounded-lg bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800">Terhubung ke pasien{convertedNumbers[item.id] ? `: ${convertedNumbers[item.id]}` : ''}</p>
                          ) : canConvert && item.status !== 'cancelled' ? (
                            <button onClick={() => setActiveRegistration(item)} className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100">Hubungkan ke data pasien</button>
                          ) : null}
                          {canManage && item.status !== 'cancelled' && item.status !== 'scheduled' && (
                            <>
                              <label className="text-xs font-medium text-slate-500">Perbarui status</label>
                              {item.status === 'submitted' && <button onClick={() => void updateStatus(item, 'reviewed')} disabled={busyId === item.id} className="rounded-lg bg-[#123b46] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busyId === item.id ? 'Menyimpan...' : 'Tandai ditinjau'}</button>}
                              <button onClick={() => void updateStatus(item, 'cancelled')} disabled={busyId === item.id} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Batalkan permintaan</button>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
      {activeRegistration && canConvert && (
        <RegistrationPatientLinker
          hospitalId={hospitalId}
          registration={activeRegistration}
          onClose={() => setActiveRegistration(null)}
          onConverted={(patientNumber, created) => {
            setConvertedNumbers((current) => ({ ...current, [activeRegistration.id]: patientNumber }))
            setActiveRegistration(null)
            setNotice(created
              ? `Pasien baru berhasil dibuat dengan nomor rekam medis ${patientNumber}.`
              : `Pendaftaran berhasil dihubungkan ke pasien ${patientNumber}.`)
            void loadData()
          }}
        />
      )}
    </div>
  )
}
