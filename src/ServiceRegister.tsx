import { ArrowUpRight, CalendarDays, FileCheck2, FolderOpen, Layers3, Map as MapIcon, Pencil, Phone, Ruler, Ticket, Trash2, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { amount, businessDate, normalizeCpp, normalizePhone, serviceOptions, services, type AncfccService } from './ancfccServices'
import { supabase } from './session'
import { titleKey } from './titleImport'
import useCppTracking, { TrackingFavourite } from './CppTracking'
import CustomerFollowUp from './CustomerFollowUp'
import WhatsAppDelivery from './WhatsAppDelivery'
import FinanceDetails, {financeLabel, type FinanceService} from './FinanceDetails'
import DepositTicketDialog from './DepositTicketDialog'
import {ancfccDepositTicket} from './depositTicket'
import {customerFollowUpFields,whatsappNumber,type CustomerFollowUp as FollowUp,type PaymentStatus,type DeliveryChannel} from './customerDelivery'

type Entry = {
  id: string
  owner_id?: string
  operator_name?: string
  total_count?: number
  business_date: string
  first_name: string
  last_name: string
  phone: string
  cpp: string
  service: AncfccService
  title_keys: string[]
  service_fee: number
  customer_payment_status: PaymentStatus|null
  customer_due: number|null
  delivery_channel: DeliveryChannel|null
  whatsapp_sent_at: string|null
}
type Summary = { period: string; service: FinanceService; dossiers: number; fees: number }
type Period = 'all' | 'day' | 'month' | 'year'
const pageSize = 25
const dossierIcons = { property: FileCheck2, plan: MapIcon, area: Ruler }
const financialServices=[...serviceOptions,'commercial_register','urbanisme','ziara','immatriculation'] as const
const dossierDate = new Intl.DateTimeFormat('fr-MA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

function titleLabel(key: string) {
  try {
    const parts: unknown = JSON.parse(key)
    if (Array.isArray(parts)) return parts.filter(Boolean).join(' / ')
  } catch {
    return key
  }
  return key
}

function DossierCard({ entry, deleting, readOnly, canDelete, onFollow, onEdit, onRemove, onShare, onTicket }: {
  entry: Entry; deleting: boolean; readOnly: boolean; canDelete: boolean; onFollow: () => void; onEdit: () => void; onRemove: () => void; onShare: () => void; onTicket: () => void
}) {
  const name = [entry.first_name, entry.last_name].filter(Boolean).join(' ')
  const initials = [entry.first_name, entry.last_name].map(value => Array.from(value.trim())[0]).join('').toUpperCase()
  const Icon = dossierIcons[entry.service]
  const date = dossierDate.format(new Date(entry.business_date + 'T00:00:00Z'))
  return <li className="dossier-card">
    <article aria-label={name}>
      <header className="dossier-card-header">
        <span className="dossier-avatar" aria-hidden="true">{initials}</span>
        <div className="min-w-0">
          {entry.operator_name&&<p className="mb-1 break-words text-xs text-slate-700">Enregistré par : <strong>{entry.operator_name}</strong></p>}
          <h3 className="dossier-name">{name}</h3>
          <p className="dossier-service"><Icon size={16} aria-hidden="true"/> {services[entry.service].label}</p>
        </div>
      </header>
      <div className="dossier-cpp">
        <Ticket size={19} aria-hidden="true"/>
        <div className="min-w-0"><span>Code de suivi CPP</span><strong>{entry.cpp}</strong></div>
      </div>
      <dl className="dossier-data">
        <div><dt><Phone size={15} aria-hidden="true"/> Téléphone</dt><dd><a href={'tel:' + entry.phone}>{entry.phone}</a></dd></div>
        <div><dt><CalendarDays size={15} aria-hidden="true"/> Date</dt><dd><time dateTime={entry.business_date}>{date}</time></dd></div>
        <div><dt><Wallet size={15} aria-hidden="true"/> Frais de service</dt><dd>{amount(entry.service_fee)}</dd></div>
        {entry.title_keys.length > 0 && <div className="dossier-titles">
          <dt><Layers3 size={15} aria-hidden="true"/> Titres fonciers</dt>
          <dd><ul>{entry.title_keys.map(key => <li key={key}>{titleLabel(key)}</li>)}</ul></dd>
        </div>}
      </dl>
      {(entry.customer_payment_status||entry.delivery_channel)&&<div className="flex flex-wrap gap-2 px-4 pb-3 text-xs font-medium">
        {entry.customer_payment_status==='on_account'&&entry.customer_due!==null&&<span className="rounded-lg bg-amber-100 px-2 py-1 text-amber-900">À encaisser : {amount(Number(entry.customer_due))}</span>}
        {entry.customer_payment_status==='paid'&&<span className="rounded-lg bg-emerald-100 px-2 py-1 text-emerald-900">Encaissé</span>}
        {entry.delivery_channel==='pickup'&&<span className="rounded-lg bg-slate-100 px-2 py-1">Retrait sur place</span>}
        {entry.delivery_channel==='whatsapp'&&<span className="rounded-lg bg-emerald-100 px-2 py-1 text-emerald-900">{entry.whatsapp_sent_at?'WhatsApp · envoyé':'À envoyer par WhatsApp'}</span>}
      </div>}
      <footer className="dossier-actions">
        <button type="button" className="dossier-follow" onClick={onFollow}>Suivre CPP <ArrowUpRight size={17} aria-hidden="true"/></button>
        {!readOnly&&entry.delivery_channel==='whatsapp'&&!entry.whatsapp_sent_at&&<button type="button" className="dossier-edit" onClick={onShare}>Préparer WhatsApp</button>}
        <button type="button" className="dossier-edit" onClick={onTicket}>Ticket de dépôt</button>
        {!readOnly&&<button type="button" className="dossier-edit" onClick={onEdit}><Pencil size={15} aria-hidden="true"/> Modifier</button>}
        {canDelete&&<button type="button" className="dossier-remove" disabled={deleting} onClick={onRemove} aria-label={'Supprimer le dossier de ' + name} title="Supprimer">
          <Trash2 size={16} aria-hidden="true"/>
        </button>}
      </footer>
    </article>
  </li>
}

function dateRange(date: string, period: Period) {
  const [year, month, day] = date.split('-').map(Number)
  const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10)
  if (period === 'year') return [iso(year, 1, 1), iso(year + 1, 1, 1)]
  if (period === 'month') return [iso(year, month, 1), iso(year, month + 1, 1)]
  return [date, iso(year, month, day + 1)]
}

export default function ServiceRegister({ revision, mode = 'history', defaultPeriod = 'day', financeDetails = false, adminAccountId }: {
  revision: number; mode?: 'history' | 'manage' | 'summary'; defaultPeriod?: Period; financeDetails?: boolean; adminAccountId?: string
}) {
  const [date, setDate] = useState(businessDate)
  const [period, setPeriod] = useState<Period>(defaultPeriod)
  const [page, setPage] = useState(0)
  const [financeService,setFinanceService]=useState<FinanceService|null>(null)
  const [financeStart,financeEnd]=dateRange(date,period)
  const [filter, setFilter] = useState<'all'|'due'|'whatsapp'>('all')
  const [sharing,setSharing] = useState<Entry|null>(null)
  const [ticket,setTicket]=useState<Entry|null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [summary, setSummary] = useState<Summary[]>([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState(false)
  const [total, setTotal] = useState(0)
  const [change, setChange] = useState(0)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const { follow, notice } = useCppTracking()

  useEffect(() => {
    if (!supabase || !date) return
    let active = true
    setBusy(true)
    setError(false)
    const [start, end] = dateRange(date, period)
    let query = supabase.from('ancfcc_service_register')
      .select('id,business_date,first_name,last_name,phone,cpp,service,service_fee,title_keys,customer_payment_status,customer_due,delivery_channel,whatsapp_sent_at', { count: 'exact' })
    if (mode==='manage'&&filter==='due') query=query.eq('customer_payment_status','on_account')
    if (mode==='manage'&&filter==='whatsapp') query=query.eq('delivery_channel','whatsapp').is('whatsapp_sent_at',null)
    if (period !== 'all') query = query.gte('business_date', start).lt('business_date', end)
    const history = mode === 'summary' ? Promise.resolve(null)
      : mode === 'manage' && adminAccountId
      ? supabase.rpc('admin_team_dossiers', {p_start:period==='all'?null:start,p_end:period==='all'?null:end,p_filter:filter,p_offset:page*pageSize})
      : query
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1)
    const stats = mode === 'manage' ? Promise.resolve(null) : supabase.rpc('ancfcc_service_summary', {
      period_start: start, period_end: end, period_grouping: period === 'year' ? 'month' : 'day',
    })
    void Promise.all([history, stats]).then(([rows, aggregates]) => {
      if (!active) return
      if (rows?.error || aggregates?.error) { setError(true); return }
      const grouped = ((aggregates?.data ?? []) as Summary[]).filter(row=>mode==='summary'||serviceOptions.some(service=>service===row.service))
      const result=(rows?.data ?? []) as Entry[]
      const count = rows?.count ?? (mode==='manage'&&adminAccountId ? Number(result[0]?.total_count??0) : grouped.reduce((sum, row) => sum + Number(row.dossiers), 0))
      if (page > 0 && page * pageSize >= count) {
        setPage(Math.max(0, Math.ceil(count / pageSize) - 1))
        return
      }
      setEntries(result)
      setSummary(grouped)
      setTotal(count)
    }).catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [date, period, page, revision, change, mode, filter, adminAccountId])

  async function remove(entry: Entry) {
    if (!supabase || !adminAccountId || !entry.owner_id || deleting || !window.confirm(`Supprimer définitivement le dossier CPP ${entry.cpp} et retirer les frais associés de l’historique de l’agent ? La demande officielle n’est pas annulée.`)) return
    setDeleting(true)
    setActionError('')
    setActionNotice('')
    try {
      const { data, error } = await supabase.rpc('admin_delete_ancfcc_dossier', {
        p_id: entry.id, p_owner_id: entry.owner_id, p_cpp: entry.cpp,
      })
      if (error || data !== true) throw new Error('Suppression du dossier impossible.')
      setActionNotice('Dossier supprimé de l’agent.')
      setChange(value => value + 1)
    } catch {
      setActionError('Suppression du dossier impossible.')
    } finally {
      setDeleting(false)
    }
  }

  async function markWhatsAppSent(entry:Entry){
    if(!supabase)return false
    const at=new Date().toISOString()
    const {data,error}=await supabase.from('ancfcc_service_register').update({whatsapp_sent_at:at})
      .eq('id',entry.id).eq('delivery_channel','whatsapp').eq('phone',entry.phone).eq('service',entry.service)
      .is('whatsapp_sent_at',null).select('id').maybeSingle()
    if(error||!data)return false
    setSharing(old=>old?.id===entry.id?{...old,whatsapp_sent_at:at}:old)
    setChange(old=>old+1)
    return true
  }

  const fees = summary.reduce((sum, row) => sum + Math.round(Number(row.fees) * 100), 0) / 100
  const byPeriod = new Map<string, { count: number; cents: number }>()
  for (const row of summary) {
    const current = byPeriod.get(row.period) ?? { count: 0, cents: 0 }
    current.count += Number(row.dossiers)
    current.cents += Math.round(Number(row.fees) * 100)
    byPeriod.set(row.period, current)
  }
  return <section className={mode === 'manage' ? 'dossier-register' : 'space-y-3 rounded-2xl bg-white p-5'}>
    <div className={mode === 'manage' ? 'dossier-toolbar' : 'space-y-3'}>
    <h2 className="text-lg font-bold">{mode==='manage' ? 'Dossiers enregistrés' : 'Historique et frais de service'}</h2>
    {mode==='manage' && <TrackingFavourite/>}
    {mode==='manage' && adminAccountId && <p className="text-sm text-slate-600">Tous les dossiers de l’équipe. Les dossiers d’un autre opérateur sont en lecture seule.</p>}
    {mode==='manage' && <label>Suivi client<select className="input" value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setPage(0)}}>
      <option value="all">Tous les dossiers</option><option value="due">À encaisser</option><option value="whatsapp">WhatsApp à envoyer</option>
    </select></label>}
    {notice && <p role="status">{notice}</p>}
    {actionError && <p role="alert">{actionError}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Période<select className="input" value={period} onChange={e => { setPeriod(e.target.value as Period); setPage(0) }}>
        {mode==='manage' && <option value="all">Toutes les dates</option>}<option value="day">Jour</option><option value="month">Mois</option><option value="year">Année</option>
      </select></label>
      {period!=='all' && <label>Date de référence<input className="input" type="date" min="2000-01-01" max="9998-12-31" value={date} onChange={e => {
        if (e.target.value && e.target.validity.valid) { setDate(e.target.value); setPage(0) }
      }}/></label>}
    </div>
    </div>
    {busy ? <p role="status">Chargement…</p> : error ? <p role="alert">L’historique est indisponible.</p> : <>
      {mode==='manage' ? <>
        <p className="dossier-count">{total} {total===1 ? 'dossier' : 'dossiers'}</p>
        {!adminAccountId&&<p className="text-sm text-slate-600">Pour supprimer un dossier, transmets son CPP à l’administrateur.</p>}
      </> : <>
        <dl className="studio-metrics">
          <div><dt>Opérations enregistrées</dt><dd>{total}</dd></div>
          <div><dt>Frais de service facturés</dt><dd>{amount(fees)}</dd></div>
        </dl>
        <ul className="studio-breakdown">{financialServices.filter(service=>mode==='summary'||serviceOptions.some(ancfcc=>ancfcc===service)).map(service => {
          const Icon = service==='commercial_register'||service==='urbanisme'||service==='ziara'||service==='immatriculation'?FileCheck2:dossierIcons[service]
          const label = financeLabel(service)
          const serviceRows=summary.filter(row => row.service === service)
          const count=serviceRows.reduce((sum,row)=>sum+Number(row.dossiers),0)
          const subtotal=serviceRows.reduce((sum,row)=>sum+Math.round(Number(row.fees)*100),0)/100
          return <li key={service}><Icon size={17} aria-hidden="true"/><span>{label}</span><strong>{count} · {amount(subtotal)}</strong>
            {financeDetails && count>0 && <button type="button" className="text-sm font-semibold underline" aria-label={'Voir le détail : '+label} aria-pressed={financeService===service} onClick={()=>setFinanceService(financeService===service?null:service)}>Détail</button>}</li>
        })}</ul>
      </>}
      {period !== 'day' && byPeriod.size > 0 && <table className="w-full text-left text-sm">
        <thead><tr><th>{period === 'year' ? 'Mois' : 'Jour'}</th><th>Dossiers</th><th>Frais de service</th></tr></thead>
        <tbody>{[...byPeriod].map(([key, value]) => <tr key={key} className="border-t"><td>{period === 'year' ? key.slice(0, 7) : key}</td><td>{value.count}</td><td>{amount(value.cents / 100)}</td></tr>)}</tbody>
      </table>}
      {mode==='manage' && (entries.length > 0 ? <ul className="dossier-grid">
        {entries.map(entry => <DossierCard key={entry.id} entry={entry} deleting={deleting} canDelete={!!adminAccountId&&!!entry.owner_id} readOnly={!!adminAccountId&&entry.owner_id!==adminAccountId}
          onFollow={()=>follow(entry.cpp)} onEdit={()=>setEditing(entry)} onRemove={()=>void remove(entry)} onShare={()=>setSharing(entry)} onTicket={()=>setTicket(entry)}/>)}
      </ul> : <div className="dossier-empty">
        <FolderOpen size={26} aria-hidden="true"/>
        <h3>Aucun dossier sur cette période</h3>
      </div>)}
      {mode==='history' && entries.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr>{['Date', 'Client', 'Téléphone', 'Service', 'CPP', 'Frais de service'].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead>
        <tbody>{entries.map(entry => <tr key={entry.id} className="border-t">
          <td className="p-2">{entry.business_date}</td><td className="p-2">{entry.first_name} {entry.last_name}</td>
          <td className="p-2">{entry.phone}</td><td className="p-2">{services[entry.service].label}</td>
          <td className="p-2">{entry.cpp}</td><td className="p-2">{amount(entry.service_fee)}</td>
        </tr>)}</tbody>
      </table></div>}
      {financeDetails&&<FinanceDetails key={financeStart+':'+financeEnd+':'+financeService} start={financeStart} end={financeEnd} service={financeService} revision={revision} onClear={()=>setFinanceService(null)}/>}
      {mode!=='summary'&&(page > 0 || total > pageSize) && <div className="flex gap-4">
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Précédent</button>
        <button type="button" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>Suivant</button>
      </div>}
    </>}
    {actionNotice&&<p role="status">{actionNotice}</p>}
    {ticket&&<DepositTicketDialog ticket={ancfccDepositTicket(ticket)} close={()=>setTicket(null)}/>}
    {sharing&&<WhatsAppDelivery name={sharing.first_name+' '+sharing.last_name} phone={sharing.phone} service={sharing.service}
      sent={!!sharing.whatsapp_sent_at} onClose={()=>setSharing(null)} onConfirmSent={()=>markWhatsAppSent(sharing)}/>}
    {editing && <EditDossier entry={editing} close={()=>setEditing(null)} saved={()=>{
      setEditing(null)
      setChange(value=>value+1)
    }}/>}
  </section>
}

function EditDossier({ entry, close, saved }: { entry: Entry; close: () => void; saved: () => void }) {
  const [values, setValues] = useState(entry)
  const [titles, setTitles] = useState(() => entry.title_keys.map(key => {
    try { return (JSON.parse(key) as string[]).join(' / ') }
    catch { return key }
  }).join('\n'))
  const [fee, setFee] = useState(String(entry.service_fee))
  const [customer,setCustomer]=useState<FollowUp>({payment:entry.customer_payment_status||'',due:entry.customer_due===null?'':String(entry.customer_due),delivery:entry.delivery_channel||''})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || busy) return
    const phone = normalizePhone(values.phone)
    const cpp = normalizeCpp(values.cpp)
    const price = fee.trim().replace(',', '.')
    const lines = titles.split(/\r?\n/).filter(line => line.trim())
      .map(line => line.split('/').map(field => field.trim()))
    if (!values.first_name.trim() || !values.last_name.trim() || !cpp || !/^\+?[0-9]{8,15}$/.test(phone) || !/^\d{1,8}(\.\d{1,2})?$/.test(price)) {
      setError('Vérifiez le nom, le prénom, le téléphone, le CPP et les frais.')
      return
    }
    if (!lines.length || lines.some(([office, number, index], i) => lines[i].length > 4 || !office || !/^\d+$/.test(number ?? '') || !index)) {
      setError('Saisissez un titre par ligne au format bureau / numéro / indice / indice spécial.')
      return
    }
    const keys = lines.map(([office, number, index, special = '']) => titleKey({ office, number, index, special }))
    if (new Set(keys).size !== keys.length) { setError('Un titre apparaît plusieurs fois dans ce dossier.'); return }
    let followUp:ReturnType<typeof customerFollowUpFields>
    try{followUp=customerFollowUpFields(customer)}catch(e){setError((e as Error).message);return}
    if(customer.delivery==='whatsapp'&&!whatsappNumber(phone)){setError('Vérifiez le numéro WhatsApp.');return}
    setBusy(true)
    setError('')
    try {
      const { data, error } = await supabase.from('ancfcc_service_register').update({
        first_name: values.first_name.trim(), last_name: values.last_name.trim(), phone, cpp,
        service: values.service, service_fee: Number(price), title_keys: keys,
        ...followUp,
        ...(customer.delivery!=='whatsapp'||phone!==entry.phone||values.service!==entry.service?{whatsapp_sent_at:null}:{}),
      }).eq('id', entry.id).select('id').maybeSingle()
      if (error?.code === '23505') { setError('Un titre est déjà enregistré pour ce service à la date du dossier.'); return }
      if (error || !data) throw new Error()
      saved()
    } catch { setError('Modification du dossier impossible.') }
    finally { setBusy(false) }
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4">
    <form role="dialog" aria-modal="true" aria-label="Modifier la demande" className="max-h-[90vh] w-full max-w-xl space-y-3 overflow-auto rounded-2xl bg-white p-5" onSubmit={submit}>
      <h3 className="text-lg font-bold">Modifier la demande</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {([['last_name','Nom'],['first_name','Prénom'],['phone','Téléphone'],['cpp','CPP']] as const).map(([key,label])=>
          <label key={key}>{label}<input className="input" required maxLength={key==='cpp' ? 100 : 120} value={values[key]} onChange={e=>setValues({...values,[key]:e.target.value})}/></label>)}
        <label>Service<select className="input" value={values.service} onChange={e=>setValues({...values,service:e.target.value as AncfccService})}>
          {serviceOptions.map(service=><option key={service} value={service}>{services[service].label}</option>)}
        </select></label>
        <label>Frais de service (DH)<input className="input" required inputMode="decimal" value={fee} onChange={e=>setFee(e.target.value)}/></label>
      </div>
      <CustomerFollowUp value={customer} update={setCustomer} disabled={busy}/>
      <label>Titres fonciers<textarea className="input" rows={4} required value={titles} onChange={e=>setTitles(e.target.value)}/></label>
      <p className="text-xs text-slate-600">Une ligne par titre. Bureau / numéro / indice / indice spécial (facultatif).</p>
      {error && <p role="alert">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" disabled={busy} onClick={close}>Annuler</button>
        <button type="submit" disabled={busy} className="rounded-lg bg-forest px-4 py-2 text-white">{busy?'Enregistrement…':'Enregistrer'}</button>
      </div>
    </form>
  </div>
}
