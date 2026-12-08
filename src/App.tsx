import { useEffect, useState } from 'react'
import { AlertCircle, FileText, LayoutDashboard, Menu, Plus, ShieldCheck, Users, WalletCards, X } from 'lucide-react'
import IdentityEntry, { emptyIdentity, arabicValues, type Identity } from './IdentityEntry'
import GuidedRequest from './GuidedRequest'
import ServiceRegister from './ServiceRegister'
import { api } from './api'
import type { Client } from './types'

const navigation = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'demands', label: 'Demandes', icon: FileText },
  { id: 'guided', label: 'Assistant ANCFCC', icon: ShieldCheck },
  { id: 'finance', label: 'Finances', icon: WalletCards },
] as const

export default function App() {
  const [section, setSection] = useState<typeof navigation[number]['id']>('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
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

  return <div className="min-h-screen bg-cream">
    {sidebarOpen && <button aria-label="Fermer le menu" className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setSidebarOpen(false)}/>}
    <aside className={`fixed inset-y-0 left-0 z-40 w-72 bg-forest text-white transition-transform lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex h-20 items-center justify-between px-6">
        <div><p className="font-semibold">ANCFCC</p><p className="text-xs text-white/60">Agent Pro</p></div>
        <button aria-label="Fermer le menu" className="lg:hidden" onClick={() => setSidebarOpen(false)}><X size={20}/></button>
      </div>
      <nav className="space-y-1 px-3">
        {navigation.map(item => <button key={item.id} onClick={() => { setSection(item.id); setSidebarOpen(false) }}
          className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm ${section === item.id ? 'bg-white text-forest' : 'text-white/75 hover:bg-white/10'}`}>
          <item.icon size={19}/>{item.label}
        </button>)}
      </nav>
    </aside>
    <main className="lg:ml-72">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-white px-4 md:px-8">
        <button aria-label="Ouvrir le menu" className="lg:hidden" onClick={() => setSidebarOpen(true)}><Menu size={22}/></button>
        {section==='clients' && <input aria-label="Rechercher un client" className="input max-w-md" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un client…"/>}
      </header>
      <div className="space-y-4 p-4 md:p-8">
        {error && <p role="alert" className="flex gap-2 rounded-xl bg-red-50 p-4 text-red-700"><AlertCircle size={17}/>{error}</p>}
        {section==='dashboard' && <>
          <PageHeader title="Tableau de bord" subtitle={`${clients.length} fiche(s) client`} action="Nouvelle demande" onAction={()=>setSection('guided')}/>
          <ServiceRegister revision={0} mode="summary" defaultPeriod="day"/>
        </>}
        {section==='clients' && <ClientsSection clients={clients} search={search} onNew={()=>setClientModal({client:null})}
          onEdit={client=>setClientModal({client})} onDelete={client=>void deleteClient(client)}/>}
        {section==='demands' && <>
          <PageHeader title="Demandes" action="Nouvelle demande" onAction={()=>setSection('guided')}/>
          <ServiceRegister revision={0} mode="manage" defaultPeriod="all"/>
        </>}
        {section==='guided' && <GuidedRequest clients={clients}/>}
        {section==='finance' && <>
          <PageHeader title="Finances"/>
          <ServiceRegister revision={0} mode="summary" defaultPeriod="month"/>
        </>}
      </div>
    </main>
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
          <div key={client.id} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-forest text-sm font-bold text-white">{client.firstName[0]}{client.lastName[0]}</div>
              <div className="min-w-0"><h3 className="truncate font-semibold text-slate-800">{client.firstName} {client.lastName}</h3><p className="text-xs text-slate-500">CIN {client.cin || '—'}</p></div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
              <div><p className="text-xs text-slate-400">Téléphone</p><p className="mt-1 text-slate-700">{client.phone || '—'}</p></div>
              <div><p className="text-xs text-slate-400">Titre foncier</p><p className="mt-1 text-slate-700">{client.landTitle || '—'}</p></div>
            </div>
            <div className="mt-4 flex gap-4 text-sm"><button onClick={()=>onEdit(client)} className="font-semibold text-forest">Modifier</button><button onClick={()=>onDelete(client)} className="text-red-700">Supprimer</button></div>
          </div>
        ))}
      </div>
      {!filtered.length && <EmptyState icon={Users} title="Aucun client trouvé" text="Créez un dossier ou modifiez votre recherche." />}
    </div>
  )
}

function PageHeader({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return <div className="mb-7 flex items-end justify-between gap-4"><div><h1 className="text-2xl font-bold text-forest">{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>
    {action && onAction && <button onClick={onAction} className="flex h-11 items-center gap-2 rounded-xl bg-forest px-4 text-sm font-semibold text-white"><Plus size={18} /> {action}</button>}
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
