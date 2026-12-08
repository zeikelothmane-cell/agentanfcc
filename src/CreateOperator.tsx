import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './session'

export default function CreateOperator() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState('')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    setBusy(true)
    setCreated('')
    setError('')
    try {
      const { error: failure } = await supabase.functions.invoke('create-operator', {
        body: { email: email.trim(), password },
      })
      if (failure instanceof FunctionsHttpError) {
        const body = await failure.context.json().catch(() => null)
        throw new Error(body?.error || 'Création impossible.')
      }
      if (failure) throw failure
      setCreated(email.trim())
      setEmail('')
      setPassword('')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Création impossible.')
    } finally {
      setBusy(false)
    }
  }

  return <details className="guided-panel">
    <summary className="guided-panel-heading cursor-pointer"><UserPlus size={20}/> Ajouter un opérateur</summary>
    <form autoComplete="off" className="mt-4 grid max-w-xl gap-3" onSubmit={submit}>
      <label>E-mail de l’opérateur<input className="input" type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Mot de passe initial<input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={72} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <button className="guided-button guided-button-primary w-fit" disabled={busy} type="submit">{busy?'Création…':'Créer le compte opérateur'}</button>
    </form>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {created && <p role="status" className="mt-3 text-sm">Compte créé pour {created}. Transmettez ses identifiants à l’opérateur de façon privée.</p>}
  </details>
}
