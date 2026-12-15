import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Check,
  Copy,
  ChevronDown,
  FileText,
  LayoutDashboard,
  Images,
  LogOut,
  Menu,
  Newspaper,
  Palette,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  UserRound,
  UserRoundCheck,
  UserRoundX,
  X,
} from 'lucide-react'
import { useAuth } from '@/features/auth/use-auth'
import { navigate } from '@/app/router/navigation'
import { supabase } from '@/lib/supabase'
import { HospitalProfileEditor } from '@/features/hospital-admin/hospital-profile-editor'
import { HospitalSlugSettings } from '@/features/hospital-admin/hospital-slug-settings'
import { HospitalContactEditor } from '@/features/hospital-admin/hospital-contact-editor'
import { HospitalServicesFacilitiesManager } from '@/features/hospital-admin/hospital-services-facilities-manager'
import { HospitalDoctorsDepartmentsManager } from '@/features/hospital-admin/hospital-doctors-departments-manager'
import { HospitalDoctorSchedulesCredentials } from '@/features/hospital-admin/hospital-doctor-schedules-credentials'
import { HospitalMediaLibrary } from '@/features/hospital-admin/hospital-media-library'
import { HospitalNewsGalleryManager } from '@/features/hospital-admin/hospital-news-gallery-manager'
import { HospitalSiteCustomization } from '@/features/hospital-admin/hospital-site-customization'
import { HospitalRegistrationAccessManager } from '@/features/hospital-admin/hospital-registration-access-manager'
import { HospitalPatientCareAssignmentManager } from '@/features/hospital-admin/hospital-patient-care-assignment-manager'

type Hospital = {
  id: string
  name: string
  slug: string
  status: 'active' | 'inactive' | 'suspended'
}

type Member = {
  id: string
  user_id: string
  role: 'hospital_admin' | 'hospital_staff'
  is_active: boolean
  created_at: string
  full_name: string | null
}

type Invitation = {
  id: string
  email: string
  role: 'hospital_admin' | 'hospital_staff'
  status: 'pending' | 'accepted' | 'revoked'
  expires_at: string
  created_at: string
}

type Usage = {
  plan: string
  members: { used: number; limit: number | null }
  doctors: { used: number; limit: number | null }
  storage_bytes: { used: number; limit: number | null }
}

type View = 'overview' | 'members' | 'invitations' | 'registration-access' | 'care-assignments' | 'profile' | 'slug' | 'contacts' | 'services' | 'doctors' | 'doctor-operations' | 'media' | 'news-gallery' | 'site-customization'

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

function formatDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function Metric({
  label,
  value,
  description,
  icon: Icon,
}: {
  label: string
  value: string | number
  description: string
  icon: typeof Building2
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Icon className="size-5" /></span>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </article>
  )
}

function Status({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
      <span className={`size-1.5 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {active ? 'Aktif' : 'Nonaktif'}
    </span>
  )
}

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function HospitalAdminDashboard() {
  const { fullName, session, memberships, signOut } = useAuth()
  const adminMemberships = useMemo(() => memberships.filter((item) => item.role === 'hospital_admin'), [memberships])
  const [hospitalId, setHospitalId] = useState(adminMemberships[0]?.hospitalId ?? '')
  const [hospital, setHospital] = useState<Hospital | null>(null)
  const [hospitalOptions, setHospitalOptions] = useState<Array<{ id: string; name: string }>>([])
  const [members, setMembers] = useState<Member[]>([])
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [usage, setUsage] = useState<Usage | null>(null)
  const [contentCounts, setContentCounts] = useState({ doctors: 0, departments: 0, news: 0 })
  const [view, setView] = useState<View>('overview')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [busyMember, setBusyMember] = useState<string | null>(null)
  const [busyInvitation, setBusyInvitation] = useState<string | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [creatingInvitation, setCreatingInvitation] = useState(false)
  const [invitationLink, setInvitationLink] = useState('')
  const [copiedInvitation, setCopiedInvitation] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    const ids = adminMemberships.map((item) => item.hospitalId)
    if (ids.length === 0) return
    let active = true
    void supabase.from('hospitals').select('id,name').in('id', ids).then(({ data }) => {
      if (active) setHospitalOptions(data ?? [])
    })
    return () => { active = false }
  }, [adminMemberships])

  const loadData = useCallback(async () => {
    if (!hospitalId) {
      setLoading(false)
      setLoadError('Akun ini belum memiliki peran Hospital Admin.')
      return
    }
    setLoading(true)
    setLoadError('')
    const [hospitalResult, memberResult, invitationResult, usageResult, doctorResult, departmentResult, newsResult] = await Promise.all([
      supabase.from('hospitals').select('id,name,slug,status').eq('id', hospitalId).maybeSingle(),
      supabase.from('hospital_members').select('id,user_id,role,is_active,created_at').eq('hospital_id', hospitalId).order('created_at', { ascending: true }),
      supabase.from('invitations').select('id,email,role,status,expires_at,created_at').eq('hospital_id', hospitalId).order('created_at', { ascending: false }).limit(50),
      supabase.rpc('tenant_usage', { p_hospital_id: hospitalId }),
      supabase.from('doctors').select('id', { count: 'exact', head: true }).eq('hospital_id', hospitalId).is('deleted_at', null),
      supabase.from('departments').select('id', { count: 'exact', head: true }).eq('hospital_id', hospitalId).is('deleted_at', null),
      supabase.from('news').select('id', { count: 'exact', head: true }).eq('hospital_id', hospitalId).is('deleted_at', null),
    ])

    if (hospitalResult.error || !hospitalResult.data) {
      setLoadError('Data rumah sakit tidak dapat dimuat. Pastikan keanggotaan masih aktif.')
      setLoading(false)
      return
    }

    const memberRows = memberResult.data ?? []
    const userIds = memberRows.map((member) => member.user_id)
    const profileResult = userIds.length
      ? await supabase.from('profiles').select('id,full_name').in('id', userIds)
      : { data: [], error: null }
    const names = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile.full_name]))

    setHospital(hospitalResult.data as Hospital)
    setMembers(memberRows.map((member) => ({
      ...member,
      role: member.role as Member['role'],
      full_name: names.get(member.user_id) ?? null,
    })))
    setInvitations((invitationResult.data ?? []) as Invitation[])
    setUsage((usageResult.data ?? null) as Usage | null)
    setContentCounts({
      doctors: doctorResult.count ?? 0,
      departments: departmentResult.count ?? 0,
      news: newsResult.count ?? 0,
    })
    setLoading(false)
  }, [hospitalId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase()
    return members.filter((member) =>
      !query ||
      (member.full_name ?? '').toLowerCase().includes(query) ||
      member.user_id.toLowerCase().includes(query) ||
      member.role.toLowerCase().includes(query),
    )
  }, [members, search])

  async function toggleMember(member: Member) {
    if (member.role !== 'hospital_staff') return
    const nextActive = !member.is_active
    const action = nextActive ? 'mengaktifkan' : 'menonaktifkan'
    if (!window.confirm(`Yakin ${action} akses anggota ini?`)) return
    setBusyMember(member.id)
    setNotice('')
    const { error } = await supabase
      .from('hospital_members')
      .update({ is_active: nextActive })
      .eq('id', member.id)
      .eq('hospital_id', hospitalId)
      .eq('role', 'hospital_staff')
    setBusyMember(null)
    if (error) {
      setNotice('Perubahan akses gagal. Periksa kebijakan akses dan coba lagi.')
      return
    }
    setMembers((current) => current.map((item) => item.id === member.id ? { ...item, is_active: nextActive } : item))
    setNotice(`Akses anggota berhasil ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`)
    await loadData()
  }

  async function createStaffInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = inviteEmail.trim().toLowerCase()
    if (!email || creatingInvitation) return
    setCreatingInvitation(true)
    setNotice('')
    setLoadError('')
    setInvitationLink('')
    setCopiedInvitation(false)

    const { data, error } = await supabase.rpc('create_invitation', {
      p_hospital_id: hospitalId,
      p_email: email,
      p_role: 'hospital_staff',
      p_valid_days: 7,
    })

    setCreatingInvitation(false)
    if (error || !data?.token) {
      setNotice(error?.message?.toLowerCase().includes('already')
        ? 'Undangan untuk email ini mungkin sudah ada. Periksa daftar undangan tertunda.'
        : 'Undangan gagal dibuat. Pastikan rumah sakit aktif dan akun Anda memiliki akses Hospital Admin.')
      return
    }

    const baseUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? 'https://rumah-sakit.hafshah06062020.workers.dev'
      : window.location.origin
    setInvitationLink(`${baseUrl}/accept-invitation?token=${encodeURIComponent(data.token)}`)
    setInviteEmail('')
    setNotice('Undangan staf berhasil dibuat. Bagikan tautan aktivasi ini kepada staf yang bersangkutan.')
    await loadData()
  }

  async function copyInvitationLink() {
    if (!invitationLink) return
    try {
      await navigator.clipboard.writeText(invitationLink)
      setCopiedInvitation(true)
    } catch {
      setNotice('Tautan tidak dapat disalin otomatis. Tekan lama tautan untuk menyalinnya.')
    }
  }

  async function revokeInvitation(invitation: Invitation) {
    if (invitation.status !== 'pending' || busyInvitation) return
    if (!window.confirm(`Cabut undangan untuk ${invitation.email}?`)) return
    setBusyInvitation(invitation.id)
    setNotice('')
    try {
      const { data, error } = await supabase
        .from('invitations')
        .update({ status: 'revoked' })
        .eq('id', invitation.id)
        .eq('hospital_id', hospitalId)
        .eq('status', 'pending')
        .select('id,status')
        .maybeSingle()

      if (error) {
        setNotice('Undangan gagal dicabut. Periksa hak akses Anda, lalu coba lagi.')
        return
      }
      if (!data || data.status !== 'revoked') {
        await loadData()
        setNotice('Undangan tidak berubah. Mungkin sudah dicabut, kedaluwarsa, atau Anda tidak lagi memiliki akses ke workspace ini.')
        return
      }

      setInvitations((current) => current.map((item) =>
        item.id === data.id ? { ...item, status: 'revoked' } : item,
      ))
      setNotice('Undangan berhasil dicabut.')
    } finally {
      setBusyInvitation(null)
    }
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login', true)
  }

  const activeMembers = members.filter((member) => member.is_active).length
  const pendingInvitations = invitations.filter((invitation) => invitation.status === 'pending' && new Date(invitation.expires_at) > new Date()).length

  const navItems: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'members', label: 'Pengguna', icon: Users },
    { id: 'invitations', label: 'Undangan', icon: UserRoundCheck },
    { id: 'registration-access', label: 'Akses pendaftaran', icon: ShieldCheck },
    { id: 'care-assignments', label: 'Penugasan dokter', icon: UserRoundCheck },
  ]

  return (
    <div className="min-h-screen bg-[#f5f7f8] text-slate-800">
      <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        <aside className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col overflow-y-auto border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="flex h-[76px] items-center gap-3 border-b border-slate-100 px-6">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#123b46] text-white"><Activity className="size-5" /></span>
            <div><p className="font-semibold tracking-tight text-slate-900">Rumah Sakit</p><p className="text-[11px] font-medium uppercase tracking-[0.13em] text-teal-700">Hospital workspace</p></div>
            <button onClick={() => setMobileMenuOpen(false)} aria-label="Tutup menu" className="ml-auto rounded-lg p-1 text-slate-400 lg:hidden"><X className="size-5" /></button>
          </div>
          <div className="px-4 pt-7">
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
            <nav className="mt-3 space-y-1">
              {navItems.map(({ id, label, icon: Icon }) => (
                <button key={id} onClick={() => { setView(id); setMobileMenuOpen(false) }} aria-current={view === id ? 'page' : undefined} className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition ${view === id ? 'bg-[#eaf2f2] text-[#123b46]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>
                  <Icon className="size-[18px]" /> {label}
                  {id === 'members' && <span className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-[11px] tabular-nums text-slate-500">{members.length}</span>}
                  {id === 'invitations' && pendingInvitations > 0 && <span className="ml-auto rounded-md bg-amber-50 px-2 py-0.5 text-[11px] tabular-nums text-amber-700">{pendingInvitations}</span>}
                </button>
              ))}
            </nav>
            <p className="mb-3 mt-8 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Konten website</p>
            <div className="space-y-1">
              <button onClick={() => { setView("profile"); setMobileMenuOpen(false) }} aria-current={view === "profile" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><Building2 className="size-[17px]" /> Profil rumah sakit</button>
              <button onClick={() => { setView("slug"); setMobileMenuOpen(false) }} aria-current={view === "slug" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><Building2 className="size-[17px]" /> URL website & slug</button>
              <button onClick={() => { setView("contacts"); setMobileMenuOpen(false) }} aria-current={view === "contacts" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><FileText className="size-[17px]" /> Kontak & lokasi</button>
              <button onClick={() => { setView("services"); setMobileMenuOpen(false) }} aria-current={view === "services" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><Activity className="size-[17px]" /> Layanan & fasilitas</button>
              <button onClick={() => { setView("doctors"); setMobileMenuOpen(false) }} aria-current={view === "doctors" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><UserRound className="size-[17px]" /> Dokter & departemen</button>
              <button onClick={() => { setView("doctor-operations"); setMobileMenuOpen(false) }} aria-current={view === "doctor-operations" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><CalendarDays className="size-[17px]" /> Jadwal & kredensial</button>
              <button onClick={() => { setView("media"); setMobileMenuOpen(false) }} aria-current={view === "media" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><Images className="size-[17px]" /> Media Library</button>
              <button onClick={() => { setView("news-gallery"); setMobileMenuOpen(false) }} aria-current={view === "news-gallery" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><Newspaper className="size-[17px]" /> Berita & galeri</button>
              <button onClick={() => { setView("site-customization"); setMobileMenuOpen(false) }} aria-current={view === "site-customization" ? "page" : undefined} className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-800"><Palette className="size-[17px]" /> Tampilan & SEO</button>
            </div>
          </div>
          <div className="mt-auto border-t border-slate-100 p-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#dcebea] text-xs font-bold text-[#123b46]">{(fullName || session?.user.email || 'HA').slice(0, 2).toUpperCase()}</div>
              <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800">{fullName || 'Hospital Admin'}</p><p className="truncate text-[10px] text-slate-500">{session?.user.email}</p></div>
              <ShieldCheck className="size-4 shrink-0 text-teal-700" />
            </div>
            <button onClick={() => void handleSignOut()} className="mt-3 flex h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700"><LogOut className="size-4" /> Keluar</button>
          </div>
        </aside>
        {mobileMenuOpen && <button aria-label="Tutup navigasi" onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" />}
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-5 py-3 backdrop-blur sm:px-8 lg:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <button onClick={() => setMobileMenuOpen(true)} aria-label="Buka menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"><Menu className="size-5" /></button>
              <div className="min-w-0"><p className="text-xs text-slate-400">Workspace / {navItems.find((item) => item.id === view)?.label}</p><p className="truncate text-sm font-semibold text-slate-800">{hospital?.name ?? 'Dashboard rumah sakit'}</p></div>
            </div>
            {adminMemberships.length > 1 && (
              <label className="flex max-w-[48%] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                <Building2 className="size-4 shrink-0 text-slate-500" />
                <select aria-label="Pilih rumah sakit" value={hospitalId} onChange={(event) => setHospitalId(event.target.value)} className="min-w-0 bg-transparent outline-none">
                  {hospitalOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <ChevronDown className="size-4 shrink-0 text-slate-400" />
              </label>
            )}
          </header>
          <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
            {loadError && <div role="alert" className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{loadError}</div>}
            {notice && <div role="status" className="mb-6 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">{notice}</div>}
            {view === 'overview' && (
              <>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div><p className="text-xs font-bold uppercase tracking-[0.17em] text-teal-700">Ikhtisar rumah sakit</p><h1 className="mt-2 font-heading text-3xl text-slate-900 sm:text-[38px]">Selamat datang{fullName ? `, ${fullName}` : ''}.</h1><p className="mt-2 text-sm text-slate-500">Kelola informasi dan pengguna website rumah sakit Anda.</p></div>
                  <button onClick={() => void loadData()} disabled={loading} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Perbarui data</button>
                </div>
                <button
                  type="button"
                  onClick={() => setView('registration-access')}
                  className="mt-6 flex w-full items-center justify-between gap-4 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-left transition hover:border-teal-300 hover:bg-teal-100/70"
                >
                  <span className="flex min-w-0 items-center gap-4">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-teal-800 shadow-sm"><ShieldCheck className="size-5" /></span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-900">Akses pendaftaran</span>
                      <span className="mt-1 block text-sm text-slate-600">Atur izin staf untuk melihat pendaftaran dan mengelola identitas pasien.</span>
                    </span>
                  </span>
                  <ArrowUpRight className="size-5 shrink-0 text-teal-800" />
                </button>
                <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <Metric label="Pengguna aktif" value={loading ? '—' : activeMembers} description="Anggota workspace aktif" icon={Users} />
                  <Metric label="Dokter" value={loading ? '—' : contentCounts.doctors} description="Profil dokter aktif" icon={UserRound} />
                  <Metric label="Departemen" value={loading ? '—' : contentCounts.departments} description="Unit layanan terdaftar" icon={Building2} />
                  <Metric label="Berita" value={loading ? '—' : contentCounts.news} description="Konten berita tersimpan" icon={Newspaper} />
                </div>
                <div className="mt-8 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Pengaturan workspace</h2><p className="mt-1 text-sm text-slate-500">Informasi dasar tenant rumah sakit.</p></div><Building2 className="size-5 text-teal-700" /></div>
                    <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                      <div><dt className="text-xs text-slate-400">Nama rumah sakit</dt><dd className="mt-1 font-medium text-slate-800">{hospital?.name ?? '—'}</dd></div>
                      <div><dt className="text-xs text-slate-400">Slug website</dt><dd className="mt-1 font-medium text-slate-800">/{hospital?.slug ?? '—'}</dd></div>
                      <div><dt className="text-xs text-slate-400">Status tenant</dt><dd className="mt-1"><Status active={hospital?.status === 'active'} /></dd></div>
                      <div><dt className="text-xs text-slate-400">Paket layanan</dt><dd className="mt-1 font-medium capitalize text-slate-800">{usage?.plan ?? '—'}</dd></div>
                    </dl>
                  </section>
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex items-center justify-between"><div><h2 className="font-semibold text-slate-900">Kuota paket</h2><p className="mt-1 text-sm text-slate-500">Penggunaan saat ini.</p></div><Activity className="size-5 text-teal-700" /></div>
                    <div className="mt-6 space-y-5">
                      <div><div className="flex justify-between text-sm"><span className="text-slate-600">Anggota</span><span className="font-medium text-slate-800">{usage ? `${usage.members.used} / ${usage.members.limit ?? '∞'}` : '—'}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-700" style={{ width: usage?.members.limit ? `${Math.min(100, usage.members.used / usage.members.limit * 100)}%` : '0%' }} /></div></div>
                      <div><div className="flex justify-between text-sm"><span className="text-slate-600">Dokter</span><span className="font-medium text-slate-800">{usage ? `${usage.doctors.used} / ${usage.doctors.limit ?? '∞'}` : '—'}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-600" style={{ width: usage?.doctors.limit ? `${Math.min(100, usage.doctors.used / usage.doctors.limit * 100)}%` : '0%' }} /></div></div>
                      <div className="flex justify-between text-sm"><span className="text-slate-600">Penyimpanan</span><span className="font-medium text-slate-800">{usage ? formatBytes(usage.storage_bytes.used) : '—'}</span></div>
                    </div>
                  </section>
                </div>
                <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold text-slate-900">Manajemen pengguna</h2><p className="mt-1 text-sm text-slate-500">Lihat anggota dan kelola akses staf rumah sakit.</p></div><button onClick={() => setView('members')} className="inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950">Kelola pengguna <ArrowUpRight className="size-4" /></button></div>
                  <div className="mt-5 flex flex-wrap gap-6"><div><p className="text-2xl font-semibold text-slate-900">{members.length}</p><p className="text-xs text-slate-500">Total anggota</p></div><div><p className="text-2xl font-semibold text-slate-900">{pendingInvitations}</p><p className="text-xs text-slate-500">Undangan tertunda</p></div></div>
                </section>
              </>
            )}
            {view === 'profile' && <HospitalProfileEditor hospitalId={hospitalId} hospitalName={hospital?.name ?? ''} />}
            {view === 'slug' && hospital && <HospitalSlugSettings key={hospitalId} hospitalId={hospitalId} hospitalName={hospital.name} currentSlug={hospital.slug} onSaved={(slug) => setHospital((current) => current ? { ...current, slug } : current)} />}
            {view === 'contacts' && <HospitalContactEditor hospitalId={hospitalId} />}
            {view === 'services' && <HospitalServicesFacilitiesManager hospitalId={hospitalId} />}
            {view === 'doctors' && <HospitalDoctorsDepartmentsManager hospitalId={hospitalId} />}
            {view === 'doctor-operations' && <HospitalDoctorSchedulesCredentials hospitalId={hospitalId} />}
            {view === 'media' && <HospitalMediaLibrary hospitalId={hospitalId} />}
            {view === 'news-gallery' && <HospitalNewsGalleryManager hospitalId={hospitalId} />}
            {view === 'site-customization' && <HospitalSiteCustomization hospitalId={hospitalId} />}
            {view === 'registration-access' && <HospitalRegistrationAccessManager hospitalId={hospitalId} />}
            {view === 'care-assignments' && <HospitalPatientCareAssignmentManager hospitalId={hospitalId} />}
            {view === 'members' && (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div><h1 className="text-xl font-semibold text-slate-900">Pengguna rumah sakit</h1><p className="mt-1 text-sm text-slate-500">Admin dapat mengaktifkan atau menonaktifkan akses staf. Peran admin tidak dapat diubah dari halaman ini.</p></div>
                  <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-slate-200 px-3 sm:max-w-xs"><Search className="size-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama atau ID pengguna" className="min-w-0 flex-1 text-sm outline-none" /></label>
                </div>
                {loading ? <p className="p-8 text-center text-sm text-slate-500">Memuat pengguna...</p> : filteredMembers.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Belum ada pengguna yang cocok.</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[650px] text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-6 py-3 font-semibold">Pengguna</th><th className="px-6 py-3 font-semibold">Peran</th><th className="px-6 py-3 font-semibold">Status</th><th className="px-6 py-3 font-semibold">Bergabung</th><th className="px-6 py-3 text-right font-semibold">Aksi</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredMembers.map((member) => (
                          <tr key={member.id}>
                            <td className="px-6 py-4"><p className="font-medium text-slate-800">{member.full_name || 'Nama belum diatur'}</p><p className="mt-0.5 font-mono text-[11px] text-slate-400">{member.user_id}</p></td>
                            <td className="px-6 py-4"><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{member.role === 'hospital_admin' ? 'Hospital Admin' : 'Staf rumah sakit'}</span></td>
                            <td className="px-6 py-4"><Status active={member.is_active} /></td>
                            <td className="px-6 py-4 text-slate-500">{formatDate(member.created_at)}</td>
                            <td className="px-6 py-4 text-right">{member.role === 'hospital_staff' ? <button onClick={() => void toggleMember(member)} disabled={busyMember === member.id} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${member.is_active ? 'text-rose-700 hover:bg-rose-50' : 'text-emerald-700 hover:bg-emerald-50'}`}>{member.is_active ? <UserRoundX className="size-4" /> : <UserRoundCheck className="size-4" />}{busyMember === member.id ? 'Memproses...' : member.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button> : <span className="text-xs text-slate-400">Dilindungi</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
            {view === 'invitations' && (
              <div className="space-y-5">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800"><Plus className="size-5" /></span>
                    <div><h1 className="text-xl font-semibold text-slate-900">Tambah staf rumah sakit</h1><p className="mt-1 text-sm text-slate-500">Buat undangan untuk anggota baru pada rumah sakit ini.</p></div>
                  </div>
                  <form onSubmit={(event) => void createStaffInvitation(event)} className="mt-5 flex flex-col gap-3 sm:flex-row">
                    <label className="min-w-0 flex-1"><span className="mb-1.5 block text-sm font-medium text-slate-700">Email staf</span><input required type="email" maxLength={254} autoComplete="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="nama@contoh.com" className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-teal-700" /></label>
                    <button type="submit" disabled={creatingInvitation || !inviteEmail.trim()} className="mt-auto inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white hover:bg-[#1b5360] disabled:cursor-not-allowed disabled:opacity-50"><Plus className="size-4" />{creatingInvitation ? 'Membuat...' : 'Buat undangan staf'}</button>
                  </form>
                  <p className="mt-3 text-xs leading-5 text-slate-500">Undangan berlaku 7 hari. Email otomatis belum dikonfigurasi, jadi tautan aktivasi perlu kamu bagikan sendiri kepada staf melalui kanal pribadi.</p>
                  {invitationLink && <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-4">
                    <p className="text-sm font-semibold text-teal-900">Tautan aktivasi berhasil dibuat</p>
                    <p className="mt-1 break-all text-xs leading-5 text-teal-800">{invitationLink}</p>
                    <button type="button" onClick={() => void copyInvitationLink()} className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-teal-900 ring-1 ring-teal-200">{copiedInvitation ? <Check className="size-4" /> : <Copy className="size-4" />}{copiedInvitation ? 'Tersalin' : 'Salin tautan aktivasi'}</button>
                    <p className="mt-2 text-xs text-teal-800">Tautan ini hanya ditampilkan sekali. Simpan atau bagikan sekarang; jangan kirim ke orang lain.</p>
                  </div>}
                </section>
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 p-5 sm:px-6"><h2 className="font-semibold text-slate-900">Riwayat undangan</h2><p className="mt-1 text-sm text-slate-500">Pantau status undangan untuk workspace ini.</p></div>
                  {loading ? <p className="p-8 text-center text-sm text-slate-500">Memuat undangan...</p> : invitations.length === 0 ? <div className="p-10 text-center"><CalendarDays className="mx-auto size-8 text-slate-300" /><p className="mt-3 font-medium text-slate-700">Belum ada undangan</p><p className="mt-1 text-sm text-slate-500">Undangan staf yang dibuat akan muncul di sini.</p></div> : (
                    <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-6 py-3 font-semibold">Email</th><th className="px-6 py-3 font-semibold">Peran</th><th className="px-6 py-3 font-semibold">Status</th><th className="px-6 py-3 font-semibold">Kedaluwarsa</th><th className="px-6 py-3 text-right font-semibold">Aksi</th></tr></thead><tbody className="divide-y divide-slate-100">{invitations.map((invitation) => <tr key={invitation.id}><td className="px-6 py-4 font-medium text-slate-800">{invitation.email}</td><td className="px-6 py-4 text-slate-500">{invitation.role === 'hospital_admin' ? 'Hospital Admin' : 'Staf rumah sakit'}</td><td className="px-6 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${invitation.status === 'pending' ? 'bg-amber-50 text-amber-700' : invitation.status === 'accepted' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{invitation.status === 'pending' ? 'Menunggu' : invitation.status === 'accepted' ? 'Diterima' : 'Dicabut'}</span></td><td className="px-6 py-4 text-slate-500">{formatDate(invitation.expires_at)}</td><td className="px-6 py-4 text-right">{invitation.status === 'pending' ? <button disabled={busyInvitation === invitation.id} onClick={() => void revokeInvitation(invitation)} className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50">{busyInvitation === invitation.id ? 'Mencabut...' : 'Cabut'}</button> : <span className="text-xs text-slate-400">—</span>}</td></tr>)}</tbody></table></div>
                  )}
                </section>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
