import { ArrowDown, ArrowUpRight, FileCheck2, FolderOpen, Map, Plus, Ruler, Ticket } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { StudioBrand } from './StudioVisual'
import { services, serviceOptions } from './ancfccServices'

const serviceIcons = { property: FileCheck2, plan: Map, area: Ruler }
const questions = [
  ['Quels services puis-je préparer ?', 'Le certificat de propriété, le plan cadastral et le calcul de contenance sont disponibles dans l’Assistant ANCFCC.'],
  ['Comment retrouver un dossier ?', 'Ouvrez l’onglet Demandes et utilisez le bouton Suivre CPP de la fiche concernée.'],
  ['Puis-je demander plusieurs documents pour le même titre ?', 'Oui. Le même titre peut être utilisé pour des services différents. L’agent signale un doublon lorsque le titre et le service ont déjà été enregistrés le même jour.'],
]

export default function SoftlyLanding({ children }: { children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!page.current || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const elements = Array.from(page.current.querySelectorAll('[data-soft-reveal]'))
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('softly-before-reveal')
          observer.unobserve(entry.target)
        }
      }
    }, { threshold: .1 })
    for (const element of elements) {
      element.classList.add('softly-before-reveal')
      observer.observe(element)
    }
    return () => {
      observer.disconnect()
      for (const element of elements) element.classList.remove('softly-before-reveal')
    }
  }, [])

  return <div className="softly-landing softly-grain" ref={page}>
    <header className="softly-nav">
      <StudioBrand/>
      <nav aria-label="Navigation de la page">
        <a href="#services">Services</a>
        <a href="#parcours">Parcours</a>
        <a href="#aide">Aide</a>
      </nav>
      <a href="#connexion" className="softly-button softly-dark">Connexion <ArrowUpRight size={16} aria-hidden="true"/></a>
    </header>
    <main className="softly-main">
      <section className="softly-hero">
        <span className="softly-blob softly-blob-peach" aria-hidden="true"/>
        <span className="softly-blob softly-blob-lavender" aria-hidden="true"/>
        <h1>Gérez vos dossiers<br/> <em>en toute simplicité.</em></h1>
        <p>Préparez vos demandes ANCFCC et retrouvez vos dossiers grâce à leur code de suivi CPP.</p>
        <div className="softly-actions">
          <a href="#connexion" className="softly-button softly-coral">Ouvrir mon espace <ArrowUpRight size={18} aria-hidden="true"/></a>
          <a href="#services" className="softly-button softly-white">Voir les services <ArrowDown size={16} aria-hidden="true"/></a>
        </div>
      </section>
      <section id="services" className="softly-section softly-reveal" data-soft-reveal>
        <h2>Les services disponibles</h2>
        <ul className="softly-service-strip" aria-label="Services ANCFCC" tabIndex={0}>
          {serviceOptions.map(service => {
            const Icon = serviceIcons[service]
            return <li key={service} data-soft-service={service}>
              <span className="softly-service-icon"><Icon size={22} strokeWidth={1.65} aria-hidden="true"/></span>
              <span className="softly-tariff">{services[service].fee} DH · Tarif ANCFCC</span>
              <h3>{services[service].label}</h3>
            </li>
          })}
        </ul>
      </section>
      <section id="parcours" className="softly-section softly-preview softly-reveal" data-soft-reveal>
        <h2>Du titre foncier au <em>suivi CPP.</em></h2>
        <div className="softly-phones" aria-label="Aperçu illustré du parcours">
          <article className="softly-phone softly-phone-first">
            <span className="softly-phone-icon"><Map size={25} aria-hidden="true"/></span>
            <h3>Titres fonciers</h3>
            <p>Conservation</p><p>Numéro du titre</p><p>Indice</p>
          </article>
          <article className="softly-phone softly-phone-center">
            <span className="softly-phone-icon"><Ticket size={25} aria-hidden="true"/></span>
            <h3>Code de suivi</h3>
            <p>Enregistrez le CPP après le paiement.</p>
            <a href="#connexion" className="softly-button softly-coral">Suivre mes dossiers <ArrowUpRight size={16} aria-hidden="true"/></a>
          </article>
          <article className="softly-phone softly-phone-last">
            <span className="softly-phone-icon"><FolderOpen size={25} aria-hidden="true"/></span>
            <h3>Demandes</h3>
            <p>Client et téléphone</p><p>Service demandé</p><p>Frais de service</p>
          </article>
        </div>
      </section>
      <section className="softly-section softly-reveal" data-soft-reveal>
        <h2>Les bons réflexes</h2>
        <div className="softly-notes">
          <article><h3>Vérifiez les références</h3><p>La confirmation récapitule le service et les titres avant l’ouverture du portail officiel.</p><span>Avant la demande</span></article>
          <article><h3>Gardez le code de suivi</h3><p>Après le paiement, enregistrez le CPP pour retrouver le dossier dans l’onglet Demandes.</p><span>Après le paiement</span></article>
        </div>
      </section>
      <section id="aide" className="softly-section softly-faq softly-reveal" data-soft-reveal>
        <h2>Questions fréquentes</h2>
        {questions.map(([question, answer]) => <details key={question}>
          <summary>{question} <Plus size={19} aria-hidden="true"/></summary>
          <div className="softly-faq-body"><p>{answer}</p></div>
        </details>)}
      </section>
      <section id="connexion" aria-labelledby="login-title" className="softly-section softly-login softly-reveal" data-soft-reveal>
        <span className="softly-blob softly-blob-peach" aria-hidden="true"/>
        <span className="softly-blob softly-blob-lavender" aria-hidden="true"/>
        {children}
      </section>
    </main>
  </div>
}
