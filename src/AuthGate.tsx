import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { supabase } from './session'
import SoftlyLanding from './SoftlyLanding'
import type { Session } from '@supabase/supabase-js'

export default function AuthGate({children}: {children: (onSignOut: () => void) => ReactNode}) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setReady(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (!ready) return <p className="studio-loading" role="status">Chargement…</p>
  if (!supabase) return <p className="studio-loading">Configuration Supabase requise.</p>
  if (session) return children(() => { void supabase?.auth.signOut() })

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
