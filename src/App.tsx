import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { AuthProvider } from '@/features/auth/auth-context'
import { useAuth } from '@/features/auth/use-auth'
import { LoginPage, ResetPasswordPage } from '@/features/auth/login-page'
import { navigate } from '@/app/router/navigation'
import { SuperadminDashboard } from '@/features/superadmin/superadmin-dashboard'
import { HospitalAdminDashboard } from '@/features/hospital-admin/hospital-admin-dashboard'
import { HospitalStaffDashboard } from '@/features/hospital-admin/hospital-staff-dashboard'
import { AcceptInvitationPage } from '@/features/auth/accept-invitation-page'
import { PublicSiteEntry } from '@/features/public-website/public-hospital-website'
import { IntroOpening } from '@/components/shared/intro-opening'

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

const authPaths = ['/login', '/dashboard', '/staff', '/superadmin', '/no-access', '/reset-password', '/accept-invitation']

function AppRoutes() {
  const { session, loading, accessLoading, isSuperadmin, memberships } = useAuth()
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (path === '/' || !authPaths.includes(path)) return
    if (path === '/accept-invitation') return
    if (loading || accessLoading) return
    const invitationToken = new URLSearchParams(window.location.search).get('invite_token')?.trim()
    if (session && path === '/login' && invitationToken) {
      navigate(`/accept-invitation?token=${encodeURIComponent(invitationToken)}`, true)
      return
    }
    const hasAdminAccess = memberships.some((membership) => membership.role === 'hospital_admin')
    const hasStaffAccess = memberships.some((membership) => membership.role === 'hospital_staff')
    const hasAccess = isSuperadmin || hasAdminAccess || hasStaffAccess
    const defaultPath = isSuperadmin ? '/superadmin' : hasAdminAccess ? '/dashboard' : hasStaffAccess ? '/staff' : '/no-access'
    if (!session && path !== '/login') navigate('/login', true)
    else if (session && path === '/login') navigate(defaultPath, true)
    else if (session && path === '/dashboard' && isSuperadmin) navigate('/superadmin', true)
    else if (session && path === '/dashboard' && !hasAdminAccess && hasStaffAccess) navigate('/staff', true)
    else if (session && path === '/staff' && !hasStaffAccess) navigate(defaultPath, true)
    else if (session && path === '/superadmin' && !isSuperadmin) navigate(defaultPath, true)
    else if (session && path !== '/reset-password' && !hasAccess && path !== '/no-access') navigate('/no-access', true)
    else if (session && path === '/no-access' && hasAccess) navigate(defaultPath, true)
  }, [session, loading, accessLoading, isSuperadmin, memberships, path])

  if (loading || (session && accessLoading)) return <LoadingScreen />
  if (path === '/accept-invitation') return <AcceptInvitationPage />
  if (path === '/reset-password' && session) return <ResetPasswordPage />
  if (path === '/' || !authPaths.includes(path)) return <><IntroOpening /><PublicSiteEntry path={path} /></>
  if (!session) return <LoginPage />
  if (path === '/no-access') return <NoAccessPage />
  if (path === '/staff') return <HospitalStaffDashboard />
  return path === '/superadmin' ? <SuperadminDashboard /> : <HospitalAdminDashboard />
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}
