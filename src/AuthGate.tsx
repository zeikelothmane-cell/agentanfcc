import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { supabase } from './session'
import { StudioBrand, StudioVisual } from './StudioVisual'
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

  return <main className="studio-login">
    <div className="studio-login-pane">
      <StudioBrand/>
      <form className="studio-login-form" onSubmit={signIn}>
        <span className="studio-login-lock"><LockKeyhole size={23} aria-hidden="true"/></span>
        <h1>Connexion</h1>
        <label>Email<input className="input" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label>Mot de passe<input className="input" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
        {error && <p className="text-red-700" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="studio-button studio-button-dark">{busy?'Connexion…':'Se connecter'} <ArrowRight size={18}/></button>
      </form>
    </div>
    <div className="studio-login-art">
      <StudioVisual/>
      <p>Vos demandes foncières,<br/>au même endroit.</p>
    </div>
  </main>
}
