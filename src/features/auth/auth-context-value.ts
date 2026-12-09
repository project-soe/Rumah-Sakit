import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'

export type HospitalMembership = {
  hospitalId: string
  role: 'hospital_admin' | 'hospital_staff'
}

export type AuthContextValue = {
  session: Session | null
  loading: boolean
  accessLoading: boolean
  fullName: string | null
  isSuperadmin: boolean
  memberships: HospitalMembership[]
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
  sendPasswordReset: (email: string) => Promise<string | null>
  updatePassword: (password: string) => Promise<string | null>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
