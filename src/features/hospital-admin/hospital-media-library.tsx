import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Check, Copy, ImagePlus, LoaderCircle, RefreshCw, Search, Trash2, Upload } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type MediaKind = 'logo' | 'favicon' | 'doctor' | 'nurse' | 'gallery' | 'news' | 'facility' | 'service' | 'room' | 'seo'
type MediaAsset = {
  id: string
  hospital_id: string
  bucket: string
  path: string
  kind: MediaKind
  mime_type: string
  size_bytes: number
  width: number | null
  height: number | null
  alt_text: string | null
  created_at: string
}
const kinds: Array<{ value: MediaKind; label: string }> = [
  { value: 'logo', label: 'Logo' }, { value: 'favicon', label: 'Favicon' },
  { value: 'doctor', label: 'Dokter' }, { value: 'nurse', label: 'Perawat' },
  { value: 'gallery', label: 'Galeri' }, { value: 'news', label: 'Berita' },
  { value: 'facility', label: 'Fasilitas' }, { value: 'service', label: 'Layanan' },
  { value: 'room', label: 'Ruangan' }, { value: 'seo', label: 'SEO' },
]
const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const maxBytes = 5 * 1024 * 1024
const extensionByType: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif',
}
const formatBytes = (value: number) => value < 1024 * 1024 ? `${(value / 1024).toFixed(0)} KB` : `${(value / (1024 * 1024)).toFixed(2)} MB`
const formatDate = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(value))

export function HospitalMediaLibrary({ hospitalId }: { hospitalId: string }) {
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [kind, setKind] = useState<MediaKind>('gallery')
  const [altText, setAltText] = useState('')
  const [filterKind, setFilterKind] = useState('all')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [editingAlt, setEditingAlt] = useState<string | null>(null)
  const [altDraft, setAltDraft] = useState('')
  const [savingAlt, setSavingAlt] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const loadAssets = useCallback(async () => {
    if (!hospitalId) return
    setAssets([])
    setLoading(true)
    const { data, error } = await supabase.from('media_assets')
      .select('id,hospital_id,bucket,path,kind,mime_type,size_bytes,width,height,alt_text,created_at')
      .eq('hospital_id', hospitalId).is('deleted_at', null).order('created_at', { ascending: false })
    if (error) {
      console.error('Media library load failed:', { code: error.code, message: error.message })
      setNotice({ type: 'error', text: 'Media Library gagal dimuat. Periksa keanggotaan dan izin database.' })
    } else {
      setAssets((data ?? []) as MediaAsset[])
    }
    setLoading(false)
  }, [hospitalId])

  useEffect(() => {
    void Promise.resolve().then(() => loadAssets())
  }, [loadAssets])

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase()
    return assets.filter((asset) => (filterKind === 'all' || asset.kind === filterKind) &&
      (!query || (asset.alt_text ?? '').toLowerCase().includes(query) || asset.path.toLowerCase().includes(query)))
  }, [assets, filterKind, search])

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!allowedTypes.includes(file.type)) {
      setNotice({ type: 'error', text: 'Format file tidak didukung. Gunakan JPG, PNG, WebP, atau AVIF.' })
      return
    }
    if (file.size < 1 || file.size > maxBytes) {
      setNotice({ type: 'error', text: 'Ukuran gambar harus lebih dari 0 dan maksimal 5 MB.' })
      return
    }
    let dimensions: { width: number; height: number }
    try {
      const bitmap = await createImageBitmap(file)
      dimensions = { width: bitmap.width, height: bitmap.height }
      bitmap.close()
      if (dimensions.width < 1 || dimensions.height < 1 || dimensions.width > 20000 || dimensions.height > 20000) throw new Error('Dimensi gambar tidak valid.')
    } catch {
      setNotice({ type: 'error', text: 'File tidak dapat dibaca sebagai gambar yang valid.' })
      return
    }
    const { width, height } = dimensions
    setUploading(true)
    setNotice(null)
    const path = `${hospitalId}/${kind}/${crypto.randomUUID()}.${extensionByType[file.type]}`
    const { error: uploadError } = await supabase.storage.from('hospital-assets').upload(path, file, {
      contentType: file.type, cacheControl: '31536000', upsert: false,
    })
    if (uploadError) {
      console.error('Media upload failed:', { message: uploadError.message, name: uploadError.name })
      setUploading(false)
      setNotice({ type: 'error', text: uploadError.message.includes('row-level security') ? 'Akun tidak memiliki izin mengunggah media ke rumah sakit ini.' : 'Gambar gagal diunggah. Periksa koneksi dan coba lagi.' })
      return
    }
    const { error: metadataError } = await supabase.from('media_assets').insert({
      hospital_id: hospitalId, bucket: 'hospital-assets', path, kind, mime_type: file.type,
      size_bytes: file.size, width, height, alt_text: altText.trim() || null,
    })
    if (metadataError) {
      console.error('Media metadata save failed:', { code: metadataError.code, message: metadataError.message })
      const { error: cleanupError } = await supabase.storage.from('hospital-assets').remove([path])
      if (cleanupError) console.error('Orphan media cleanup failed:', cleanupError.message)
      setUploading(false)
      setNotice({ type: 'error', text: metadataError.code === '42501' ? 'Metadata media ditolak oleh izin database.' : 'File terunggah, tetapi pencatatan media gagal. Sistem sudah mencoba membersihkan file.' })
      return
    }
    setUploading(false)
    setAltText('')
    setNotice({ type: 'success', text: 'Gambar berhasil diunggah ke Media Library.' })
    await loadAssets()
  }

  async function saveAltText(asset: MediaAsset) {
    setSavingAlt(true)
    const value = altDraft.trim()
    const { error } = await supabase.from('media_assets').update({ alt_text: value || null })
      .eq('id', asset.id).eq('hospital_id', hospitalId)
    setSavingAlt(false)
    if (error) {
      setNotice({ type: 'error', text: 'Teks alternatif gagal disimpan.' })
      return
    }
    setAssets((current) => current.map((item) => item.id === asset.id ? { ...item, alt_text: value || null } : item))
    setEditingAlt(null)
    setNotice({ type: 'success', text: 'Teks alternatif berhasil diperbarui.' })
  }

  async function archiveAsset(asset: MediaAsset) {
    if (!window.confirm('Sembunyikan gambar ini dari Media Library? File Storage dan URL publiknya tetap aktif.')) return
    const { error } = await supabase.from('media_assets').update({ deleted_at: new Date().toISOString() })
      .eq('id', asset.id).eq('hospital_id', hospitalId)
    if (error) {
      setNotice({ type: 'error', text: 'Gambar gagal diarsipkan.' })
      return
    }
    setAssets((current) => current.filter((item) => item.id !== asset.id))
    setNotice({ type: 'success', text: 'Gambar disembunyikan dari daftar Media Library. File fisik dan URL publiknya tetap aktif.' })
  }

  async function deleteAsset(asset: MediaAsset) {
    if (!window.confirm('Hapus permanen gambar dan file Storage ini? Tindakan ini tidak dapat dibatalkan.')) return
    const { error: storageError } = await supabase.storage.from('hospital-assets').remove([asset.path])
    if (storageError) {
      console.error('Media storage delete failed:', storageError.message)
      setNotice({ type: 'error', text: 'File gagal dihapus dari Storage. Metadata tetap dipertahankan.' })
      return
    }
    const { error: rowError } = await supabase.from('media_assets').delete().eq('id', asset.id).eq('hospital_id', hospitalId)
    if (rowError) {
      console.error('Media metadata delete failed:', rowError.message)
      setNotice({ type: 'error', text: 'File Storage terhapus, tetapi metadata gagal dihapus. Muat ulang daftar untuk memeriksa statusnya.' })
      await loadAssets()
      return
    }
    setAssets((current) => current.filter((item) => item.id !== asset.id))
    setNotice({ type: 'success', text: 'Gambar dan metadata berhasil dihapus permanen.' })
  }

  async function copyUrl(asset: MediaAsset) {
    const { data } = supabase.storage.from('hospital-assets').getPublicUrl(asset.path)
    try {
      await navigator.clipboard.writeText(data.publicUrl)
      setCopiedId(asset.id)
      window.setTimeout(() => setCopiedId((current) => current === asset.id ? null : current), 1800)
    } catch {
      setNotice({ type: 'error', text: 'Browser tidak mengizinkan penyalinan otomatis. Buka gambar dan salin URL dari alamatnya.' })
    }
  }

  return (
    <section className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Konten website</p>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">Media Library</h1>
          <p className="mt-1 text-sm text-slate-500">Pusat gambar rumah sakit untuk logo, dokter, layanan, fasilitas, berita, dan galeri.</p>
          <p className="mt-2 text-xs text-slate-400">JPG, PNG, WebP, AVIF · Maksimal 5 MB per gambar. Dokumen dan data pasien tidak boleh diunggah di sini.</p>
        </header>
        <div className="grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:px-6">
          <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Kategori media</span><select value={kind} onChange={(event) => setKind(event.target.value as MediaKind)} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm">{kinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label className="space-y-1.5"><span className="text-sm font-medium text-slate-700">Teks alternatif (alt text)</span><input value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={300} placeholder="Deskripsi singkat gambar untuk aksesibilitas" className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>
          <div className="sm:col-span-2">
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void handleUpload(event)} disabled={uploading} className="sr-only" />
            <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#123b46] px-4 text-sm font-semibold text-white hover:bg-[#0c3039] disabled:opacity-50 sm:w-auto">
              {uploading ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {uploading ? 'Mengunggah...' : 'Pilih & unggah gambar'}
            </button>
          </div>
        </div>
        {notice && <div role={notice.type === 'error' ? 'alert' : 'status'} className={`mx-5 mb-4 rounded-xl border px-4 py-3 text-sm sm:mx-6 ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.text}</div>}
        <div className="flex flex-col gap-3 border-t border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="size-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari alt text atau nama file" className="min-w-0 text-sm outline-none" /></label>
            <select aria-label="Filter kategori media" value={filterKind} onChange={(event) => setFilterKind(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="all">Semua kategori</option>{kinds.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
          </div>
          <button type="button" onClick={() => void loadAssets()} disabled={loading} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-600 disabled:opacity-50"><RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Muat ulang</button>
        </div>
        {loading ? <div className="flex items-center justify-center p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat media...</div> : filteredAssets.length === 0 ? (
          <div className="border-t border-slate-100 p-12 text-center"><ImagePlus className="mx-auto size-9 text-slate-300" /><p className="mt-3 font-medium text-slate-700">Belum ada gambar.</p><p className="mt-1 text-sm text-slate-500">Unggah gambar pertama untuk mulai membangun koleksi media rumah sakit.</p></div>
        ) : (
          <div className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
            {filteredAssets.map((asset) => {
              const { data } = supabase.storage.from('hospital-assets').getPublicUrl(asset.path)
              const category = kinds.find((item) => item.value === asset.kind)?.label ?? asset.kind
              return <article key={asset.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <a href={data.publicUrl} target="_blank" rel="noreferrer" className="block aspect-[16/10] overflow-hidden bg-slate-100"><img src={data.publicUrl} alt={asset.alt_text || category} loading="lazy" className="size-full object-cover transition hover:scale-[1.02]" /></a>
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold text-slate-800">{category}</p><p className="mt-0.5 truncate text-xs text-slate-400">{asset.path.split('/').pop()}</p></div><span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-slate-500">{formatBytes(asset.size_bytes)}</span></div>
                  <p className="text-xs text-slate-500">{asset.width && asset.height ? `${asset.width} × ${asset.height} px · ` : ''}{formatDate(asset.created_at)}</p>
                  {editingAlt === asset.id ? <div className="space-y-2"><input autoFocus maxLength={300} value={altDraft} onChange={(event) => setAltDraft(event.target.value)} placeholder="Teks alternatif gambar" className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm" /><div className="flex gap-2"><button type="button" onClick={() => void saveAltText(asset)} disabled={savingAlt} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#123b46] px-3 text-xs font-semibold text-white"><Check className="size-3.5" /> Simpan</button><button type="button" onClick={() => setEditingAlt(null)} className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600">Batal</button></div></div> : <p className="line-clamp-2 min-h-8 text-xs text-slate-500">{asset.alt_text || 'Belum ada alt text'}</p>}
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <button type="button" onClick={() => { setEditingAlt(asset.id); setAltDraft(asset.alt_text ?? '') }} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600">Ubah alt text</button>
                    <button type="button" onClick={() => void copyUrl(asset)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600">{copiedId === asset.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copiedId === asset.id ? 'Tersalin' : 'Salin URL'}</button>
                    <button type="button" onClick={() => void archiveAsset(asset)} className="rounded-lg px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50">Sembunyikan</button>
                    <button type="button" onClick={() => void deleteAsset(asset)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"><Trash2 className="size-3.5" /> Hapus</button>
                  </div>
                </div>
              </article>
            })}
          </div>
        )}
        <footer className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400 sm:px-6">{assets.length} gambar tersimpan · Hanya anggota rumah sakit yang dapat melihat daftar media.</footer>
      </div>
    </section>
  )
}
