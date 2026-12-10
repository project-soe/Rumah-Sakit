import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, Copy, ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const TURNSTILE_SITE_KEY = '0x4AAAAAAGo0OXSPRbuxgiyj'

type DepartmentOption = { id: string; name: string }
type DoctorOption = {
  id: string
  full_name: string
  academic_title: string | null
  specialization: string | null
  department_id: string
}
export type RegistrationConfig = {
  enabled: boolean
  hospital?: { name: string; slug: string }
  settings?: { minimum_lead_days: number; maximum_advance_days: number }
  departments?: DepartmentOption[]
  doctors?: DoctorOption[]
}

type FormValues = {
  patientName: string
  birthDate: string
  gender: string
  phone: string
  email: string
  address: string
  departmentId: string
  doctorId: string
  requestedVisitDate: string
  honeypot: string
}

type RegistrationResult = {
  registrationCode: string
  statusToken: string
  message: string
}

type StatusResult = {
  registration: {
    registration_code: string
    status: 'submitted' | 'reviewed' | 'scheduled' | 'cancelled'
    requested_visit_date: string
    created_at: string
  }
}

type TurnstileOptions = {
  sitekey: string
  action: string
  callback: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
}

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string
      reset: (widgetId?: string) => void
      remove: (widgetId?: string) => void
    }
  }
}

const emptyForm: FormValues = {
  patientName: '',
  birthDate: '',
  gender: '',
  phone: '',
  email: '',
  address: '',
  departmentId: '',
  doctorId: '',
  requestedVisitDate: '',
  honeypot: '',
}

function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function statusLabel(status: StatusResult['registration']['status']) {
  return ({
    submitted: 'Menunggu ditinjau petugas',
    reviewed: 'Sudah ditinjau petugas',
    scheduled: 'Jadwal telah dikonfirmasi rumah sakit',
    cancelled: 'Pendaftaran dibatalkan',
  })[status]
}

export function PatientRegistrationPage({
  slug,
  config,
  loading,
}: {
  slug: string
  config: RegistrationConfig | null
  loading: boolean
}) {
  const [mode, setMode] = useState<'submit' | 'status'>('submit')
  const [form, setForm] = useState<FormValues>(emptyForm)
  const [turnstileToken, setTurnstileToken] = useState('')
  const [captchaReady, setCaptchaReady] = useState(false)
  const [captchaError, setCaptchaError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<RegistrationResult | null>(null)
  const [registrationCode, setRegistrationCode] = useState('')
  const [statusToken, setStatusToken] = useState('')
  const [statusResult, setStatusResult] = useState<StatusResult['registration'] | null>(null)
  const [copied, setCopied] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (!config?.enabled || !containerRef.current) return
    let cancelled = false
    const renderWidget = () => {
      if (cancelled || !window.turnstile || !containerRef.current) return
      if (widgetIdRef.current) window.turnstile.remove(widgetIdRef.current)
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        action: 'patient_registration',
        callback: (token) => {
          setTurnstileToken(token)
          setCaptchaError('')
        },
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => {
          setTurnstileToken('')
          setCaptchaError('Verifikasi keamanan gagal dimuat. Silakan muat ulang halaman.')
        },
      })
      setCaptchaReady(true)
    }

    let script = document.querySelector<HTMLScriptElement>('#cloudflare-turnstile-script')
    const handleLoad = () => renderWidget()
    const handleError = () => setCaptchaError('Layanan verifikasi keamanan tidak dapat dimuat.')
    if (!script) {
      script = document.createElement('script')
      script.id = 'cloudflare-turnstile-script'
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.addEventListener('load', handleLoad)
      script.addEventListener('error', handleError)
      document.head.append(script)
    } else if (window.turnstile) {
      window.setTimeout(renderWidget, 0)
    } else {
      script.addEventListener('load', handleLoad)
      script.addEventListener('error', handleError)
    }

    return () => {
      cancelled = true
      script?.removeEventListener('load', handleLoad)
      script?.removeEventListener('error', handleError)
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
  }, [config?.enabled])

  const minimumDate = config?.settings
    ? shiftDate(new Date().toISOString().slice(0, 10), config.settings.minimum_lead_days)
    : undefined
  const maximumDate = config?.settings
    ? shiftDate(new Date().toISOString().slice(0, 10), config.settings.maximum_advance_days)
    : undefined
  const selectedDoctors = (config?.doctors ?? []).filter((doctor) => doctor.department_id === form.departmentId)

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function resetCaptcha() {
    setTurnstileToken('')
    if (widgetIdRef.current && window.turnstile) window.turnstile.reset(widgetIdRef.current)
  }

  async function copyValue(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
    } catch {
      setError('Tidak dapat menyalin otomatis. Silakan pilih dan salin teks secara manual.')
    }
  }

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!turnstileToken) {
      setError('Selesaikan verifikasi keamanan terlebih dahulu.')
      return
    }
    setSubmitting(true)
    const { data, error: requestError } = await supabase.functions.invoke('patient-registration', {
      body: {
        action: 'submit',
        slug,
        patientName: form.patientName,
        birthDate: form.birthDate,
        gender: form.gender,
        phone: form.phone,
        email: form.email,
        address: form.address,
        departmentId: form.departmentId || null,
        doctorId: form.doctorId || null,
        requestedVisitDate: form.requestedVisitDate,
        consent: true,
        honeypot: form.honeypot,
        turnstileToken,
      },
    })
    setSubmitting(false)
    resetCaptcha()
    if (requestError || !data?.success) {
      setError(data?.error || 'Pendaftaran gagal dikirim. Silakan coba kembali.')
      return
    }
    setResult(data as RegistrationResult)
    setForm(emptyForm)
    setNotice('Simpan kode dan token status ini. Token tidak akan ditampilkan kembali.')
  }

  async function lookupStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setStatusResult(null)
    if (!turnstileToken) {
      setError('Selesaikan verifikasi keamanan terlebih dahulu.')
      return
    }
    setSubmitting(true)
    const { data, error: requestError } = await supabase.functions.invoke('patient-registration', {
      body: {
        action: 'status',
        slug,
        registrationCode,
        statusToken,
        turnstileToken,
      },
    })
    setSubmitting(false)
    resetCaptcha()
    if (requestError || !data?.registration) {
      setError(data?.error || 'Status pendaftaran tidak dapat ditemukan.')
      return
    }
    setStatusResult((data as StatusResult).registration)
  }

  if (loading) return <section className="mx-auto max-w-3xl px-5 py-20 text-center text-sm text-slate-500">Memuat layanan pendaftaran...</section>
  if (!config?.enabled) return (
    <section className="mx-auto max-w-3xl px-5 py-20 text-center">
      <h1 className="text-3xl font-bold text-slate-900">Pendaftaran online belum tersedia</h1>
      <p className="mt-3 text-sm leading-7 text-slate-600">Silakan hubungi rumah sakit melalui halaman kontak untuk informasi pendaftaran.</p>
    </section>
  )

  return (
    <section className="mx-auto max-w-4xl px-5 py-12 sm:py-16">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-teal-700">Layanan pasien</p>
        <h1 className="mt-3 text-3xl font-bold text-slate-900 sm:text-4xl">Pendaftaran online</h1>
        <p className="mt-4 text-sm leading-7 text-slate-600">Ajukan permintaan kunjungan ke {config.hospital?.name || 'rumah sakit'}. Tanggal yang dipilih merupakan permintaan dan belum menjadi jadwal yang dikonfirmasi.</p>
      </div>

      <div className="mx-auto mt-8 flex max-w-md rounded-xl border border-slate-200 bg-white p-1">
        <button type="button" onClick={() => { setMode('submit'); setError(''); setStatusResult(null) }} className={`flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold ${mode === 'submit' ? 'bg-[#123b46] text-white' : 'text-slate-600 hover:bg-slate-50'}`}>Ajukan pendaftaran</button>
        <button type="button" onClick={() => { setMode('status'); setError(''); setResult(null) }} className={`flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold ${mode === 'status' ? 'bg-[#123b46] text-white' : 'text-slate-600 hover:bg-slate-50'}`}>Cek status</button>
      </div>

      {error && <p role="alert" className="mx-auto mt-6 max-w-2xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="mx-auto mt-6 max-w-2xl rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">{notice}</p>}

      {result && (
        <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex items-center gap-2 font-semibold text-emerald-900"><CheckCircle2 className="size-5" /> Permintaan berhasil dikirim</div>
          <p className="mt-2 text-sm leading-6 text-emerald-800">{result.message}</p>
          <div className="mt-4 space-y-3 rounded-xl bg-white p-4">
            <div><p className="text-xs font-medium text-slate-500">Kode pendaftaran</p><div className="mt-1 flex items-center justify-between gap-3"><code className="break-all font-semibold text-slate-900">{result.registrationCode}</code><button type="button" onClick={() => void copyValue('Kode pendaftaran', result.registrationCode)} aria-label="Salin kode pendaftaran" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Copy className="size-4" /></button></div></div>
            <div><p className="text-xs font-medium text-slate-500">Token rahasia untuk cek status</p><div className="mt-1 flex items-center justify-between gap-3"><code className="break-all text-xs text-slate-900">{result.statusToken}</code><button type="button" onClick={() => void copyValue('Token status', result.statusToken)} aria-label="Salin token status" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Copy className="size-4" /></button></div></div>
            {copied && <p className="text-xs text-emerald-700">{copied} berhasil disalin.</p>}
          </div>
          <p className="mt-3 text-xs leading-5 text-emerald-800">Simpan kedua informasi ini. Token status hanya ditampilkan sekali dan diperlukan untuk melihat perkembangan permintaan.</p>
        </div>
      )}

      {mode === 'submit' ? (
        <form onSubmit={submitRegistration} className="mx-auto mt-8 max-w-2xl space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div><h2 className="text-lg font-semibold text-slate-900">Data pemohon</h2><p className="mt-1 text-xs text-slate-500">Isi data identitas dasar. Jangan masukkan diagnosis atau riwayat penyakit pada formulir ini.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2"><span className="mb-1.5 block text-sm font-medium text-slate-700">Nama lengkap *</span><input required minLength={2} maxLength={160} autoComplete="name" value={form.patientName} onChange={(event) => update('patientName', event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /></label>
            <label><span className="mb-1.5 block text-sm font-medium text-slate-700">Tanggal lahir *</span><input required type="date" max={new Date().toISOString().slice(0, 10)} value={form.birthDate} onChange={(event) => update('birthDate', event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /></label>
            <label><span className="mb-1.5 block text-sm font-medium text-slate-700">Jenis kelamin *</span><select required value={form.gender} onChange={(event) => update('gender', event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"><option value="">Pilih</option><option value="male">Laki-laki</option><option value="female">Perempuan</option><option value="other">Lainnya</option><option value="undisclosed">Tidak ingin menyebutkan</option></select></label>
            <label><span className="mb-1.5 block text-sm font-medium text-slate-700">Nomor telepon *</span><input required type="tel" autoComplete="tel" placeholder="+628123456789" value={form.phone} onChange={(event) => update('phone', event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /></label>
            <label><span className="mb-1.5 block text-sm font-medium text-slate-700">Email (opsional)</span><input type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => update('email', event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /></label>
            <label className="sm:col-span-2"><span className="mb-1.5 block text-sm font-medium text-slate-700">Alamat (opsional)</span><textarea maxLength={500} rows={2} autoComplete="street-address" value={form.address} onChange={(event) => update('address', event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /></label>
          </div>

          <div className="border-t border-slate-100 pt-5"><h2 className="text-lg font-semibold text-slate-900">Permintaan kunjungan</h2><p className="mt-1 text-xs text-slate-500">Pilihan departemen dan dokter mengikuti data aktif rumah sakit.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="mb-1.5 block text-sm font-medium text-slate-700">Departemen (opsional)</span><select value={form.departmentId} onChange={(event) => { update('departmentId', event.target.value); update('doctorId', '') }} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"><option value="">Belum memilih</option>{(config.departments ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label><span className="mb-1.5 block text-sm font-medium text-slate-700">Dokter (opsional)</span><select disabled={!form.departmentId} value={form.doctorId} onChange={(event) => update('doctorId', event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none disabled:bg-slate-50"><option value="">Belum memilih</option>{selectedDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.full_name}{doctor.academic_title ? `, ${doctor.academic_title}` : ''}{doctor.specialization ? ` — ${doctor.specialization}` : ''}</option>)}</select></label>
            <label className="sm:col-span-2"><span className="mb-1.5 block text-sm font-medium text-slate-700">Tanggal kunjungan yang diminta *</span><input required type="date" min={minimumDate} max={maximumDate} value={form.requestedVisitDate} onChange={(event) => update('requestedVisitDate', event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /><span className="mt-1 block text-xs text-slate-500">Tanggal ini belum menjadi jadwal pasti. Petugas rumah sakit akan menghubungi Anda untuk konfirmasi.</span></label>
          </div>

          <input aria-hidden="true" tabIndex={-1} autoComplete="off" value={form.honeypot} onChange={(event) => update('honeypot', event.target.value)} className="absolute -left-[10000px] h-px w-px opacity-0" />
          <label className="flex items-start gap-3 text-sm leading-6 text-slate-600"><input required type="checkbox" className="mt-1 size-4 accent-teal-700" /><span>Saya menyetujui pemrosesan data identitas untuk permintaan pendaftaran ini dan memahami bahwa jadwal kunjungan harus dikonfirmasi oleh petugas rumah sakit.</span></label>

          <div className="space-y-2 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700"><ShieldCheck className="size-4 text-teal-700" /> Verifikasi keamanan</div>
            <div ref={containerRef} className="min-h-[65px]" />
            {!captchaReady && !captchaError && <p className="text-xs text-slate-500">Memuat verifikasi Cloudflare...</p>}
            {captchaError && <p role="alert" className="text-xs text-rose-700">{captchaError}</p>}
          </div>

          <button type="submit" disabled={submitting || !turnstileToken} className="w-full rounded-xl bg-[#123b46] px-5 py-3 font-semibold text-white transition hover:bg-[#0d3038] disabled:cursor-not-allowed disabled:opacity-50">{submitting ? 'Mengirim permintaan...' : 'Kirim permintaan pendaftaran'}</button>
          <p className="text-center text-xs leading-5 text-slate-500">Data yang diminta terbatas pada identitas dan kebutuhan kunjungan awal. Informasi medis disampaikan langsung kepada tenaga kesehatan melalui proses pemeriksaan.</p>
        </form>
      ) : (
        <form onSubmit={lookupStatus} className="mx-auto mt-8 max-w-2xl space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div><h2 className="text-lg font-semibold text-slate-900">Cek status permintaan</h2><p className="mt-1 text-xs leading-5 text-slate-500">Masukkan kode pendaftaran dan token rahasia yang diberikan setelah formulir dikirim.</p></div>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Kode pendaftaran</span><input required value={registrationCode} onChange={(event) => setRegistrationCode(event.target.value.toUpperCase())} placeholder="REG-20261210-..." className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Token status</span><input required type="password" minLength={32} value={statusToken} onChange={(event) => setStatusToken(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100" /></label>
          <div className="space-y-2 border-t border-slate-100 pt-5"><div className="flex items-center gap-2 text-sm font-medium text-slate-700"><ShieldCheck className="size-4 text-teal-700" /> Verifikasi keamanan</div><div ref={containerRef} className="min-h-[65px]" />{!captchaReady && !captchaError && <p className="text-xs text-slate-500">Memuat verifikasi Cloudflare...</p>}{captchaError && <p role="alert" className="text-xs text-rose-700">{captchaError}</p>}</div>
          <button type="submit" disabled={submitting || !turnstileToken} className="w-full rounded-xl bg-[#123b46] px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{submitting ? 'Memeriksa...' : 'Periksa status'}</button>
          {statusResult && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="font-semibold text-slate-900">{statusLabel(statusResult.status)}</p><p className="mt-2 text-sm text-slate-600">Kode: {statusResult.registration_code}</p><p className="mt-1 text-sm text-slate-600">Tanggal diminta: {new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${statusResult.requested_visit_date}T00:00:00Z`))}</p><p className="mt-1 text-xs text-slate-500">Dikirim: {new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(statusResult.created_at))}</p></div>}
        </form>
      )}
    </section>
  )
}
