import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type ContentKind = 'service' | 'facility'
type ContentStatus = 'draft' | 'published'
type ContentItem = {
  id: string
  slug: string
  name: string
  description: string | null
  status: ContentStatus
  sort_order: number
  photo_path: string | null
  icon?: string | null
  schedule_info?: string | null
  additional_info?: string | null
  category?: string | null
  location?: string | null
}
type EditorForm = {
  name: string
  slug: string
  description: string
  icon: string
  photo_path: string
  schedule_info: string
  additional_info: string
  category: string
  location: string
  sort_order: string
  status: ContentStatus
}
const emptyForm: EditorForm = {
  name: '', slug: '', description: '', icon: '', photo_path: '',
  schedule_info: '', additional_info: '', category: '', location: '',
  sort_order: '0', status: 'draft',
}
const slugify = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function HospitalServicesFacilitiesManager({ hospitalId }: { hospitalId: string }) {
  const [kind, setKind] = useState<ContentKind>('service')
  const [services, setServices] = useState<ContentItem[]>([])
  const [facilities, setFacilities] = useState<ContentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<EditorForm>(emptyForm)
  const [formOpen, setFormOpen] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const loadItems = useCallback(async () => {
    if (!hospitalId) return
    setLoading(true)
    const [serviceResult, facilityResult] = await Promise.all([
      supabase.from('hospital_services').select('id,slug,name,description,icon,photo_path,schedule_info,additional_info,status,sort_order').eq('hospital_id', hospitalId).is('deleted_at', null).order('sort_order').order('name'),
      supabase.from('hospital_facilities').select('id,slug,name,description,category,location,photo_path,status,sort_order').eq('hospital_id', hospitalId).is('deleted_at', null).order('sort_order').order('name'),
    ])
    if (serviceResult.error || facilityResult.error) {
      setNotice({ kind: 'error', text: 'Data layanan atau fasilitas gagal dimuat. Periksa koneksi dan izin database.' })
    } else {
      setServices((serviceResult.data ?? []) as ContentItem[])
      setFacilities((facilityResult.data ?? []) as ContentItem[])
    }
    setLoading(false)
  }, [hospitalId])

  useEffect(() => {
    // Defer the initial fetch to a microtask so state updates happen outside
    // the synchronous effect body, as required by React's effect guidance.
    void Promise.resolve().then(() => loadItems())
  }, [loadItems])

  const items = kind === 'service' ? services : facilities
  const table = kind === 'service' ? 'hospital_services' : 'hospital_facilities'

  function updateField(name: keyof EditorForm, value: string) {
    setForm((current) => ({ ...current, [name]: value }))
    if (name === 'name' && !editingId) setForm((current) => ({ ...current, name: value, slug: slugify(value) }))
  }

  function startCreate() {
    setEditingId(null)
    setForm({ ...emptyForm, sort_order: String(items.length * 10) })
    setFormOpen(true)
    setNotice(null)
  }

  function startEdit(item: ContentItem) {
    setEditingId(item.id)
    setForm({
      name: item.name,
      slug: item.slug,
      description: item.description ?? '',
      icon: item.icon ?? '',
      photo_path: item.photo_path ?? '',
      schedule_info: item.schedule_info ?? '',
      additional_info: item.additional_info ?? '',
      category: item.category ?? '',
      location: item.location ?? '',
      sort_order: String(item.sort_order),
      status: item.status,
    })
    setFormOpen(true)
    setNotice(null)
  }

  function closeForm() {
    setFormOpen(false)
    setEditingId(null)
    setForm(emptyForm)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hospitalId || !form.name.trim() || !form.slug.trim()) return
    if (form.name.trim().length < 2 || form.slug.trim().length > 100 || (kind === 'service' && form.icon.trim() && !/^[a-z0-9-]{1,50}$/i.test(form.icon.trim()))) {
      setNotice({ kind: 'error', text: 'Periksa nama (minimal 2 karakter), slug (maksimal 100 karakter), dan ikon (huruf, angka, tanda hubung; maksimal 50 karakter).' })
      return
    }
    if (form.photo_path.trim() && (!form.photo_path.trim().startsWith(`${hospitalId}/`) || form.photo_path.includes('..'))) {
      setNotice({ kind: 'error', text: 'Path foto harus diawali ID rumah sakit diikuti garis miring, misalnya folder-file/namafoto.jpg.' })
      return
    }
    const sortOrder = Number(form.sort_order)
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setNotice({ kind: 'error', text: 'Urutan harus berupa bilangan bulat nol atau lebih.' })
      return
    }
    setSaving(true)
    setNotice(null)
    const publishedAt = form.status === 'published' ? new Date().toISOString() : null
    const common = {
      slug: slugify(form.slug) || slugify(form.name),
      name: form.name.trim(),
      description: form.description.trim() || null,
      photo_path: form.photo_path.trim() || null,
      status: form.status,
      published_at: publishedAt,
      sort_order: sortOrder,
      updated_at: new Date().toISOString(),
    }
    const payload = kind === 'service'
      ? { ...common, icon: form.icon.trim().toLowerCase() || null, schedule_info: form.schedule_info.trim() || null, additional_info: form.additional_info.trim() || null }
      : { ...common, category: form.category.trim() || null, location: form.location.trim() || null }
    const result = editingId
      ? await supabase.from(table).update(payload).eq('id', editingId).eq('hospital_id', hospitalId)
      : await supabase.from(table).insert({ ...payload, hospital_id: hospitalId })
    setSaving(false)
    if (result.error) {
      console.error('Hospital CMS save failed:', { code: result.error.code, message: result.error.message, details: result.error.details, hint: result.error.hint })
      setNotice({ kind: 'error', text: result.error.code === '23505' ? 'Slug sudah digunakan. Ubah slug agar unik.' : result.error.code === '23514' ? 'Ada isian yang tidak sesuai aturan database. Periksa ikon, slug, panjang teks, dan path foto.' : result.error.code === '42501' ? 'Akun belum memiliki izin untuk menyimpan data ini.' : `Data gagal disimpan: ${result.error.message}` })
      return
    }
    setNotice({ kind: 'success', text: editingId ? 'Perubahan berhasil disimpan.' : 'Data baru berhasil ditambahkan.' })
    closeForm()
    await loadItems()
  }

  async function changeStatus(item: ContentItem) {
    const nextStatus: ContentStatus = item.status === 'published' ? 'draft' : 'published'
    const { error } = await supabase.from(table).update({
      status: nextStatus,
      published_at: nextStatus === 'published' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ kind: 'error', text: 'Status publikasi gagal diubah.' })
    else {
      setNotice({ kind: 'success', text: nextStatus === 'published' ? 'Konten berhasil dipublikasikan.' : 'Konten dikembalikan menjadi draft.' })
      await loadItems()
    }
  }

  async function archiveItem(item: ContentItem) {
    if (!window.confirm(`Arsipkan "${item.name}"? Konten tidak akan tampil di website publik.`)) return
    const now = new Date().toISOString()
    const { error } = await supabase.from(table).update({ deleted_at: now, updated_at: now }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ kind: 'error', text: 'Konten gagal diarsipkan.' })
    else {
      setNotice({ kind: 'success', text: 'Konten berhasil diarsipkan.' })
      await loadItems()
    }
  }

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Konten website</p>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">Layanan dan fasilitas</h1>
          <p className="mt-1 text-sm text-slate-500">Kelola daftar layanan medis dan fasilitas rumah sakit. Konten berstatus publikasi dapat ditampilkan pada website publik.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:px-6">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button type="button" onClick={() => { setKind('service'); closeForm() }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${kind === 'service' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Layanan ({services.length})</button>
            <button type="button" onClick={() => { setKind('facility'); closeForm() }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${kind === 'facility' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Fasilitas ({facilities.length})</button>
          </div>
          <button type="button" onClick={startCreate} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white hover:bg-[#0c3039]"><Plus className="size-4" /> Tambah {kind === 'service' ? 'layanan' : 'fasilitas'}</button>
        </div>
        {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`mx-5 mb-4 rounded-xl border px-4 py-3 text-sm sm:mx-6 ${notice.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.text}</div>}
        {formOpen && (
          <form onSubmit={(event) => void handleSubmit(event)} className="mx-5 mb-5 space-y-4 rounded-xl border border-teal-100 bg-teal-50/40 p-4 sm:mx-6 sm:p-5">
            <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-slate-900">{editingId ? 'Ubah' : 'Tambah'} {kind === 'service' ? 'layanan' : 'fasilitas'}</h2><button type="button" onClick={closeForm} className="rounded-lg p-2 text-slate-500 hover:bg-white" aria-label="Tutup formulir"><X className="size-4" /></button></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Nama *</span><input required maxLength={160} value={form.name} onChange={(e) => updateField('name', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
              <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Slug URL *</span><input required maxLength={100} value={form.slug} onChange={(e) => updateField('slug', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /><span className="text-xs text-slate-400">Otomatis dari nama; harus unik pada rumah sakit ini.</span></label>
              <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Deskripsi</span><textarea rows={3} maxLength={5000} value={form.description} onChange={(e) => updateField('description', e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
              {kind === 'service' ? (
                <>
                  <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Nama ikon (opsional)</span><input maxLength={50} value={form.icon} onChange={(e) => updateField('icon', e.target.value.toLowerCase())} placeholder="mis. heart-pulse" pattern="[a-z0-9-]{1,50}" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
                  <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Informasi jadwal</span><input maxLength={500} value={form.schedule_info} onChange={(e) => updateField('schedule_info', e.target.value)} placeholder="Senin–Jumat, 08.00–16.00" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
                  <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Informasi tambahan</span><textarea rows={2} maxLength={3000} value={form.additional_info} onChange={(e) => updateField('additional_info', e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
                </>
              ) : (
                <>
                  <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Kategori</span><input maxLength={120} value={form.category} onChange={(e) => updateField('category', e.target.value)} placeholder="mis. Penunjang medis" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
                  <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Lokasi</span><input maxLength={180} value={form.location} onChange={(e) => updateField('location', e.target.value)} placeholder="mis. Gedung A, lantai 1" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
                </>
              )}
              <label className="space-y-1.5 sm:col-span-2"><span className="text-sm font-medium text-slate-700">Path foto (opsional)</span><input maxLength={500} value={form.photo_path} onChange={(e) => updateField('photo_path', e.target.value)} placeholder="Path relatif yang diawali ID rumah sakit + / (diisi setelah unggah melalui Media Library)" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
              <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Urutan tampilan</span><input type="number" min="0" step="1" value={form.sort_order} onChange={(e) => updateField('sort_order', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
              <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Status</span><select value={form.status} onChange={(e) => updateField('status', e.target.value)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="draft">Draft</option><option value="published">Publikasikan</option></select></label>
            </div>
            <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 sm:flex-row"><button type="button" onClick={closeForm} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600">Batal</button><button type="submit" disabled={saving} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50">{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}{saving ? 'Menyimpan...' : 'Simpan'}</button></div>
          </form>
        )}
        <div className="border-t border-slate-100">
          {loading ? <div className="flex items-center justify-center p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat data...</div> : items.length === 0 ? <div className="p-10 text-center"><p className="font-medium text-slate-700">Belum ada {kind === 'service' ? 'layanan' : 'fasilitas'}.</p><p className="mt-1 text-sm text-slate-500">Tambahkan data pertama untuk website rumah sakit.</p></div> : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => (
                <article key={item.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{item.name}</h3><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{item.status === 'published' ? 'Dipublikasikan' : 'Draft'}</span></div><p className="mt-1 text-xs text-slate-400">/{item.slug} · Urutan {item.sort_order}</p>{item.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{item.description}</p>}</div>
                  <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => void changeStatus(item)} className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600">{item.status === 'published' ? 'Jadikan draft' : 'Publikasikan'}</button><button type="button" onClick={() => startEdit(item)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600"><Pencil className="size-3.5" /> Ubah</button><button type="button" onClick={() => void archiveItem(item)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700"><Trash2 className="size-3.5" /> Arsipkan</button></div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="text-xs text-slate-500">Catatan: path foto hanya menyimpan referensi file. Fitur unggah dan pemilihan gambar akan dibuat pada tahap Media Library.</p>
    </section>
  )
}
