import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_HOSTNAME = "rumah-sakit.hafshah06062020.workers.dev";
const ALLOWED_ORIGINS = new Set([
  `https://${ALLOWED_HOSTNAME}`,
  "http://localhost:5173",
]);
const CONSENT_VERSION = "2026-12-10-v1";
const encoder = new TextEncoder();

type Json = Record<string, unknown>;
type HospitalRow = { id: string; name: string; slug: string };
type RegistrationSettings = {
  online_registration_enabled: boolean;
  minimum_lead_days: number;
  maximum_advance_days: number;
};
type TurnstileResult = {
  success: boolean;
  hostname?: string;
  action?: string;
  "error-codes"?: string[];
};

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : `https://${ALLOWED_HOSTNAME}`,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function reply(body: Json, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function getSecretApiKey(): string {
  const rawKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (rawKeys) {
    try {
      const keys = JSON.parse(rawKeys) as Record<string, string>;
      if (keys.default) return keys.default;
      const first = Object.values(keys).find((value) => typeof value === "string" && value.length > 0);
      if (first) return first;
    } catch {
      // Fall through to the legacy key.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function randomHex(byteLength: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function keyedHash(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function utcToday() {
  return new Date().toISOString().slice(0, 10);
}

function normalizePhone(value: unknown) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  const normalized = `${trimmed.startsWith("+") ? "+" : ""}${trimmed.replace(/\D/g, "")}`;
  return /^\+?[0-9]{9,15}$/.test(normalized) ? normalized : "";
}

async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | null,
): Promise<boolean> {
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret,
      response: token,
      ...(remoteIp ? { remoteip: remoteIp } : {}),
      idempotency_key: crypto.randomUUID(),
    }),
  });
  if (!response.ok) return false;
  const result = await response.json() as TurnstileResult;
  return result.success === true
    && result.hostname === ALLOWED_HOSTNAME
    && result.action === "patient_registration";
}

function clientIp(request: Request) {
  const direct = request.headers.get("cf-connecting-ip");
  if (direct) return direct.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded ? forwarded.split(",")[0].trim() : null;
}

async function consumeRateLimit(
  admin: ReturnType<typeof createClient>,
  hospitalId: string,
  secret: string,
  key: string,
  windowSeconds: number,
  maxAttempts: number,
) {
  const rateKeyHash = await keyedHash(secret, key);
  const { data, error } = await admin.rpc("consume_registration_rate_limit", {
    p_hospital_id: hospitalId,
    p_rate_key_hash: rateKeyHash,
    p_window_seconds: windowSeconds,
    p_max_attempts: maxAttempts,
  });
  return !error && data === true;
}

async function getHospital(admin: ReturnType<typeof createClient>, slug: string) {
  const { data, error } = await admin
    .from("hospitals")
    .select("id,name,slug")
    .eq("slug", slug)
    .eq("status", "active")
    .is("deleted_at", null)
    .maybeSingle();
  if (error || !data) return null;
  return data as HospitalRow;
}

async function handleConfig(admin: ReturnType<typeof createClient>, slug: string, origin: string | null) {
  const hospital = await getHospital(admin, slug);
  if (!hospital) return reply({ enabled: false }, 404, origin);

  const [settingsResult, departmentsResult, doctorsResult] = await Promise.all([
    admin.from("hospital_registration_settings")
      .select("online_registration_enabled,minimum_lead_days,maximum_advance_days")
      .eq("hospital_id", hospital.id)
      .maybeSingle(),
    admin.from("departments")
      .select("id,name")
      .eq("hospital_id", hospital.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("sort_order"),
    admin.from("doctors")
      .select("id,full_name,academic_title,specialization,department_id")
      .eq("hospital_id", hospital.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("sort_order"),
  ]);

  const settings = settingsResult.data as RegistrationSettings | null;
  const enabled = settings?.online_registration_enabled === true;
  if (!enabled) return reply({ enabled: false }, 200, origin);
  if (settingsResult.error || departmentsResult.error || doctorsResult.error) {
    return reply({ error: "Konfigurasi pendaftaran belum tersedia." }, 503, origin);
  }

  return reply({
    enabled: true,
    hospital: { name: hospital.name, slug: hospital.slug },
    settings: {
      minimum_lead_days: settings.minimum_lead_days,
      maximum_advance_days: settings.maximum_advance_days,
    },
    departments: departmentsResult.data ?? [],
    doctors: doctorsResult.data ?? [],
  }, 200, origin);
}

async function loadTurnstileSecret(admin: ReturnType<typeof createClient>) {
  const { data, error } = await admin.rpc("get_registration_turnstile_secret");
  if (error || typeof data !== "string" || data.length < 20) return null;
  return data;
}

async function handleRequest(
  request: Request,
  admin: ReturnType<typeof createClient>,
  origin: string | null,
) {
  let body: Json;
  try {
    const raw = await request.text();
    if (raw.length > 16_384) return reply({ error: "Ukuran permintaan terlalu besar." }, 413, origin);
    body = JSON.parse(raw) as Json;
  } catch {
    return reply({ error: "Format permintaan tidak valid." }, 400, origin);
  }

  const action = body.action;
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  if (!slug || slug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return reply({ error: "Website rumah sakit tidak valid." }, 400, origin);
  }

  if (action === "config") return await handleConfig(admin, slug, origin);

  if (action !== "submit" && action !== "status") {
    return reply({ error: "Aksi tidak dikenal." }, 400, origin);
  }

  const hospital = await getHospital(admin, slug);
  if (!hospital) return reply({ error: "Pendaftaran tidak tersedia." }, 404, origin);

  const { data: settingsData, error: settingsError } = await admin
    .from("hospital_registration_settings")
    .select("online_registration_enabled,minimum_lead_days,maximum_advance_days")
    .eq("hospital_id", hospital.id)
    .maybeSingle();
  const settings = settingsData as RegistrationSettings | null;
  if (settingsError || settings?.online_registration_enabled !== true) {
    return reply({ error: "Pendaftaran online sedang tidak tersedia." }, 404, origin);
  }

  const turnstileSecret = await loadTurnstileSecret(admin);
  if (!turnstileSecret) return reply({ error: "Layanan verifikasi belum dikonfigurasi." }, 503, origin);

  const token = typeof body.turnstileToken === "string" ? body.turnstileToken : "";
  if (!token || token.length > 2048) return reply({ error: "Verifikasi anti-bot diperlukan." }, 400, origin);

  const ip = clientIp(request);
  if (!await verifyTurnstile(turnstileSecret, token, ip)) {
    return reply({ error: "Verifikasi gagal. Silakan ulangi tantangan keamanan." }, 400, origin);
  }

  if (ip) {
    const ipAllowed = await consumeRateLimit(admin, hospital.id, turnstileSecret, `ip:${ip}`, 900, 10);
    if (!ipAllowed) return reply({ error: "Terlalu banyak percobaan. Silakan coba kembali nanti." }, 429, origin);
  }

  if (action === "status") {
    const registrationCode = typeof body.registrationCode === "string" ? body.registrationCode.trim() : "";
    const statusToken = typeof body.statusToken === "string" ? body.statusToken : "";
    if (!/^REG-[0-9]{8}-[A-F0-9]{16}$/.test(registrationCode) || statusToken.length < 32 || statusToken.length > 128) {
      return reply({ error: "Kode atau token status tidak valid." }, 400, origin);
    }
    const tokenHash = await sha256Hex(statusToken);
    const { data, error } = await admin.from("patient_registrations")
      .select("registration_code,status,requested_visit_date,created_at")
      .eq("hospital_id", hospital.id)
      .eq("registration_code", registrationCode)
      .eq("status_token_hash", `\\x${tokenHash}`)
      .maybeSingle();
    if (error || !data) return reply({ error: "Data pendaftaran tidak ditemukan." }, 404, origin);
    return reply({ registration: data }, 200, origin);
  }

  if (typeof body.honeypot === "string" && body.honeypot.trim()) {
    return reply({ success: true, message: "Permintaan pendaftaran diterima." }, 202, origin);
  }

  const patientName = typeof body.patientName === "string" ? body.patientName.trim().replace(/\s+/g, " ") : "";
  const birthDate = body.birthDate;
  const gender = body.gender;
  const phone = normalizePhone(body.phone);
  const email = typeof body.email === "string" && body.email.trim() ? body.email.trim().toLowerCase() : null;
  const address = typeof body.address === "string" && body.address.trim() ? body.address.trim() : null;
  const departmentId = typeof body.departmentId === "string" && body.departmentId ? body.departmentId : null;
  const doctorId = typeof body.doctorId === "string" && body.doctorId ? body.doctorId : null;
  const requestedVisitDate = body.requestedVisitDate;

  if (patientName.length < 2 || patientName.length > 160) return reply({ error: "Nama harus berisi 2–160 karakter." }, 400, origin);
  if (!isIsoDate(birthDate) || birthDate > utcToday()) return reply({ error: "Tanggal lahir tidak valid." }, 400, origin);
  if (!["male", "female", "other", "undisclosed"].includes(String(gender))) return reply({ error: "Jenis kelamin tidak valid." }, 400, origin);
  if (!phone) return reply({ error: "Nomor telepon tidak valid." }, 400, origin);
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return reply({ error: "Email tidak valid." }, 400, origin);
  if (address && address.length > 500) return reply({ error: "Alamat terlalu panjang." }, 400, origin);
  if (!isIsoDate(requestedVisitDate)) return reply({ error: "Tanggal kunjungan tidak valid." }, 400, origin);
  if (body.consent !== true) return reply({ error: "Persetujuan pemrosesan data wajib diberikan." }, 400, origin);

  const today = new Date(`${utcToday()}T00:00:00.000Z`).getTime();
  const visitTime = new Date(`${requestedVisitDate}T00:00:00.000Z`).getTime();
  const minTime = today + settings.minimum_lead_days * 86_400_000;
  const maxTime = today + settings.maximum_advance_days * 86_400_000;
  if (visitTime < minTime || visitTime > maxTime) {
    return reply({ error: "Tanggal yang diminta berada di luar rentang pendaftaran." }, 400, origin);
  }

  const phoneAllowed = await consumeRateLimit(admin, hospital.id, turnstileSecret, `phone:${phone}`, 86_400, 3);
  if (!phoneAllowed) return reply({ error: "Batas pendaftaran untuk nomor ini tercapai. Hubungi rumah sakit untuk bantuan." }, 429, origin);

  if (departmentId) {
    const { data: department } = await admin.from("departments").select("id")
      .eq("id", departmentId).eq("hospital_id", hospital.id).eq("is_active", true).is("deleted_at", null).maybeSingle();
    if (!department) return reply({ error: "Departemen tidak valid." }, 400, origin);
  }

  if (doctorId) {
    const { data: doctor } = await admin.from("doctors").select("id,department_id")
      .eq("id", doctorId).eq("hospital_id", hospital.id).eq("is_active", true).is("deleted_at", null).maybeSingle();
    if (!doctor || !departmentId || doctor.department_id !== departmentId) {
      return reply({ error: "Dokter tidak sesuai dengan departemen yang dipilih." }, 400, origin);
    }
  }

  const registrationCode = `REG-${utcToday().replaceAll("-", "")}-${randomHex(8).toUpperCase()}`;
  const statusToken = randomHex(32);
  const statusTokenHash = await sha256Hex(statusToken);
  const { error: insertError } = await admin.from("patient_registrations").insert({
    hospital_id: hospital.id,
    registration_code: registrationCode,
    patient_name: patientName,
    birth_date: birthDate,
    gender,
    phone,
    email,
    address,
    department_id: departmentId,
    doctor_id: doctorId,
    requested_visit_date: requestedVisitDate,
    status: "submitted",
    consent_version: CONSENT_VERSION,
    consented_at: new Date().toISOString(),
    status_token_hash: `\\x${statusTokenHash}`,
  });

  if (insertError) return reply({ error: "Pendaftaran belum dapat disimpan. Silakan coba kembali." }, 500, origin);
  return reply({
    success: true,
    registrationCode,
    statusToken,
    message: "Permintaan pendaftaran diterima. Jadwal kunjungan masih menunggu konfirmasi petugas.",
  }, 201, origin);
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") return reply({ error: "Metode tidak didukung." }, 405, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origin tidak diizinkan." }, 403, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const secretApiKey = getSecretApiKey();
  if (!supabaseUrl || !secretApiKey) return reply({ error: "Layanan belum dikonfigurasi." }, 503, origin);

  const admin = createClient(supabaseUrl, secretApiKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return await handleRequest(request, admin, origin);
});
