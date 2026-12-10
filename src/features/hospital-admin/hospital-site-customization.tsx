import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle, Palette, Plus, Save, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type Theme = { id: string; primary_color: string; secondary_color: string; accent_color: string; font_heading: string | null; font_body: string | null; border_radius: string; layout: string; color_mode: string }
type Section = { id: string; section_type: string; title: string | null; subtitle: string | null; content: Record<string, unknown>; is_active: boolean; status: 'draft' | 'published'; sort_order: number }
type Menu = { id: string; location: 'header' | 'footer'; name: string; is_active: boolean }
type NavItem = { id: string; menu_id: string; label: string; link_type: 'internal' | 'external'; url: string; open_in_new_tab: boolean; is_active: boolean; sort_order: number }
type Seo = { id?: string; meta_title: string; meta_description: string; og_image_path: string; canonical_base_url: string; robots_index: boolean; robots_follow: boolean; sitemap_enabled: boolean }
type Tab = 'theme' | 'sections' | 'navigation' | 'seo'
const defaults: Omit<Theme, 'id'> = { primary_color: '#0B63CE', secondary_color: '#0B1F3A', accent_color: '#06B6D4', font_heading: 'Inter', font_body: 'Inter', border_radius: 'md', layout: 'default', color_mode: 'light' }
const emptySeo: Seo = { meta_title: '', meta_description: '', og_image_path: '', canonical_base_url: '', robots_index: true, robots_follow: true, sitemap_enabled: true }
const types = ['hero', 'banner', 'featured_services', 'featured_doctors', 'facilities', 'statistics', 'testimonials', 'news', 'footer']
const pretty: Record<string, string> = { hero: 'Hero utama', banner: 'Banner', featured_services: 'Layanan unggulan', featured_doctors: 'Dokter unggulan', facilities: 'Fasilitas', statistics: 'Statistik', testimonials: 'Testimoni', news: 'Berita', footer: 'Footer' }

export function HospitalSiteCustomization({ hospitalId }: { hospitalId: string }) {
  const [tab, setTab] = useState<Tab>('theme')
  const [theme, setTheme] = useState<Theme | null>(null)
  const [sections, setSections] = useState<Section[]>([])
  const [menus, setMenus] = useState<Menu[]>([])
  const [items, setItems] = useState<NavItem[]>([])
  const [menuLocation, setMenuLocation] = useState<'header' | 'footer'>('header')
  const [seo, setSeo] = useState<Seo>(emptySeo)
  const [sectionForm, setSectionForm] = useState({ id: '', section_type: 'hero', title: '', subtitle: '', content: '{}', is_active: true, status: 'draft' as 'draft' | 'published', sort_order: '0' })
  const [navForm, setNavForm] = useState({ id: '', label: '', link_type: 'internal' as 'internal' | 'external', url: '/', open_in_new_tab: false, is_active: true, sort_order: '0' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const load = useCallback(async () => {
    if (!hospitalId) return
    setLoading(true)
    const [themeRes, sectionRes, menuRes, seoRes] = await Promise.all([
      supabase.from('hospital_themes').select('id,primary_color,secondary_color,accent_color,font_heading,font_body,border_radius,layout,color_mode').eq('hospital_id', hospitalId).maybeSingle(),
      supabase.from('homepage_sections').select('id,section_type,title,subtitle,content,is_active,status,sort_order').eq('hospital_id', hospitalId).order('sort_order'),
      supabase.from('navigation_menus').select('id,location,name,is_active').eq('hospital_id', hospitalId).order('location'),
      supabase.from('hospital_seo').select('id,meta_title,meta_description,og_image_path,canonical_base_url,robots_index,robots_follow,sitemap_enabled').eq('hospital_id', hospitalId).maybeSingle(),
    ])
    const error = themeRes.error || sectionRes.error || menuRes.error || seoRes.error
    if (error) {
      console.error('Site customization load failed:', error)
      setNotice({ type: 'error', text: 'Pengaturan website gagal dimuat. Periksa izin dan akses rumah sakit.' })
    } else {
      setTheme(themeRes.data ? themeRes.data as Theme : null)
      setSections((sectionRes.data ?? []) as Section[])
      setMenus((menuRes.data ?? []) as Menu[])
      setSeo(seoRes.data ? { ...emptySeo, ...seoRes.data, og_image_path: seoRes.data.og_image_path ?? '', canonical_base_url: seoRes.data.canonical_base_url ?? '' } as Seo : emptySeo)
    }
    setLoading(false)
  }, [hospitalId])

  const loadItems = useCallback(async () => {
    const menu = menus.find((entry) => entry.location === menuLocation)
    if (!menu) { setItems([]); return }
    const { data, error } = await supabase.from('navigation_items').select('id,menu_id,label,link_type,url,open_in_new_tab,is_active,sort_order').eq('hospital_id', hospitalId).eq('menu_id', menu.id).order('sort_order')
    if (error) setNotice({ type: 'error', text: 'Item navigasi gagal dimuat.' })
    else setItems((data ?? []) as NavItem[])
  }, [hospitalId, menus, menuLocation])

  useEffect(() => { void Promise.resolve().then(load) }, [load])
  useEffect(() => { void Promise.resolve().then(loadItems) }, [loadItems])

  async function saveTheme(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    const values = { ...defaults, ...(theme ?? {}) }
    const themePayload = { primary_color: values.primary_color, secondary_color: values.secondary_color, accent_color: values.accent_color, font_heading: values.font_heading, font_body: values.font_body, border_radius: values.border_radius, layout: values.layout, color_mode: values.color_mode, updated_at: new Date().toISOString() }\n    const result = theme?.id ? await supabase.from('hospital_themes').update(themePayload).eq('hospital_id', hospitalId) : await supabase.from('hospital_themes').insert({ ...themePayload, hospital_id: hospitalId })\n    const { error } = result
    setSaving(false)
    if (error) setNotice({ type: 'error', text: 'Tema gagal disimpan. Pastikan warna dan opsi sesuai format.' })
    else { setNotice({ type: 'success', text: 'Tema website berhasil disimpan.' }); await load() }
  }

  async function saveSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    let content: Record<string, unknown>
    try { const parsed: unknown = JSON.parse(sectionForm.content); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(); content = parsed as Record<string, unknown> }
    catch { setNotice({ type: 'error', text: 'Konten section harus berupa JSON object yang valid.' }); return }
    const order = Number(sectionForm.sort_order)
    if (!Number.isInteger(order) || order < 0 || JSON.stringify(content).length > 20000) { setNotice({ type: 'error', text: 'Urutan harus bilangan bulat positif dan JSON maksimal 20 KB.' }); return }
    setSaving(true)
    const payload = { section_type: sectionForm.section_type, title: sectionForm.title.trim() || null, subtitle: sectionForm.subtitle.trim() || null, content, is_active: sectionForm.is_active, status: sectionForm.status, sort_order: order, updated_at: new Date().toISOString() }
    const result = sectionForm.id ? await supabase.from('homepage_sections').update(payload).eq('id', sectionForm.id).eq('hospital_id', hospitalId) : await supabase.from('homepage_sections').insert({ ...payload, hospital_id: hospitalId })
    setSaving(false)
    if (result.error) setNotice({ type: 'error', text: 'Bagian homepage gagal disimpan.' })
    else { setNotice({ type: 'success', text: 'Bagian homepage tersimpan.' }); setSectionForm({ id: '', section_type: 'hero', title: '', subtitle: '', content: '{}', is_active: true, status: 'draft', sort_order: String(sections.length * 10) }); await load() }
  }

  async function removeSection(section: Section) {
    if (!window.confirm('Hapus bagian homepage ini?')) return
    const { error } = await supabase.from('homepage_sections').delete().eq('id', section.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Bagian homepage gagal dihapus.' })
    else { setNotice({ type: 'success', text: 'Bagian homepage dihapus.' }); await load() }
  }

  async function ensureMenus() {
    setSaving(true)
    const rows = [
      { hospital_id: hospitalId, location: 'header', name: 'Menu Utama', is_active: true },
      { hospital_id: hospitalId, location: 'footer', name: 'Menu Footer', is_active: true },
    ]
    const missing = rows.filter((row) => !menus.some((menu) => menu.location === row.location))\n    const { error } = missing.length ? await supabase.from('navigation_menus').insert(missing) : { error: null }
    setSaving(false)
    if (error) setNotice({ type: 'error', text: 'Menu navigasi gagal disiapkan.' })
    else { setNotice({ type: 'success', text: 'Menu header dan footer tersedia.' }); await load() }
  }

  async function saveNav(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const menu = menus.find((entry) => entry.location === menuLocation)
    if (!menu) return
    const order = Number(navForm.sort_order)
    const validUrl = navForm.link_type === 'internal' ? /^\/[A-Za-z0-9/_#?=&.-]*$/.test(navForm.url) && !navForm.url.startsWith('//') : /^https:\/\/[^\s<>"]+$/.test(navForm.url)
    if (navForm.label.trim().length < 1 || navForm.label.trim().length > 100 || !validUrl || navForm.url.length > 500 || !Number.isInteger(order) || order < 0) { setNotice({ type: 'error', text: 'Label, URL, atau urutan tidak valid. Link eksternal wajib HTTPS.' }); return }
    setSaving(true)
    const payload = { label: navForm.label.trim(), link_type: navForm.link_type, url: navForm.url, open_in_new_tab: navForm.open_in_new_tab, is_active: navForm.is_active, sort_order: order, updated_at: new Date().toISOString() }
    const result = navForm.id ? await supabase.from('navigation_items').update(payload).eq('id', navForm.id).eq('hospital_id', hospitalId) : await supabase.from('navigation_items').insert({ ...payload, hospital_id: hospitalId, menu_id: menu.id })
    setSaving(false)
    if (result.error) setNotice({ type: 'error', text: 'Link navigasi gagal disimpan.' })
    else { setNotice({ type: 'success', text: 'Link navigasi tersimpan.' }); setNavForm({ id: '', label: '', link_type: 'internal', url: '/', open_in_new_tab: false, is_active: true, sort_order: String(items.length * 10) }); await loadItems() }
  }

  async function deleteNav(item: NavItem) {
    if (!window.confirm('Hapus link navigasi ini?')) return
    const { error } = await supabase.from('navigation_items').delete().eq('id', item.id).eq('hospital_id', hospitalId)
    if (error) setNotice({ type: 'error', text: 'Link navigasi gagal dihapus.' })
    else { setNotice({ type: 'success', text: 'Link navigasi dihapus.' }); await loadItems() }
  }

  async function saveSeo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const canonical = seo.canonical_base_url.trim()
    if (canonical && !/^https:\/\/[A-Za-z0-9.-]+(:[0-9]+)?(\/[A-Za-z0-9._~/-]*)?$/.test(canonical)) { setNotice({ type: 'error', text: 'Canonical URL harus HTTPS dan tidak boleh mengandung query atau fragment.' }); return }
    if (seo.og_image_path && !seo.og_image_path.startsWith(hospitalId + '/')) { setNotice({ type: 'error', text: 'OG image harus berasal dari Media Library rumah sakit ini.' }); return }
    setSaving(true)
    const payload = { meta_title: seo.meta_title.trim() || null, meta_description: seo.meta_description.trim() || null, og_image_path: seo.og_image_path || null, canonical_base_url: canonical || null, robots_index: seo.robots_index, robots_follow: seo.robots_follow, sitemap_enabled: seo.sitemap_enabled, updated_at: new Date().toISOString() }
    const result = seo.id ? await supabase.from('hospital_seo').update(payload).eq('hospital_id', hospitalId) : await supabase.from('hospital_seo').insert({ ...payload, hospital_id: hospitalId })\n    const { error } = result
    setSaving(false)
    if (error) setNotice({ type: 'error', text: 'Pengaturan SEO gagal disimpan.' })
    else { setNotice({ type: 'success', text: 'Pengaturan SEO berhasil disimpan.' }); await load() }
  }

  const tabs: Array<{ id: Tab; label: string }> = [{ id: 'theme', label: 'Tema & warna' }, { id: 'sections', label: 'Homepage' }, { id: 'navigation', label: 'Navigasi' }, { id: 'seo', label: 'SEO' }]
  const input = 'mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm'
  return <section className="space-y-5">
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-100 p-5 sm:p-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-700">Identitas digital</p><h1 className="mt-2 text-xl font-semibold text-slate-900">Tampilan & SEO website</h1><p className="mt-1 text-sm text-slate-500">Atur tema, bagian homepage, navigasi, dan metadata website rumah sakit.</p></header>
      <nav className="flex flex-wrap gap-2 border-b border-slate-100 p-4">{tabs.map((entry) => <button key={entry.id} type="button" onClick={() => setTab(entry.id)} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === entry.id ? 'bg-[#eaf2f2] text-[#123b46]' : 'text-slate-500 hover:bg-slate-50'}`}>{entry.label}</button>)}</nav>
      {notice && <div role={notice.type === 'error' ? 'alert' : 'status'} className={`mx-5 mt-4 rounded-xl border px-4 py-3 text-sm sm:mx-6 ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>{notice.text}</div>}
      {loading ? <div className="flex items-center justify-center p-12 text-sm text-slate-500"><LoaderCircle className="mr-2 size-4 animate-spin" /> Memuat pengaturan...</div> : <div className="p-5 sm:p-6">
        {tab === 'theme' && <form onSubmit={(event) => void saveTheme(event)} className="space-y-5">
          {!theme && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Tema belum tersimpan. Pilih warna lalu simpan untuk membuat pengaturan awal.</p>}
          <div className="grid gap-4 sm:grid-cols-3">{(['primary_color', 'secondary_color', 'accent_color'] as const).map((key) => <label key={key} className="text-sm font-medium text-slate-700">{key === 'primary_color' ? 'Warna utama' : key === 'secondary_color' ? 'Warna sekunder' : 'Warna aksen'}<div className="mt-1 flex h-11 items-center gap-3 rounded-lg border border-slate-200 bg-white px-3"><input type="color" value={(theme ?? { ...defaults, id: '' })[key]} onChange={(e) => setTheme((v) => ({ ...(v ?? { ...defaults, id: '' }), [key]: e.target.value.toUpperCase() }))} className="size-7 cursor-pointer border-0 bg-transparent p-0" /><input value={(theme ?? { ...defaults, id: '' })[key]} onChange={(e) => setTheme((v) => ({ ...(v ?? { ...defaults, id: '' }), [key]: e.target.value }))} pattern="^#[0-9A-Fa-f]{6}$" className="min-w-0 flex-1 font-mono text-sm uppercase outline-none" /></div></label>)}</div>
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm">Font heading<select value={(theme ?? { ...defaults, id: '' }).font_heading ?? 'Inter'} onChange={(e) => setTheme((v) => ({ ...(v ?? { ...defaults, id: '' }), font_heading: e.target.value }))} className={input}>{['Inter', 'Roboto', 'Arial', 'Lato', 'Montserrat', 'Poppins'].map((font) => <option key={font}>{font}</option>)}</select></label><label className="text-sm">Font body<select value={(theme ?? { ...defaults, id: '' }).font_body ?? 'Inter'} onChange={(e) => setTheme((v) => ({ ...(v ?? { ...defaults, id: '' }), font_body: e.target.value }))} className={input}>{['Inter', 'Roboto', 'Arial', 'Lato', 'Montserrat', 'Poppins'].map((font) => <option key={font}>{font}</option>)}</select></label><label className="text-sm">Sudut komponen<select value={(theme ?? { ...defaults, id: '' }).border_radius} onChange={(e) => setTheme((v) => ({ ...(v ?? { ...defaults, id: '' }), border_radius: e.target.value }))} className={input}>{['none', 'sm', 'md', 'lg', 'xl'].map((value) => <option key={value}>{value}</option>)}</select></label><label className="text-sm">Lebar layout<select value={(theme ?? { ...defaults, id: '' }).layout} onChange={(e) => setTheme((v) => ({ ...(v ?? { ...defaults, id: '' }), layout: e.target.value }))} className={input}>{['default', 'compact', 'wide'].map((value) => <option key={value}>{value}</option>)}</select></label><label className="text-sm">Mode warna<select value={(theme ?? { ...defaults, id: '' }).color_mode} onChange={(e) => setTheme((v) => ({ ...(v ?? { ...defaults, id: '' }), color_mode: e.target.value }))} className={input}>{['light', 'dark', 'system'].map((value) => <option key={value}>{value}</option>)}</select></label></div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-4"><Palette className="size-5" /><div className="flex gap-2">{(['primary_color', 'secondary_color', 'accent_color'] as const).map((key) => <span key={key} title={key} className="size-9 rounded-lg border border-black/10" style={{ backgroundColor: (theme ?? { ...defaults, id: '' })[key] }} />)}</div><span className="text-xs text-slate-500">Pratinjau palet warna</span></div>
          <button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white disabled:opacity-50"><Save className="size-4" /> Simpan tema</button>
        </form>}
        {tab === 'sections' && <div className="space-y-4">
          <form onSubmit={(event) => void saveSection(event)} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"><h2 className="font-semibold sm:col-span-2">{sectionForm.id ? 'Ubah bagian homepage' : 'Tambah bagian homepage'}</h2><label className="text-sm">Jenis bagian<select value={sectionForm.section_type} onChange={(e) => setSectionForm((v) => ({ ...v, section_type: e.target.value }))} className={input}>{types.map((value) => <option key={value} value={value}>{pretty[value]}</option>)}</select></label><label className="text-sm">Urutan<input type="number" min="0" step="1" value={sectionForm.sort_order} onChange={(e) => setSectionForm((v) => ({ ...v, sort_order: e.target.value }))} className={input} /></label><label className="text-sm">Judul<input maxLength={200} value={sectionForm.title} onChange={(e) => setSectionForm((v) => ({ ...v, title: e.target.value }))} className={input} /></label><label className="text-sm">Subtitle<input maxLength={500} value={sectionForm.subtitle} onChange={(e) => setSectionForm((v) => ({ ...v, subtitle: e.target.value }))} className={input} /></label><label className="text-sm sm:col-span-2">Konten JSON<textarea rows={4} value={sectionForm.content} onChange={(e) => setSectionForm((v) => ({ ...v, content: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs" /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sectionForm.is_active} onChange={(e) => setSectionForm((v) => ({ ...v, is_active: e.target.checked }))} /> Aktif</label><label className="text-sm">Status<select value={sectionForm.status} onChange={(e) => setSectionForm((v) => ({ ...v, status: e.target.value as 'draft' | 'published' }))} className={input}><option value="draft">Draft</option><option value="published">Terbit</option></select></label><div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setSectionForm({ id: '', section_type: 'hero', title: '', subtitle: '', content: '{}', is_active: true, status: 'draft', sort_order: String(sections.length * 10) })} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm">Reset</button><button disabled={saving} className="h-10 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white">Simpan bagian</button></div></form>
          {sections.map((entry) => <article key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4"><div><p className="font-semibold">{pretty[entry.section_type] ?? entry.section_type} · {entry.title || 'Tanpa judul'}</p><p className="text-xs text-slate-500">Urutan {entry.sort_order} · {entry.status === 'published' ? 'Terbit' : 'Draft'} · {entry.is_active ? 'Aktif' : 'Nonaktif'}</p></div><div className="flex gap-2"><button type="button" onClick={() => setSectionForm({ id: entry.id, section_type: entry.section_type, title: entry.title ?? '', subtitle: entry.subtitle ?? '', content: JSON.stringify(entry.content, null, 2), is_active: entry.is_active, status: entry.status, sort_order: String(entry.sort_order) })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">Edit</button><button type="button" onClick={() => void removeSection(entry)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-700"><Trash2 className="inline size-3.5" /> Hapus</button></div></article>)}
        </div>}
        {tab === 'navigation' && <div className="space-y-4">
          {menus.length < 2 && <button type="button" onClick={() => void ensureMenus()} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white"><Plus className="size-4" /> Siapkan menu header & footer</button>}
          <div className="flex gap-2"><button type="button" onClick={() => setMenuLocation('header')} className={`rounded-lg px-4 py-2 text-sm ${menuLocation === 'header' ? 'bg-[#123b46] text-white' : 'border border-slate-200'}`}>Header</button><button type="button" onClick={() => setMenuLocation('footer')} className={`rounded-lg px-4 py-2 text-sm ${menuLocation === 'footer' ? 'bg-[#123b46] text-white' : 'border border-slate-200'}`}>Footer</button></div>
          {!menus.some((entry) => entry.location === menuLocation) ? <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Menu belum tersedia. Klik tombol siapkan menu terlebih dahulu.</p> : <><form onSubmit={(event) => void saveNav(event)} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"><h2 className="font-semibold sm:col-span-2">{navForm.id ? 'Ubah link' : 'Tambah link navigasi'}</h2><label className="text-sm">Label<input required maxLength={100} value={navForm.label} onChange={(e) => setNavForm((v) => ({ ...v, label: e.target.value }))} className={input} /></label><label className="text-sm">Jenis link<select value={navForm.link_type} onChange={(e) => setNavForm((v) => ({ ...v, link_type: e.target.value as 'internal' | 'external', url: e.target.value === 'internal' ? '/' : 'https://' }))} className={input}><option value="internal">Internal</option><option value="external">Eksternal (HTTPS)</option></select></label><label className="text-sm sm:col-span-2">URL<input required maxLength={500} value={navForm.url} onChange={(e) => setNavForm((v) => ({ ...v, url: e.target.value }))} placeholder="/profil atau https://..." className={input} /></label><label className="text-sm">Urutan<input type="number" min="0" step="1" value={navForm.sort_order} onChange={(e) => setNavForm((v) => ({ ...v, sort_order: e.target.value }))} className={input} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={navForm.is_active} onChange={(e) => setNavForm((v) => ({ ...v, is_active: e.target.checked }))} /> Aktif</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={navForm.open_in_new_tab} onChange={(e) => setNavForm((v) => ({ ...v, open_in_new_tab: e.target.checked }))} /> Buka tab baru</label><div className="flex justify-end sm:col-span-2"><button disabled={saving} className="h-10 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white">Simpan link</button></div></form>{items.map((entry) => <article key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4"><div><p className="font-semibold">{entry.label}</p><p className="text-xs text-slate-500">{entry.url} · urutan {entry.sort_order} · {entry.is_active ? 'Aktif' : 'Nonaktif'}</p></div><div className="flex gap-2"><button type="button" onClick={() => setNavForm({ id: entry.id, label: entry.label, link_type: entry.link_type, url: entry.url, open_in_new_tab: entry.open_in_new_tab, is_active: entry.is_active, sort_order: String(entry.sort_order) })} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">Edit</button><button type="button" onClick={() => void deleteNav(entry)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-700">Hapus</button></div></article>)}</>}
        </div>}
        {tab === 'seo' && <form onSubmit={(event) => void saveSeo(event)} className="grid gap-4 sm:grid-cols-2"><label className="text-sm sm:col-span-2">Meta title (maks. 70 karakter)<input maxLength={70} value={seo.meta_title} onChange={(e) => setSeo((v) => ({ ...v, meta_title: e.target.value }))} className={input} /></label><label className="text-sm sm:col-span-2">Meta description (maks. 320 karakter)<textarea rows={3} maxLength={320} value={seo.meta_description} onChange={(e) => setSeo((v) => ({ ...v, meta_description: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 p-3" /></label><label className="text-sm sm:col-span-2">OG image path dari Media Library<input maxLength={500} value={seo.og_image_path} onChange={(e) => setSeo((v) => ({ ...v, og_image_path: e.target.value }))} placeholder="Pilih path dari Media Library" className={input} /></label><label className="text-sm sm:col-span-2">Canonical base URL (HTTPS)<input value={seo.canonical_base_url} onChange={(e) => setSeo((v) => ({ ...v, canonical_base_url: e.target.value }))} placeholder="https://www.rumahsakit.example" className={input} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={seo.robots_index} onChange={(e) => setSeo((v) => ({ ...v, robots_index: e.target.checked }))} /> Izinkan index mesin pencari</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={seo.robots_follow} onChange={(e) => setSeo((v) => ({ ...v, robots_follow: e.target.checked }))} /> Izinkan follow link</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={seo.sitemap_enabled} onChange={(e) => setSeo((v) => ({ ...v, sitemap_enabled: e.target.checked }))} /> Sertakan sitemap</label><div className="sm:col-span-2"><button disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#123b46] px-4 text-sm font-semibold text-white"><Save className="size-4" /> Simpan SEO</button></div></form>}
      </div>}
    </div>
    <p className="text-xs text-slate-500">Pengaturan disimpan per rumah sakit. Robots dan canonical hanya menjadi metadata konfigurasi; penerapannya pada website publik akan diintegrasikan pada tahap pembangunan frontend publik dan sitemap.</p>
  </section>
}
