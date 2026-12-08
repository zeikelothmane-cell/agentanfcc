import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { supabase } from './session'
import SoftlyLanding from './SoftlyLanding'
import type { Session } from '@supabase/supabase-js'

export type AccountRole = 'admin' | 'operator'

export default function AuthGate({children}: {children: (onSignOut: () => void, role: AccountRole) => ReactNode}) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const userId = session?.user.id
  const [profile, setProfile] = useState<{ userId: string; role: AccountRole | null } | null>(null)

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) setProfile(null)
      setReady(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || !userId) return
    let active = true
    void Promise.resolve(client.from('profiles').select('role').eq('id', userId).maybeSingle())
      .then(({ data, error }) => {
        if (!active) return
        const role = !error && (data?.role === 'admin' || data?.role === 'operator') ? data.role as AccountRole : null
        setProfile({ userId, role })
      }).catch(() => { if (active) setProfile({ userId, role: null }) })
    return () => { active = false }
  }, [userId])

  if (!ready) return <p className="studio-loading" role="status">Chargement…</p>
  if (!supabase) return <p className="studio-loading">Configuration Supabase requise.</p>
  if (session) {
    const signOut = () => { void supabase?.auth.signOut() }
    if (!profile || profile.userId !== userId) return <p className="studio-loading" role="status">Vérification du compte…</p>
    if (!profile.role) return <div className="studio-loading space-y-3">
      <p role="alert">Ce compte n’a pas accès à ANCFCC Agent Pro.</p>
      <button className="softly-button softly-dark" onClick={signOut}>Déconnexion</button>
    </div>
    return children(signOut, profile.role)
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    try {
      const { error: failure } = await supabase.auth.signInWithPassword({ email, password })
      if (failure) setError('Connexion refusée')
    } catch {
      setError('Connexion indisponible')
    } finally {
      setBusy(false)
    }
  }

  return <SoftlyLanding>
    <form className="softly-login-form" onSubmit={signIn}>
      <span className="softly-lock-mark" aria-hidden="true"/>
      <h2 id="login-title">Connectez-vous à votre espace</h2>
      <label>Email<input className="input" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Mot de passe<input className="input" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {error && <p className="text-red-700" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="softly-button softly-dark">
        {busy?'Connexion…':'Se connecter'} <ArrowUpRight size={18} aria-hidden="true"/>
      </button>
    </form>
  </SoftlyLanding>
}
