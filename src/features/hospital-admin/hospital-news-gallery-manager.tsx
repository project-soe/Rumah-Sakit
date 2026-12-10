import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ImagePlus, LoaderCircle, Newspaper, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type Status = 'draft' | 'published'
type Category = { id: string; name: string; slug: string; is_active: boolean; sort_order: number }
type NewsItem = { id: string; category_id: string | null; slug: string; title: string; excerpt: string | null; content: string | null; thumbnail_path: string | null; author_name: string | null; status: Status; published_at: string | null }
type Album = { id: string; title: string; slug: string; description: string | null; cover_path: string | null; status: Status; sort_order: number }
type GalleryImage = { id: string; album_id: string | null; image_path: string; alt_text: string | null; caption: string | null; category: string | null; status: Status; sort_order: number }
type Media = { id: string; path: string; kind: string; alt_text: string | null }
type Tab = 'news' | 'categories' | 'gallery'
const slugify = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const emptyNews = { title: '', slug: '', category_id: '', excerpt: '', content: '', thumbnail_path: '', author_name: '', status: 'draft' as Status }
const emptyAlbum = { title: '', slug: '', description: '', cover_path: '', status: 'draft' as Status, sort_order: '0' }
const emptyImage = { album_id: '', image_path: '', alt_text: '', caption: '', category: '', status: 'draft' as Status, sort_order: '0' }

export function HospitalNewsGalleryManager({ hospitalId }: { hospitalId: string }) {
  const [tab, setTab] = useState<Tab>('news')
  const [categories, setCategories] = useState<Category[]>([])
  const [news, setNews] = useState<NewsItem[]>([])
  const [albums, setAlbums] = useState<Album[]>([])
  const [images, setImages] = useState<GalleryImage[]>([])
  const [media, setMedia] = useState<Media[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingNews, setEditingNews] = useState<string | null>(null)
  const [newsFormOpen, setNewsFormOpen] = useState(false)
  const [newsForm, setNewsForm] = useState(emptyNews)
  const [categoryName, setCategoryName] = useState('')
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [albumFormOpen, setAlbumFormOpen] = useState(false)
  const [editingAlbum, setEditingAlbum] = useState<string | null>(null)
  const [albumForm, setAlbumForm] = useState(emptyAlbum)
  const [imageFormOpen, setImageFormOpen] = useState(false)
  const [imageForm, setImageForm] = useState(emptyImage)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const loadAll = useCallback(async () => {
    if (!hospitalId) return
    setLoading(true)
    const [categoryResult, newsResult, albumResult, imageResult, mediaResult] = await Promise.all([
      supabase.from('news_categories').select('id,name,slug,is_active,sort_order').eq('hospital_id', hospitalId).order('sort_order').order('name'),
      supabase.from('news').select('id,category_id,slug,title,excerpt,content,thumbnail_path,author_name,status,published_at').eq('hospital_id', hospitalId).is('deleted_at', null).order('created_at', { ascending: false }),
      supabase.from('gallery_albums').select('id,title,slug,description,cover_path,status,sort_order').eq('hospital_id', hospitalId).is('deleted_at', null).order('sort_order').order('title'),
      supabase.from('gallery_images').select('id,album_id,image_path,alt_text,caption,category,status,sort_order').eq('hospital_id', hospitalId).is('deleted_at', null).order('sort_order').order('created_at', { ascending: false }),
      supabase.from('media_assets').select('id,path,kind,alt_text').eq('hospital_id', hospitalId).is('deleted_at', null).order('created_at', { ascending: false }),
    ])
    const failed = [categoryResult, newsResult, albumResult, imageResult, mediaResult].some((result) => result.error)
    if (failed) {
      console.error('News/gallery load failed:', [categoryResult.error, newsResult.error, albumResult.error, imageResult.error, mediaResult.error].filter(Boolean))
      setNotice({ type: 'error', text: 'Data berita atau galeri gagal dimuat. Periksa izin database dan keanggotaan rumah sakit.' })
    } else {
      setCategories((categoryResult.data ?? []) as Category[])
      setNews((newsResult.data ?? []) as NewsItem[])
      setAlbums((albumResult.data ?? []) as Album[])
      setImages((imageResult.data ?? []) as GalleryImage[])
      setMedia((mediaResult.data ?? []) as Media[])
    }
    setLoading(false)
  }, [hospitalId])

  useEffect(() => { void Promise.resolve().then(() => loadAll()) }, [loadAll])

  const activeCategories = useMemo(() => categories.filter((item) => item.is_active), [categories])
  const imageOptions = useMemo(() => media.map((item) => ({ value: item.path, label: item.alt_text?.trim() || item.path.split('/').pop() || item.path })), [media])

  function editNews(item: NewsItem) {
    setEditingNews(item.id)
    setNewsFormOpen(true)
    setNewsForm({ title: item.title, slug: item.slug, category_id: item.category_id ?? '', excerpt: item.excerpt ?? '', content: item.content ?? '', thumbnail_path: item.thumbnail_path ?? '', author_name: item.author_name ?? '', status: item.status })
  }
  function resetNews() { setEditingNews(null); setNewsFormOpen(false); setNewsForm(emptyNews) }

  async function saveNews(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!newsForm.title.trim() || !newsForm.slug.trim()) return
    const slug = slugify(newsForm.slug || newsForm.title)
    if (newsForm.title.trim().length < 3 || slug.length < 2 || slug.length > 150 || newsForm.content.length > 100000) {
      setNotice({ type: 'error', text: 'Judul minimal 3 karakter, slug 2–150 karakter, dan isi maksimal 100.000 karakter.' }); return
    }
    if (newsForm.thumbnail_path && !newsForm.thumbnail_path.startsWith(hospitalId + '/')) {
      setNotice({ type: 'error', text: 'Thumbnail harus dipilih dari Media Library rumah sakit ini.' }); return
    }
    setSaving(true); setNotice(null)
    const now = new Date().toISOString()
    const payload = {
      title: newsForm.title.trim(), slug, category_id: newsForm.category_id || null,
      excerpt: newsForm.excerpt.trim() || null, content: newsForm.content.trim() || null,
      thumbnail_path: newsForm.thumbnail_path || null, author_name: newsForm.author_name.trim() || null,
      status: newsForm.status, published_at: newsForm.status === 'published' ? (news.find((item) => item.id === editingNews)?.published_at ?? now) : null,
      updated_at: now,
    }
    const result = editingNews
      ? await supabase.from('news').update(payload).eq('id', editingNews).eq('hospital_id', hospitalId)
      : await supabase.from('news').insert({ ...payload, hospital_id: hospitalId })
    setSaving(false)
    if (result.error) {
      console.error('News save failed:', result.error)
      setNotice({ type: 'error', text: result.error.code === '23505' ? 'Slug berita sudah digunakan.' : result.error.code === '42501' ? 'Izin menyimpan berita belum tersedia.' : 'Berita gagal disimpan. Periksa kembali isian.' }); return
    }
    setNotice({ type: 'success', text: editingNews ? 'Berita berhasil diperbarui.' : 'Berita berhasil ditambahkan.' })
    resetNews(); await loadAll()
  }

  async function toggleNews(item: NewsItem) {
    const status: Status = item.status === 'published' ? 'draft' : 'published'
    const { error } = await supabase.from('news').update({ status, published_at: status === 'published' ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Status berita gagal diubah.' })
    else { setNotice({ type: 'success', text: status === 'published' ? 'Berita dipublikasikan.' : 'Berita dikembalikan ke draft.' }); await loadAll() }
  }
  async function archiveNews(item: NewsItem) {
    if (!window.confirm('Arsipkan berita ini?')) return
    const { error } = await supabase.from('news').update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Berita gagal diarsipkan.' })
    else { setNotice({ type: 'success', text: 'Berita berhasil diarsipkan.' }); await loadAll() }
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = categoryName.trim()
    const slug = slugify(name)
    if (name.length < 2 || name.length > 100 || slug.length < 2 || slug.length > 100) { setNotice({ type: 'error', text: 'Nama kategori minimal 2 karakter dan maksimal 100 karakter.' }); return }
    setSaving(true)
    const result = editingCategory
      ? await supabase.from('news_categories').update({ name, slug, updated_at: new Date().toISOString() }).eq('id', editingCategory).eq('hospital_id', hospitalId)
      : await supabase.from('news_categories').insert({ hospital_id: hospitalId, name, slug, sort_order: categories.length * 10 })
    setSaving(false)
    if (result.error) setNotice({ type: 'error', text: result.error.code === '23505' ? 'Slug kategori sudah digunakan.' : 'Kategori gagal disimpan.' })
    else { setNotice({ type: 'success', text: 'Kategori berhasil disimpan.' }); setCategoryName(''); setEditingCategory(null); await loadAll() }
  }
  async function toggleCategory(item: Category) {
    const { error } = await supabase.from('news_categories').update({ is_active: !item.is_active, updated_at: new Date().toISOString() }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Status kategori gagal diubah.' })
    else await loadAll()
  }

  async function saveAlbum(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const slug = slugify(albumForm.slug || albumForm.title)
    const order = Number(albumForm.sort_order)
    if (albumForm.title.trim().length < 2 || slug.length < 2 || slug.length > 100 || !Number.isInteger(order) || order < 0) { setNotice({ type: 'error', text: 'Judul minimal 2 karakter, slug valid, dan urutan bilangan bulat nol atau lebih.' }); return }
    if (albumForm.cover_path && !albumForm.cover_path.startsWith(hospitalId + '/')) { setNotice({ type: 'error', text: 'Sampul harus dipilih dari Media Library rumah sakit ini.' }); return }
    setSaving(true)
    const payload = { title: albumForm.title.trim(), slug, description: albumForm.description.trim() || null, cover_path: albumForm.cover_path || null, status: albumForm.status, sort_order: order, updated_at: new Date().toISOString() }
    const result = editingAlbum ? await supabase.from('gallery_albums').update(payload).eq('id', editingAlbum).eq('hospital_id', hospitalId) : await supabase.from('gallery_albums').insert({ ...payload, hospital_id: hospitalId })
    setSaving(false)
    if (result.error) setNotice({ type: 'error', text: result.error.code === '23505' ? 'Slug album sudah digunakan.' : 'Album gagal disimpan.' })
    else { setNotice({ type: 'success', text: 'Album berhasil disimpan.' }); setAlbumFormOpen(false); setEditingAlbum(null); setAlbumForm(emptyAlbum); await loadAll() }
  }

  async function saveImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const order = Number(imageForm.sort_order)
    if (!imageForm.image_path.startsWith(hospitalId + '/') || !Number.isInteger(order) || order < 0) { setNotice({ type: 'error', text: 'Pilih gambar dari Media Library dan isi urutan yang valid.' }); return }
    setSaving(true)
    const { error } = await supabase.from('gallery_images').insert({
      hospital_id: hospitalId, album_id: imageForm.album_id || null, image_path: imageForm.image_path,
      alt_text: imageForm.alt_text.trim() || null, caption: imageForm.caption.trim() || null,
      category: imageForm.category.trim() || null, status: imageForm.status, sort_order: order,
    })
    setSaving(false)
    if (error) setNotice({ type: 'error', text: 'Gambar galeri gagal disimpan. Pastikan album dan file masih tersedia.' })
    else { setNotice({ type: 'success', text: 'Gambar berhasil ditambahkan ke galeri.' }); setImageFormOpen(false); setImageForm(emptyImage); await loadAll() }
  }

  async function toggleGalleryImage(item: GalleryImage) {
    const status: Status = item.status === 'published' ? 'draft' : 'published'
    const { error } = await supabase.from('gallery_images').update({ status, updated_at: new Date().toISOString() }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Status gambar gagal diubah.' })
    else await loadAll()
  }
  async function archiveGalleryImage(item: GalleryImage) {
    if (!window.confirm('Arsipkan gambar galeri ini? File di Media Library tidak dihapus.')) return
    const { error } = await supabase.from('gallery_images').update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Gambar gagal diarsipkan.' })
    else { setNotice({ type: 'success', text: 'Gambar galeri diarsipkan. File tetap ada di Media Library.' }); await loadAll() }
  }

  async function toggleAlbum(item: Album) {
    const status: Status = item.status === 'published' ? 'draft' : 'published'
    const { error } = await supabase.from('gallery_albums').update({ status, updated_at: new Date().toISOString() }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Status album gagal diubah.' })
    else await loadAll()
  }
  async function archiveAlbum(item: Album) {
    if (!window.confirm('Arsipkan album? Gambar di dalamnya tidak akan tampil di website publik.')) return
    const { error } = await supabase.from('gallery_albums').update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Album gagal diarsipkan.' })
    else { setNotice({ type: 'success', text: 'Album berhasil diarsipkan.' }); await loadAll() }
  }

  const tabs: Array<{ id: Tab; label: string }> = [{ id: 'news', label: 'Berita' }, { id: 'categories', label: 'Kategori berita' }, { id: 'gallery', label: 'Galeri foto' }]

  return <section className="space-y-5">
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-100 p-5 sm:p-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Konten website</p><h1 className="mt-2 text-xl font-semibold text-slate-900">Berita & galeri</h1><p className="mt-1 text-sm text-slate-500">Kelola publikasi berita, kategori, album, dan foto dari Media Library rumah sakit.</p></header>
      <nav className="flex flex-wrap gap-2 border-b border-slate-100 p-4">{tabs.map((item) => <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === item.id ? 'bg-[#eaf2f2] text-[#123b46]' : 'text-slate-500 hover:bg-slate-50'}`}>{item.label}</button>)}</nav>
      {notice && <div role={notice.type === 'error' ? 'alert' : 'status'} className={`mx-5 mt-4 rounded-xl border px-4 py-3 text-sm sm:mx-6 ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.text}</div>}
      {loading ? <div className="flex items-center justify-center p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat konten...</div> : <div className="p-5 sm:p-6">
        {tab === 'news' && <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Artikel berita ({news.length})</h2><p className="text-xs text-slate-500">Berita draft tidak tampil pada website publik.</p></div><button type="button" onClick={() => { resetNews(); setNewsForm(emptyNews); setNewsFormOpen(true) }} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white"><Plus className="size-4" /> Tulis berita</button></div>
          {newsFormOpen && <form onSubmit={(event) => void saveNews(event)} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between"><h3 className="font-semibold">{editingNews ? 'Ubah berita' : 'Berita baru'}</h3><button type="button" onClick={resetNews} aria-label="Tutup editor"><X className="size-4" /></button></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm sm:col-span-2">Judul *<input required minLength={3} maxLength={300} value={newsForm.title} onChange={(e) => setNewsForm((v) => ({ ...v, title: e.target.value, slug: editingNews ? v.slug : slugify(e.target.value) }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label>
              <label className="space-y-1 text-sm">Slug *<input required maxLength={150} value={newsForm.slug} onChange={(e) => setNewsForm((v) => ({ ...v, slug: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label>
              <label className="space-y-1 text-sm">Kategori<select value={newsForm.category_id} onChange={(e) => setNewsForm((v) => ({ ...v, category_id: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="">Tanpa kategori</option>{activeCategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="space-y-1 text-sm">Penulis<input maxLength={200} value={newsForm.author_name} onChange={(e) => setNewsForm((v) => ({ ...v, author_name: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label>
              <label className="space-y-1 text-sm">Thumbnail dari Media Library<select value={newsForm.thumbnail_path} onChange={(e) => setNewsForm((v) => ({ ...v, thumbnail_path: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="">Tanpa thumbnail</option>{imageOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
              <label className="space-y-1 text-sm sm:col-span-2">Ringkasan<textarea maxLength={500} rows={2} value={newsForm.excerpt} onChange={(e) => setNewsForm((v) => ({ ...v, excerpt: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" /></label>
              <label className="space-y-1 text-sm sm:col-span-2">Isi berita<textarea maxLength={100000} rows={8} value={newsForm.content} onChange={(e) => setNewsForm((v) => ({ ...v, content: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" /></label>
              <label className="space-y-1 text-sm">Status<select value={newsForm.status} onChange={(e) => setNewsForm((v) => ({ ...v, status: e.target.value as Status }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="draft">Draft</option><option value="published">Publikasikan</option></select></label>
            </div>
            <div className="flex justify-end gap-2"><button type="button" onClick={resetNews} className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm">Batal</button><button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50"><Save className="size-4" />{saving ? 'Menyimpan...' : 'Simpan berita'}</button></div>
          </form>}
          {news.length === 0 ? <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500"><Newspaper className="mx-auto mb-2 size-8 text-slate-300" />Belum ada berita.</div> : <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">{news.map((item) => <article key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-800">{item.title}</h3><span className={`rounded-full px-2 py-1 text-xs ${item.status === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{item.status === 'published' ? 'Terbit' : 'Draft'}</span></div><p className="mt-1 text-xs text-slate-400">/{item.slug} {item.author_name ? '· ' + item.author_name : ''}</p>{item.excerpt && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{item.excerpt}</p>}</div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => void toggleNews(item)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">{item.status === 'published' ? 'Jadikan draft' : 'Publikasikan'}</button><button type="button" onClick={() => editNews(item)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"><Pencil className="size-3.5" /> Edit</button><button type="button" onClick={() => void archiveNews(item)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700"><Trash2 className="size-3.5" /> Arsip</button></div></article>)}</div>}
        </div>}
        {tab === 'categories' && <div className="space-y-4">
          <form onSubmit={(event) => void saveCategory(event)} className="flex flex-col gap-2 sm:flex-row"><input required minLength={2} maxLength={100} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder={editingCategory ? 'Nama kategori yang diperbarui' : 'Nama kategori baru'} className="h-11 flex-1 rounded-lg border border-slate-200 px-3 text-sm" /><button disabled={saving} className="h-11 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white">{saving ? 'Menyimpan...' : editingCategory ? 'Simpan perubahan' : 'Tambah kategori'}</button>{editingCategory && <button type="button" onClick={() => { setEditingCategory(null); setCategoryName('') }} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">Batal</button>}</form>
          {categories.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Belum ada kategori berita.</p> : <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">{categories.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 p-4"><div><p className="font-semibold text-slate-800">{item.name}</p><p className="text-xs text-slate-400">/{item.slug}</p></div><div className="flex gap-2"><button type="button" onClick={() => { setEditingCategory(item.id); setCategoryName(item.name) }} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">Ubah</button><button type="button" onClick={() => void toggleCategory(item)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">{item.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button></div></div>)}</div>}
        </div>}
        {tab === 'gallery' && <div className="space-y-5">
          <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold">Album ({albums.length}) & foto ({images.length})</h2><p className="text-xs text-slate-500">Pilih gambar yang sudah diunggah ke Media Library.</p></div><div className="flex gap-2"><button type="button" onClick={() => { setAlbumForm(emptyAlbum); setEditingAlbum(null); setAlbumFormOpen(true) }} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold"><Plus className="size-4" /> Album</button><button type="button" onClick={() => { setImageForm(emptyImage); setImageFormOpen(true) }} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#123b46] px-3 text-sm font-semibold text-white"><ImagePlus className="size-4" /> Foto</button></div></div>
          {albumFormOpen && <form onSubmit={(event) => void saveAlbum(event)} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"><label className="space-y-1 text-sm">Judul album<input required minLength={2} maxLength={200} value={albumForm.title} onChange={(e) => setAlbumForm((v) => ({ ...v, title: e.target.value, slug: editingAlbum ? v.slug : slugify(e.target.value) }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label><label className="space-y-1 text-sm">Slug<input required maxLength={100} value={albumForm.slug} onChange={(e) => setAlbumForm((v) => ({ ...v, slug: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label><label className="space-y-1 text-sm sm:col-span-2">Deskripsi<textarea maxLength={2000} rows={2} value={albumForm.description} onChange={(e) => setAlbumForm((v) => ({ ...v, description: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" /></label><label className="space-y-1 text-sm">Sampul<select value={albumForm.cover_path} onChange={(e) => setAlbumForm((v) => ({ ...v, cover_path: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="">Tanpa sampul</option>{imageOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label className="space-y-1 text-sm">Status<select value={albumForm.status} onChange={(e) => setAlbumForm((v) => ({ ...v, status: e.target.value as Status }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="draft">Draft</option><option value="published">Publikasikan</option></select></label><label className="space-y-1 text-sm">Urutan<input type="number" min="0" step="1" value={albumForm.sort_order} onChange={(e) => setAlbumForm((v) => ({ ...v, sort_order: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label><div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setAlbumFormOpen(false)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm">Batal</button><button disabled={saving} className="h-10 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white">Simpan album</button></div></form>}
          {imageFormOpen && <form onSubmit={(event) => void saveImage(event)} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"><label className="space-y-1 text-sm sm:col-span-2">Gambar dari Media Library<select required value={imageForm.image_path} onChange={(e) => setImageForm((v) => ({ ...v, image_path: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="">Pilih gambar</option>{imageOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label className="space-y-1 text-sm">Album<select value={imageForm.album_id} onChange={(e) => setImageForm((v) => ({ ...v, album_id: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="">Tanpa album</option>{albums.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label className="space-y-1 text-sm">Kategori<input maxLength={100} value={imageForm.category} onChange={(e) => setImageForm((v) => ({ ...v, category: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label><label className="space-y-1 text-sm">Alt text<input maxLength={300} value={imageForm.alt_text} onChange={(e) => setImageForm((v) => ({ ...v, alt_text: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label><label className="space-y-1 text-sm">Caption<input maxLength={500} value={imageForm.caption} onChange={(e) => setImageForm((v) => ({ ...v, caption: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label><label className="space-y-1 text-sm">Status<select value={imageForm.status} onChange={(e) => setImageForm((v) => ({ ...v, status: e.target.value as Status }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3"><option value="draft">Draft</option><option value="published">Publikasikan</option></select></label><label className="space-y-1 text-sm">Urutan<input type="number" min="0" step="1" value={imageForm.sort_order} onChange={(e) => setImageForm((v) => ({ ...v, sort_order: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3" /></label><div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setImageFormOpen(false)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm">Batal</button><button disabled={saving} className="h-10 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white">Tambah foto</button></div></form>}
          {albums.map((item) => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{item.title}</h3><span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{item.status === 'published' ? 'Terbit' : 'Draft'}</span></div><p className="text-xs text-slate-400">/{item.slug} · {images.filter((img) => img.album_id === item.id).length} foto</p></div><div className="flex gap-2"><button type="button" onClick={() => { setEditingAlbum(item.id); setAlbumForm({ title: item.title, slug: item.slug, description: item.description ?? '', cover_path: item.cover_path ?? '', status: item.status, sort_order: String(item.sort_order) }); setAlbumFormOpen(true) }} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">Ubah</button><button type="button" onClick={() => void toggleAlbum(item)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">{item.status === 'published' ? 'Jadikan draft' : 'Publikasikan'}</button><button type="button" onClick={() => void archiveAlbum(item)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-700">Arsip</button></div></article>)}
          {images.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">Belum ada foto galeri.</p> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{images.map((item) => { const url = supabase.storage.from('hospital-assets').getPublicUrl(item.image_path).data.publicUrl; return <article key={item.id} className="overflow-hidden rounded-xl border border-slate-100"><img src={url} alt={item.alt_text || 'Foto galeri'} className="aspect-[16/10] w-full object-cover" loading="lazy" /><div className="space-y-2 p-3"><p className="truncate text-sm font-semibold">{item.caption || item.alt_text || item.image_path.split('/').pop()}</p><p className="text-xs text-slate-400">{albums.find((album) => album.id === item.album_id)?.title ?? 'Tanpa album'} · {item.status === 'published' ? 'Terbit' : 'Draft'}</p><div className="flex gap-2"><button type="button" onClick={() => void toggleGalleryImage(item)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">{item.status === 'published' ? 'Jadikan draft' : 'Publikasikan'}</button><button type="button" onClick={() => void archiveGalleryImage(item)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-700">Arsip</button></div></div></article> })}</div>}
          {media.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Media Library masih kosong. Unggah gambar terlebih dahulu di menu Media Library.</p>}
        </div>}
      </div>}
    </div>
    <p className="text-xs text-slate-500">Konten publik hanya dapat dibaca sesuai kebijakan publikasi dan status tenant. File gambar tetap dikelola melalui Media Library; mengarsipkan berita atau foto tidak menghapus file aslinya.</p>
  </section>
}
