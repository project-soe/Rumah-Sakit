import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, MapPin, Menu, Phone, Stethoscope, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { PatientRegistrationPage, type RegistrationConfig } from '@/features/public-website/patient-registration-page'

type Hospital = { id: string; name: string; slug: string; status: string }
type Profile = { display_name: string | null; tagline: string | null; description: string | null; history: string | null; vision: string | null; mission: string | null; accreditation: string | null; established_year: number | null; logo_path: string | null; main_photo_path: string | null }
type Contact = { address: string | null; city: string | null; province: string | null; postal_code: string | null; phone: string | null; whatsapp: string | null; email: string | null; google_maps_url: string | null; emergency_phone: string | null; emergency_info: string | null; social_links: Record<string, string> | null }
type Theme = { primary_color: string; secondary_color: string; accent_color: string; font_heading: string | null; font_body: string | null; border_radius: string; layout: string; color_mode: string }
type Section = { id: string; section_type: string; title: string | null; subtitle: string | null; content: Record<string, unknown>; is_active: boolean; status: string; sort_order: number }
type Service = { id: string; slug: string; name: string; description: string | null; photo_path: string | null; schedule_info: string | null }
type Doctor = { id: string; slug: string; full_name: string; academic_title: string | null; specialization: string | null; bio: string | null; photo_path: string | null; department_id: string | null }
type News = { id: string; slug: string; title: string; excerpt: string | null; content: string | null; thumbnail_path: string | null; author_name: string | null; published_at: string | null }
type Album = { id: string; slug: string; title: string; description: string | null; cover_path: string | null }
type GalleryImage = { id: string; album_id: string | null; image_path: string; alt_text: string | null; caption: string | null }
type Facility = { id: string; name: string; description: string | null; photo_path: string | null; location: string | null }
type Seo = { meta_title: string | null; meta_description: string | null; og_image_path: string | null; canonical_base_url: string | null; robots_index: boolean; robots_follow: boolean; sitemap_enabled: boolean }
type NavItem = { id: string; label: string; link_type: string; url: string; open_in_new_tab: boolean; sort_order: number }
type SiteData = { hospital: Hospital; profile: Profile | null; contact: Contact | null; theme: Theme | null; sections: Section[]; services: Service[]; doctors: Doctor[]; news: News[]; albums: Album[]; gallery: GalleryImage[]; facilities: Facility[]; nav: NavItem[]; seo: Seo | null }

const fallbackTheme: Theme = { primary_color: '#0B63CE', secondary_color: '#0B1F3A', accent_color: '#06B6D4', font_heading: 'Noto Sans', font_body: 'Noto Sans', border_radius: 'lg', layout: 'default', color_mode: 'light' }
const pageLinks = [{ label: 'Beranda', path: '' }, { label: 'Profil', path: '/profil' }, { label: 'Layanan', path: '/layanan' }, { label: 'Dokter', path: '/dokter' }, { label: 'Berita', path: '/berita' }, { label: 'Galeri', path: '/galeri' }, { label: 'Kontak', path: '/kontak' }]
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value)) : ''
const radiusClass = (value: string) => (({ none: 'rounded-none', sm: 'rounded-md', md: 'rounded-lg', lg: 'rounded-2xl', xl: 'rounded-3xl' }) as Record<string, string>)[value] ?? 'rounded-2xl'

function publicImage(path: string | null | undefined) {
  if (!path || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('//') || path.includes('..')) return path && /^https:\/\//.test(path) ? path : ''
  return supabase.storage.from('hospital-assets').getPublicUrl(path).data.publicUrl
}

function getPagePath(path: string, slug: string) {
  const normalized = path.replace(/\/+$/, '') || '/'
  const prefix = `/${slug}`
  return normalized === prefix ? '/' : normalized.startsWith(prefix + '/') ? normalized.slice(prefix.length) : '/'
}

function SafeImage({ path, alt, className }: { path: string | null | undefined; alt: string; className: string }) {
  const src = publicImage(path)
  return src ? <img src={src} alt={alt} loading="lazy" className={className} /> : <div aria-hidden="true" className={`${className} bg-gradient-to-br from-slate-100 to-slate-200`} />
}

function PlatformLanding() {
  return <main className="flex min-h-screen flex-col bg-slate-50 text-slate-800"><header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-5"><a href="/" className="text-lg font-bold text-[#123b46]">Rumah Sakit</a><a href="/login" className="rounded-full bg-[#123b46] px-5 py-2.5 text-sm font-semibold text-white">Masuk Admin</a></header><section className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 py-20 md:grid-cols-2"><div><p className="text-sm font-bold uppercase tracking-[.2em] text-teal-700">Platform website rumah sakit</p><h1 className="mt-4 text-4xl font-bold leading-tight text-slate-900 md:text-6xl">Informasi kesehatan yang lebih dekat dan mudah diakses.</h1><p className="mt-6 max-w-xl leading-8 text-slate-600">Platform website multi-rumah-sakit dengan halaman publik dan pengelolaan konten terpusat.</p><a href="/login" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#123b46] px-6 py-3 font-semibold text-white">Masuk workspace <ArrowRight className="size-4" /></a></div><div className="rounded-[2rem] bg-gradient-to-br from-[#123b46] to-teal-700 p-10 text-white shadow-xl"><Stethoscope className="size-12" /><p className="mt-8 text-2xl font-semibold">Website rumah sakit</p><p className="mt-3 leading-7 text-white/80">Setiap rumah sakit memiliki halaman publik berdasarkan alamat website masing-masing.</p><p className="mt-8 rounded-xl border border-white/20 bg-white/10 p-4 font-mono text-sm">rumahsakit.example/nama-rs</p></div></section><footer className="border-t border-slate-200 px-6 py-5 text-center text-xs text-slate-500">© {new Date().getFullYear()} Rumah Sakit Platform</footer></main>
}

export function PublicHospitalWebsite({ path }: { path: string }) {
  const slug = useMemo(() => path.split('/').filter(Boolean)[0] ?? '', [path])
  const [data, setData] = useState<SiteData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [registrationConfig, setRegistrationConfig] = useState<RegistrationConfig | null>(null)
  const [registrationConfigLoading, setRegistrationConfigLoading] = useState(true)
  const page = data ? getPagePath(path, data.hospital.slug) : '/'

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      if (!slug) { if (active) setLoading(false); return }
      setLoading(true)
      setError('')
      const { data: hospital, error: hospitalError } = await supabase.from('hospitals').select('id,name,slug,status').eq('slug', slug).eq('status', 'active').maybeSingle()
      if (hospitalError || !hospital) { if (active) { setError('Website rumah sakit tidak ditemukan atau sedang tidak tersedia.'); setLoading(false) } return }
      const id = hospital.id
      const [profile, contact, theme, sections, services, doctors, news, albums, gallery, facilities, menus, seoResult] = await Promise.all([
        supabase.from('hospital_profiles').select('display_name,tagline,description,history,vision,mission,accreditation,established_year,logo_path,main_photo_path').eq('hospital_id', id).maybeSingle(),
        supabase.from('hospital_contacts').select('address,city,province,postal_code,phone,whatsapp,email,google_maps_url,emergency_phone,emergency_info,social_links').eq('hospital_id', id).maybeSingle(),
        supabase.from('hospital_themes').select('primary_color,secondary_color,accent_color,font_heading,font_body,border_radius,layout,color_mode').eq('hospital_id', id).maybeSingle(),
        supabase.from('homepage_sections').select('id,section_type,title,subtitle,content,is_active,status,sort_order').eq('hospital_id', id).eq('is_active', true).eq('status', 'published').order('sort_order'),
        supabase.from('hospital_services').select('id,slug,name,description,photo_path,schedule_info').eq('hospital_id', id).eq('status', 'published').is('deleted_at', null).order('sort_order').limit(12),
        supabase.from('doctors').select('id,slug,full_name,academic_title,specialization,bio,photo_path,department_id').eq('hospital_id', id).eq('is_active', true).is('deleted_at', null).order('sort_order').limit(12),
        supabase.from('news').select('id,slug,title,excerpt,content,thumbnail_path,author_name,published_at').eq('hospital_id', id).eq('status', 'published').is('deleted_at', null).order('published_at', { ascending: false }).limit(12),
        supabase.from('gallery_albums').select('id,slug,title,description,cover_path').eq('hospital_id', id).eq('status', 'published').is('deleted_at', null).order('sort_order').limit(12),
        supabase.from('gallery_images').select('id,album_id,image_path,alt_text,caption').eq('hospital_id', id).eq('status', 'published').is('deleted_at', null).order('sort_order').limit(30),
        supabase.from('hospital_facilities').select('id,name,description,photo_path,location').eq('hospital_id', id).eq('status', 'published').is('deleted_at', null).order('sort_order').limit(12),
        supabase.from('navigation_menus').select('id,location').eq('hospital_id', id).eq('location', 'header').eq('is_active', true).maybeSingle(),
        supabase.from('hospital_seo').select('meta_title,meta_description,og_image_path,canonical_base_url,robots_index,robots_follow,sitemap_enabled').eq('hospital_id', id).maybeSingle(),
      ])
      let navRows: NavItem[] = []
      if (menus.data?.id) {
        const navResult = await supabase.from('navigation_items').select('id,label,link_type,url,open_in_new_tab,sort_order').eq('hospital_id', id).eq('menu_id', menus.data.id).eq('is_active', true).order('sort_order')
        navRows = (navResult.data ?? []) as NavItem[]
      }
      if (active) {
        setData({ hospital: hospital as Hospital, profile: profile.data as Profile | null, contact: contact.data as Contact | null, theme: theme.data as Theme | null, sections: (sections.data ?? []) as Section[], services: (services.data ?? []) as Service[], doctors: (doctors.data ?? []) as Doctor[], news: (news.data ?? []) as News[], albums: (albums.data ?? []) as Album[], gallery: (gallery.data ?? []) as GalleryImage[], facilities: (facilities.data ?? []) as Facility[], nav: navRows, seo: seoResult.data as Seo | null })
        setLoading(false)
      }
    }).catch((cause: unknown) => {
      console.error('Public website load failed:', cause)
      if (active) { setError('Terjadi kendala saat memuat website. Silakan coba kembali.'); setLoading(false) }
    })
    return () => { active = false }
  }, [slug])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      const { data: config, error: configError } = await supabase.functions.invoke('patient-registration', {
        body: { action: 'config', slug },
      })
      if (!active) return
      setRegistrationConfig(!configError && config?.enabled ? config as RegistrationConfig : null)
      setRegistrationConfigLoading(false)
    }).catch(() => {
      if (active) {
        setRegistrationConfig(null)
        setRegistrationConfigLoading(false)
      }
    })
    return () => { active = false }
  }, [slug])

  useEffect(() => {
    if (!data) return
    const title = data.seo?.meta_title || data.profile?.display_name || data.hospital.name
    document.title = page === '/' ? title : `${page === '/daftar' ? 'Pendaftaran Online' : page === '/berita' ? 'Berita' : page.slice(1).replaceAll('/', ' · ')} | ${title}`
    const description = data.seo?.meta_description || data.profile?.tagline || data.profile?.description || `Informasi resmi ${title}`
    let meta = document.querySelector('meta[name="description"]')
    if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'description'); document.head.append(meta) }
    meta.setAttribute('content', description.slice(0, 320))
    const robots = document.querySelector('meta[name="robots"]') || document.createElement('meta')
    robots.setAttribute('name', 'robots')
    robots.setAttribute('content', `${data.seo?.robots_index === false ? 'noindex' : 'index'},${data.seo?.robots_follow === false ? 'nofollow' : 'follow'}`)
    if (!robots.parentElement) document.head.append(robots)
    if (data.seo?.canonical_base_url) {
      const canonical = document.querySelector('link[rel="canonical"]') || document.createElement('link')
      canonical.setAttribute('rel', 'canonical')
      canonical.setAttribute('href', `${data.seo.canonical_base_url.replace(/\/$/, '')}${page === '/' ? '' : page}`)
      if (!canonical.parentElement) document.head.append(canonical)
    }
    if (data.seo?.og_image_path) {
      const og = document.querySelector('meta[property="og:image"]') || document.createElement('meta')
      og.setAttribute('property', 'og:image')
      og.setAttribute('content', publicImage(data.seo.og_image_path))
      if (!og.parentElement) document.head.append(og)
    }
  }, [data, page])

  const selectedNews = useMemo(() => page.startsWith('/berita/') ? data?.news.find((item) => item.slug === page.split('/')[2]) ?? null : null, [data, page])
  const selectedAlbum = useMemo(() => page.startsWith('/galeri/') ? data?.albums.find((item) => item.slug === page.split('/')[2]) ?? null : null, [data, page])

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500"><span className="mr-3 size-5 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700" /> Memuat website rumah sakit...</main>
  if (error || !data) return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6"><section className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-2xl font-bold text-slate-900">Website tidak tersedia</h1><p className="mt-3 text-sm leading-6 text-slate-600">{error || 'Rumah sakit tidak ditemukan.'}</p><a href="/" className="mt-6 inline-block rounded-lg bg-[#123b46] px-5 py-3 text-sm font-semibold text-white">Ke halaman utama</a></section></main>

  const theme = data.theme ?? fallbackTheme
  const title = data.profile?.display_name || data.hospital.name
  const baseNav = data.nav.length ? data.nav.map((item) => ({ label: item.label, href: item.link_type === 'external' ? item.url : `/${slug}${item.url === '/' ? '' : item.url.startsWith('/') ? item.url : '/' + item.url}`, external: item.link_type === 'external', newTab: item.open_in_new_tab })) : pageLinks.map((item) => ({ label: item.label, href: `/${slug}${item.path}`, external: false, newTab: false }))
  const nav = registrationConfig?.enabled
    ? [...baseNav, { label: 'Daftar Online', href: `/${slug}/daftar`, external: false, newTab: false }]
    : baseNav
  const container = theme.layout === 'compact' ? 'max-w-5xl' : theme.layout === 'wide' ? 'max-w-7xl' : 'max-w-6xl'
  const radius = radiusClass(theme.border_radius)
  const visibleSection = (type: string) => data.sections.find((section) => section.section_type === type)
  const renderCards = <T extends { id: string }>(rows: T[], renderer: (item: T) => ReactNode) => <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rows.map((item) => <div key={item.id}>{renderer(item)}</div>)}</div>

  return <div className="min-h-screen bg-white text-slate-800" style={{ '--site-primary': theme.primary_color, '--site-secondary': theme.secondary_color, '--site-accent': theme.accent_color, fontFamily: theme.font_body || 'Noto Sans', '--site-radius': radius } as CSSProperties}>
    <div className="bg-[var(--site-secondary)] px-5 py-2 text-xs text-white/90"><div className={`mx-auto flex ${container} flex-wrap items-center justify-between gap-2`}><span>{data.contact?.city || 'Informasi resmi rumah sakit'}{data.contact?.province ? `, ${data.contact.province}` : ''}</span>{data.contact?.emergency_phone && <a href={`tel:${data.contact.emergency_phone}`} className="inline-flex items-center gap-2"><Phone className="size-3.5" /> IGD {data.contact.emergency_phone}</a>}</div></div>
    <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/95 backdrop-blur"><div className={`mx-auto flex ${container} items-center justify-between gap-5 px-5 py-4`}><a href={`/${slug}`} className="flex min-w-0 items-center gap-3">{data.profile?.logo_path ? <SafeImage path={data.profile.logo_path} alt={title} className="size-12 rounded-xl object-contain" /> : <span className="flex size-12 items-center justify-center rounded-xl bg-[var(--site-primary)] text-white"><Stethoscope className="size-6" /></span>}<span className="min-w-0"><strong className="block truncate text-base text-[var(--site-secondary)]" style={{ fontFamily: theme.font_heading || 'Noto Sans' }}>{title}</strong><small className="block truncate text-xs text-slate-500">{data.profile?.tagline || 'Melayani dengan sepenuh hati'}</small></span></a><nav className="hidden items-center gap-5 lg:flex">{nav.map((item) => <a key={item.label} href={item.href} target={item.newTab ? '_blank' : undefined} rel={item.newTab ? 'noopener noreferrer' : undefined} className="text-sm font-medium text-slate-600 transition hover:text-[var(--site-primary)]">{item.label}</a>)}</nav><button type="button" onClick={() => setMobileOpen((v) => !v)} aria-label={mobileOpen ? 'Tutup navigasi' : 'Buka navigasi'} className="rounded-lg border border-slate-200 p-2 lg:hidden">{mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}</button></div>{mobileOpen && <nav className="grid gap-1 border-t border-slate-100 bg-white p-4 lg:hidden">{nav.map((item) => <a key={item.label} href={item.href} target={item.newTab ? '_blank' : undefined} rel={item.newTab ? 'noopener noreferrer' : undefined} onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">{item.label}</a>)}</nav>}</header>

    <main>
      {page === '/' && <>
        <section className="relative isolate overflow-hidden bg-[var(--site-secondary)] text-white"><div className="absolute inset-0 -z-10 opacity-25"><SafeImage path={data.profile?.main_photo_path} alt="" className="size-full object-cover" /></div><div className={`mx-auto grid min-h-[480px] ${container} items-center gap-10 px-5 py-20 lg:grid-cols-[1.1fr_.9fr]`}><div><p className="text-sm font-bold uppercase tracking-[.2em] text-[var(--site-accent)]">Selamat datang di</p><h1 className="mt-5 max-w-2xl text-4xl font-bold leading-tight md:text-6xl" style={{ fontFamily: theme.font_heading || 'Noto Sans' }}>{visibleSection('hero')?.title || data.profile?.display_name || data.hospital.name}</h1><p className="mt-5 max-w-xl text-lg leading-8 text-white/80">{visibleSection('hero')?.subtitle || data.profile?.tagline || data.profile?.description || 'Memberikan pelayanan kesehatan yang profesional, aman, dan berorientasi pada pasien.'}</p><div className="mt-8 flex flex-wrap gap-3"><a href={`/${slug}/layanan`} className="inline-flex items-center gap-2 rounded-xl bg-[var(--site-primary)] px-6 py-3 font-semibold text-white shadow-lg">Jelajahi layanan <ArrowRight className="size-4" /></a>{data.contact?.phone && <a href={`tel:${data.contact.phone}`} className="rounded-xl border border-white/30 px-6 py-3 font-semibold text-white">Hubungi kami</a>}</div></div><div className="hidden lg:block"><div className="rounded-[2rem] border border-white/20 bg-white/10 p-3 shadow-2xl backdrop-blur"><SafeImage path={data.profile?.main_photo_path} alt={title} className="h-72 w-full rounded-[1.5rem] object-cover" /></div></div></div></section>
        {visibleSection('banner') && <section className="bg-[var(--site-primary)] px-5 py-8 text-white"><div className={`mx-auto ${container} text-center`}><h2 className="text-2xl font-bold">{visibleSection('banner')?.title}</h2><p className="mt-2 text-white/85">{visibleSection('banner')?.subtitle}</p></div></section>}
        {(data.services.length > 0 || visibleSection('featured_services')) && <section className="px-5 py-16"><div className={`mx-auto ${container}`}><div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--site-primary)]">Pelayanan</p><h2 className="mt-2 text-3xl font-bold text-[var(--site-secondary)]">{visibleSection('featured_services')?.title || 'Layanan unggulan'}</h2><p className="mt-2 text-slate-500">{visibleSection('featured_services')?.subtitle || 'Pilihan layanan kesehatan untuk kebutuhan Anda.'}</p></div><a href={`/${slug}/layanan`} className="hidden text-sm font-semibold text-[var(--site-primary)] sm:inline">Semua layanan →</a></div>{renderCards(data.services.slice(0, 3), (item) => <article className={`overflow-hidden border border-slate-200 bg-white shadow-sm ${radius}`}><SafeImage path={item.photo_path} alt={item.name} className="h-44 w-full object-cover" /><div className="p-5"><h3 className="text-lg font-bold text-slate-900">{item.name}</h3><p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{item.description}</p></div></article>)}</div></section>}
        {(data.doctors.length > 0 || visibleSection('featured_doctors')) && <section className="bg-slate-50 px-5 py-16"><div className={`mx-auto ${container}`}><h2 className="text-3xl font-bold text-[var(--site-secondary)]">{visibleSection('featured_doctors')?.title || 'Dokter kami'}</h2><p className="mb-8 mt-2 text-slate-500">{visibleSection('featured_doctors')?.subtitle || 'Tenaga medis profesional dan berpengalaman.'}</p>{renderCards(data.doctors.slice(0, 3), (doctor) => <article className={`overflow-hidden border border-slate-200 bg-white ${radius}`}><SafeImage path={doctor.photo_path} alt={doctor.full_name} className="h-64 w-full object-cover object-top" /><div className="p-5"><h3 className="font-bold text-slate-900">{doctor.full_name}{doctor.academic_title ? `, ${doctor.academic_title}` : ''}</h3><p className="mt-1 text-sm text-[var(--site-primary)]">{doctor.specialization || 'Dokter'}</p></div></article>)}</div></section>}
        {data.facilities.length > 0 && <section className="px-5 py-16"><div className={`mx-auto ${container}`}><h2 className="mb-8 text-3xl font-bold text-[var(--site-secondary)]">Fasilitas rumah sakit</h2>{renderCards(data.facilities.slice(0, 3), (facility) => <article className={`overflow-hidden border border-slate-200 ${radius}`}><SafeImage path={facility.photo_path} alt={facility.name} className="h-44 w-full object-cover" /><div className="p-5"><h3 className="font-bold">{facility.name}</h3><p className="mt-2 text-sm text-slate-600">{facility.description}</p></div></article>)}</div></section>}
        {data.news.length > 0 && <section className="bg-slate-50 px-5 py-16"><div className={`mx-auto ${container}`}><h2 className="mb-8 text-3xl font-bold text-[var(--site-secondary)]">Berita & informasi</h2>{renderCards(data.news.slice(0, 3), (item) => <a href={`/${slug}/berita/${item.slug}`} className={`block overflow-hidden border border-slate-200 bg-white ${radius}`}><SafeImage path={item.thumbnail_path} alt={item.title} className="h-44 w-full object-cover" /><div className="p-5"><p className="text-xs text-slate-500">{dateLabel(item.published_at)}</p><h3 className="mt-2 font-bold text-slate-900">{item.title}</h3><p className="mt-2 line-clamp-2 text-sm text-slate-600">{item.excerpt}</p></div></a>)}</div></section>}
      </>}
      {page === '/profil' && <section className={`mx-auto ${container} px-5 py-16`}><p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--site-primary)]">Tentang kami</p><h1 className="mt-3 text-4xl font-bold text-[var(--site-secondary)]">Profil {title}</h1><p className="mt-6 max-w-4xl whitespace-pre-line text-base leading-8 text-slate-600">{data.profile?.description || 'Informasi profil rumah sakit belum tersedia.'}</p>{data.profile?.history && <div className="mt-10"><h2 className="text-2xl font-bold">Sejarah</h2><p className="mt-3 whitespace-pre-line leading-8 text-slate-600">{data.profile.history}</p></div>}<div className="mt-10 grid gap-8 md:grid-cols-2">{data.profile?.vision && <div className="rounded-2xl bg-slate-50 p-6"><h2 className="text-xl font-bold">Visi</h2><p className="mt-3 leading-7 text-slate-600">{data.profile.vision}</p></div>}{data.profile?.mission && <div className="rounded-2xl bg-slate-50 p-6"><h2 className="text-xl font-bold">Misi</h2><p className="mt-3 whitespace-pre-line leading-7 text-slate-600">{data.profile.mission}</p></div>}</div>{data.profile?.accreditation && <p className="mt-8 text-sm text-slate-500">Akreditasi: {data.profile.accreditation}</p>}</section>}
      {page === '/layanan' && <section className={`mx-auto ${container} px-5 py-16`}><h1 className="mb-8 text-4xl font-bold text-[var(--site-secondary)]">Layanan kami</h1>{data.services.length ? renderCards(data.services, (item) => <article className={`overflow-hidden border border-slate-200 ${radius}`}><SafeImage path={item.photo_path} alt={item.name} className="h-48 w-full object-cover" /><div className="p-5"><h2 className="text-xl font-bold">{item.name}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{item.description}</p>{item.schedule_info && <p className="mt-3 text-xs text-slate-500">{item.schedule_info}</p>}</div></article>) : <p className="text-slate-500">Informasi layanan belum tersedia.</p>}</section>}
      {page === '/dokter' && <section className={`mx-auto ${container} px-5 py-16`}><h1 className="mb-8 text-4xl font-bold text-[var(--site-secondary)]">Dokter kami</h1>{data.doctors.length ? renderCards(data.doctors, (doctor) => <article className={`overflow-hidden border border-slate-200 ${radius}`}><SafeImage path={doctor.photo_path} alt={doctor.full_name} className="h-64 w-full object-cover object-top" /><div className="p-5"><h2 className="font-bold">{doctor.full_name}{doctor.academic_title ? `, ${doctor.academic_title}` : ''}</h2><p className="mt-1 text-sm text-[var(--site-primary)]">{doctor.specialization}</p><p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{doctor.bio}</p></div></article>) : <p className="text-slate-500">Informasi dokter belum tersedia.</p>}</section>}
      {page === '/berita' && <section className={`mx-auto ${container} px-5 py-16`}><h1 className="mb-8 text-4xl font-bold text-[var(--site-secondary)]">Berita & informasi</h1>{data.news.length ? renderCards(data.news, (item) => <a href={`/${slug}/berita/${item.slug}`} className={`block overflow-hidden border border-slate-200 ${radius}`}><SafeImage path={item.thumbnail_path} alt={item.title} className="h-48 w-full object-cover" /><div className="p-5"><p className="text-xs text-slate-500">{dateLabel(item.published_at)}</p><h2 className="mt-2 font-bold">{item.title}</h2><p className="mt-2 text-sm text-slate-600">{item.excerpt}</p></div></a>) : <p className="text-slate-500">Belum ada berita yang diterbitkan.</p>}</section>}
      {page.startsWith('/berita/') && <article className={`mx-auto ${container} px-5 py-16`}>{selectedNews ? <><a href={`/${slug}/berita`} className="text-sm font-semibold text-[var(--site-primary)]">← Semua berita</a><SafeImage path={selectedNews.thumbnail_path} alt={selectedNews.title} className="mt-6 max-h-[440px] w-full rounded-3xl object-cover" /><p className="mt-8 text-sm text-slate-500">{dateLabel(selectedNews.published_at)}{selectedNews.author_name ? ` · ${selectedNews.author_name}` : ''}</p><h1 className="mt-3 text-4xl font-bold leading-tight text-[var(--site-secondary)]">{selectedNews.title}</h1><div className="mt-8 max-w-4xl whitespace-pre-line text-base leading-8 text-slate-700">{selectedNews.content || selectedNews.excerpt}</div></> : <p>Berita tidak ditemukan.</p>}</article>}
      {page === '/galeri' && <section className={`mx-auto ${container} px-5 py-16`}><h1 className="mb-8 text-4xl font-bold text-[var(--site-secondary)]">Galeri rumah sakit</h1>{data.albums.length ? renderCards(data.albums, (album) => <a href={`/${slug}/galeri/${album.slug}`} className={`block overflow-hidden border border-slate-200 ${radius}`}><SafeImage path={album.cover_path} alt={album.title} className="h-52 w-full object-cover" /><div className="p-5"><h2 className="font-bold">{album.title}</h2><p className="mt-2 text-sm text-slate-600">{album.description}</p></div></a>) : renderCards(data.gallery.filter((image) => image.album_id === null), (image) => <figure className={`overflow-hidden border border-slate-200 ${radius}`}><SafeImage path={image.image_path} alt={image.alt_text || image.caption || title} className="h-56 w-full object-cover" />{image.caption && <figcaption className="p-3 text-sm text-slate-600">{image.caption}</figcaption>}</figure>)}</section>}
      {page.startsWith('/galeri/') && <section className={`mx-auto ${container} px-5 py-16`}>{selectedAlbum ? <><a href={`/${slug}/galeri`} className="text-sm font-semibold text-[var(--site-primary)]">← Semua album</a><h1 className="mb-8 mt-4 text-4xl font-bold">{selectedAlbum.title}</h1>{renderCards(data.gallery.filter((image) => image.album_id === selectedAlbum.id), (image) => <figure className={`overflow-hidden border border-slate-200 ${radius}`}><SafeImage path={image.image_path} alt={image.alt_text || image.caption || selectedAlbum.title} className="h-56 w-full object-cover" />{image.caption && <figcaption className="p-3 text-sm text-slate-600">{image.caption}</figcaption>}</figure>)}</> : <p>Album tidak ditemukan.</p>}</section>}
      {page === '/daftar' && <PatientRegistrationPage slug={slug} config={registrationConfig} loading={registrationConfigLoading} />}
      {page === '/kontak' && <section className={`mx-auto ${container} px-5 py-16`}><h1 className="mb-8 text-4xl font-bold text-[var(--site-secondary)]">Hubungi kami</h1><div className="grid gap-8 md:grid-cols-2"><div className="space-y-5">{data.contact?.address && <p className="flex gap-3 leading-7"><MapPin className="mt-1 size-5 shrink-0 text-[var(--site-primary)]" />{[data.contact.address, data.contact.city, data.contact.province, data.contact.postal_code].filter(Boolean).join(', ')}</p>}{data.contact?.phone && <p className="flex gap-3"><Phone className="size-5 text-[var(--site-primary)]" /><a href={`tel:${data.contact.phone}`}>{data.contact.phone}</a></p>}{data.contact?.email && <p>{data.contact.email}</p>}{data.contact?.emergency_phone && <p className="font-semibold text-rose-700">IGD: {data.contact.emergency_phone}</p>}{data.contact?.google_maps_url && /^https:\/\//.test(data.contact.google_maps_url) && <a href={data.contact.google_maps_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[var(--site-primary)] px-4 py-3 text-sm font-semibold text-white">Lihat lokasi di peta <ArrowRight className="size-4" /></a>}</div><div className="rounded-2xl bg-slate-50 p-6"><h2 className="text-xl font-bold">Informasi kontak</h2><p className="mt-3 text-sm leading-7 text-slate-600">{data.profile?.tagline || title}</p>{data.contact?.whatsapp && <a href={`https://wa.me/${data.contact.whatsapp.replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" className="mt-5 inline-block rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white">Hubungi WhatsApp</a>}</div></div></section>}
      {!['/', '/profil', '/layanan', '/dokter', '/berita', '/galeri', '/kontak', '/daftar'].includes(page) && !page.startsWith('/berita/') && !page.startsWith('/galeri/') && <section className="mx-auto max-w-3xl px-5 py-24 text-center"><h1 className="text-3xl font-bold">Halaman tidak ditemukan</h1><a href={`/${slug}`} className="mt-5 inline-block text-[var(--site-primary)]">Kembali ke beranda</a></section>}
    </main>

    <footer className="bg-[var(--site-secondary)] px-5 py-12 text-white"><div className={`mx-auto grid ${container} gap-10 md:grid-cols-3`}><div><h2 className="text-xl font-bold">{title}</h2><p className="mt-3 text-sm leading-7 text-white/70">{data.profile?.tagline || data.profile?.description || 'Pelayanan kesehatan profesional dan terpercaya.'}</p></div><div><h3 className="font-semibold">Informasi</h3><p className="mt-3 text-sm leading-7 text-white/70">{data.contact?.address || 'Alamat belum tersedia'}{data.contact?.city ? `, ${data.contact.city}` : ''}</p>{data.contact?.phone && <p className="mt-2 text-sm text-white/80">{data.contact.phone}</p>}</div><div><h3 className="font-semibold">Navigasi</h3><div className="mt-3 grid grid-cols-2 gap-2">{pageLinks.slice(0, 6).map((item) => <a key={item.path} href={`/${slug}${item.path}`} className="text-sm text-white/70 hover:text-white">{item.label}</a>)}</div></div></div><div className={`mx-auto mt-10 flex ${container} items-center justify-between border-t border-white/15 pt-5 text-xs text-white/50`}><span>© {new Date().getFullYear()} {title}</span><span>Website resmi rumah sakit</span></div></footer>
  </div>
}

export function PublicSiteEntry({ path }: { path: string }) {
  return path === '/' ? <PlatformLanding /> : <PublicHospitalWebsite path={path} />
}
