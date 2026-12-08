import { useEffect, useRef, useState } from 'react'
import { favourite, embeddedFavourite } from './PortalLaunch'

const trackingUrl = 'https://www.ancfcc.gov.ma/suivicertificatspage'
const trackingOrigin = new URL(trackingUrl).origin

export default function useCppTracking() {
  const pending = useRef<{ popup: Window; cpp: string; expires: number } | null>(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    function receive(event: MessageEvent) {
      const request = pending.current
      if (!request || event.origin !== trackingOrigin || event.source !== request.popup ||
          event.data !== 'ancfcc:request-cpp' || !event.ports[0] || Date.now() >= request.expires) return
      event.ports[0].postMessage(request.cpp)
      event.ports[0].close()
      pending.current = null
      setNotice('CPP rempli dans le formulaire officiel.')
    }
    window.addEventListener('message', receive)
    return () => { window.removeEventListener('message', receive); pending.current = null }
  }, [])

  function follow(cpp: string) {
    const popup = window.open(trackingUrl, '_blank')
    if (!popup) { setNotice('Autorisez l’ouverture du suivi dans un nouvel onglet.'); return }
    pending.current = { popup, cpp, expires: Date.now() + 600_000 }
    setNotice('Dans l’onglet officiel, activez le favori « Remplir ANCFCC » pour saisir le CPP.')
    void navigator.clipboard?.writeText(cpp).catch(() => {})
  }
  return { follow, notice }
}

export function TrackingFavourite() {
  const [copied, setCopied] = useState('')
  const [code, setCode] = useState('')
  async function copy(value: string) {
    setCopied('')
    try { await navigator.clipboard.writeText(value); setCopied('Adresse du favori copiée.') }
    catch { setCode(value) }
  }
  return <details className="text-sm">
    <summary>Configurer le favori « Remplir ANCFCC »</summary>
    <p className="my-2">Dans les propriétés du favori, remplacez son adresse par la version copiée ci-dessous.</p>
    <button className="mr-3 underline" type="button" onClick={()=>void copy(favourite)}>Copier l’adresse du favori</button>
    <button className="underline" type="button" onClick={()=>void copy(embeddedFavourite)}>Copier le favori de secours</button>
    {code && <textarea aria-label="Adresse du favori" className="input" readOnly value={code} onFocus={e=>e.target.select()}/>}
    {copied && <p role="status">{copied}</p>}
  </details>
}
