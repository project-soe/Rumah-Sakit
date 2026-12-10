import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, LoaderCircle, Save } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type ProfileForm = {
  display_name: string
  tagline: string
  description: string
  history: string
  vision: string
  mission: string
  core_values_text: string
  accreditation: string
  director_name: string
  website_url: string
  established_year: string
}

const emptyProfile: ProfileForm = {
  display_name: '',
  tagline: '',
  description: '',
  history: '',
  vision: '',
  mission: '',
  core_values_text: '',
  accreditation: '',
  director_name: '',
  website_url: '',
  established_year: '',
}

const fields: Array<{ name: keyof ProfileForm; label: string; hint: string; multiline?: boolean }> = [
  { name: 'display_name', label: 'Nama tampilan rumah sakit', hint: 'Nama yang ditampilkan pada website publik.' },
  { name: 'tagline', label: 'Tagline', hint: 'Kalimat singkat yang mewakili rumah sakit.' },
  { name: 'description', label: 'Deskripsi singkat', hint: 'Maksimal 5.000 karakter.', multiline: true },
  { name: 'history', label: 'Sejarah rumah sakit', hint: 'Ceritakan perjalanan dan perkembangan rumah sakit.', multiline: true },
  { name: 'vision', label: 'Visi', hint: 'Pernyataan visi rumah sakit.', multiline: true },
  { name: 'mission', label: 'Misi', hint: 'Tuliskan misi rumah sakit.', multiline: true },
  { name: 'core_values_text', label: 'Nilai-nilai utama', hint: 'Satu nilai per baris.' , multiline: true },
  { name: 'accreditation', label: 'Akreditasi', hint: 'Contoh: Paripurna (isi sesuai sertifikat resmi).' },
  { name: 'director_name', label: 'Nama direktur', hint: 'Nama pimpinan rumah sakit.' },
  { name: 'website_url', label: 'Website resmi', hint: 'Gunakan alamat lengkap https://.' },
  { name: 'established_year', label: 'Tahun berdiri', hint: 'Masukkan tahun 1800–2100.' },
]

export function HospitalProfileEditor({ hospitalId, hospitalName }: { hospitalId: string; hospitalName: string }) {
  const [form, setForm] = useState<ProfileForm>({ ...emptyProfile, display_name: hospitalName })
  const [savedForm, setSavedForm] = useState<ProfileForm | null>(null)
  const isDirty = savedForm === null || JSON.stringify(form) !== JSON.stringify(savedForm)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let active = true
    async function loadProfile() {
      setLoading(true)
      setNotice(null)
      const { data, error } = await supabase
        .from('hospital_profiles')
        .select('display_name,tagline,description,history,vision,mission,core_values,accreditation,director_name,website_url,established_year')
        .eq('hospital_id', hospitalId)
        .maybeSingle()
      if (!active) return
      if (error) {
        setNotice({ kind: 'error', text: 'Profil gagal dimuat. Periksa koneksi dan izin akses database.' })
      } else if (data) {
        const loadedForm: ProfileForm = {
          display_name: data.display_name ?? hospitalName,
          tagline: data.tagline ?? '',
          description: data.description ?? '',
          history: data.history ?? '',
          vision: data.vision ?? '',
          mission: data.mission ?? '',
          core_values_text: Array.isArray(data.core_values) ? data.core_values.join('\n') : '',
          accreditation: data.accreditation ?? '',
          director_name: data.director_name ?? '',
          website_url: data.website_url ?? '',
          established_year: data.established_year ? String(data.established_year) : '',
        }
        setForm(loadedForm)
        setSavedForm(loadedForm)
      } else {
        const loadedForm = { ...emptyProfile, display_name: hospitalName }
        setForm(loadedForm)
        setSavedForm(loadedForm)
      }
      setLoading(false)
    }
    if (hospitalId) void loadProfile()
    return () => { active = false }
  }, [hospitalId, hospitalName])

  function updateField(name: keyof ProfileForm, value: string) {
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hospitalId) return
    setSaving(true)
    setNotice(null)
    const year = form.established_year.trim() ? Number(form.established_year) : null
    if (year !== null && (!Number.isInteger(year) || year < 1800 || year > 2100)) {
      setNotice({ kind: 'error', text: 'Tahun berdiri harus berupa angka antara 1800 dan 2100.' })
      setSaving(false)
      return
    }
    const payload = {
      hospital_id: hospitalId,
      display_name: form.display_name.trim() || null,
      tagline: form.tagline.trim() || null,
      description: form.description.trim() || null,
      history: form.history.trim() || null,
      vision: form.vision.trim() || null,
      mission: form.mission.trim() || null,
      core_values: form.core_values_text.split('\n').map((value) => value.trim()).filter(Boolean),
      accreditation: form.accreditation.trim() || null,
      director_name: form.director_name.trim() || null,
      website_url: form.website_url.trim() || null,
      established_year: year,
      updated_at: new Date().toISOString(),
    }
    const { error } = await supabase.from('hospital_profiles').upsert(payload, { onConflict: 'hospital_id' })
    setSaving(false)
    if (error) {
      setNotice({ kind: 'error', text: 'Profil gagal disimpan. Pastikan URL valid dan akun memiliki izin mengelola profil.' })
      return
    }
    setSavedForm(form)
    setNotice({ kind: 'success', text: 'Profil rumah sakit berhasil disimpan.' })
  }

  if (loading) {
    return <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat profil rumah sakit...</div>
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Konten website</p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Profil rumah sakit</h1>
        <p className="mt-1 text-sm text-slate-500">Kelola identitas dan informasi resmi yang akan digunakan pada website rumah sakit.</p>
      </div>
      <form onSubmit={(event) => void handleSubmit(event)} className="p-5 sm:p-6">
        <div className="grid gap-5 md:grid-cols-2">
          {fields.map((field) => (
            <label key={field.name} className={field.multiline ? 'space-y-2 md:col-span-2' : 'space-y-2'}>
              <span className="block text-sm font-medium text-slate-700">{field.label}</span>
              {field.multiline ? (
                <textarea value={form[field.name]} onChange={(event) => updateField(field.name, event.target.value)} rows={field.name === 'description' ? 3 : 4} maxLength={field.name === 'description' ? 5000 : field.name === 'history' ? 20000 : field.name === 'mission' ? 5000 : field.name === 'vision' ? 2000 : 5000} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10" placeholder={field.hint} />
              ) : (
                <input value={form[field.name]} onChange={(event) => updateField(field.name, event.target.value)} type={field.name === 'website_url' ? 'url' : field.name === 'established_year' ? 'number' : 'text'} min={field.name === 'established_year' ? 1800 : undefined} max={field.name === 'established_year' ? 2100 : undefined} maxLength={field.name === 'tagline' ? 200 : field.name === 'display_name' ? 200 : undefined} placeholder={field.hint} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10" />
              )}
              <span className="block text-xs text-slate-400">{field.hint}</span>
            </label>
          ))}
        </div>
        {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`mt-6 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.kind === 'success' && <CheckCircle2 className="size-4" />}{notice.text}</div>}
        <div className="mt-7 flex flex-col-reverse justify-end gap-3 border-t border-slate-100 pt-5 sm:flex-row">
          <button type="submit" disabled={saving || !hospitalId || !isDirty} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white transition hover:bg-[#0c3039] disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {saving ? 'Menyimpan...' : 'Simpan profil'}
          </button>
        </div>
      </form>
    </section>
  )
}
