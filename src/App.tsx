import { useEffect, useState } from 'react'
import { Building2, HeartPulse, LogOut, ShieldCheck, Users } from 'lucide-react'
import { AuthProvider } from '@/features/auth/auth-context'
import { useAuth } from '@/features/auth/use-auth'
import { LoginPage, ResetPasswordPage } from '@/features/auth/login-page'
import { navigate } from '@/app/router/navigation'
import { SuperadminDashboard } from '@/features/superadmin/superadmin-dashboard'
import { HospitalAdminDashboard } from '@/features/hospital-admin/hospital-admin-dashboard'
import { AcceptInvitationPage } from '@/features/auth/accept-invitation-page'

function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8]">
      <div className="text-center">
        <div className="mx-auto size-9 animate-spin rounded-full border-4 border-slate-200 border-t-teal-800" />
        <p className="mt-4 text-sm text-slate-500">Memeriksa sesi dan hak akses...</p>
      </div>
    </main>
  )
}

function NoAccessPage() {
  const { signOut } = useAuth()
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7f8] px-5">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <ShieldCheck className="mx-auto size-10 text-amber-600" />
        <h1 className="mt-5 font-heading text-3xl">Akses belum tersedia</h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Akun berhasil masuk, tetapi belum memiliki peran Superadmin atau keanggotaan rumah sakit yang aktif.
          Hubungi administrator platform untuk mendapatkan peran yang sesuai.
        </p>
        <button onClick={() => void signOut()} className="mt-7 rounded-xl bg-[#123b46] px-5 py-3 text-sm font-semibold text-white">
          Keluar dari akun
        </button>
      </section>
    </main>
  )
}

function DashboardPage({ superadmin = false }: { superadmin?: boolean }) {
  const { fullName, memberships, signOut } = useAuth()
  const [signOutError, setSignOutError] = useState('')
  async function handleSignOut() {
    try {
      await signOut()
      navigate('/login', true)
    } catch {
      setSignOutError('Tidak dapat keluar. Silakan coba lagi.')
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f8]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#123b46] text-white"><HeartPulse className="size-5" /></span>
            <div>
              <p className="font-semibold text-slate-900">Rumah Sakit</p>
              <p className="text-xs text-slate-500">{superadmin ? 'Platform Superadmin' : 'Hospital Workspace'}</p>
            </div>
          </div>
          <button onClick={handleSignOut} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
            <LogOut className="size-4" /> Keluar
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">{superadmin ? 'Platform overview' : 'Dashboard'}</p>
        <h1 className="mt-2 font-heading text-4xl text-slate-900">Selamat datang{fullName ? `, ${fullName}` : ''}.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
          Autentikasi berhasil. Sesi akun dan kewenangan dasar telah dimuat dari Supabase.
        </p>
        {signOutError && <p role="alert" className="mt-4 text-sm text-red-700">{signOutError}</p>}
        <div className="mt-9 grid gap-4 md:grid-cols-2">
          {superadmin ? (
            <article className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex size-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><ShieldCheck className="size-5" /></div>
              <h2 className="mt-5 font-semibold">Superadmin</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">Peran platform terverifikasi melalui tabel user_roles. Modul manajemen tenant akan dibangun pada fase berikutnya.</p>
            </article>
          ) : (
            <>
              <article className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex size-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Building2 className="size-5" /></div>
                <h2 className="mt-5 font-semibold">Keanggotaan rumah sakit</h2>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{memberships.length}</p>
                <p className="mt-1 text-sm text-slate-500">Tenant aktif yang dapat diakses akun ini.</p>
              </article>
              <article className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex size-11 items-center justify-center rounded-xl bg-sky-50 text-sky-800"><Users className="size-5" /></div>
                <h2 className="mt-5 font-semibold">Akses pengguna</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">Role dan membership dimuat dari database, bukan dari metadata yang dapat diubah di sisi klien.</p>
              </article>
            </>
          )}
        </div>
      </div>
    </main>
  )
}

function AppRoutes() {
  const { session, loading, accessLoading, isSuperadmin, memberships } = useAuth()
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (path === '/accept-invitation') return
    if (loading || accessLoading) return
    const hasAccess = isSuperadmin || memberships.some((membership) => membership.role === 'hospital_admin')
    if (!session && path !== '/login') navigate('/login', true)
    else if (session && path === '/login') navigate(isSuperadmin ? '/superadmin' : hasAccess ? '/dashboard' : '/no-access', true)
    else if (session && path === '/dashboard' && isSuperadmin) navigate('/superadmin', true)
    else if (session && path === '/superadmin' && !isSuperadmin) navigate(hasAccess ? '/dashboard' : '/no-access', true)
    else if (session && path !== '/reset-password' && !hasAccess && path !== '/no-access') navigate('/no-access', true)
    else if (session && path === '/no-access' && hasAccess) navigate(isSuperadmin ? '/superadmin' : '/dashboard', true)
    else if (!['/login', '/dashboard', '/superadmin', '/no-access', '/reset-password', '/accept-invitation'].includes(path)) navigate(session ? (hasAccess ? (isSuperadmin ? '/superadmin' : '/dashboard') : '/no-access') : '/login', true)
  }, [session, loading, accessLoading, isSuperadmin, memberships.length, path])

  if (loading || (session && accessLoading)) return <LoadingScreen />
  if (path === '/accept-invitation') return <AcceptInvitationPage />
  if (path === '/reset-password' && session) return <ResetPasswordPage />
  if (!session) return <LoginPage />
  if (path === '/no-access') return <NoAccessPage />
  return path === '/superadmin' ? <SuperadminDashboard /> : <HospitalAdminDashboard />
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}
