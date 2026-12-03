import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured, initialAuthLink } from '../lib/supabase'
import { signUpOutcome } from '../lib/authLink'
import { cleanEmailCode, verifyType, type CodeFlow } from '../lib/emailCode'
import { clearSocialCache } from '../lib/socialCache'
import { clearFeedCache } from '../lib/feedCache'

interface AuthContextValue {
  user: User | null
  session: Session | null
  loading: boolean
  configured: boolean
  signInWithGoogle: () => Promise<void>
  signInWithPassword: (email: string, password: string) => Promise<void>
  signInWithEmail: (email: string) => Promise<void>
  signUp: (email: string, password: string) => Promise<'signed-in' | 'check-inbox'>
  sendPasswordReset: (email: string) => Promise<void>
  verifyEmailCode: (email: string, code: string, flow: CodeFlow) => Promise<void>
  resendEmailCode: (email: string, flow: CodeFlow) => Promise<void>
  updatePassword: (password: string) => Promise<void>
  settingPassword: 'recovery' | 'invite' | null
  skipSettingPassword: () => void
  linkError: string
  clearLinkError: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function requireClient() {
  if (!supabase) throw new Error('Not connected to a backend — running in local mode.')
  return supabase
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [settingPassword, setSettingPassword] = useState<'recovery' | 'invite' | null>(
    initialAuthLink?.kind === 'set-password' ? initialAuthLink.reason : null,
  )
  const [linkError, setLinkError] = useState(initialAuthLink?.kind === 'error' ? initialAuthLink.message : '')

  useEffect(() => {
    if (initialAuthLink?.kind !== 'error') return
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }, [])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setSettingPassword(null)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setSettingPassword((current) => current ?? 'recovery')
      if (event === 'SIGNED_OUT') setSettingPassword(null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const signInWithGoogle = useCallback(async () => {
    const { error } = await requireClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) throw error
  }, [])

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const { error } = await requireClient().auth.signInWithPassword({ email, password })
    if (error) throw error
  }, [])

  const signInWithEmail = useCallback(async (email: string) => {
    const { error } = await requireClient().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) throw error
  }, [])

  const signUp = useCallback(async (email: string, password: string) => {
    const { data, error } = await requireClient().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) throw error
    return signUpOutcome(Boolean(data.session))
  }, [])

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error } = await requireClient().auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    })
    if (error) throw error
  }, [])

  const verifyEmailCode = useCallback(async (email: string, code: string, flow: CodeFlow) => {
    const { error } = await requireClient().auth.verifyOtp({ email, token: cleanEmailCode(code), type: verifyType(flow) })
    if (error) throw error
    if (flow === 'reset') setSettingPassword('recovery')
  }, [])

  const resendEmailCode = useCallback(async (email: string, flow: CodeFlow) => {
    if (flow === 'sign-in') return signInWithEmail(email)
    if (flow === 'reset') return sendPasswordReset(email)
    const { error } = await requireClient().auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) throw error
  }, [signInWithEmail, sendPasswordReset])

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await requireClient().auth.updateUser({ password })
    if (error) throw error
    setSettingPassword(null)
  }, [])

  const skipSettingPassword = useCallback(() => setSettingPassword(null), [])
  const clearLinkError = useCallback(() => setLinkError(''), [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    clearSocialCache()
    clearFeedCache()
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        loading,
        configured: isSupabaseConfigured,
        signInWithGoogle,
        signInWithPassword,
        signInWithEmail,
        signUp,
        sendPasswordReset,
        verifyEmailCode,
        resendEmailCode,
        updatePassword,
        settingPassword,
        skipSettingPassword,
        linkError,
        clearLinkError,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
