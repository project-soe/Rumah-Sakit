import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, HeartPulse, ShieldCheck } from 'lucide-react'
import { useAuth } from './use-auth'
import { navigate } from '@/app/router/navigation'

export function LoginPage() {
  const { signIn, sendPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const error = await signIn(email.trim(), password)
    setBusy(false)
    if (error) {
      setIsError(true)
      setMessage('Email atau kata sandi tidak valid. Periksa kembali lalu coba lagi.')
      return
    }
    const invitationToken = new URLSearchParams(window.location.search).get('invite_token')?.trim()
    if (invitationToken) {
      navigate(`/accept-invitation?token=${encodeURIComponent(invitationToken)}`, true)
      return
    }
    navigate('/dashboard', true)
  }

  async function handleReset() {
    if (!email.trim()) {
      setIsError(true)
      setMessage('Masukkan email akun terlebih dahulu untuk menerima tautan reset.')
      return
    }
    setBusy(true)
    const error = await sendPasswordReset(email.trim())
    setBusy(false)
    setIsError(Boolean(error))
    setMessage(
      error
        ? 'Tautan reset belum dapat dikirim. Periksa konfigurasi email atau coba lagi.'
        : 'Jika email terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim.',
    )
  }

  return (
    <main className="min-h-screen bg-[#f5f7f8] text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden overflow-hidden bg-[#123b46] px-14 py-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="absolute -right-28 -top-24 h-96 w-96 rounded-full border border-white/10" />
          <div className="absolute -bottom-40 -left-20 h-[34rem] w-[34rem] rounded-full border border-white/10" />
          <div className="relative flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-white/10">
              <HeartPulse className="size-6" />
            </span>
            <div>
              <p className="font-semibold tracking-wide">Rumah Sakit</p>
              <p className="text-xs text-white/60">Hospital Management Platform</p>
            </div>
          </div>
          <div className="relative max-w-xl pb-10">
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.22em] text-teal-200">
              Satu platform, banyak kemungkinan
            </p>
            <h1 className="font-heading text-5xl leading-tight">
              Kelola layanan rumah sakit dengan lebih terarah.
            </h1>
            <p className="mt-6 max-w-md leading-7 text-white/70">
              Ruang kerja terpadu untuk mengelola profil, informasi layanan, dan operasional website rumah sakit.
            </p>
            <div className="mt-10 flex items-center gap-3 text-sm text-white/70">
              <ShieldCheck className="size-5 text-teal-200" />
              Akses berbasis akun dan kewenangan
            </div>
          </div>
          <p className="relative text-xs text-white/40">© 2026 Rumah-Sakit Platform</p>
        </section>

        <section className="flex items-center justify-center px-6 py-12 sm:px-10">
          <div className="w-full max-w-md">
            <div className="mb-10 flex items-center gap-3 lg:hidden">
              <span className="flex size-11 items-center justify-center rounded-xl bg-[#123b46] text-white">
                <HeartPulse className="size-6" />
              </span>
              <div>
                <p className="font-semibold">Rumah Sakit</p>
                <p className="text-xs text-slate-500">Hospital Management Platform</p>
              </div>
            </div>
            <p className="text-sm font-semibold text-teal-700">SELAMAT DATANG KEMBALI</p>
            <h2 className="mt-3 font-heading text-4xl text-slate-900">Masuk ke akun</h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Gunakan email akun yang telah didaftarkan atau diundang oleh administrator.
            </p>

            <form className="mt-9 space-y-5" onSubmit={handleSubmit}>
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-medium text-slate-700">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@rumahsakit.id"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none transition focus:border-teal-700 focus:ring-4 focus:ring-teal-700/10"
                />
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="password" className="text-sm font-medium text-slate-700">
                    Kata sandi
                  </label>
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={busy}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-900 disabled:opacity-50"
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-white px-4 pr-12 text-sm outline-none transition focus:border-teal-700 focus:ring-4 focus:ring-teal-700/10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {message && (
                <p
                  role="status"
                  className={`rounded-xl px-4 py-3 text-sm ${isError ? 'bg-red-50 text-red-700' : 'bg-teal-50 text-teal-800'}`}
                >
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white transition hover:bg-[#1b5662] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? 'Memproses...' : 'Masuk'}
                {!busy && <ArrowRight className="size-4" />}
              </button>
            </form>

            <p className="mt-8 text-center text-xs leading-5 text-slate-400">
              Akses hanya diberikan kepada akun yang memiliki keanggotaan atau peran aktif.
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}

export function ResetPasswordPage() {
  const { updatePassword } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmation) {
      setIsError(true)
      setMessage('Konfirmasi kata sandi tidak sama.')
      return
    }
    setBusy(true)
    const error = await updatePassword(password)
    setBusy(false)
    setIsError(Boolean(error))
    setMessage(error ? 'Kata sandi belum berhasil diperbarui.' : 'Kata sandi berhasil diperbarui.')
    if (!error) window.setTimeout(() => navigate('/dashboard', true), 900)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5 py-12">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="font-heading text-3xl">Atur ulang kata sandi</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">Buat kata sandi baru untuk akun Anda.</p>
        <label htmlFor="new-password" className="mb-2 mt-7 block text-sm font-medium">Kata sandi baru</label>
        <input id="new-password" type="password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-teal-700" />
        <label htmlFor="confirm-password" className="mb-2 mt-5 block text-sm font-medium">Ulangi kata sandi</label>
        <input id="confirm-password" type="password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="h-12 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-teal-700" />
        {message && <p role="status" className={`mt-4 rounded-lg p-3 text-sm ${isError ? 'bg-red-50 text-red-700' : 'bg-teal-50 text-teal-800'}`}>{message}</p>}
        <button disabled={busy} className="mt-6 h-12 w-full rounded-xl bg-[#123b46] text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Menyimpan...' : 'Simpan kata sandi'}</button>
      </form>
    </main>
  )
}
