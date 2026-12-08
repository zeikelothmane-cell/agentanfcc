import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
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

  return <div className="studio-login">
    <header className="studio-login-bar">
      <StudioBrand/>
      <a className="studio-button studio-button-dark" href="#connexion">Accéder à l’agent <ArrowUpRight size={16} aria-hidden="true"/></a>
    </header>
    <main className="studio-login-main">
      <section className="studio-hero studio-section-enter">
        <div className="studio-hero-content">
          <h1>Vos demandes ANCFCC,<br/>en un seul espace.</h1>
          <p>Préparez vos dossiers et suivez vos demandes par code CPP.</p>
        </div>
      </section>
      <section className="studio-login-art studio-section-enter" id="connexion" aria-labelledby="login-title">
        <StudioVisual/>
        <form className="studio-login-form" onSubmit={signIn}>
          <h2 id="login-title">Connexion</h2>
          <label>Email<input className="input" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <label>Mot de passe<input className="input" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
          {error && <p className="text-red-700" role="alert">{error}</p>}
          <button type="submit" disabled={busy} className="studio-action studio-action-dark">
            <span>{busy?'Connexion…':'Se connecter'}</span>
            <span className="studio-action-arrow"><ArrowUpRight size={18} aria-hidden="true"/></span>
          </button>
        </form>
      </section>
    </main>
  </div>
}
