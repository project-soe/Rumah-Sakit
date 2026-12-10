import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, ExternalLink, Globe2, LoaderCircle, Save } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const reservedSlugs = new Set([
  'admin', 'superadmin', 'login', 'logout', 'auth', 'api', 'dashboard',
  'assets', 'static', 'public', 'app', 'www', 'docs', 'reset-password',
  'forgot-password', '404',
])

function normalizeSlug(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .trim()
    .replace(/[\\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function HospitalSlugSettings({
  hospitalId,
  hospitalName,
  currentSlug,
  onSaved,
}: {
  hospitalId: string
  hospitalName: string
  currentSlug: string
  onSaved: (slug: string) => void
}) {
  const [slug, setSlug] = useState(currentSlug)
  const [savedSlug, setSavedSlug] = useState(currentSlug)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const isDirty = slug !== savedSlug
  const normalizedSlug = normalizeSlug(slug)
  const validSlug = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(normalizedSlug)
    && normalizedSlug.length >= 3
    && normalizedSlug.length <= 63
    && !reservedSlugs.has(normalizedSlug)
  const websiteUrl = `${window.location.origin}/${savedSlug}`

  useEffect(() => {
    setSlug(currentSlug)
    setSavedSlug(currentSlug)
    setNotice(null)
  }, [hospitalId, currentSlug])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hospitalId || !validSlug || !isDirty) return
    setSaving(true)
    setNotice(null)

    const { data, error } = await supabase.rpc('update_hospital_slug', {
      p_hospital_id: hospitalId,
      p_slug: normalizedSlug,
    })

    setSaving(false)
    if (error) {
      if (error.code === '23505') {
        setNotice({ kind: 'error', text: 'Slug tersebut sudah digunakan rumah sakit lain. Coba nama yang berbeda.' })
      } else if (error.code === '42501') {
        setNotice({ kind: 'error', text: 'Akun ini tidak memiliki izin untuk mengubah URL rumah sakit tersebut.' })
      } else {
        setNotice({ kind: 'error', text: 'Slug gagal disimpan. Periksa koneksi dan coba lagi.' })
      }
      return
    }

    const nextSlug = typeof data === 'string' ? data : normalizedSlug
    setSlug(nextSlug)
    setSavedSlug(nextSlug)
    onSaved(nextSlug)
    setNotice({ kind: 'success', text: 'URL website rumah sakit berhasil diperbarui.' })
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Identitas website</p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">URL website & slug</h1>
        <p className="mt-1 text-sm text-slate-500">Atur alamat unik website publik {hospitalName}.</p>
      </div>
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6 p-5 sm:p-6">
        <div>
          <label htmlFor="hospital-slug" className="block text-sm font-medium text-slate-700">Slug rumah sakit</label>
          <p className="mt-1 text-xs text-slate-500">Gunakan 3–63 karakter: huruf kecil a–z, angka, dan tanda hubung.</p>
          <div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/10">
            <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">{window.location.host}/</span>
            <input id="hospital-slug" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/\\s+/g, '-'))} maxLength={63} autoComplete="off" spellCheck={false} className="h-11 min-w-0 flex-1 px-3 text-sm text-slate-800 outline-none" placeholder="nama-rumah-sakit" aria-describedby="hospital-slug-hint" />
          </div>
          <p id="hospital-slug-hint" className="mt-2 text-xs text-slate-400">Contoh: rs-sehat-sentosa. Kata seperti admin, login, dan api tidak dapat digunakan.</p>
          {slug.trim() && !validSlug && <p className="mt-2 text-xs text-rose-600">Slug tidak valid. Gunakan 3–63 karakter, tanpa spasi atau tanda hubung di awal/akhir, dan hindari kata yang dicadangkan.</p>}
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-700"><Globe2 className="size-4 text-teal-700" /> Alamat website saat ini</div>
          <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex max-w-full items-center gap-2 break-all text-sm font-semibold text-teal-800 hover:underline">{websiteUrl}<ExternalLink className="size-3.5 shrink-0" /></a>
          <p className="mt-2 text-xs leading-5 text-slate-500">Mengubah slug akan mengubah alamat website publik rumah sakit. Tautan lama tidak otomatis dialihkan.</p>
        </div>
        {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.kind === 'success' && <CheckCircle2 className="size-4" />}{notice.text}</div>}
        <div className="flex justify-end border-t border-slate-100 pt-5">
          <button type="submit" disabled={saving || !isDirty || !validSlug} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white transition hover:bg-[#0c3039] disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {saving ? 'Menyimpan...' : 'Simpan URL website'}
          </button>
        </div>
      </form>
    </section>
  )
}
