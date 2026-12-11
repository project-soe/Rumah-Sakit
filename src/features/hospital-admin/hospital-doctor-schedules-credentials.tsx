import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, LoaderCircle, Pencil, Plus, Save, ShieldCheck, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type Doctor = { id: string; full_name: string; academic_title: string | null; is_active: boolean }
type Schedule = {
  id: string; doctor_id: string; day_of_week: number; start_time: string; end_time: string
  location: string | null; notes: string | null; is_active: boolean
}
type Credential = { id: string; doctor_id: string; str_number: string; updated_at: string }
type Tab = 'schedules' | 'credentials'
type ScheduleForm = { doctor_id: string; day_of_week: string; start_time: string; end_time: string; location: string; notes: string; is_active: boolean }
const emptySchedule: ScheduleForm = { doctor_id: '', day_of_week: '1', start_time: '08:00', end_time: '12:00', location: '', notes: '', is_active: true }
const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
const formatTime = (value: string) => value.slice(0, 5)

export function HospitalDoctorSchedulesCredentials({ hospitalId }: { hospitalId: string }) {
  const [tab, setTab] = useState<Tab>('schedules')
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [scheduleFormOpen, setScheduleFormOpen] = useState(false)
  const [credentialFormOpen, setCredentialFormOpen] = useState(false)
  const [editingSchedule, setEditingSchedule] = useState<string | null>(null)
  const [editingCredential, setEditingCredential] = useState<string | null>(null)
  const [scheduleForm, setScheduleForm] = useState<ScheduleForm>(emptySchedule)
  const [credentialForm, setCredentialForm] = useState({ doctor_id: '', str_number: '' })
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const loadData = useCallback(async () => {
    if (!hospitalId) return
    setLoading(true)
    const [doctorResult, scheduleResult, credentialResult] = await Promise.all([
      supabase.from('doctors').select('id,full_name,academic_title,is_active').eq('hospital_id', hospitalId).is('deleted_at', null).order('full_name'),
      supabase.from('doctor_schedules').select('id,doctor_id,day_of_week,start_time,end_time,location,notes,is_active').eq('hospital_id', hospitalId).order('day_of_week').order('start_time'),
      supabase.from('doctor_credentials').select('id,doctor_id,str_number,updated_at').eq('hospital_id', hospitalId).order('updated_at', { ascending: false }),
    ])
    const failed = doctorResult.error || scheduleResult.error || credentialResult.error
    if (failed) {
      console.error('Doctor schedules/credentials load failed:', {
        doctors: doctorResult.error?.message,
        schedules: scheduleResult.error?.message,
        credentials: credentialResult.error?.message,
      })
      setNotice({ type: 'error', text: 'Sebagian data gagal dimuat. Periksa izin database dan keanggotaan rumah sakit.' })
    } else {
      setDoctors((doctorResult.data ?? []) as Doctor[])
      setSchedules((scheduleResult.data ?? []) as Schedule[])
      setCredentials((credentialResult.data ?? []) as Credential[])
    }
    setLoading(false)
  }, [hospitalId])

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [loadData])

  function openNewSchedule() {
    setEditingSchedule(null)
    setScheduleForm({ ...emptySchedule, doctor_id: doctors.find((doctor) => doctor.is_active)?.id ?? '' })
    setScheduleFormOpen(true)
    setNotice(null)
  }

  function openEditSchedule(item: Schedule) {
    setEditingSchedule(item.id)
    setScheduleForm({
      doctor_id: item.doctor_id, day_of_week: String(item.day_of_week),
      start_time: formatTime(item.start_time), end_time: formatTime(item.end_time),
      location: item.location ?? '', notes: item.notes ?? '', is_active: item.is_active,
    })
    setScheduleFormOpen(true)
    setNotice(null)
  }

  function openNewCredential() {
    setEditingCredential(null)
    setCredentialForm({ doctor_id: doctors.find((doctor) => doctor.is_active && !credentials.some((entry) => entry.doctor_id === doctor.id))?.id ?? '', str_number: '' })
    setCredentialFormOpen(true)
    setNotice(null)
  }

  function openEditCredential(item: Credential) {
    setEditingCredential(item.id)
    setCredentialForm({ doctor_id: item.doctor_id, str_number: item.str_number })
    setCredentialFormOpen(true)
    setNotice(null)
  }

  async function saveSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const day = Number(scheduleForm.day_of_week)
    const start = scheduleForm.start_time
    const end = scheduleForm.end_time
    if (!doctors.some((doctor) => doctor.id === scheduleForm.doctor_id) || day < 1 || day > 7 || end <= start || scheduleForm.location.trim().length > 200 || scheduleForm.notes.trim().length > 500) {
      setNotice({ type: 'error', text: 'Periksa dokter, hari, rentang jam (jam selesai harus setelah jam mulai), lokasi, dan catatan.' })
      return
    }
    setSaving(true)
    setNotice(null)
    const payload = {
      doctor_id: scheduleForm.doctor_id, hospital_id: hospitalId, day_of_week: day,
      start_time: start, end_time: end, location: scheduleForm.location.trim() || null,
      notes: scheduleForm.notes.trim() || null, is_active: scheduleForm.is_active,
      updated_at: new Date().toISOString(),
    }
    const result = editingSchedule
      ? await supabase.from('doctor_schedules').update({
          day_of_week: payload.day_of_week, start_time: payload.start_time, end_time: payload.end_time,
          location: payload.location, notes: payload.notes, is_active: payload.is_active, updated_at: payload.updated_at,
        }).eq('id', editingSchedule).eq('hospital_id', hospitalId)
      : await supabase.from('doctor_schedules').insert(payload)
    setSaving(false)
    if (result.error) {
      console.error('Doctor schedule save failed:', { code: result.error.code, message: result.error.message, details: result.error.details })
      setNotice({ type: 'error', text: result.error.code === '42501' ? 'Akun tidak memiliki izin mengelola jadwal.' : result.error.code === '23514' ? 'Rentang jam atau isian tidak sesuai aturan database.' : `Jadwal gagal disimpan: ${result.error.message}` })
      return
    }
    setScheduleFormOpen(false)
    setEditingSchedule(null)
    setNotice({ type: 'success', text: 'Jadwal praktik berhasil disimpan.' })
    await loadData()
  }

  async function saveCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const number = credentialForm.str_number.trim()
    if (!doctors.some((doctor) => doctor.id === credentialForm.doctor_id) || !/^[0-9A-Za-z./ -]{3,50}$/.test(number)) {
      setNotice({ type: 'error', text: 'Pilih dokter dan masukkan nomor STR 3–50 karakter (huruf, angka, titik, garis miring, spasi, atau tanda hubung).' })
      return
    }
    const duplicate = credentials.find((entry) => entry.doctor_id === credentialForm.doctor_id && entry.id !== editingCredential)
    if (duplicate) {
      setNotice({ type: 'error', text: 'Dokter ini sudah memiliki data STR. Gunakan tombol Ubah pada data yang tersedia.' })
      return
    }
    setSaving(true)
    setNotice(null)
    const now = new Date().toISOString()
    const result = editingCredential
      ? await supabase.from('doctor_credentials').update({ str_number: number, updated_at: now }).eq('id', editingCredential).eq('hospital_id', hospitalId)
      : await supabase.from('doctor_credentials').insert({ hospital_id: hospitalId, doctor_id: credentialForm.doctor_id, str_number: number, updated_at: now })
    setSaving(false)
    if (result.error) {
      console.error('Doctor credential save failed:', { code: result.error.code, message: result.error.message, details: result.error.details })
      setNotice({ type: 'error', text: result.error.code === '23505' ? 'Dokter sudah memiliki nomor STR.' : result.error.code === '42501' ? 'Akun tidak memiliki izin mengelola kredensial.' : `Kredensial gagal disimpan: ${result.error.message}` })
      return
    }
    setCredentialFormOpen(false)
    setEditingCredential(null)
    setNotice({ type: 'success', text: 'Kredensial dokter berhasil disimpan.' })
    await loadData()
  }

  async function deleteSchedule(item: Schedule) {
    if (!window.confirm('Hapus jadwal praktik ini?')) return
    const { error } = await supabase.from('doctor_schedules').delete().eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Jadwal gagal dihapus.' })
    else { setNotice({ type: 'success', text: 'Jadwal berhasil dihapus.' }); await loadData() }
  }

  async function deleteCredential(item: Credential) {
    if (!window.confirm('Hapus data kredensial STR dokter ini?')) return
    const { error } = await supabase.from('doctor_credentials').delete().eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Kredensial gagal dihapus.' })
    else { setNotice({ type: 'success', text: 'Kredensial berhasil dihapus.' }); await loadData() }
  }

  const doctorName = (id: string) => {
    const doctor = doctors.find((item) => item.id === id)
    return doctor ? `${doctor.academic_title ? `${doctor.academic_title} ` : ''}${doctor.full_name}` : 'Dokter tidak ditemukan'
  }

  return (
    <section className="space-y-5">
      <div className="overflow-hidden rounded-2xl rounded-b-2xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Operasional tenaga medis</p>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">Jadwal praktik & kredensial</h1>
          <p className="mt-1 text-sm text-slate-500">Atur jadwal dokter dan kelola nomor STR dengan akses terbatas untuk admin rumah sakit.</p>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:px-6">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button type="button" onClick={() => { setTab('schedules'); setNotice(null); setCredentialFormOpen(false) }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'schedules' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Jadwal ({schedules.length})</button>
            <button type="button" onClick={() => { setTab('credentials'); setNotice(null); setScheduleFormOpen(false) }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'credentials' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Kredensial ({credentials.length})</button>
          </div>
          <button type="button" onClick={tab === 'schedules' ? openNewSchedule : openNewCredential} disabled={tab === 'schedules' ? doctors.length === 0 : doctors.every((doctor) => credentials.some((entry) => entry.doctor_id === doctor.id))} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50"><Plus className="size-4" /> Tambah {tab === 'schedules' ? 'jadwal' : 'kredensial'}</button>
        </div>
        {notice && <div role={notice.type === 'error' ? 'alert' : 'status'} className={`mx-5 mb-4 rounded-xl border px-4 py-3 text-sm sm:mx-6 ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.text}</div>}
        {tab === 'schedules' && scheduleFormOpen && <form onSubmit={(event) => void saveSchedule(event)} className="mx-5 mb-5 space-y-4 rounded-xl border border-teal-100 bg-teal-50/40 p-4 sm:mx-6 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">{editingSchedule ? 'Ubah jadwal' : 'Tambah jadwal praktik'}</h2><button type="button" onClick={() => setScheduleFormOpen(false)} aria-label="Tutup formulir" className="rounded-lg p-2 text-slate-500"><X className="size-4" /></button></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Dokter *</span><select required disabled={Boolean(editingSchedule)} value={scheduleForm.doctor_id} onChange={(event) => setScheduleForm((current) => ({ ...current, doctor_id: event.target.value }))} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="">Pilih dokter</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctorName(doctor.id)}</option>)}</select></label>
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Hari *</span><select value={scheduleForm.day_of_week} onChange={(event) => setScheduleForm((current) => ({ ...current, day_of_week: event.target.value }))} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">{days.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select></label>
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Jam mulai *</span><input required type="time" value={scheduleForm.start_time} onChange={(event) => setScheduleForm((current) => ({ ...current, start_time: event.target.value }))} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Jam selesai *</span><input required type="time" value={scheduleForm.end_time} onChange={(event) => setScheduleForm((current) => ({ ...current, end_time: event.target.value }))} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
            <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Lokasi praktik</span><input maxLength={200} value={scheduleForm.location} onChange={(event) => setScheduleForm((current) => ({ ...current, location: event.target.value }))} placeholder="Poli Penyakit Dalam, Lantai 2" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
            <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Catatan</span><textarea rows={2} maxLength={500} value={scheduleForm.notes} onChange={(event) => setScheduleForm((current) => ({ ...current, notes: event.target.value }))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={scheduleForm.is_active} onChange={(event) => setScheduleForm((current) => ({ ...current, is_active: event.target.checked }))} /> Jadwal aktif</label>
          </div>
          <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 sm:flex-row"><button type="button" onClick={() => setScheduleFormOpen(false)} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600">Batal</button><button type="submit" disabled={saving} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}{saving ? 'Menyimpan...' : 'Simpan jadwal'}</button></div>
        </form>}
        {tab === 'credentials' && credentialFormOpen && <form onSubmit={(event) => void saveCredential(event)} className="mx-5 mb-5 space-y-4 rounded-xl border border-amber-100 bg-amber-50/40 p-4 sm:mx-6 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">{editingCredential ? 'Ubah kredensial STR' : 'Tambah kredensial STR'}</h2><button type="button" onClick={() => setCredentialFormOpen(false)} aria-label="Tutup formulir" className="rounded-lg p-2 text-slate-500"><X className="size-4" /></button></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Dokter *</span><select required disabled={Boolean(editingCredential)} value={credentialForm.doctor_id} onChange={(event) => setCredentialForm((current) => ({ ...current, doctor_id: event.target.value }))} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="">Pilih dokter</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctorName(doctor.id)}</option>)}</select></label>
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Nomor STR *</span><input required maxLength={50} value={credentialForm.str_number} onChange={(event) => setCredentialForm((current) => ({ ...current, str_number: event.target.value }))} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" autoComplete="off" /></label>
          </div>
          <p className="text-xs text-amber-800">Nomor STR hanya tersedia di area admin dan tidak ditampilkan pada halaman publik.</p>
          <div className="flex flex-col-reverse justify-end gap-2 border-t border-amber-200 pt-4 sm:flex-row"><button type="button" onClick={() => setCredentialFormOpen(false)} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600">Batal</button><button type="submit" disabled={saving} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}{saving ? 'Menyimpan...' : 'Simpan kredensial'}</button></div>
        </form>}
        <div className="border-t border-slate-100">
          {loading ? <div className="flex items-center justify-center p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat data...</div> : tab === 'schedules' ? schedules.length === 0 ? <div className="p-10 text-center"><CalendarDays className="mx-auto size-8 text-slate-300" /><p className="mt-3 font-medium text-slate-700">Belum ada jadwal praktik.</p></div> : <div className="divide-y divide-slate-100">
            {schedules.map((item) => <article key={item.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{doctorName(item.doctor_id)}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{item.is_active ? 'Aktif' : 'Nonaktif'}</span></div><p className="mt-1 text-sm text-slate-700">{days[item.day_of_week - 1]} · {formatTime(item.start_time)}–{formatTime(item.end_time)}</p><p className="mt-1 text-sm text-slate-500">{item.location || 'Lokasi belum ditentukan'}{item.notes ? ` · ${item.notes}` : ''}</p></div><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => openEditSchedule(item)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600"><Pencil className="size-3.5" /> Ubah</button><button type="button" onClick={() => void deleteSchedule(item)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700"><Trash2 className="size-3.5" /> Hapus</button></div></article>)}
          </div> : credentials.length === 0 ? <div className="p-10 text-center"><ShieldCheck className="mx-auto size-8 text-slate-300" /><p className="mt-3 font-medium text-slate-700">Belum ada data kredensial.</p></div> : <div className="divide-y divide-slate-100">
            {credentials.map((item) => <article key={item.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6"><div className="min-w-0 flex-1"><h3 className="font-semibold text-slate-900">{doctorName(item.doctor_id)}</h3><p className="mt-1 font-mono text-sm text-slate-600">••••••{item.str_number.slice(-4)}</p><p className="mt-1 text-xs text-slate-400">Diperbarui {new Date(item.updated_at).toLocaleString('id-ID')}</p></div><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => openEditCredential(item)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600"><Pencil className="size-3.5" /> Ubah</button><button type="button" onClick={() => void deleteCredential(item)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700"><Trash2 className="size-3.5" /> Hapus</button></div></article>)}
          </div>}
        </div>
      </div>

      <HospitalDoctorAccountVerification hospitalId={hospitalId} />
      <p className="text-xs text-slate-500">Jadwal aktif dapat dipakai pada direktori publik. Nomor STR bersifat terbatas untuk pengelolaan internal rumah sakit; jangan menyalinnya ke konten publik.</p>
    </section>
  )
}


type VerificationDoctor = { id: string; full_name: string; academic_title: string | null }
type VerificationStaff = { id: string; full_name: string | null }
type VerificationAccount = {
  doctor_id: string
  user_id: string
  verification_status: 'verified' | 'revoked'
  verification_method: 'str_document_reviewed' | 'official_registry_checked'
  verified_at: string
}

function HospitalDoctorAccountVerification({ hospitalId }: { hospitalId: string }) {
  const [doctors, setDoctors] = useState<VerificationDoctor[]>([])
  const [credentialDoctorIds, setCredentialDoctorIds] = useState<string[]>([])
  const [staff, setStaff] = useState<VerificationStaff[]>([])
  const [accounts, setAccounts] = useState<VerificationAccount[]>([])
  const [doctorId, setDoctorId] = useState('')
  const [userId, setUserId] = useState('')
  const [method, setMethod] = useState<'str_document_reviewed' | 'official_registry_checked'>('str_document_reviewed')
  const [attested, setAttested] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const loadData = useCallback(async () => {
    if (!hospitalId) return
    setLoading(true)
    const [doctorResult, credentialResult, memberResult, accountResult] = await Promise.all([
      supabase.from('doctors').select('id,full_name,academic_title').eq('hospital_id', hospitalId).eq('is_active', true).is('deleted_at', null).order('full_name'),
      supabase.from('doctor_credentials').select('doctor_id').eq('hospital_id', hospitalId),
      supabase.from('hospital_members').select('user_id').eq('hospital_id', hospitalId).eq('role', 'hospital_staff').eq('is_active', true),
      supabase.from('hospital_doctor_accounts').select('doctor_id,user_id,verification_status,verification_method,verified_at').eq('hospital_id', hospitalId),
    ])
    if (doctorResult.error || credentialResult.error || memberResult.error || accountResult.error) {
      setNotice({ type: 'error', text: 'Data verifikasi akun dokter gagal dimuat. Periksa kebijakan akses database.' })
      setLoading(false)
      return
    }
    const memberIds = (memberResult.data ?? []).map((item) => item.user_id)
    const profileResult = memberIds.length
      ? await supabase.from('profiles').select('id,full_name').in('id', memberIds).eq('is_active', true)
      : { data: [], error: null }
    if (profileResult.error) {
      setNotice({ type: 'error', text: 'Daftar staf aktif gagal dimuat.' })
      setLoading(false)
      return
    }
    setDoctors((doctorResult.data ?? []) as VerificationDoctor[])
    setCredentialDoctorIds((credentialResult.data ?? []).map((item) => item.doctor_id))
    setStaff((profileResult.data ?? []) as VerificationStaff[])
    setAccounts((accountResult.data ?? []) as VerificationAccount[])
    setLoading(false)
  }, [hospitalId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const activeAccounts = accounts.filter((item) => item.verification_status === 'verified')
  const availableDoctors = doctors.filter((doctor) =>
    credentialDoctorIds.includes(doctor.id) &&
    !activeAccounts.some((account) => account.doctor_id === doctor.id)
  )
  const availableStaff = staff.filter((member) =>
    !accounts.some((account) => account.user_id === member.id && account.doctor_id !== doctorId)
  )
  const doctorName = (id: string) => {
    const doctor = doctors.find((item) => item.id === id)
    return doctor ? `${doctor.academic_title ? `${doctor.academic_title} ` : ''}${doctor.full_name}` : 'Dokter tidak ditemukan'
  }
  const staffName = (id: string) => staff.find((item) => item.id === id)?.full_name || 'Nama staf belum diatur'

  async function verifyAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!doctorId || !userId || !attested || busy) return
    setBusy(true)
    setNotice(null)
    const { error } = await supabase.rpc('verify_hospital_doctor_account', {
      p_hospital_id: hospitalId,
      p_doctor_id: doctorId,
      p_user_id: userId,
      p_verification_method: method,
    })
    setBusy(false)
    if (error) {
      setNotice({ type: 'error', text: error.code === '42501'
        ? 'Verifikasi ditolak. Pastikan akun Anda Hospital Admin dan staf serta dokter masih aktif.'
        : error.message.includes('STR')
          ? 'Dokter belum memiliki data STR. Lengkapi kredensial terlebih dahulu.'
          : `Verifikasi gagal: ${error.message}` })
      return
    }
    setNotice({ type: 'success', text: 'Akun dokter berhasil diverifikasi dan izin klinis diberikan.' })
    setDoctorId('')
    setUserId('')
    setAttested(false)
    await loadData()
  }

  async function revokeAccount(account: VerificationAccount) {
    if (busy || !window.confirm('Cabut verifikasi dokter dan seluruh izin klinis akun ini?')) return
    setBusy(true)
    setNotice(null)
    const { error } = await supabase.rpc('revoke_hospital_doctor_account', {
      p_hospital_id: hospitalId,
      p_doctor_id: account.doctor_id,
    })
    setBusy(false)
    if (error) {
      setNotice({ type: 'error', text: `Pencabutan akses gagal: ${error.message}` })
      return
    }
    setNotice({ type: 'success', text: 'Verifikasi dokter dan izin klinis berhasil dicabut.' })
    await loadData()
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-100 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Otorisasi tenaga medis</p>
        <h2 className="mt-2 text-xl font-semibold text-slate-900">Verifikasi akun dokter</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">Hubungkan akun staf aktif ke profil dokter setelah STR atau registri resmi diperiksa secara manual.</p>
      </header>
      <div className="grid gap-6 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <form onSubmit={(event) => void verifyAccount(event)} className="space-y-4 rounded-xl border border-teal-100 bg-teal-50/40 p-4">
          <h3 className="font-semibold text-slate-900">Hubungkan akun staf</h3>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Profil dokter dengan STR *</span>
            <select required value={doctorId} onChange={(event) => { setDoctorId(event.target.value); setUserId(''); setAttested(false) }} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
              <option value="">Pilih dokter</option>
              {availableDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctorName(doctor.id)}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Akun staf rumah sakit *</span>
            <select required value={userId} onChange={(event) => { setUserId(event.target.value); setAttested(false) }} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
              <option value="">Pilih staf</option>
              {availableStaff.map((member) => <option key={member.id} value={member.id}>{member.full_name || 'Nama belum diatur'} · {member.id.slice(0, 8)}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Metode pemeriksaan *</span>
            <select value={method} onChange={(event) => { setMethod(event.target.value as typeof method); setAttested(false) }} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">
              <option value="str_document_reviewed">Dokumen STR diperiksa langsung</option>
              <option value="official_registry_checked">Registri resmi diperiksa</option>
            </select>
          </label>
          <label className="flex items-start gap-2 text-xs leading-5 text-slate-600">
            <input type="checkbox" checked={attested} onChange={(event) => setAttested(event.target.checked)} className="mt-1" />
            Saya menyatakan identitas dokter dan kredensialnya telah diperiksa secara manual dan sesuai.
          </label>
          <button type="submit" disabled={busy || loading || !doctorId || !userId || !attested} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
            {busy ? 'Memproses...' : 'Verifikasi dan berikan akses'}
          </button>
          <p className="text-xs leading-5 text-amber-800">Sistem tidak memeriksa keabsahan STR ke lembaga eksternal. Verifikasi dilakukan oleh Hospital Admin berdasarkan bukti yang diperiksa.</p>
        </form>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold text-slate-900">Akun dokter terverifikasi ({activeAccounts.length})</h3>
            <button type="button" onClick={() => void loadData()} disabled={loading || busy} className="text-xs font-semibold text-teal-800">Perbarui</button>
          </div>
          {notice && <p role={notice.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-3 py-2 text-xs ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.text}</p>}
          {loading ? <p className="py-8 text-center text-sm text-slate-500">Memuat data verifikasi...</p> : activeAccounts.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Belum ada akun dokter yang diverifikasi.</p> : activeAccounts.map((account) => (
            <article key={account.doctor_id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{doctorName(account.doctor_id)}</p>
                <p className="mt-1 text-sm text-slate-600">{staffName(account.user_id)}</p>
                <p className="mt-1 text-xs text-slate-400">{account.verification_method === 'str_document_reviewed' ? 'Dokumen STR diperiksa' : 'Registri resmi diperiksa'} · {new Date(account.verified_at).toLocaleDateString('id-ID')}</p>
              </div>
              <button type="button" onClick={() => void revokeAccount(account)} disabled={busy} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 disabled:opacity-50"><X className="size-3.5" /> Cabut akses</button>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
