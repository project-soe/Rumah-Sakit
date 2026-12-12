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
  const [stage, setStage] = useState<Stage>('form')
  const [message, setMessage] = useState('')
  const attempted = useRef(false)
  const searchParams = new URLSearchParams(window.location.search)
  const token = searchParams.get('token')?.trim() ?? ''
  const verificationReturned = searchParams.get('verified') === '1'
  const verificationError = searchParams.has('error')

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
      setStage('error')
      setMessage(error.message.toLowerCase().includes('already registered')
        ? 'Email ini sudah memiliki akun. Silakan masuk menggunakan akun tersebut, lalu buka kembali tautan undangan.'
        : 'Pendaftaran belum berhasil. Periksa email dan kata sandi, lalu coba lagi.')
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

  if (!session && (verificationReturned || verificationError)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5 py-10">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ShieldCheck className="mx-auto size-10 text-teal-700" />
          <h1 className="mt-5 font-heading text-2xl text-slate-900">Lanjutkan aktivasi akun</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Tautan verifikasi sudah diproses atau tidak dapat digunakan kembali. Jika email Anda telah terverifikasi, masuk menggunakan email dan kata sandi yang dibuat saat pendaftaran. Kami akan melanjutkan penerimaan undangan setelah Anda masuk.
          </p>
          <a href={`/login?invite_token=${encodeURIComponent(token)}`} className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white">
            Masuk dan lanjutkan undangan
          </a>
        </section>
      </main>
    )
  }

  if (stage === 'waiting') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5 py-10">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ShieldCheck className="mx-auto size-10 text-teal-700" />
          <h1 className="mt-5 font-heading text-2xl text-slate-900">Periksa email Anda</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">{message}</p>
          <p className="mt-3 text-sm leading-6 text-slate-500">Jika Anda sudah memiliki akun, tidak perlu mendaftar ulang. Masuk dengan akun tersebut untuk melanjutkan undangan.</p>
          <a href={`/login?invite_token=${encodeURIComponent(token)}`} className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white">
            Sudah punya akun? Masuk
          </a>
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
