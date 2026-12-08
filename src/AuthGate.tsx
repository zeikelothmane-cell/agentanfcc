import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { supabase } from './session'
import PasswordForm from './PasswordForm'
import SoftlyLanding from './SoftlyLanding'
import type { Session } from '@supabase/supabase-js'

export type AccountRole = 'admin' | 'operator'

export default function AuthGate({children}: {children: (onSignOut: () => void, role: AccountRole, accountId:string) => ReactNode}) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [message, setMessage] = useState('')
  const [recovery, setRecovery] = useState(
    () => {
      const params = new URLSearchParams(window.location.hash.slice(1))
      return params.get('type') === 'recovery' || params.get('error_code') === 'otp_expired'
    },
  )
  const userId = session?.user.id
  const [profile, setProfile] = useState<{ userId: string; role: AccountRole | null } | null>(null)

  useEffect(() => {
    if (!supabase) { setReady(true); return }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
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
  function finishRecovery() {
    setRecovery(false)
    setForgot(false)
    setMessage('Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.')
    window.location.replace('#connexion')
  }

  async function requestReset(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { error: failure } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: new URL('/', window.location.origin).toString(),
      })
      if (failure?.status === 429) setError('Trop de demandes. Attendez quelques minutes puis réessayez.')
      else if (failure && (failure.status === undefined || failure.status >= 500)) {
        setError('Le service de réinitialisation est indisponible. Réessayez plus tard.')
      } else {
        setMessage('Si cette adresse est associée à un compte, vous recevrez un lien de réinitialisation. Vérifiez aussi vos courriers indésirables.')
      }
    } catch {
      setError('Le service de réinitialisation est indisponible. Réessayez plus tard.')
    } finally {
      setBusy(false)
    }
  }

  if (recovery && session) return <main className="studio-login softly-grain">
    <section className="softly-section softly-login">
      <div className="softly-login-form">
        <h2>Choisissez un nouveau mot de passe</h2>
        <PasswordForm recovery onDone={finishRecovery} onCancel={()=>{
          void supabase?.auth.signOut({scope:'local'}).finally(()=>{setRecovery(false);setForgot(true)})
        }}/>
      </div>
    </section>
  </main>

  if (session) {
    const signOut = () => { void supabase?.auth.signOut() }
    if (!profile || profile.userId !== userId) return <p className="studio-loading" role="status">Vérification du compte…</p>
    if (!profile.role) return <div className="studio-loading space-y-3">
      <p role="alert">Ce compte n’a pas accès à ANCFCC Agent Pro.</p>
      <button className="softly-button softly-dark" onClick={signOut}>Déconnexion</button>
    </div>
    return children(signOut, profile.role, session.user.id)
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

  const recoveryUnavailable = ready && recovery && !session
  if (forgot || recoveryUnavailable) return <SoftlyLanding>
    <form className="softly-login-form" onSubmit={requestReset}>
      <span className="softly-lock-mark" aria-hidden="true"/>
      <h2 id="login-title">Mot de passe oublié</h2>
      {recoveryUnavailable && <p role="alert">Ce lien est expiré ou a déjà été utilisé. Demandez un nouveau lien.</p>}
      <label>E-mail de votre compte<input className="input" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      {message && <p className="text-sm" role="status">{message}</p>}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="softly-button softly-dark">{busy?'Envoi…':'Envoyer le lien de réinitialisation'}</button>
      <button type="button" className="guided-inline-link" onClick={()=>{setRecovery(false);setForgot(false);setError('');setMessage('')}}>Retour à la connexion</button>
    </form>
  </SoftlyLanding>

  return <SoftlyLanding>
    <form className="softly-login-form" onSubmit={signIn}>
      <span className="softly-lock-mark" aria-hidden="true"/>
      <h2 id="login-title">Connectez-vous à votre espace</h2>
      <label>Email<input className="input" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Mot de passe<input className="input" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {error && <p className="text-red-700" role="alert">{error}</p>}
      {message && <p className="text-sm" role="status">{message}</p>}
      <button type="button" className="guided-inline-link" onClick={()=>{setForgot(true);setPassword('');setError('');setMessage('')}}>Mot de passe oublié ?</button>
      <button type="submit" disabled={busy} className="softly-button softly-dark">
        {busy?'Connexion…':'Se connecter'} <ArrowUpRight size={18} aria-hidden="true"/>
      </button>
    </form>
  </SoftlyLanding>
}
