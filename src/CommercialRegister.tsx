import { CalendarDays, FolderOpen, Landmark, Pencil, Ticket, User } from 'lucide-react'
import {useEffect,useRef,useState} from 'react'
import {supabase} from './session'
import CustomerFollowUp from './CustomerFollowUp'
import WhatsAppDelivery from './WhatsAppDelivery'
import DepositTicketDialog from './DepositTicketDialog'
import {amount} from './ancfccServices'
import {emptyRC,editRC,justiceRC,justiceRCPdf,ompicRC,rcPayload,rcStatuses,type RCDraft,type RCRow,type RCStatus} from './commercialRegister'
import type {Client} from './types'

import RcDossierCard from './RcDossierCard'

type CardRow=RCRow&{owner_id?:string;operator_name?:string;total_count?:number}
const rcDate=new Intl.DateTimeFormat('fr-MA',{dateStyle:'long',timeZone:'Africa/Casablanca'})

export default function CommercialRegister({clients,adminAccountId}:{clients:Client[];adminAccountId?:string}){
 const [rows,setRows]=useState<CardRow[]>([])
 const [form,setForm]=useState<RCDraft>(emptyRC)
 const [edited,setEdited]=useState<RCRow|null>(null)
 const [sharing,setSharing]=useState<RCRow|null>(null)
 const [ticket,setTicket]=useState<RCRow|null>(null)
 const [status,setStatus]=useState('')
 const [failure,setFailure]=useState('')
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const submitting=useRef(false)
 const [filter,setFilter]=useState<'all'|'pending'|'due'|'whatsapp'>('all')
 const [page,setPage]=useState(0)
 const [count,setCount]=useState(0)
 const [rev,setRev]=useState(0)
 const formRef=useRef<HTMLFormElement>(null)
 useEffect(()=>{
  if(!supabase){setLoading(false);return}
  let active=true
  setLoading(true);setFailure('');setRows([])
  let q=supabase.from('commercial_register_cases').select('*',{count:'exact'})
  if(filter==='due')q=q.eq('customer_payment_status','on_account')
  if(filter==='pending')q=q.neq('stage','ready')
  if(filter==='whatsapp')q=q.eq('stage','ready').eq('delivery_channel','whatsapp').is('whatsapp_sent_at',null)
  const query=adminAccountId?supabase.rpc('admin_rc_case_cards',{p_filter:filter,p_offset:page*20})
   :q.order('updated_at',{ascending:false}).order('id').range(page*20,page*20+19)
  void Promise.resolve(query).then(({data,error,count})=>{
   if(!active)return
   if(error)setFailure('La liste des dossiers RC n’a pas pu être chargée.')
   else{
    const result=(data??[]) as CardRow[]
    if(page>0&&!result.length){setPage(page-1);return}
    setRows(result);setCount(adminAccountId?Number(result[0]?.total_count??0):count||0)
   }
   setLoading(false)
  }).catch(()=>{if(active){setFailure('La liste des dossiers RC n’a pas pu être chargée.');setLoading(false)}})
  return()=>{active=false}
 },[filter,rev,page,adminAccountId])
 function set(key:keyof RCDraft,value:string){setForm(old=>({...old,[key]:value}))}
 function selectClient(id:string){
  const c=clients.find(x=>x.id===id)
  setForm(old=>({...old,clientId:id,first:c?.firstName||'',last:c?.lastName||'',phone:c?.phone||'',email:''}))
 }
 function reset(){setForm(emptyRC);setEdited(null);setStatus('');setFailure('')}
 function startEdit(row:RCRow){setEdited(row);setForm(editRC(row));setStatus('');setFailure('');formRef.current?.scrollIntoView({block:'start'})}
 async function submit(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||submitting.current)return
  setStatus('');setFailure('')
  let data:ReturnType<typeof rcPayload>
  try{data=rcPayload(form)}catch(e){setFailure((e as Error).message);return}
  submitting.current=true;setBusy(true)
  try{
   const resetDelivery=data.delivery_channel!=='whatsapp'||data.phone!==edited?.phone||data.request_code!==edited?.request_code||data.rc_number!==edited?.rc_number||data.stage!=='ready'
   const result=edited
     ? await supabase.from('commercial_register_cases').update({...data,updated_at:new Date().toISOString(),...(resetDelivery?{whatsapp_sent_at:null}:{})}).eq('id',edited.id).select('id').maybeSingle()
     : await supabase.from('commercial_register_cases').insert(data).select('id').single()
   if(result.error||!result.data)throw new Error()
   reset();setPage(0);setRev(x=>x+1);setStatus('Dossier RC enregistré dans l’agent. Rien n’a été transmis au portail.')
  }catch{setFailure('Enregistrement impossible. Les informations saisies sont conservées.')}
  finally {submitting.current=false;setBusy(false)}
 }
 async function markSent(row:RCRow){
  if(!supabase||!row.phone)return false
  const at=new Date().toISOString()
  const r=await supabase.from('commercial_register_cases').update({whatsapp_sent_at:at,updated_at:at}).eq('id',row.id)
   .eq('stage','ready').eq('delivery_channel','whatsapp').eq('phone',row.phone).is('whatsapp_sent_at',null).select('id').maybeSingle()
  if(r.error||!r.data)return false
  setSharing(old=>old?.id===row.id?{...old,whatsapp_sent_at:at}:old)
  setRev(x=>x+1);return true
 }
 async function copyCode(code:string){
  try{await navigator.clipboard.writeText(code);setStatus('Code de demande copié.')}catch{setStatus('Copiez le code affiché manuellement.')}
 }
 return <section className="space-y-5">
  <header className="studio-page-header"><div><h1>Registre du commerce</h1><p>Préparer et suivre une demande d’extrait, sans l’envoyer depuis l’agent.</p></div></header>
  <div className="rounded-xl border bg-white p-4 space-y-2">
   <p><strong>Portail de la Justice.</strong> Lance la demande sur le portail. Une fois le code obtenu, reporte-le ci-dessous. Le PDF se télécharge sur la page de délivrance avec le code de demande et le code de vérification affiché.</p>
   <div className="flex flex-wrap gap-2">
    <a className="guided-button guided-button-primary" href={justiceRC} target="_blank" rel="noopener noreferrer">Ouvrir le portail Justice</a>
    <a className="guided-button guided-button-secondary" href={justiceRCPdf} target="_blank" rel="noopener noreferrer">Récupérer un PDF RC</a>
    <a className="guided-button guided-button-secondary" href={ompicRC} target="_blank" rel="noopener noreferrer">Autres documents OMPIC</a>
   </div>
  </div>
  <form ref={formRef} onSubmit={e=>void submit(e)} className="space-y-4 rounded-xl bg-white p-5">
   <h2 className="font-bold">{edited?'Modifier le dossier RC':'Nouvelle demande RC'}</h2>
   <p className="text-sm text-slate-600">Informations internes à IGL. Le portail affiche ses propres champs et conditions ; l’agent ne transmet ni coordonnées ni paiement.</p>
   <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
    <label>Fiche client<select className="input" value={form.clientId} onChange={e=>selectClient(e.target.value)}>
     <option value="">Saisie libre</option>{clients.map(c=><option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
    </select></label>
    <label>Dénomination / nom du commerçant<input className="input" required maxLength={160} value={form.business} onChange={e=>set('business',e.target.value)}/></label>
    <label>Tribunal d’immatriculation<input className="input" required maxLength={160} placeholder="Ex. Tribunal de commerce de Fès" value={form.court} onChange={e=>set('court',e.target.value)}/></label>
    <label>Numéro RC<input className="input" required inputMode="numeric" pattern="[0-9]{1,20}" maxLength={20} value={form.rc} onChange={e=>set('rc',e.target.value)}/></label>
    {([['first','Prénom du client'],['last','Nom du client'],['phone','Téléphone du client'],['email','E-mail du client (si utile)'],['code','Code de demande Justice']] as const).map(([key,label])=>
     <label key={key}>{label}<input className="input" maxLength={key==='email'?200:key==='phone'?30:120} required={key==='first'||key==='last'||(key==='code'&&form.stage!=='draft')} type={key==='email'?'email':key==='phone'?'tel':'text'} value={form[key]} onChange={e=>set(key,e.target.value)}/></label>
    )}
    <label>État du dossier<select className="input" value={form.stage} onChange={e=>set('stage',e.target.value)}>
     {(Object.keys(rcStatuses) as RCStatus[]).map(key=><option key={key} value={key}>{rcStatuses[key]}</option>)}
    </select></label>
   </fieldset>
   <CustomerFollowUp value={form.customer} update={customer=>setForm(old=>({...old,customer}))} disabled={busy}/>
   <div className="flex flex-wrap gap-2">
    <button disabled={busy} className="guided-button guided-button-primary">Enregistrer dans l’agent</button>
    {edited&&<button type="button" disabled={busy} className="guided-button guided-button-secondary" onClick={reset}>Annuler</button>}
   </div>
   {status&&<p role="status">{status}</p>}
   {failure&&<p role="alert" className="text-red-700">{failure}</p>}
  </form>
  <div className="space-y-3 rounded-xl bg-white p-5">
   <h2 className="font-bold">Dossiers RC enregistrés</h2>
   <label>Suivi des dossiers RC<select className="input" value={filter} onChange={e=>{setFilter(e.target.value as typeof filter);setPage(0)}}>
    <option value="all">Tous les dossiers</option><option value="pending">Demande à déposer ou en attente</option><option value="due">À encaisser</option><option value="whatsapp">WhatsApp à envoyer</option>
   </select></label>
   {loading?<p role="status">Chargement…</p>:rows.length? <ul className="dossier-grid">
    {rows.map(row=>{
     const readOnly=!!adminAccountId&&row.owner_id!==adminAccountId
     return <RcDossierCard key={row.id} title={row.business_name} operator={row.operator_name} subtitle="Registre du commerce" reference={row.rc_number}
      details={<>
       <div><dt><User size={15} aria-hidden="true"/> Client</dt><dd>{row.first_name} {row.last_name}</dd></div>
       <div><dt><Landmark size={15} aria-hidden="true"/> Tribunal</dt><dd>{row.court}</dd></div>
       <div><dt><CalendarDays size={15} aria-hidden="true"/> Date de dépôt dans l’agent</dt><dd><time dateTime={row.created_at}>{rcDate.format(new Date(row.created_at))}</time></dd></div>
       <div><dt>État du dossier</dt><dd>{rcStatuses[row.stage]}</dd></div>
       {row.request_code&&<div className="dossier-titles"><dt><Ticket size={15} aria-hidden="true"/> Code de demande Justice</dt><dd>{row.request_code}</dd></div>}
      </>}
      badges={<div className="flex flex-wrap gap-2 px-4 pb-3 text-xs font-medium empty:hidden">
       {row.customer_payment_status==='on_account'&&row.customer_due!==null&&<span className="rounded-lg bg-amber-100 px-2 py-1 text-amber-900">À encaisser : {amount(Number(row.customer_due))}</span>}
       {row.customer_payment_status==='paid'&&<span className="rounded-lg bg-emerald-100 px-2 py-1 text-emerald-900">Encaissé</span>}
       {row.delivery_channel==='whatsapp'&&<span className="rounded-lg bg-emerald-100 px-2 py-1 text-emerald-900">{row.whatsapp_sent_at?'WhatsApp envoyé':'WhatsApp à envoyer'}</span>}
      </div>}
      actions={<>
       {row.stage!=='draft'&&<button type="button" className="dossier-follow" onClick={()=>setTicket(row)}>Ticket de dépôt</button>}
       {!readOnly&&<button type="button" className="dossier-edit" onClick={()=>startEdit(row)}><Pencil size={15} aria-hidden="true"/> Modifier</button>}
       {row.request_code&&<>
        <button type="button" className="dossier-edit" onClick={()=>void copyCode(row.request_code!)}>Copier le code</button>
        <a href={justiceRCPdf} className="guided-button guided-button-secondary" target="_blank" rel="noopener noreferrer">Ouvrir la délivrance</a>
       </>}
       {!readOnly&&row.stage==='ready'&&row.delivery_channel==='whatsapp'&&!row.whatsapp_sent_at&&<button className="dossier-edit" type="button" onClick={()=>setSharing(row)}>Préparer WhatsApp</button>}
      </>}/>
    })}
   </ul>:<div className="dossier-empty"><FolderOpen size={26} aria-hidden="true"/><h3>Aucun dossier pour ce filtre.</h3></div>}
   {!loading&&(page>0||count>20)&&<div className="flex gap-4">
    <button type="button" disabled={page===0} onClick={()=>setPage(page-1)}>Précédent</button>
    <button type="button" disabled={(page+1)*20>=count} onClick={()=>setPage(page+1)}>Suivant</button>
   </div>}
  </div>
  {ticket&&<DepositTicketDialog close={()=>setTicket(null)} ticket={{firstName:ticket.first_name,lastName:ticket.last_name,service:'Extrait du registre du commerce',customerDue:ticket.customer_payment_status==='on_account'?ticket.customer_due:null,rc:{number:ticket.rc_number,court:ticket.court,business:ticket.business_name}}}/>}
  {sharing&&<WhatsAppDelivery name={sharing.first_name+' '+sharing.last_name} phone={sharing.phone||''} service="commercial_register"
    sent={!!sharing.whatsapp_sent_at} onClose={()=>setSharing(null)} onConfirmSent={()=>markSent(sharing)}/>}
 </section>
}
