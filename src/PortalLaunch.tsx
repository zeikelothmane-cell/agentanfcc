import { ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { normalizeTitle, officeOptions } from './conservations'
import { duplicateTitle } from './titleImport'
import GuidedDialog from './GuidedDialog'
import { officialUrl, services, type AncfccService } from './ancfccServices'
import assistant from './portal-assistant.js?raw'

const portal = 'https://www.ancfcc.gov.ma'
export const embeddedFavourite = 'javascript:' + encodeURIComponent('void ' + assistant.slice(assistant.indexOf('(async')))
const loader = `(()=>{if(location.origin!=='https://www.ancfcc.gov.ma'){alert('Ouvrez le formulaire officiel depuis votre dossier.');return}if(window.__ancfccAssistant){window.__ancfccAssistant.resume();return}if(document.getElementById('ancfcc-loader'))return;const s=document.createElement('script');s.id='ancfcc-loader';s.src='https://ancfcc-agent-pro.onrender.com/portal-assistant.js?t='+Date.now();s.onload=()=>s.remove();s.onerror=()=>{s.remove();alert('Chargement impossible. Dans l’agent, copiez le favori de secours.');};document.head.append(s)})()`
export const favourite = 'javascript:' + encodeURIComponent('void '+loader)
type Title = { office: string; number: string; index: string; special: string }
type Draft = { fields: Record<string,string>; titles: Title[] }

export default function PortalLaunch({ draft, service, onChangeService }: { draft: Draft; service: AncfccService; onChangeService: () => void }) {
  const pending = useRef<{tab: Window; draft: Draft; expires: number} | null>(null)
  const [notice, setNotice] = useState('')
  const [showCode, setShowCode] = useState('')
  const [confirmation, setConfirmation] = useState<Draft | null>(null)
  useEffect(() => {
    pending.current = null
    const receive = (event: MessageEvent) => {
      const current = pending.current
      if (!current || event.origin !== portal || event.source !== current.tab ||
          event.data !== 'ancfcc:request-draft' || !event.ports[0] || Date.now() >= current.expires) return
      event.ports[0].postMessage(current.draft)
      event.ports[0].close()
      pending.current = null
      setNotice('Dossier transmis à l’onglet officiel.')
    }
    window.addEventListener('message', receive)
    return () => { pending.current = null; window.removeEventListener('message', receive) }
  }, [JSON.stringify(draft), service])
  function start() {
    if (Object.entries(draft.fields).some(([key,value]) => key !== 'TextBoxEmail' && !value.trim()) ||
        !draft.titles.length || draft.titles.some(t => !t.office.trim() || !t.number || !t.index.trim())) {
      setNotice('Complétez les noms français et arabes, la CIN, l’adresse, la conservation, le numéro et l’indice de chaque titre.')
      return
    }
    const titles = draft.titles.map(title => normalizeTitle(title, service))
    const { indices: officeIndices, specials: officeSpecialIndices } = officeOptions(service)
    const duplicate = duplicateTitle(titles)
    if (duplicate >= 0) {
      setNotice(`Le titre ${duplicate+1} est déjà présent dans le dossier. Retirez le doublon.`)
      return
    }
    for (const [i,title] of titles.entries()) {
      if (!Object.hasOwn(officeIndices,title.office)) {
        setNotice(`Titre ${i+1} — choisissez une conservation dans la liste officielle.`)
        return
      }
      if (!officeIndices[title.office].includes(title.index)) {
        setNotice(`Titre ${i+1} — choisissez un indice proposé pour ${title.office}.`)
        return
      }
      if (title.special && !officeSpecialIndices[title.office].includes(title.special)) {
        setNotice(`Titre ${i+1} — choisissez un indice spécial proposé pour ${title.office} ou « Aucun ».`)
        return
      }
    }
    if (new Set(titles.map(t => t.office)).size > 1) {
      setNotice('Préparez un dossier par conservation. Le portail verrouille la conservation après le premier titre ajouté.')
      return
    }
    setConfirmation({ ...draft, titles })
  }

  function decline() {
    setConfirmation(null)
    onChangeService()
  }

  function openOfficial(form: Draft) {
    const tab = window.open(officialUrl(service), '_blank')
    if (!tab) { setConfirmation(null); setNotice('Autorisez l’ouverture du formulaire dans un nouvel onglet.'); return }
    setConfirmation(null)
    pending.current = { tab, draft: form, expires: Date.now() + 600000 }
    setNotice('Dans le nouvel onglet, touchez le favori « Remplir ANCFCC ».')
  }
  return <div className="space-y-3">
    <details><summary>Installer le favori « Remplir ANCFCC » dans votre navigateur</summary>
      <p>Remplacez une fois l’URL de votre favori « Remplir ANCFCC » par cette adresse. Il chargera ensuite la version actuelle à chaque nouvelle ouverture du portail.</p>
      <button type="button" className="rounded-lg border p-2" onClick={async () => {
        try { await navigator.clipboard.writeText(favourite); setNotice('Adresse du favori copiée.') }
        catch { setShowCode(favourite) }
      }}>Copier l’adresse du favori</button>
      {showCode && <textarea aria-label="Adresse à copier" readOnly value={showCode} onFocus={e=>e.target.select()} />}
      <button type="button" className="ml-2 underline text-sm" onClick={async()=>{
        try { await navigator.clipboard.writeText(embeddedFavourite); setNotice('Favori de secours copié. Il faudra le recopier après les prochaines mises à jour.') }
        catch { setShowCode(embeddedFavourite) }
      }}>Copier le favori de secours</button>
    </details>
    <button type="button" className="guided-button guided-button-primary" onClick={start}>Ouvrir et préremplir le formulaire officiel <ExternalLink size={16}/></button>
    <p className="text-sm">Dans le nouvel onglet, activez le favori. Saisissez le CAPTCHA puis acceptez les mentions légales pour continuer sur le portail.</p>
    <p role="status">{notice}</p>
    {confirmation && <GuidedDialog title="Confirmer le service demandé" onCancel={decline}>
      <p>Confirmez-vous que le client a demandé le service <strong>{services[service].label}</strong> pour {confirmation.titles.length} {confirmation.titles.length === 1 ? 'titre foncier' : 'titres fonciers'} ?</p>
      <ul>{confirmation.titles.map((title, index) => <li key={index}>{[title.office, title.number, title.index, title.special].filter(Boolean).join(' / ')}</li>)}</ul>
      <div className="guided-dialog-actions">
        <button type="button" autoFocus className="guided-button guided-button-secondary" onClick={decline}>Non, changer le service</button>
        <button type="button" className="guided-button guided-button-primary" onClick={() => openOfficial(confirmation)}>Oui, ouvrir le portail</button>
      </div>
    </GuidedDialog>}
  </div>
}
