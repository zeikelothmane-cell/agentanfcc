import {useEffect,useRef,useState,type FormEvent} from 'react'
import {amount,services,type AncfccService} from './ancfccServices'
import {supabase} from './session'
import GuidedDialog from './GuidedDialog'

import {portalKind,portalServices,type PortalService} from './portalServices'

export type FinanceService=AncfccService|'commercial_register'|PortalService|'immatriculation'
type Row={owner_id:string;entry_id:string;source:'ancfcc'|'rc'|'portal'|'plate';service:FinanceService;business_date:string;created_at:string;
 creator_email:string|null;client_name:string|null;reference:string|null;title_keys:string[]|null;rc_court:string|null;rc_operation:string|null;
 service_fee:number;payment_status:'paid'|'on_account'|null;customer_due:number|null;received:number|null;receipt_revision:string|null}
const size=25
export const financeLabel=(service:FinanceService)=>service==='immatriculation'?'Plaques d’immatriculation':service==='commercial_register'?'Registre du commerce':service==='urbanisme'||service==='ziara'?portalServices[service].label:services[service].label
const key=(r:Row)=>r.source+':'+r.owner_id+':'+r.entry_id
const dateFormat=new Intl.DateTimeFormat('fr-MA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Casablanca'})
function ref(r:Row){if(r.source==='plate')return r.reference||'Plaque d’immatriculation';if(r.source==='portal')return portalKind(r.service as PortalService,r.rc_operation??'');return r.reference?(r.source==='rc'?'RC ':'CPP ')+r.reference:r.source==='rc'?'Numéro RC non renseigné':'CPP non renseigné'}
function title(key:string){try{const p=JSON.parse(key);if(Array.isArray(p))return p.filter(Boolean).join(' / ')}catch{/* older plain-text titles */}return key}
function cash(r:Row){return r.received===null?'Montant non renseigné':amount(Number(r.received))}

export default function FinanceDetails({start,end,service,revision,onClear}:{start:string;end:string;service:FinanceService|null;revision:number;onClear:()=>void}){
 const [page,setPage]=useState(0), [rows,setRows]=useState<Row[]>([]), [selected,select]=useState<Row|null>(null)
 const [state,setState]=useState<'loading'|'ready'|'error'>('loading'),[change,refresh]=useState(0),[notice,setNotice]=useState('')
 useEffect(()=>{
  if(!supabase){setState('error');return}
  let live=true
  setState('loading');setRows([])
  void Promise.resolve(supabase.rpc('admin_finance_details',{p_start:start,p_end:end,p_service:service,p_offset:page*size}))
   .then(({data,error})=>{
    if(!live)return
    if(error){setState('error');return}
    const result=(data??[]) as Row[]
    if(!result.length&&page){setPage(page-1);return}
    setRows(result);setState('ready')
   }).catch(()=>{if(live)setState('error')})
  return()=>{live=false}
 },[start,end,service,page,revision,change])
 return <section aria-label="Détail des frais" className="space-y-3 border-t pt-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Détail des frais{service?' · '+financeLabel(service):''}</h3>
  {service&&<button type="button" className="guided-button guided-button-secondary" onClick={onClear}>Tous les services</button>}</div>
  <p className="text-sm text-slate-600">Ouvre une ligne pour voir son dossier ou son opération. Un montant encaissé non renseigné n’est pas compté comme zéro.</p>
  {notice&&<p role="status" className="text-emerald-800">{notice}</p>}
  {state==='loading'?<p role="status">Chargement du détail…</p>:state==='error'?<p role="alert">Le détail des frais est indisponible.</p>:rows.length?
   <ul className="divide-y rounded-xl border">{rows.slice(0,size).map(r=><li key={key(r)}>
    <button type="button" className="grid w-full min-w-0 gap-1 p-3 text-left hover:bg-slate-50 sm:grid-cols-3 sm:items-start" onClick={()=>{setNotice('');select(r)}}>
     <span className="break-words"><strong>{r.client_name||ref(r)}</strong><span className="block text-sm text-slate-600">{financeLabel(r.service)} · {r.business_date}</span></span>
     <span className="break-words text-sm">{r.creator_email||'Compte '+r.owner_id.slice(0,8)}</span>
     <span className="text-sm"><b>Facturé : {amount(Number(r.service_fee))}</b><span className="block">Encaissé : {cash(r)}</span></span>
    </button>
   </li>)}</ul>:<p>Aucun frais sur cette période.</p>}
  {state==='ready'&&(page>0||rows.length>size)&&<div className="flex gap-3">
   <button type="button" disabled={!page} onClick={()=>setPage(p=>p-1)}>Précédent</button>
   <button type="button" disabled={rows.length<=size} onClick={()=>setPage(p=>p+1)}>Suivant</button>
  </div>}
  {selected&&<FinanceDossier row={selected} close={()=>select(null)} saved={()=>{select(null);setNotice('Montant encaissé enregistré. Les frais facturés restent inchangés.');refresh(n=>n+1)}}/>}
 </section>
}

function FinanceDossier({row:r,close,saved}:{row:Row;close:()=>void;saved:()=>void}){
 const [value,setValue]=useState(r.received===null?'':String(r.received)),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const pending=useRef(false)
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase||pending.current)return
  const decimal=value.trim().replace(',','.')
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(decimal)){setError('Saisis le montant réellement encaissé en DH, avec deux décimales au maximum.');return}
  pending.current=true;setBusy(true);setError('')
  try{
   const {data,error}=await supabase.rpc('admin_finance_record_receipt',{p_source:r.source,p_owner_id:r.owner_id,p_entry_id:r.entry_id,p_received:Number(decimal),p_revision:r.receipt_revision})
   if(error)throw error
   if(data!==true){setError('Ce dossier a changé. Ferme-le puis recharge la page avant de réessayer.');return}
   saved()
  }catch{setError('Impossible d’enregistrer le montant.')}
  finally{pending.current=false;setBusy(false)}
 }
 return <GuidedDialog title={r.source==='plate'?'Plaque d’immatriculation':r.source==='portal'?'Opération · '+financeLabel(r.service):r.source==='rc'?'Opération du registre du commerce':'Dossier ANCFCC'} onCancel={()=>{if(!busy)close()}}>
  <div className="space-y-3 text-sm">
   <p className="break-words text-base"><strong>{ref(r)}</strong>{r.client_name?' · '+r.client_name:''}</p>
   <dl className="grid gap-2 sm:grid-cols-2">
    <div><dt>Service</dt><dd><strong>{financeLabel(r.service)}</strong></dd></div>
    <div><dt>Créé le</dt><dd><strong>{dateFormat.format(new Date(r.created_at))}</strong></dd></div>
    <div className="break-all"><dt>Enregistré par</dt><dd><strong>{r.creator_email||'Compte '+r.owner_id.slice(0,8)}</strong></dd></div>
    <div><dt>Frais facturés</dt><dd><strong>{amount(Number(r.service_fee))}</strong></dd></div>
    <div><dt>Montant encaissé</dt><dd><strong>{cash(r)}</strong></dd></div>
    {r.payment_status&&<div><dt>Suivi client</dt><dd>{r.payment_status==='paid'?'Marqué payé':('Client en compte'+(r.customer_due===null?'':' · '+amount(Number(r.customer_due))+' à encaisser'))}</dd></div>}
   </dl>
   {r.source==='rc'&&<p>{[r.rc_operation,r.rc_court].filter(Boolean).join(' · ')||'Détails RC non renseignés.'}</p>}
   {r.title_keys?.length&&<div><h3 className="font-semibold">Titres fonciers</h3><ul className="list-inside list-disc">{r.title_keys.map(k=><li className="break-words" key={k}>{title(k)}</li>)}</ul></div>}
   <form className="space-y-2 border-t pt-3" onSubmit={e=>void submit(e)}>
    <label>Montant réellement encaissé (DH)<input className="input" inputMode="decimal" required maxLength={11} value={value} disabled={busy} onChange={e=>setValue(e.target.value)}/></label>
    <p className="text-slate-600">Ce montant est indépendant des frais facturés et du solde client.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="guided-dialog-actions">
     <button type="button" disabled={busy} className="guided-button guided-button-secondary" onClick={close}>Fermer</button>
     <button type="submit" disabled={busy} className="guided-button guided-button-primary">{busy?'Enregistrement…':'Enregistrer l’encaissement'}</button>
    </div>
   </form>
  </div>
 </GuidedDialog>
}
