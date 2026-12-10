import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type Kind = 'department' | 'doctor'
type Department = { id: string; slug: string; name: string; description: string | null; is_active: boolean; sort_order: number }
type Doctor = { id: string; department_id: string | null; slug: string; full_name: string; academic_title: string | null; specialization: string | null; bio: string | null; education: string | null; experience: string | null; photo_path: string | null; is_active: boolean; sort_order: number }
type FormState = { name: string; slug: string; description: string; department_id: string; academic_title: string; specialization: string; bio: string; education: string; experience: string; photo_path: string; sort_order: string; is_active: boolean }
const emptyForm: FormState = { name: '', slug: '', description: '', department_id: '', academic_title: '', specialization: '', bio: '', education: '', experience: '', photo_path: '', sort_order: '0', is_active: true }
const slugify = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function HospitalDoctorsDepartmentsManager({ hospitalId }: { hospitalId: string }) {
  const [kind, setKind] = useState<Kind>('department')
  const [departments, setDepartments] = useState<Department[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const loadData = useCallback(async () => {
    if (!hospitalId) return
    setLoading(true)
    const [departmentResult, doctorResult] = await Promise.all([
      supabase.from('departments').select('id,slug,name,description,is_active,sort_order').eq('hospital_id', hospitalId).is('deleted_at', null).order('sort_order').order('name'),
      supabase.from('doctors').select('id,department_id,slug,full_name,academic_title,specialization,bio,education,experience,photo_path,is_active,sort_order').eq('hospital_id', hospitalId).is('deleted_at', null).order('sort_order').order('full_name'),
    ])
    if (departmentResult.error || doctorResult.error) {
      setNotice({ type: 'error', text: 'Data dokter atau departemen gagal dimuat. Periksa koneksi dan izin database.' })
    } else {
      setDepartments((departmentResult.data ?? []) as Department[])
      setDoctors((doctorResult.data ?? []) as Doctor[])
    }
    setLoading(false)
  }, [hospitalId])

  useEffect(() => {
    void Promise.resolve().then(() => loadData())
  }, [loadData])

  const rows = kind === 'department' ? departments : doctors

  function updateField(field: keyof FormState, value: string | boolean) {
    setForm((current) => ({ ...current, [field]: value }))
    if (field === 'name' && typeof value === 'string' && !editingId) {
      setForm((current) => ({ ...current, name: value, slug: slugify(value) }))
    }
  }

  function openCreate() {
    setEditingId(null)
    setForm({ ...emptyForm, sort_order: String(rows.length * 10) })
    setFormOpen(true)
    setNotice(null)
  }

  function openEdit(row: Department | Doctor) {
    setEditingId(row.id)
    if (kind === 'department') {
      const item = row as Department
      setForm({ ...emptyForm, name: item.name, slug: item.slug, description: item.description ?? '', sort_order: String(item.sort_order), is_active: item.is_active })
    } else {
      const item = row as Doctor
      setForm({
        ...emptyForm, name: item.full_name, slug: item.slug, department_id: item.department_id ?? '',
        academic_title: item.academic_title ?? '', specialization: item.specialization ?? '',
        bio: item.bio ?? '', education: item.education ?? '', experience: item.experience ?? '',
        photo_path: item.photo_path ?? '', sort_order: String(item.sort_order), is_active: item.is_active,
      })
    }
    setFormOpen(true)
    setNotice(null)
  }

  function closeForm() {
    setFormOpen(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = form.name.trim()
    const slug = slugify(form.slug)
    const order = Number(form.sort_order)
    if (!hospitalId || name.length < 2 || name.length > (kind === 'department' ? 200 : 200) || slug.length < 2 || slug.length > 100 || !Number.isInteger(order) || order < 0) {
      setNotice({ type: 'error', text: 'Periksa nama, slug (2–100 karakter), dan urutan tampilan.' })
      return
    }
    if (kind === 'doctor' && form.photo_path.trim() && (!form.photo_path.trim().startsWith(`${hospitalId}/`) || form.photo_path.includes('..') || form.photo_path.length > 500)) {
      setNotice({ type: 'error', text: 'Path foto harus diawali ID rumah sakit dan tidak boleh memuat "..".' })
      return
    }
    if (kind === 'doctor' && form.department_id && !departments.some((item) => item.id === form.department_id)) {
      setNotice({ type: 'error', text: 'Departemen yang dipilih tidak valid.' })
      return
    }
    setSaving(true)
    setNotice(null)
    const common = { slug, is_active: form.is_active, sort_order: order, updated_at: new Date().toISOString() }
    const payload = kind === 'department'
      ? { ...common, name, description: form.description.trim() || null }
      : {
          ...common, full_name: name, department_id: form.department_id || null,
          academic_title: form.academic_title.trim() || null,
          specialization: form.specialization.trim() || null,
          bio: form.bio.trim() || null, education: form.education.trim() || null,
          experience: form.experience.trim() || null, photo_path: form.photo_path.trim() || null,
        }
    const table = kind === 'department' ? 'departments' : 'doctors'
    const result = editingId
      ? await supabase.from(table).update(payload).eq('id', editingId).eq('hospital_id', hospitalId)
      : await supabase.from(table).insert({ ...payload, hospital_id: hospitalId })
    setSaving(false)
    if (result.error) {
      console.error('Hospital doctor/departments save failed:', { code: result.error.code, message: result.error.message, details: result.error.details, hint: result.error.hint })
      setNotice({ type: 'error', text: result.error.code === '23505' ? 'Slug sudah digunakan pada rumah sakit ini.' : result.error.code === '23503' ? 'Departemen tidak valid atau masih memiliki relasi.' : result.error.code === '23514' ? 'Ada isian yang tidak sesuai aturan database. Periksa panjang teks dan path foto.' : result.error.code === '42501' ? 'Akun belum memiliki izin menyimpan data ini.' : `Data gagal disimpan: ${result.error.message}` })
      return
    }
    setNotice({ type: 'success', text: editingId ? 'Perubahan berhasil disimpan.' : 'Data berhasil ditambahkan.' })
    closeForm()
    await loadData()
  }

  async function toggleActive(row: Department | Doctor) {
    const table = kind === 'department' ? 'departments' : 'doctors'
    const { error } = await supabase.from(table).update({ is_active: !row.is_active, updated_at: new Date().toISOString() }).eq('id', row.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Status aktif gagal diubah.' })
    else {
      setNotice({ type: 'success', text: row.is_active ? 'Data dinonaktifkan.' : 'Data diaktifkan.' })
      await loadData()
    }
  }

  async function archiveDoctor(doctor: Doctor) {
    if (!window.confirm(`Arsipkan profil "${doctor.full_name}"? Profil tidak akan ditampilkan lagi.`)) return
    const now = new Date().toISOString()
    const { error } = await supabase.from('doctors').update({ deleted_at: now, is_active: false, updated_at: now }).eq('id', doctor.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Profil dokter gagal diarsipkan.' })
    else {
      setNotice({ type: 'success', text: 'Profil dokter berhasil diarsipkan.' })
      await loadData()
    }
  }

  return (
    <section className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Konten tenaga medis</p>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">Dokter dan departemen</h1>
          <p className="mt-1 text-sm text-slate-500">Kelola profil dokter dan unit/departemen rumah sakit. Data aktif dapat digunakan pada website publik.</p>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:px-6">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button type="button" onClick={() => { setKind('department'); closeForm() }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${kind === 'department' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Departemen ({departments.length})</button>
            <button type="button" onClick={() => { setKind('doctor'); closeForm() }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${kind === 'doctor' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Dokter ({doctors.length})</button>
          </div>
          <button type="button" onClick={openCreate} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white"><Plus className="size-4" /> Tambah {kind === 'department' ? 'departemen' : 'dokter'}</button>
        </div>
        {notice && <div role={notice.type === 'error' ? 'alert' : 'status'} className={`mx-5 mb-4 rounded-xl border px-4 py-3 text-sm sm:mx-6 ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.text}</div>}
        {formOpen && <form onSubmit={(event) => void save(event)} className="mx-5 mb-5 space-y-4 rounded-xl border border-teal-100 bg-teal-50/40 p-4 sm:mx-6 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold text-slate-900">{editingId ? 'Ubah' : 'Tambah'} {kind === 'department' ? 'departemen' : 'dokter'}</h2><button type="button" onClick={closeForm} aria-label="Tutup formulir" className="rounded-lg p-2 text-slate-500"><X className="size-4" /></button></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">{kind === 'department' ? 'Nama departemen' : 'Nama lengkap dokter'} *</span><input required maxLength={200} value={form.name} onChange={(e) => updateField('name', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Slug URL *</span><input required maxLength={100} value={form.slug} onChange={(e) => updateField('slug', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
            {kind === 'department' ? (
              <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Deskripsi</span><textarea rows={3} maxLength={5000} value={form.description} onChange={(e) => updateField('description', e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
            ) : (
              <>
                <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Departemen</span><select value={form.department_id} onChange={(e) => updateField('department_id', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="">Belum ditentukan</option>{departments.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Gelar akademik</span><input maxLength={100} value={form.academic_title} onChange={(e) => updateField('academic_title', e.target.value)} placeholder="dr., Sp.PD., M.Kes." className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
                <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Spesialisasi</span><input maxLength={200} value={form.specialization} onChange={(e) => updateField('specialization', e.target.value)} placeholder="Spesialis Penyakit Dalam" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
                <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Biografi singkat</span><textarea rows={3} maxLength={5000} value={form.bio} onChange={(e) => updateField('bio', e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
                <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Pendidikan</span><textarea rows={2} maxLength={3000} value={form.education} onChange={(e) => updateField('education', e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
                <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Pengalaman</span><textarea rows={2} maxLength={3000} value={form.experience} onChange={(e) => updateField('experience', e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
                <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Path foto (opsional)</span><input maxLength={500} value={form.photo_path} onChange={(e) => updateField('photo_path', e.target.value)} placeholder="Path Storage diawali ID rumah sakit (Media Library menyusul)" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
              </>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.is_active} onChange={(e) => updateField('is_active', e.target.checked)} /> Aktif</label>
            <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Urutan tampilan</span><input type="number" min="0" step="1" value={form.sort_order} onChange={(e) => updateField('sort_order', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
          </div>
          <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 sm:flex-row"><button type="button" onClick={closeForm} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600">Batal</button><button type="submit" disabled={saving} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}{saving ? 'Menyimpan...' : 'Simpan'}</button></div>
        </form>}
        <div className="border-t border-slate-100">
          {loading ? <div className="flex items-center justify-center p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat data...</div> : rows.length === 0 ? <div className="p-10 text-center"><p className="font-medium text-slate-700">Belum ada {kind === 'department' ? 'departemen' : 'dokter'}.</p><p className="mt-1 text-sm text-slate-500">Tambahkan data pertama untuk website rumah sakit.</p></div> : <div className="divide-y divide-slate-100">
            {rows.map((row) => {
              const doctor = kind === 'doctor' ? row as Doctor : null
              return <article key={row.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{kind === 'department' ? (row as Department).name : `${doctor?.academic_title ? `${doctor.academic_title} ` : ''}${doctor?.full_name}`}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{row.is_active ? 'Aktif' : 'Nonaktif'}</span></div><p className="mt-1 text-xs text-slate-400">/{row.slug} · Urutan {row.sort_order}</p><p className="mt-1 text-sm text-slate-600">{kind === 'department' ? (row as Department).description : [doctor?.specialization, departments.find((item) => item.id === doctor?.department_id)?.name].filter(Boolean).join(' · ')}</p></div>
                <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => void toggleActive(row)} className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600">{row.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button><button type="button" onClick={() => openEdit(row)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600"><Pencil className="size-3.5" /> Ubah</button>{kind === 'doctor' && <button type="button" onClick={() => void archiveDoctor(row as Doctor)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700"><Trash2 className="size-3.5" /> Arsipkan</button>}</div>
              </article>
            })}
          </div>}
        </div>
      </div>
      <p className="text-xs text-slate-500">Data kredensial/nomor STR dan jadwal praktik dikelola terpisah pada tahap berikutnya. Jangan masukkan nomor STR ke kolom biografi atau deskripsi publik.</p>
    </section>
  )
}
