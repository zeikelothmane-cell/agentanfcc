import { useState } from 'react'
import { supabase } from './session'

export const passwordRule = 'Au moins 12 caractères, avec une majuscule, une minuscule, un chiffre et un symbole.'

export function validPassword(value: string) {
  return Array.from(value).length >= 12 && new TextEncoder().encode(value).length <= 72 &&
    /\p{Lu}/u.test(value) && /\p{Ll}/u.test(value) && /\p{Nd}/u.test(value) && /[\p{P}\p{S}]/u.test(value)
}

export default function PasswordForm({ recovery, onDone, onCancel }: {
  recovery: boolean
  onDone: () => void
  onCancel?: () => void
}) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const client = supabase
    if (!client || saving || saved) return
    if (!validPassword(password)) { setError(passwordRule); return }
    if (password !== confirmation) { setError('Les deux mots de passe doivent être identiques.'); return }
    if (!recovery && current === password) { setError('Choisissez un mot de passe différent de l’actuel.'); return }
    setSaving(true)
    setError('')
    try {
      const { error: failure } = await client.auth.updateUser({
        password,
        ...(recovery ? {} : { current_password: current }),
      })
      if (failure) {
        if (failure.code === 'same_password') setError('Choisissez un mot de passe différent de l’actuel.')
        else if (failure.code === 'weak_password') setError('Ce mot de passe est trop faible. Essayez une phrase de passe plus longue.')
        else if (failure.code === 'reauthentication_needed' || failure.code === 'session_not_found') {
          setError('Reconnectez-vous, puis réessayez.')
        } else if (!recovery && (failure.code === 'invalid_credentials' || failure.code === 'invalid_current_password')) {
          setError('Le mot de passe actuel est incorrect.')
        } else setError('Le mot de passe n’a pas pu être changé. Réessayez ou demandez un nouveau lien.')
        return
      }
      setSaved(true)
      setCurrent('')
      setPassword('')
      setConfirmation('')
      const { error: signOutError } = await client.auth.signOut({ scope: 'global' })
      if (signOutError) {
        setError('Mot de passe modifié. La déconnexion des autres sessions n’a pas pu être confirmée.')
        return
      }
      onDone()
    } catch {
      setError('L’opération n’a pas pu être confirmée. Réessayez de vous connecter.')
    } finally {
      setSaving(false)
    }
  }

  return <form onSubmit={submit} className="grid gap-3">
    {!recovery && <label>Mot de passe actuel
      <input className="input" type="password" required autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)} disabled={saving||saved}/>
    </label>}
    <label>Nouveau mot de passe
      <input className="input" type="password" required autoComplete="new-password" minLength={12} maxLength={72} aria-describedby="password-guidance" value={password} onChange={e=>setPassword(e.target.value)} disabled={saving||saved}/>
    </label>
    <p id="password-guidance" className="text-sm text-stone-600">{passwordRule} Limite de 72 octets.</p>
    <label>Confirmer le nouveau mot de passe
      <input className="input" type="password" required autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={saving||saved}/>
    </label>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2">
      {onCancel && <button type="button" className="softly-button softly-white" onClick={onCancel} disabled={saving}>Annuler</button>}
      <button type="submit" className="softly-button softly-dark" disabled={saving||saved}>{saving?'Enregistrement…':'Enregistrer le mot de passe'}</button>
    </div>
  </form>
}
