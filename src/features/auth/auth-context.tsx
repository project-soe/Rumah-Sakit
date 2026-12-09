import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

type HospitalMembership = {
  hospitalId: string
  role: 'hospital_admin' | 'hospital_staff'
}

type AuthContextValue = {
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [accessLoading, setAccessLoading] = useState(false)
  const [fullName, setFullName] = useState<string | null>(null)
  const [isSuperadmin, setIsSuperadmin] = useState(false)
  const [memberships, setMemberships] = useState<HospitalMembership[]>([])

  useEffect(() => {
    let active = true
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession)
        setLoading(false)
      }
    })

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setSession(null)
      } else {
        setSession(data.session)
      }
      setLoading(false)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    let active = true
    const userId = session?.user.id

    // Defer state updates until after the effect has returned. This also
    // prevents stale access data from being retained between auth sessions.
    void Promise.resolve().then(async () => {
      if (!active) return

      if (!userId) {
        setFullName(null)
        setIsSuperadmin(false)
        setMemberships([])
        setAccessLoading(false)
        return
      }

      setAccessLoading(true)
      const [profileResult, rolesResult, membershipsResult] = await Promise.all([
        supabase.from('profiles').select('full_name,is_active').eq('id', userId).maybeSingle(),
        supabase.from('user_roles').select('role').eq('user_id', userId),
        supabase
          .from('hospital_members')
          .select('hospital_id,role,is_active')
          .eq('user_id', userId)
          .eq('is_active', true),
      ])

      if (!active) return

      if (profileResult.error || !profileResult.data?.is_active) {
        setFullName(null)
        setIsSuperadmin(false)
        setMemberships([])
        setAccessLoading(false)
        await supabase.auth.signOut()
        return
      }

      setFullName(profileResult.data.full_name)
      setIsSuperadmin((rolesResult.data ?? []).some((role) => role.role === 'superadmin'))

      const membershipRows = membershipsResult.data ?? []
      const hospitalIds = membershipRows.map((membership) => membership.hospital_id)
      const activeHospitals =
        hospitalIds.length > 0
          ? await supabase.from('hospitals').select('id').in('id', hospitalIds)
          : { data: [], error: null }
      if (!active) return
      const activeHospitalIds = new Set((activeHospitals.data ?? []).map((hospital) => hospital.id))

      setMemberships(
        membershipRows
          .filter((membership) => activeHospitalIds.has(membership.hospital_id))
          .map((membership) => ({
            hospitalId: membership.hospital_id,
            role: membership.role as HospitalMembership['role'],
          })),
      )
      setAccessLoading(false)
    })

    return () => {
      active = false
    }
  }, [session?.user.id])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error?.message ?? null
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }, [])

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    return error?.message ?? null
  }, [])

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password })
    return error?.message ?? null
  }, [])

  const value = useMemo(
    () => ({
      session,
      loading,
      accessLoading,
      fullName,
      isSuperadmin,
      memberships,
      signIn,
      signOut,
      sendPasswordReset,
      updatePassword,
    }),
    [
      session,
      loading,
      accessLoading,
      fullName,
      isSuperadmin,
      memberships,
      signIn,
      signOut,
      sendPasswordReset,
      updatePassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

