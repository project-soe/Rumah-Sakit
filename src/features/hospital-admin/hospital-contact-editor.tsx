import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, LoaderCircle, Save } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type ContactForm = {
  address: string
  city: string
  province: string
  postal_code: string
  phone: string
  whatsapp: string
  email: string
  google_maps_url: string
  emergency_phone: string
  emergency_info: string
  social_links_text: string
}

const emptyContact: ContactForm = {
  address: '', city: '', province: '', postal_code: '', phone: '',
  whatsapp: '', email: '', google_maps_url: '', emergency_phone: '',
  emergency_info: '', social_links_text: '{}',
}

const fields: Array<{ name: keyof ContactForm; label: string; hint: string; type?: string; multiline?: boolean }> = [
  { name: 'address', label: 'Alamat lengkap', hint: 'Alamat resmi rumah sakit.', multiline: true },
  { name: 'city', label: 'Kota / Kabupaten', hint: 'Maksimal 100 karakter.' },
  { name: 'province', label: 'Provinsi', hint: 'Maksimal 100 karakter.' },
  { name: 'postal_code', label: 'Kode pos', hint: '3–12 karakter.' },
  { name: 'phone', label: 'Telepon utama', hint: 'Nomor telepon resmi, termasuk kode area.', type: 'tel' },
  { name: 'whatsapp', label: 'WhatsApp', hint: 'Nomor WhatsApp resmi.', type: 'tel' },
  { name: 'email', label: 'Email resmi', hint: 'Alamat email yang dapat dihubungi.', type: 'email' },
  { name: 'google_maps_url', label: 'Link Google Maps', hint: 'Gunakan URL lengkap https://.' },
  { name: 'emergency_phone', label: 'Telepon darurat', hint: 'Nomor layanan darurat rumah sakit.', type: 'tel' },
  { name: 'emergency_info', label: 'Informasi layanan darurat', hint: 'Petunjuk singkat untuk pasien/pengunjung.', multiline: true },
  { name: 'social_links_text', label: 'Tautan media sosial (JSON)', hint: 'Contoh: {"instagram":"https://instagram.com/akun"}', multiline: true },
]

export function HospitalContactEditor({ hospitalId }: { hospitalId: string }) {
  const [form, setForm] = useState<ContactForm>(emptyContact)
  const [savedForm, setSavedForm] = useState<ContactForm | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const isDirty = savedForm === null || JSON.stringify(form) !== JSON.stringify(savedForm)

  useEffect(() => {
    let active = true
    async function loadContact() {
      setLoading(true)
      setNotice(null)
      const { data, error } = await supabase
        .from('hospital_contacts')
        .select('address,city,province,postal_code,phone,whatsapp,email,google_maps_url,emergency_phone,emergency_info,social_links')
        .eq('hospital_id', hospitalId)
        .maybeSingle()
      if (!active) return
      if (error) {
        setNotice({ kind: 'error', text: 'Kontak rumah sakit gagal dimuat. Periksa koneksi dan izin database.' })
      } else {
        const loaded: ContactForm = data ? {
          address: data.address ?? '',
          city: data.city ?? '',
          province: data.province ?? '',
          postal_code: data.postal_code ?? '',
          phone: data.phone ?? '',
          whatsapp: data.whatsapp ?? '',
          email: data.email ?? '',
          google_maps_url: data.google_maps_url ?? '',
          emergency_phone: data.emergency_phone ?? '',
          emergency_info: data.emergency_info ?? '',
          social_links_text: JSON.stringify(data.social_links ?? {}, null, 2),
        } : { ...emptyContact }
        setForm(loaded)
        setSavedForm(loaded)
      }
      setLoading(false)
    }
    if (hospitalId) void loadContact()
    return () => { active = false }
  }, [hospitalId])

  function updateField(name: keyof ContactForm, value: string) {
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!hospitalId || !isDirty) return
    let socialLinks: Record<string, string>
    try {
      const parsed: unknown = JSON.parse(form.social_links_text || '{}')
      if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object' || Object.values(parsed).some((value) => typeof value !== 'string')) throw new Error('invalid')
      socialLinks = parsed as Record<string, string>
    } catch {
      setNotice({ kind: 'error', text: 'Tautan media sosial harus berupa objek JSON yang valid.' })
      return
    }
    setSaving(true)
    setNotice(null)
    const nullable = (value: string) => value.trim() || null
    const payload = {
      hospital_id: hospitalId,
      address: nullable(form.address),
      city: nullable(form.city),
      province: nullable(form.province),
      postal_code: nullable(form.postal_code),
      phone: nullable(form.phone),
      whatsapp: nullable(form.whatsapp),
      email: nullable(form.email),
      google_maps_url: nullable(form.google_maps_url),
      emergency_phone: nullable(form.emergency_phone),
      emergency_info: nullable(form.emergency_info),
      social_links: socialLinks,
      updated_at: new Date().toISOString(),
    }
    const { error } = await supabase.from('hospital_contacts').upsert(payload, { onConflict: 'hospital_id' })
    setSaving(false)
    if (error) {
      setNotice({ kind: 'error', text: 'Kontak gagal disimpan. Periksa format nomor, email, URL, dan izin akun.' })
      return
    }
    setSavedForm(form)
    setNotice({ kind: 'success', text: 'Kontak rumah sakit berhasil disimpan.' })
  }

  if (loading) return <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat kontak rumah sakit...</div>

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Konten website</p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Kontak dan lokasi</h1>
        <p className="mt-1 text-sm text-slate-500">Kelola alamat, saluran komunikasi, lokasi, dan informasi darurat rumah sakit.</p>
      </div>
      <form onSubmit={(event) => void handleSubmit(event)} className="p-5 sm:p-6">
        <div className="grid gap-5 md:grid-cols-2">
          {fields.map((field) => (
            <label key={field.name} className={field.multiline ? 'space-y-2 md:col-span-2' : 'space-y-2'}>
              <span className="block text-sm font-medium text-slate-700">{field.label}</span>
              {field.multiline ? (
                <textarea value={form[field.name]} onChange={(event) => updateField(field.name, event.target.value)} rows={field.name === 'address' ? 3 : 4} maxLength={field.name === 'address' ? 500 : field.name === 'emergency_info' ? 1000 : 10000} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10" />
              ) : (
                <input value={form[field.name]} onChange={(event) => updateField(field.name, event.target.value)} type={field.type ?? 'text'} maxLength={field.name === 'city' || field.name === 'province' ? 100 : field.name === 'postal_code' ? 12 : undefined} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/10" />
              )}
              <span className="block text-xs text-slate-400">{field.hint}</span>
            </label>
          ))}
        </div>
        {notice && <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`mt-6 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.kind === 'success' && <CheckCircle2 className="size-4" />}{notice.text}</div>}
        <div className="mt-7 flex flex-col-reverse justify-end gap-3 border-t border-slate-100 pt-5 sm:flex-row">
          <button type="submit" disabled={saving || !hospitalId || !isDirty} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#123b46] px-5 text-sm font-semibold text-white transition hover:bg-[#0c3039] disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {saving ? 'Menyimpan...' : 'Simpan kontak'}
          </button>
        </div>
      </form>
    </section>
  )
}
