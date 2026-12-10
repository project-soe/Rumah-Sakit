import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, ShieldCheck, Users } from 'lucide-react'
import { useAuth } from '@/features/auth/use-auth'
import { supabase } from '@/lib/supabase'

type StaffMember = {
  user_id: string
  full_name: string | null
  is_active: boolean
}

type PermissionCode = 'registration.read' | 'registration.manage' | 'patient.identity.read' | 'patient.identity.manage'
type PermissionRow = { user_id: string; permission_code: PermissionCode }

const permissionOptions: Array<{ code: PermissionCode; label: string; description: string }> = [
  {
    code: 'registration.read',
    label: 'Lihat pendaftaran',
    description: 'Dapat melihat antrean dan detail pendaftaran non-klinis.',
  },
  {
    code: 'registration.manage',
    label: 'Kelola pendaftaran',
    description: 'Dapat melihat antrean dan mengubah status pendaftaran.',
  },
  {
    code: 'patient.identity.read',
    label: 'Lihat identitas pasien',
    description: 'Dapat mencari dan melihat identitas master pasien tanpa akses rekam medis.',
  },
  {
    code: 'patient.identity.manage',
    label: 'Kelola identitas pasien',
    description: 'Dapat membuat dan memperbarui identitas master pasien. Tidak termasuk akses klinis.',
  },
]

export function HospitalRegistrationAccessManager({ hospitalId }: { hospitalId: string }) {
  const { session } = useAuth()
  const [members, setMembers] = useState<StaffMember[]>([])
  const [permissions, setPermissions] = useState<PermissionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    const { data: memberRows, error: memberError } = await supabase
      .from('hospital_members')
      .select('user_id,is_active')
      .eq('hospital_id', hospitalId)
      .eq('role', 'hospital_staff')
      .order('created_at', { ascending: true })

    if (memberError) {
      setError('Daftar staf tidak dapat dimuat. Pastikan migrasi permission sudah diterapkan.')
      setLoading(false)
      return
    }

    const rows = memberRows ?? []
    const ids = rows.map((row) => row.user_id)
    const [profileResult, permissionResult] = await Promise.all([
      ids.length
        ? supabase.from('profiles').select('id,full_name').in('id', ids)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('hospital_member_permissions')
        .select('user_id,permission_code')
        .eq('hospital_id', hospitalId)
        .in('permission_code', ['registration.read', 'registration.manage', 'patient.identity.read', 'patient.identity.manage']),
    ])

    if (permissionResult.error) {
      setError('Izin staf tidak dapat dimuat. Periksa kebijakan akses database.')
      setLoading(false)
      return
    }

    const names = new Map((profileResult.data ?? []).map((profile) => [profile.id, profile.full_name]))
    setMembers(rows.map((row) => ({
      user_id: row.user_id,
      full_name: names.get(row.user_id) ?? null,
      is_active: row.is_active,
    })))
    setPermissions((permissionResult.data ?? []) as PermissionRow[])
    setLoading(false)
  }, [hospitalId])

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  function hasPermission(userId: string, code: PermissionCode) {
    return permissions.some((item) => item.user_id === userId && item.permission_code === code)
  }

  async function togglePermission(userId: string, code: PermissionCode) {
    if (!session?.user.id || busyKey) return
    const key = `${userId}:${code}`
    const enabled = hasPermission(userId, code)
    setBusyKey(key)
    setError('')
    setNotice('')

    const result = enabled
      ? await supabase.from('hospital_member_permissions')
        .delete()
        .eq('hospital_id', hospitalId)
        .eq('user_id', userId)
        .eq('permission_code', code)
      : await supabase.from('hospital_member_permissions')
        .insert({ hospital_id: hospitalId, user_id: userId, permission_code: code, granted_by: session.user.id })

    setBusyKey('')
    if (result.error) {
      setError('Perubahan izin gagal disimpan. Pastikan akun Anda adalah Hospital Admin dan staf masih aktif.')
      return
    }
    setNotice('Izin akses berhasil diperbarui.')
    await loadData()
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.17em] text-teal-700">Keamanan data</p>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">Akses pendaftaran pasien</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Berikan izin sesuai tugas staf. Izin identitas pasien terpisah dari pendaftaran dan tidak memberikan hak melihat rekam medis atau riwayat penyakit.
          </p>
        </div>
        <button onClick={() => void loadData()} disabled={loading} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Perbarui
        </button>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        <ShieldCheck className="mt-0.5 size-5 shrink-0" />
        <p>Hospital Admin tidak otomatis dapat membaca data pendaftaran. Izin di bawah hanya berlaku untuk staf aktif pada rumah sakit ini. Izin identitas pasien tidak membuka data klinis. Izin rekam medis dokter dikelola melalui proses verifikasi terpisah.</p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">{notice}</p>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <Users className="size-5 text-teal-700" />
          <div><h2 className="font-semibold text-slate-900">Daftar staf</h2><p className="text-xs text-slate-500">Permission terikat pada tenant rumah sakit.</p></div>
        </div>
        {loading ? <p className="p-8 text-center text-sm text-slate-500">Memuat data staf...</p> : members.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Belum ada staf aktif yang dapat diberi izin.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {members.map((member) => (
              <article key={member.user_id} className="p-5">
                <div className="mb-4">
                  <h3 className="font-semibold text-slate-900">{member.full_name || 'Nama belum diatur'}</h3>
                  <p className="mt-1 font-mono text-[11px] text-slate-400">{member.user_id}</p>
                  {!member.is_active && <span className="mt-2 inline-block rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">Staf nonaktif — izin tidak berlaku</span>}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {permissionOptions.map((option) => {
                    const checked = hasPermission(member.user_id, option.code)
                    const disabled = !member.is_active || Boolean(busyKey)
                    return (
                      <label key={option.code} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${checked ? 'border-teal-300 bg-teal-50/60' : 'border-slate-200'} ${disabled ? 'opacity-60' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => void togglePermission(member.user_id, option.code)}
                          className="mt-1 size-4 accent-teal-700"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-800">{option.label}</span>
                          <span className="mt-1 block text-xs leading-5 text-slate-500">{option.description}</span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
