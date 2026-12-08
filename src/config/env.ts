import { z } from 'zod'

const envSchema = z.object({
  VITE_SUPABASE_URL: z.string().url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1, 'VITE_SUPABASE_PUBLISHABLE_KEY belum diisi di .env.local')
    .refine((v) => !v.startsWith('sb_secret_'), 'Secret key dilarang dipakai di frontend'),
})

const parsed = envSchema.safeParse(import.meta.env)

if (!parsed.success) {
  throw new Error(`Konfigurasi environment tidak valid: ${parsed.error.message}`)
}

export const env = parsed.data
