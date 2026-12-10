import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Activity,
  Check,
  Copy,
  Mail,
  Building2,
  ChevronDown,
  CircleHelp,
  Globe2,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/features/auth/use-auth'
import { navigate } from '@/app/router/navigation'
import { supabase } from '@/lib/supabase'

type HospitalStatus = 'active' | 'inactive' | 'suspended'
type Hospital = {
  id: string
  name: string
  slug: string
  status: HospitalStatus
  custom_domain: string | null
  registered_at: string
  created_at: string
}

const statusLabels: Record<HospitalStatus, string> = {
  active: 'Aktif',
  inactive: 'Nonaktif',
  suspended: 'Ditangguhkan',
}

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

function formatDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 63)
}

function StatusPill({ status }: { status: HospitalStatus }) {
  const styles: Record<HospitalStatus, string> = {
    active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
    inactive: 'bg-slate-100 text-slate-600 ring-slate-500/15',
    suspended: 'bg-amber-50 text-amber-700 ring-amber-600/15',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}>
      <span className={`size-1.5 rounded-full ${status === 'active' ? 'bg-emerald-500' : status === 'suspended' ? 'bg-amber-500' : 'bg-slate-400'}`} />
      {statusLabels[status]}
    </span>
  )
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string
  value: number | string
  note: string
  icon: typeof Building2
  tone: string
}) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.025)]">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex size-10 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-5" />
        </span>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </article>
  )
}

function HospitalDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (hospital: Hospital) => void
}) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [domain, setDomain] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const cleanName = name.trim()
    const cleanSlug = slug.trim().toLowerCase()
    if (cleanName.length < 2) {
      setError('Nama rumah sakit minimal 2 karakter.')
      return
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(cleanSlug) || cleanSlug.length < 3 || cleanSlug.length > 63) {
      setError('Slug harus 3–63 karakter, huruf kecil, angka, dan tanda hubung.')
      return
    }
    setSaving(true)
    const { data, error: insertError } = await supabase
      .from('hospitals')
      .insert({
        name: cleanName,
        slug: cleanSlug,
        custom_domain: domain.trim() || null,
        status: 'active',
      })
      .select('id,name,slug,status,custom_domain,registered_at,created_at')
      .single()
    setSaving(false)
    if (insertError) {
      setError(
        insertError.code === '23505'
          ? 'Slug atau domain sudah digunakan. Coba nilai yang berbeda.'
          : 'Rumah sakit belum dapat dibuat. Periksa koneksi dan hak akses, lalu coba lagi.',
      )
      return
    }
    onCreated(data as Hospital)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="hospital-dialog-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">Tenant baru</p>
            <h2 id="hospital-dialog-title" className="mt-1 font-heading text-2xl text-slate-900">Tambah rumah sakit</h2>
            <p className="mt-1 text-sm text-slate-500">Buat ruang kerja baru untuk sebuah rumah sakit.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="size-5" /></button>
        </div>
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Nama rumah sakit <span className="text-rose-600">*</span></span>
            <input autoFocus required minLength={2} maxLength={200} value={name} onChange={(event) => {
              const nextName = event.target.value
              setName(nextName)
              if (!slugEdited) setSlug(slugify(nextName))
            }} placeholder="Contoh: RS Sehat Sentosa" className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition focus:border-teal-700 focus:ring-4 focus:ring-teal-700/10" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Slug website <span className="text-rose-600">*</span></span>
            <div className="flex h-11 items-center overflow-hidden rounded-xl border border-slate-200 focus-within:border-teal-700 focus-within:ring-4 focus-within:ring-teal-700/10">
              <span className="bg-slate-50 px-3 text-sm text-slate-400">/</span>
              <input required minLength={3} maxLength={63} value={slug} onChange={(event) => {
                setSlugEdited(true)
                setSlug(slugify(event.target.value))
              }} placeholder="rs-sehat-sentosa" className="h-full min-w-0 flex-1 px-2 text-sm outline-none" />
            </div>
            <span className="text-xs text-slate-400">Alamat awal: rumah-sakit.example/{slug || 'nama-rs'}</span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Domain khusus <span className="font-normal text-slate-400">(opsional)</span></span>
            <input value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="www.rumahsakit.co.id" className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition focus:border-teal-700 focus:ring-4 focus:ring-teal-700/10" />
          </label>
          {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm font-medium text-slate-600 hover:bg-slate-100">Batal</button>
            <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white hover:bg-[#1b5360] disabled:cursor-wait disabled:opacity-60">
              {saving ? 'Menyimpan...' : <><Plus className="size-4" /> Buat rumah sakit</>}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

function InviteAdminDialog({
  hospitals,
  onClose,
}: {
  hospitals: Hospital[]
  onClose: () => void
}) {
  const [hospitalId, setHospitalId] = useState(hospitals.find((hospital) => hospital.status === 'active')?.id ?? '')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [inviteUrl, setInviteUrl] = useState('')
  const [copied, setCopied] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const { data, error: rpcError } = await supabase.rpc('create_invitation', {
      p_hospital_id: hospitalId,
      p_email: email.trim().toLowerCase(),
      p_role: 'hospital_admin',
      p_valid_days: 7,
    })
    setBusy(false)
    if (rpcError || !data?.token) {
      setError(rpcError?.message.includes('invitations_pending_email_key')
        ? 'Undangan untuk email ini masih tertunda pada rumah sakit tersebut.'
        : 'Undangan gagal dibuat. Pastikan tenant aktif dan sesi Superadmin masih berlaku.')
      return
    }
    setInviteUrl(`${window.location.origin}/accept-invitation?token=${encodeURIComponent(data.token)}`)
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
    } catch {
      setError('Browser tidak mengizinkan penyalinan otomatis. Salin tautan yang tampil secara manual.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]">
      <section role="dialog" aria-modal="true" aria-labelledby="invite-admin-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">Akses tenant</p><h2 id="invite-admin-title" className="mt-1 font-heading text-2xl text-slate-900">Undang Hospital Admin</h2><p className="mt-2 text-sm leading-6 text-slate-500">Buat undangan terbatas untuk satu rumah sakit. Tautan hanya dapat diterima oleh email yang ditentukan.</p></div><button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="size-5" /></button></div>
        {!inviteUrl ? (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block space-y-1.5"><span className="text-sm font-medium text-slate-700">Rumah sakit</span><select required value={hospitalId} onChange={(event) => setHospitalId(event.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-700">{hospitals.filter((hospital) => hospital.status === 'active').map((hospital) => <option key={hospital.id} value={hospital.id}>{hospital.name} (/{hospital.slug})</option>)}</select></label>
            <label className="block space-y-1.5"><span className="text-sm font-medium text-slate-700">Email calon admin</span><input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@rumahsakit.id" className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-teal-700" /></label>
            <div className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">Peran: <strong className="text-slate-700">Hospital Admin</strong>. Masa berlaku: 7 hari. Tautan undangan ditampilkan satu kali; salin dan kirim secara pribadi kepada penerima.</div>
            {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm font-medium text-slate-600 hover:bg-slate-100">Batal</button><button disabled={busy || !hospitalId} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Membuat...' : <><Mail className="size-4" /> Buat undangan</>}</button></div>
          </form>
        ) : (
          <div className="mt-6 space-y-4"><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-sm font-semibold text-emerald-800">Undangan berhasil dibuat</p><p className="mt-1 text-xs leading-5 text-emerald-700">Token asli hanya ditampilkan sekarang. Simpan tautan ini sebelum menutup dialog.</p></div><label className="block space-y-1.5"><span className="text-xs font-semibold text-slate-500">Tautan undangan untuk {email}</span><textarea readOnly rows={3} value={inviteUrl} className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-700" /></label><button onClick={() => void copyLink()} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#123b46] text-sm font-semibold text-white">{copied ? <><Check className="size-4" /> Tautan tersalin</> : <><Copy className="size-4" /> Salin tautan undangan</>}</button><p className="text-xs leading-5 text-slate-400">Untuk simulasi, tautan dapat dibuka di browser/perangkat lain. Pengiriman email undangan otomatis belum dikonfigurasi; verifikasi email akun tetap dikirim oleh Supabase Auth.</p><div className="flex justify-end border-t border-slate-100 pt-4"><button onClick={onClose} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">Selesai</button></div></div>
        )}
      </section>
    </div>
  )
}

export function SuperadminDashboard() {
  const { fullName, session, signOut } = useAuth()
  const [hospitals, setHospitals] = useState<Hospital[]>([])
  const [memberCount, setMemberCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | HospitalStatus>('all')
  const [activeView, setActiveView] = useState<'overview' | 'hospitals'>('overview')
  const [showCreate, setShowCreate] = useState(false)
  const [showInviteAdmin, setShowInviteAdmin] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    const [hospitalResult, memberResult] = await Promise.all([
      supabase
        .from('hospitals')
        .select('id,name,slug,status,custom_domain,registered_at,created_at')
        .is('deleted_at', null)
        .order('registered_at', { ascending: false }),
      supabase.from('hospital_members').select('id', { count: 'exact', head: true }),
    ])
    if (hospitalResult.error) {
      setLoadError('Data rumah sakit belum dapat dimuat. Pastikan sesi Superadmin aktif.')
    } else {
      setHospitals((hospitalResult.data ?? []) as Hospital[])
    }
    if (!memberResult.error) setMemberCount(memberResult.count ?? 0)
    setLoading(false)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const filteredHospitals = useMemo(() => {
    const query = search.trim().toLowerCase()
    return hospitals.filter((hospital) => {
      const matchesSearch =
        !query ||
        hospital.name.toLowerCase().includes(query) ||
        hospital.slug.toLowerCase().includes(query) ||
        (hospital.custom_domain ?? '').toLowerCase().includes(query)
      return matchesSearch && (statusFilter === 'all' || hospital.status === statusFilter)
    })
  }, [hospitals, search, statusFilter])

  const activeCount = hospitals.filter((hospital) => hospital.status === 'active').length
  const inactiveCount = hospitals.filter((hospital) => hospital.status !== 'active').length

  async function handleStatusChange(hospital: Hospital) {
    const nextStatus: HospitalStatus = hospital.status === 'active' ? 'inactive' : 'active'
    const confirmed = window.confirm(
      nextStatus === 'inactive'
        ? `Nonaktifkan ${hospital.name}? Website publik tenant ini tidak lagi ditampilkan.`
        : `Aktifkan kembali ${hospital.name}?`,
    )
    if (!confirmed) return
    setUpdatingId(hospital.id)
    setNotice('')
    const { error } = await supabase.from('hospitals').update({ status: nextStatus }).eq('id', hospital.id)
    setUpdatingId(null)
    if (error) {
      setNotice('Status rumah sakit gagal diperbarui. Silakan coba lagi.')
      return
    }
    setHospitals((current) => current.map((item) => item.id === hospital.id ? { ...item, status: nextStatus } : item))
    setNotice(`${hospital.name} sekarang ${statusLabels[nextStatus].toLowerCase()}.`)
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login', true)
  }

  function handleCreated(hospital: Hospital) {
    setHospitals((current) => [hospital, ...current])
    setShowCreate(false)
    setActiveView('hospitals')
    setNotice(`${hospital.name} berhasil ditambahkan.`)
  }

  return (
    <div className="min-h-screen bg-[#f5f7f8] text-slate-800">
      <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        <aside className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <div className="flex h-[76px] items-center gap-3 border-b border-slate-100 px-6">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[#123b46] text-white"><Activity className="size-5" /></span>
            <div><p className="font-semibold tracking-tight text-slate-900">Rumah Sakit</p><p className="text-[11px] font-medium uppercase tracking-[0.13em] text-teal-700">Platform admin</p></div>
            <button onClick={() => setMobileMenuOpen(false)} aria-label="Tutup menu" className="ml-auto rounded-lg p-1 text-slate-400 lg:hidden"><X className="size-5" /></button>
          </div>
          <div className="px-4 pt-7">
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Workspace</p>
            <nav className="mt-3 space-y-1">
              <button onClick={() => { setActiveView('overview'); setMobileMenuOpen(false) }} className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition ${activeView === 'overview' ? 'bg-[#eaf2f2] text-[#123b46]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>
                <LayoutDashboard className="size-[18px]" /> Ringkasan
              </button>
              <button onClick={() => { setActiveView('hospitals'); setMobileMenuOpen(false) }} className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition ${activeView === 'hospitals' ? 'bg-[#eaf2f2] text-[#123b46]' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>
                <Building2 className="size-[18px]" /> Rumah sakit
                <span className="ml-auto rounded-md bg-slate-100 px-2 py-0.5 text-[11px] tabular-nums text-slate-500">{hospitals.length}</span>
              </button>
            </nav>
            <p className="mb-3 mt-8 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Platform</p>
            <div className="space-y-1">
              <div className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm text-slate-400"><Users className="size-[18px]" /> Pengguna <span className="ml-auto text-[10px]">Segera</span></div>
              <div className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm text-slate-400"><SlidersHorizontal className="size-[18px]" /> Langganan <span className="ml-auto text-[10px]">Segera</span></div>
            </div>
          </div>
          <div className="mt-auto border-t border-slate-100 p-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#dcebea] text-xs font-bold text-[#123b46]">{(fullName || session?.user.email || 'SA').slice(0, 2).toUpperCase()}</div>
              <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800">{fullName || 'Superadmin'}</p><p className="truncate text-[10px] text-slate-500">{session?.user.email}</p></div>
              <ShieldCheck className="size-4 shrink-0 text-teal-700" />
            </div>
            <button onClick={() => void handleSignOut()} className="mt-3 flex h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700"><LogOut className="size-4" /> Keluar</button>
          </div>
        </aside>
        {mobileMenuOpen && <button aria-label="Tutup navigasi" onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden" />}
        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur sm:px-8 lg:px-10">
            <div className="flex items-center gap-3">
              <button onClick={() => setMobileMenuOpen(true)} aria-label="Buka menu" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"><Menu className="size-5" /></button>
              <div><p className="text-xs text-slate-400">Platform / {activeView === 'overview' ? 'Ringkasan' : 'Rumah sakit'}</p><p className="mt-0.5 text-sm font-semibold text-slate-800">{activeView === 'overview' ? 'Dashboard' : 'Manajemen rumah sakit'}</p></div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 sm:inline-flex"><span className="size-1.5 rounded-full bg-emerald-500" /> Sistem aktif</span>
              <span className="flex size-9 items-center justify-center rounded-full bg-[#eaf2f2] text-[#123b46]"><ShieldCheck className="size-4" /></span>
            </div>
          </header>
          <main className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
            {activeView === 'overview' ? (
              <>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div><p className="text-xs font-bold uppercase tracking-[0.17em] text-teal-700">Ikhtisar platform</p><h1 className="mt-2 font-heading text-3xl text-slate-900 sm:text-[38px]">Selamat datang{fullName ? `, ${fullName}` : ''}.</h1><p className="mt-2 text-sm text-slate-500">Pantau dan kelola seluruh rumah sakit dalam satu tempat.</p></div>
                  <button onClick={() => setShowCreate(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1b5360]"><Plus className="size-4" /> Tambah rumah sakit</button>
                </div>
                <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricCard label="Total rumah sakit" value={loading ? '—' : hospitals.length} note="Tenant terdaftar di platform" icon={Building2} tone="bg-sky-50 text-sky-700" />
                  <MetricCard label="Tenant aktif" value={loading ? '—' : activeCount} note="Website dan workspace aktif" icon={Activity} tone="bg-emerald-50 text-emerald-700" />
                  <MetricCard label="Tenant nonaktif" value={loading ? '—' : inactiveCount} note="Nonaktif atau ditangguhkan" icon={Globe2} tone="bg-amber-50 text-amber-700" />
                  <MetricCard label="Keanggotaan" value={loading ? '—' : memberCount} note="Akun yang terhubung ke tenant" icon={Users} tone="bg-violet-50 text-violet-700" />
                </div>
                <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.025)]">
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:px-6"><div><h2 className="font-semibold text-slate-900">Rumah sakit terbaru</h2><p className="mt-1 text-xs text-slate-500">Tenant yang terakhir terdaftar.</p></div><button onClick={() => setActiveView('hospitals')} className="text-left text-xs font-semibold text-teal-800 hover:text-teal-600">Lihat semua rumah sakit →</button></div>
                  <HospitalTable hospitals={hospitals.slice(0, 5)} loading={loading} onStatusChange={handleStatusChange} updatingId={updatingId} />
                </section>
              </>
            ) : (
              <>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.17em] text-teal-700">Tenant management</p><h1 className="mt-2 font-heading text-3xl text-slate-900 sm:text-[38px]">Rumah sakit</h1><p className="mt-2 text-sm text-slate-500">Kelola tenant dan status website rumah sakit.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => setShowInviteAdmin(true)} disabled={!hospitals.some((hospital) => hospital.status === 'active')} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Mail className="size-4" /> Undang admin</button><button onClick={() => setShowCreate(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1b5360]"><Plus className="size-4" /> Tambah rumah sakit</button></div></div>
                <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.025)]">
                  <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div><h2 className="font-semibold text-slate-900">Semua tenant</h2><p className="mt-1 text-xs text-slate-500">{filteredHospitals.length} dari {hospitals.length} rumah sakit</p></div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <label className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, slug, domain..." className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-teal-700 sm:w-64" /></label>
                      <label className="relative"><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | HospitalStatus)} className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-600 outline-none focus:border-teal-700 sm:w-40"><option value="all">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option><option value="suspended">Ditangguhkan</option></select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" /></label>
                    </div>
                  </div>
                  <HospitalTable hospitals={filteredHospitals} loading={loading} onStatusChange={handleStatusChange} updatingId={updatingId} />
                </section>
              </>
            )}
            {(loadError || notice) && <div role={loadError ? 'alert' : 'status'} className={`mt-5 flex items-center justify-between rounded-xl px-4 py-3 text-sm ${loadError ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}><span>{loadError || notice}</span><button onClick={() => { setLoadError(''); setNotice('') }} aria-label="Tutup pemberitahuan"><X className="size-4" /></button></div>}
            <footer className="mt-10 flex flex-col justify-between gap-2 border-t border-slate-200/80 py-5 text-[11px] text-slate-400 sm:flex-row"><span>© {new Date().getFullYear()} Rumah Sakit Platform</span><span className="inline-flex items-center gap-1"><CircleHelp className="size-3.5" /> Superadmin workspace</span></footer>
          </main>
        </div>
      </div>
      {showCreate && <HospitalDialog onClose={() => setShowCreate(false)} onCreated={handleCreated} />}
      {showInviteAdmin && <InviteAdminDialog hospitals={hospitals} onClose={() => setShowInviteAdmin(false)} />}
    </div>
  )
}

function HospitalTable({
  hospitals,
  loading,
  onStatusChange,
  updatingId,
}: {
  hospitals: Hospital[]
  loading: boolean
  onStatusChange: (hospital: Hospital) => void
  updatingId: string | null
}) {
  if (loading) {
    return <div className="space-y-3 p-6">{[1, 2, 3].map((item) => <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}</div>
  }
  if (hospitals.length === 0) {
    return <div className="flex flex-col items-center px-6 py-14 text-center"><span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Building2 className="size-6" /></span><h3 className="mt-4 font-semibold text-slate-800">Belum ada rumah sakit</h3><p className="mt-1 max-w-sm text-sm text-slate-500">Tambahkan tenant pertama untuk mulai mengelola website rumah sakit.</p></div>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left">
        <thead><tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400"><th className="px-6 py-3">Rumah sakit</th><th className="px-4 py-3">Alamat website</th><th className="px-4 py-3">Terdaftar</th><th className="px-4 py-3">Status</th><th className="px-6 py-3 text-right">Aksi</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {hospitals.map((hospital) => (
            <tr key={hospital.id} className="transition hover:bg-slate-50/70">
              <td className="px-6 py-4"><div className="flex items-center gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf2f2] text-[#245762]"><Building2 className="size-[18px]" /></span><div><p className="text-sm font-semibold text-slate-800">{hospital.name}</p><p className="mt-0.5 text-xs text-slate-400">ID: {hospital.id.slice(0, 8)}…</p></div></div></td>
              <td className="px-4 py-4"><p className="text-sm text-slate-600">/{hospital.slug}</p>{hospital.custom_domain && <p className="mt-0.5 text-xs text-slate-400">{hospital.custom_domain}</p>}</td>
              <td className="px-4 py-4 text-sm text-slate-500">{formatDate(hospital.registered_at || hospital.created_at)}</td>
              <td className="px-4 py-4"><StatusPill status={hospital.status} /></td>
              <td className="px-6 py-4 text-right"><button disabled={updatingId === hospital.id || hospital.status === 'suspended'} onClick={() => onStatusChange(hospital)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-800 disabled:opacity-40">{updatingId === hospital.id ? 'Menyimpan...' : hospital.status === 'active' ? 'Nonaktifkan' : hospital.status === 'suspended' ? 'Ditangguhkan' : 'Aktifkan'}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
