import { useEffect, useState } from 'react'
import { AlertCircle, ArrowRight, ArrowUpRight, FileText, LayoutDashboard, Map as MapIcon, CalendarDays, CarFront, Menu, Pencil, Plus, Search, ShieldCheck, Trash2, Users, WalletCards, X } from 'lucide-react'
import IdentityEntry, { emptyIdentity, arabicValues, type Identity } from './IdentityEntry'
import GuidedRequest from './GuidedRequest'
import ServiceRegister from './ServiceRegister'
import CommercialRegister from './CommercialRegister'
import {justiceRC} from './commercialRegister'
import {useRcPortalReturn} from './RcPortalReturn'
import RcOperations from './RcOperations'
import PortalOperations from './PortalOperations'
import PlateRegister from './PlateRegister'
import CashRegister from './CashRegister'
import {usePortalReturn} from './PortalReturn'
import {portalServices,type PortalService} from './portalServices'
import { StudioBrand } from './StudioVisual'
import { api } from './api'
import GuidedDialog from './GuidedDialog'
import PasswordForm from './PasswordForm'
import CreateOperator from './CreateOperator'
import type { AccountRole } from './AuthGate'
import type { Client } from './types'

const navigation = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'demands', label: 'Demandes', icon: FileText },
  { id: 'guided', label: 'Assistant ANCFCC', icon: ShieldCheck },
  { id: 'commercial', label: 'Registre du commerce', icon: FileText },
  { id: 'urbanisme', label: portalServices.urbanisme.label, icon: MapIcon },
  { id: 'ziara', label: portalServices.ziara.label, icon: CalendarDays },
  { id: 'plates', label: 'Immatriculations', icon: CarFront },
  { id: 'cash', label: 'Caisse', icon: WalletCards },
  { id: 'finance', label: 'Finances', icon: WalletCards },
] as const

export default function App({ onSignOut, role, accountId }: { onSignOut: () => void; role: AccountRole; accountId:string }) {
  const [section, setSection] = useState<Exclude<typeof navigation[number]['id'],'commercial'|PortalService>>('dashboard')
  const isAdmin = role === 'admin'
  const [financeVersion,setFinanceVersion]=useState(0)
  const rcReturn=useRcPortalReturn(accountId,()=>setFinanceVersion(n=>n+1))
  const [portalHistory,setPortalHistory]=useState<PortalService|null>(null)
  const portalReturn=usePortalReturn(accountId,portal=>{
    setPortalHistory(portal)
    setFinanceVersion(n=>n+1)
    navigate('demands')
  },!rcReturn.active)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showInternalRC,setShowInternalRC]=useState(false)
  const [showRcOperations,setShowRcOperations]=useState(false)
  const [clientModal, setClientModal] = useState<{ client: Client | null } | null>(null)
  const [clients, setClients] = useState<Client[]>([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')

  async function refreshClients() {
    try {
      setClients(await api.clients.list())
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lecture des clients impossible')
    }
  }
  useEffect(() => { void refreshClients() }, [])

  async function deleteClient(client: Client) {
    if (!window.confirm(`Supprimer la fiche de ${client.firstName} ${client.lastName} ? Les dossiers ANCFCC restent accessibles.`)) return
    try {
      await api.clients.remove(client.id)
      await refreshClients()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible')
    }
  }

  function navigate(next: typeof section) {
    if (next === 'finance' && !isAdmin) return
    setSection(next)
    setSidebarOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  return <div className="studio-app softly-grain">
    <header className="studio-top">
      <div className="studio-top-inner">
        <StudioBrand/>
        <button type="button" className="studio-menu-toggle studio-button studio-button-outline" aria-expanded={sidebarOpen} aria-controls="studio-nav"
          onClick={()=>setSidebarOpen(value=>!value)}>{sidebarOpen?<X size={18}/>:<Menu size={18}/>} Menu</button>
        <nav id="studio-nav" className={`studio-nav ${sidebarOpen?'studio-nav-open':''}`} aria-label="Navigation principale">
          {navigation.filter(item=>item.id!=='finance'||isAdmin).map(item => item.id==='commercial'
            ? <a key={item.id} href={justiceRC} target="_blank" rel="noopener noreferrer" onClick={()=>{rcReturn.opened();setSidebarOpen(false)}}><item.icon size={16} aria-hidden="true"/>{item.label}<ArrowUpRight size={13} aria-hidden="true"/></a>
            : item.id==='urbanisme'||item.id==='ziara'
            ? <a key={item.id} href={portalServices[item.id].url} target="_blank" rel="noopener noreferrer" onClick={()=>{portalReturn.opened(item.id as PortalService);setSidebarOpen(false)}}><item.icon size={16} aria-hidden="true"/>{item.label}<ArrowUpRight size={13} aria-hidden="true"/></a>
            : <button type="button" key={item.id} onClick={()=>navigate(item.id)}
              aria-current={section===item.id?'page':undefined}><item.icon size={16} aria-hidden="true"/>{item.label}</button>)}
        </nav>
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" className="studio-signout" onClick={()=>setPasswordOpen(true)}>Changer le mot de passe</button>
          <button type="button" className="studio-signout" onClick={onSignOut}>Déconnexion</button>
        </div>
      </div>
    </header>
    <main className="studio-main">
      <div key={section} className="studio-content studio-section-enter">
        {rcReturn.content}
        {portalReturn.content}
        {error && <p role="alert" className="flex gap-2 rounded-xl bg-red-50 p-4 text-red-700"><AlertCircle size={17}/>{error}</p>}
        {section==='dashboard' && <>
          <section className="studio-hero">
            <div className="studio-hero-content">
              <h1>Vos dossiers ANCFCC,<br/><em>en toute simplicité.</em></h1>
              <p>Préparez une demande, enregistrez le CPP et retrouvez vos dossiers à tout moment.</p>
            </div>
            <div className="studio-hero-actions">
              <button type="button" className="studio-action studio-action-dark" onClick={()=>navigate('guided')}>
                <span>Nouvelle demande</span><span className="studio-action-arrow"><ArrowUpRight size={18} aria-hidden="true"/></span>
              </button>
              <button type="button" className="studio-action studio-action-light" onClick={()=>navigate('demands')}>
                <span>Voir les dossiers</span><span className="studio-action-arrow"><ArrowRight size={18} aria-hidden="true"/></span>
              </button>
            </div>
          </section>
          <section className="studio-feature" aria-label="Accès rapides">

            <div className="studio-feature-links">
              <button type="button" onClick={()=>navigate('guided')}><ShieldCheck size={22}/><span>Assistant ANCFCC</span><ArrowUpRight size={19}/></button>
              <button type="button" onClick={()=>navigate('clients')}><Users size={22}/><span>Clients <small>{clients.length} {clients.length===1?'fiche':'fiches'}</small></span><ArrowUpRight size={19}/></button>
              <button type="button" onClick={()=>navigate('plates')}><CarFront size={22}/><span>Immatriculations</span><ArrowUpRight size={19}/></button>
              <button type="button" onClick={()=>navigate('cash')}><WalletCards size={22}/><span>Caisse</span><ArrowUpRight size={19}/></button>
              {isAdmin && <button type="button" onClick={()=>navigate('finance')}><WalletCards size={22}/><span>Finances</span><ArrowUpRight size={19}/></button>}
            </div>
          </section>
          {isAdmin && <><ServiceRegister revision={financeVersion} mode="summary" defaultPeriod="day"/><CreateOperator/></>}
        </>}
        {section==='clients' && <div className="studio-client-area">
          <label className="studio-search"><Search size={19} aria-hidden="true"/><input aria-label="Rechercher un client" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un client…"/></label>
          <ClientsSection clients={clients} search={search} onNew={()=>setClientModal({client:null})}
          onEdit={client=>setClientModal({client})} onDelete={client=>void deleteClient(client)}/></div>}
        {section==='demands' && <>
          <PageHeader title="Demandes" action="Nouvelle demande" onAction={()=>navigate('guided')}/>
          <ServiceRegister revision={0} mode="manage" defaultPeriod="all" adminAccountId={isAdmin?accountId:undefined}/>
          <button type="button" className="guided-button guided-button-secondary mt-4" aria-expanded={showRcOperations}
            onClick={()=>setShowRcOperations(value=>!value)}>{showRcOperations?'Masquer les opérations RC':'Opérations RC'}</button>
          {showRcOperations&&<RcOperations defaultEmail={rcReturn.defaultEmail} revision={financeVersion} isAdmin={isAdmin} onChanged={()=>setFinanceVersion(n=>n+1)}/>}
          <button type="button" className="guided-button guided-button-secondary mt-4" aria-expanded={showInternalRC}
            onClick={()=>setShowInternalRC(value=>!value)}>{showInternalRC?'Masquer les dossiers RC':'Dossiers RC déjà enregistrés'}</button>
          {showInternalRC&&<CommercialRegister clients={clients} adminAccountId={isAdmin?accountId:undefined}/>}
          {(Object.keys(portalServices) as PortalService[]).map(portal=><div key={portal} className="mt-3">
            <button type="button" className="guided-button guided-button-secondary mb-2" aria-expanded={portalHistory===portal}
             onClick={()=>setPortalHistory(old=>old===portal?null:portal)}>{portalServices[portal].history}{portalHistory===portal?' · masquer':''}</button>
            {portalHistory===portal&&<PortalOperations portal={portal} admin={isAdmin} revision={financeVersion} onChanged={()=>setFinanceVersion(n=>n+1)}/>}
          </div>)}
        </>}
        {section==='guided' && <GuidedRequest clients={clients} showSummary={isAdmin} onClientSaved={client=>setClients(old=>[client,...old])}/>}
        {section==='plates' && <PlateRegister clients={clients} isAdmin={isAdmin} onChanged={()=>setFinanceVersion(n=>n+1)}/>}
        {section==='cash' && <CashRegister/>}
        {section==='finance' && isAdmin && <>
          <PageHeader title="Finances"/>
          <ServiceRegister revision={financeVersion} mode="summary" defaultPeriod="month" financeDetails/>
        </>}
      </div>
    </main>
    {passwordOpen && <GuidedDialog title="Changer le mot de passe" onCancel={()=>setPasswordOpen(false)}>
      <div className="mt-4"><PasswordForm recovery={false} onDone={()=>setPasswordOpen(false)} onCancel={()=>setPasswordOpen(false)}/></div>
    </GuidedDialog>}
    {clientModal && <ClientModal client={clientModal.client} onClose={()=>setClientModal(null)} onCreated={async()=>{
      setClientModal(null)
      await refreshClients()
    }}/>}
  </div>
}

function ClientsSection({ clients, search, onNew, onEdit, onDelete }: { clients: Client[]; search: string; onNew: () => void; onEdit: (client: Client) => void; onDelete: (client: Client) => void }) {
  const filtered = clients.filter((c) =>
    `${c.firstName} ${c.lastName} ${c.cin} ${c.landTitle} ${c.phone}`.toLowerCase().includes(search.toLowerCase())
  )
  return (
    <div>
      <PageHeader title="Gestion des clients" subtitle={`${clients.length} dossiers clients`} action="Nouveau client" onAction={onNew} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((client) => (
          <div key={client.id} className="studio-client-card">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-forest text-sm font-bold text-white">{client.firstName[0]}{client.lastName[0]}</div>
              <div className="min-w-0"><h3 className="truncate font-semibold text-slate-800">{client.firstName} {client.lastName}</h3><p className="text-xs text-slate-500">CIN {client.cin || '—'}</p></div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
              <div><p className="text-xs text-slate-400">Téléphone</p><p className="mt-1 text-slate-700">{client.phone || '—'}</p></div>
              <div><p className="text-xs text-slate-400">Titre foncier</p><p className="mt-1 text-slate-700">{client.landTitle || '—'}</p></div>
            </div>
            <div className="studio-client-actions"><button onClick={()=>onEdit(client)} className="studio-button studio-button-outline"><Pencil size={16}/> Modifier</button><button onClick={()=>onDelete(client)} className="studio-button studio-button-danger"><Trash2 size={16}/> Supprimer</button></div>
          </div>
        ))}
      </div>
      {!filtered.length && <EmptyState icon={Users} title="Aucun client trouvé" text="Créez un dossier ou modifiez votre recherche." />}
    </div>
  )
}

function PageHeader({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return <div className="studio-page-header"><div><h1>{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>
    {action && onAction && <button onClick={onAction} className="studio-button studio-button-dark"><Plus size={17}/> {action} <ArrowRight size={16}/></button>}
  </div>
}

function EmptyState({ icon: Icon, title, text }: { icon: typeof Users; title: string; text: string }) {
  return <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center"><Icon size={28} className="mx-auto text-slate-300" /><h3 className="mt-3 font-semibold text-slate-700">{title}</h3><p className="mt-1 text-sm text-slate-400">{text}</p></div>
}

function Modal({ title, children, onClose, wide = false }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className={`max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-5">
          <h2 className="text-lg font-bold text-forest">{title}</h2><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function ClientModal({ client, onClose, onCreated }: { client: Client | null; onClose: () => void; onCreated: () => Promise<void> }) {
  const [identity,setIdentity]=useState<Identity>(client ? {first:client.firstName,last:client.lastName,cin:client.cin,address:client.address??'',firstAr:client.firstAr??null,lastAr:client.lastAr??null} : emptyIdentity)
  const {first:firstName,last:lastName,cin,address}=identity
  const [phone, setPhone] = useState(client?.phone??'')
  const [landTitle, setLandTitle] = useState(client?.landTitle??'')
  const [ocrLoading, setOcrLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!firstName.trim() || !lastName.trim()) {
      setError('Nom et prénom sont requis')
      return
    }
    setSaving(true)
    setError('')
    try {
      const values = { firstName: firstName.trim(), lastName: lastName.trim(), ...arabicValues(identity),address, cin: cin.trim(), phone: phone.trim(), landTitle: landTitle.trim() }
      if (client) await api.clients.update(client.id, values)
      else await api.clients.create(values)
      await onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer le client')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={client ? "Modifier la fiche client" : "Créer une fiche client"} onClose={onClose} wide>
      <form onSubmit={submit} className="p-6">
        {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <IdentityEntry value={identity} update={setIdentity} onScan={setOcrLoading} busy={ocrLoading||saving}/>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Téléphone"><input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} className="input" /></Field>
          <Field label="Titre foncier"><input value={landTitle} onChange={e=>setLandTitle(e.target.value)} className="input" /></Field>
        </div>
        <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-5">
          <button type="button" onClick={onClose} className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-600">Annuler</button>
          <button type="submit" disabled={saving || ocrLoading} className="h-11 rounded-xl bg-forest px-5 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 block text-xs font-medium text-slate-500">{label}</span>{children}</label>
}
