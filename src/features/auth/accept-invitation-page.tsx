import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, CheckCircle2, HeartPulse, LoaderCircle, ShieldCheck } from 'lucide-react'
import { useAuth } from './use-auth'
import { supabase } from '@/lib/supabase'

type Stage = 'form' | 'waiting' | 'accepting' | 'success' | 'error'

export function AcceptInvitationPage() {
  const { session, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [otp, setOtp] = useState('')
  const [otpBusy, setOtpBusy] = useState(false)
  const [resendBusy, setResendBusy] = useState(false)
  const [stage, setStage] = useState<Stage>('form')
  const [message, setMessage] = useState('')
  const attempted = useRef(false)
  const searchParams = new URLSearchParams(window.location.search)
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const token = searchParams.get('token')?.trim() ?? ''
  const verificationReturned = searchParams.get('verified') === '1'
  const verificationError = searchParams.has('error') || searchParams.has('error_code') || hashParams.has('error') || hashParams.has('error_code')

  useEffect(() => {
    if (loading || !session || !token || attempted.current) return
    attempted.current = true
    setStage('accepting')
    void supabase.rpc('accept_invitation', { p_token: token }).then(({ error }) => {
      if (error) {
        setStage('error')
        setMessage('Undangan tidak cocok dengan akun yang sedang masuk, sudah digunakan, atau telah kedaluwarsa. Pastikan masuk menggunakan email yang diundang.')
        return
      }
      setStage('success')
      setMessage('Undangan berhasil diterima. Keanggotaan rumah sakit Anda sudah aktif.')
      window.setTimeout(() => window.location.replace('/dashboard'), 1200)
    })
  }, [loading, session, token])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    if (!token) {
      setStage('error')
      setMessage('Token undangan tidak ditemukan. Minta administrator mengirim tautan undangan yang baru.')
      return
    }
    if (password.length < 8) {
      setStage('error')
      setMessage('Kata sandi minimal 8 karakter.')
      return
    }
    if (password !== confirmation) {
      setStage('error')
      setMessage('Konfirmasi kata sandi tidak sama.')
      return
    }
    setStage('accepting')
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: `${window.location.origin}/accept-invitation?token=${encodeURIComponent(token)}&verified=1`,
      },
    })
    if (error) {
      if (error.message.toLowerCase().includes('already registered')) {
        setStage('waiting')
        setMessage('Email ini sudah memiliki akun. Jika akun belum terverifikasi, masukkan email pada bagian verifikasi lalu kirim ulang OTP atau link. Jika sudah terverifikasi, silakan masuk menggunakan akun tersebut.')
      } else {
        setStage('error')
        setMessage('Pendaftaran belum berhasil. Periksa email dan kata sandi, lalu coba lagi.')
      }
      return
    }
    if (data.session) {
      attempted.current = true
      setStage('accepting')
      const { error: acceptError } = await supabase.rpc('accept_invitation', { p_token: token })
      if (acceptError) {
        setStage('error')
        setMessage('Akun berhasil dibuat, tetapi undangan belum dapat diterima. Pastikan email sudah terverifikasi dan gunakan tautan undangan yang sama setelah masuk.')
        return
      }
      setStage('success')
      setMessage('Pendaftaran dan penerimaan undangan berhasil. Anda akan diarahkan ke dashboard.')
      window.setTimeout(() => window.location.replace('/dashboard'), 1200)
      return
    }
    setStage('waiting')
    setMessage('Akun awal berhasil dibuat. Buka email konfirmasi dari Supabase pada alamat tersebut. Setelah konfirmasi, Anda akan kembali ke halaman ini untuk mengaktifkan keanggotaan.')
  }

  async function handleResendVerification() {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      setMessage('Masukkan email yang digunakan saat pendaftaran terlebih dahulu.')
      return
    }
    setResendBusy(true)
    setMessage('')
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: normalizedEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/accept-invitation?token=${encodeURIComponent(token)}&verified=1`,
      },
    })
    setResendBusy(false)
    if (error) {
      const lowerMessage = error.message.toLowerCase()
      setMessage(lowerMessage.includes('already confirmed')
        ? 'Email akun ini sudah terverifikasi. Silakan masuk menggunakan akun tersebut untuk menerima undangan.'
        : 'Email verifikasi belum dapat dikirim ulang. Tunggu sebentar sebelum mencoba lagi, lalu periksa konfigurasi email jika masalah berlanjut.')
      return
    }
    setStage('waiting')
    setMessage('Permintaan kirim ulang berhasil diproses. Periksa Kotak Masuk, Spam, dan Promosi. Gunakan OTP terbaru atau tautan verifikasi yang paling baru.')
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()
    const normalizedOtp = otp.replace(/\D/g, '')
    if (!normalizedEmail || normalizedOtp.length !== 6) {
      setMessage('Masukkan email undangan dan kode OTP 6 digit dari email konfirmasi.')
      return
    }
    setOtpBusy(true)
    setMessage('')
    const { data, error } = await supabase.auth.verifyOtp({
      email: normalizedEmail,
      token: normalizedOtp,
      type: 'email',
    })
    if (error || !data.session) {
      setOtpBusy(false)
      setMessage('Kode OTP tidak valid atau sudah kedaluwarsa. Periksa kode pada email konfirmasi terbaru.')
      return
    }
    attempted.current = true
    setStage('accepting')
    const { error: acceptError } = await supabase.rpc('accept_invitation', { p_token: token })
    setOtpBusy(false)
    if (acceptError) {
      setStage('error')
      setMessage('Email berhasil diverifikasi, tetapi undangan belum dapat diterima. Pastikan akun menggunakan email yang diundang dan minta administrator mengirim undangan baru bila diperlukan.')
      return
    }
    setStage('success')
    setMessage('Email berhasil diverifikasi dan undangan diterima. Keanggotaan rumah sakit Anda sudah aktif.')
    window.setTimeout(() => window.location.replace('/dashboard'), 1200)
  }
  async function signOutOtherAccount() {
    await supabase.auth.signOut()
    window.location.reload()
  }

  if (!token) {
    return <Notice title="Tautan undangan tidak lengkap" message="Token undangan tidak ditemukan. Minta Superadmin membuat tautan undangan baru." />
  }

  if (loading || stage === 'accepting') {
    return <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5"><div className="text-center"><LoaderCircle className="mx-auto size-9 animate-spin text-teal-800" /><p className="mt-4 text-sm text-slate-600">Memproses undangan...</p></div></main>
  }

  if (stage === 'success') return <Notice title="Undangan diterima" message={message} success />

  if (session && stage === 'error') {
    return <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5 py-10"><section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"><ShieldCheck className="size-9 text-amber-600" /><h1 className="mt-5 font-heading text-2xl text-slate-900">Perlu akun yang sesuai</h1><p className="mt-3 text-sm leading-6 text-slate-600">{message}</p><button onClick={() => void signOutOtherAccount()} className="mt-6 h-11 rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white">Keluar dan gunakan akun yang diundang</button></section></main>
  }

  if (!session && (stage === 'waiting' || verificationReturned || verificationError)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5 py-10">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="text-center">
            <ShieldCheck className="mx-auto size-10 text-teal-700" />
            <h1 className="mt-5 font-heading text-2xl text-slate-900">Verifikasi email Anda</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {message || 'Buka email konfirmasi dari Supabase. Anda bisa klik tautan verifikasi atau masukkan kode OTP 6 digit di bawah ini.'}
            </p>
          </div>
          <form onSubmit={handleVerifyOtp} className="mt-7 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Email undangan</span>
              <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-teal-700" placeholder="email yang menerima undangan" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Kode OTP 6 digit</span>
              <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} className="h-12 w-full rounded-xl border border-slate-200 px-3.5 text-center text-xl font-semibold tracking-[0.45em] outline-none focus:border-teal-700" placeholder="000000" />
            </label>
            <button disabled={otpBusy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#123b46] text-sm font-semibold text-white disabled:opacity-60">
              {otpBusy ? 'Memverifikasi...' : 'Verifikasi dengan kode OTP'}
            </button>
          </form>
          <button
            type="button"
            disabled={resendBusy}
            onClick={() => void handleResendVerification()}
            className="mt-3 flex h-11 w-full items-center justify-center rounded-xl border border-teal-800 px-4 text-sm font-semibold text-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {resendBusy ? 'Mengirim ulang...' : 'Kirim ulang OTP / link verifikasi'}
          </button>
          <p className="mt-5 text-center text-xs leading-5 text-slate-500">Jika tautan email sudah kedaluwarsa atau dibuka otomatis oleh pemindai email, gunakan OTP terbaru. Periksa juga folder Spam dan Promosi. Jangan bagikan kode ini kepada siapa pun.</p>
          <a href={'/login?invite_token=' + encodeURIComponent(token)} className="mt-5 block text-center text-sm font-semibold text-teal-800">Sudah punya akun? Masuk</a>
        </section>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-xl bg-[#123b46] text-white"><HeartPulse className="size-6" /></span><div><p className="font-semibold text-slate-900">Rumah Sakit</p><p className="text-xs text-teal-700">Registrasi melalui undangan</p></div></div>
        <p className="mt-8 text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Undangan administrator</p>
        <h1 className="mt-2 font-heading text-3xl text-slate-900">Aktifkan akun Anda</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Isi data akun menggunakan alamat email yang menerima undangan. Keanggotaan dan peran rumah sakit akan diverifikasi dari undangan yang sah.</p>
        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Nama lengkap</span><input required maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-teal-700" placeholder="Nama sesuai identitas" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Email undangan</span><input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-teal-700" placeholder="admin@rumahsakit.id" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Buat kata sandi</span><input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-teal-700" placeholder="Minimal 8 karakter" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Ulangi kata sandi</span><input required minLength={8} type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-teal-700" placeholder="Ulangi kata sandi" /></label>
          {stage === 'error' && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{message}</p>}
          <button className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#123b46] text-sm font-semibold text-white hover:bg-[#1b5360]">Daftar dan terima undangan <ArrowRight className="size-4" /></button>
        </form>
        <p className="mt-5 text-xs leading-5 text-slate-400">Jangan teruskan tautan ini kepada orang lain. Tautan hanya dapat digunakan untuk alamat email yang ditetapkan oleh administrator.</p>
      </section>
    </main>
  )
}

function Notice({ title, message, success = false }: { title: string; message: string; success?: boolean }) {
  return <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5"><section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">{success ? <CheckCircle2 className="mx-auto size-10 text-emerald-600" /> : <ShieldCheck className="mx-auto size-10 text-teal-700" />}<h1 className="mt-5 font-heading text-2xl text-slate-900">{title}</h1><p className="mt-3 text-sm leading-6 text-slate-500">{message}</p></section></main>
}
