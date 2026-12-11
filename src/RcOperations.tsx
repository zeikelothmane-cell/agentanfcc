import {CalendarDays, Landmark, Wallet, FolderOpen, Pencil, Trash2} from 'lucide-react'
import {useEffect,useRef,useState} from 'react'
import {supabase} from './session'
import {parseRcFee,parseRcNumber,standardRcOperation} from './rcPortalFee'
import {amount} from './ancfccServices'
import GuidedDialog from './GuidedDialog'
import DepositTicketDialog from './DepositTicketDialog'

import RcDossierCard from './RcDossierCard'
import {RcFollowFavourite,RcTrackingActions,readRcTracking} from './RcTracking'

type Row={visit_id:string;rc_number:string|null;rc_court:string|null;operation_kind:string|null;business_date:string;tracking_code?:string|null;tracking_email?:string|null}
type AdminRow=Row&{owner_id:string;service_fee:number;version:number;operator_name?:string}
type Change={kind:'edit'|'delete';row:AdminRow}
const pageSize=20
const businessDate=new Intl.DateTimeFormat('fr-MA',{dateStyle:'long',timeZone:'UTC'})

export default function RcOperations({revision,isAdmin=false,onChanged,defaultEmail=''}:{revision:number;isAdmin?:boolean;onChanged:()=>void;defaultEmail?:string}){
 const [filter,setFilter]=useState('')
 const [search,setSearch]=useState('')
 const [page,setPage]=useState(0)
 const [hasMore,setHasMore]=useState(false)
 const [rows,setRows]=useState<Row[]>([])
 const [loading,setLoading]=useState(true)
 const [loadError,setLoadError]=useState(false)
 const [error,setError]=useState(false)
 const [notice,setNotice]=useState('')
 const [change,setChange]=useState<Change|null>(null)
 const [ticket,setTicket]=useState<Row|null>(null)
 useEffect(()=>{
  if(!supabase){setLoadError(true);setLoading(false);return}
  let live=true
  setLoading(true);setLoadError(false);setRows([])
  const offset=page*pageSize
  let query
  if(isAdmin)query=supabase.rpc('admin_rc_tracking_cards',{p_rc_number:search||null,p_offset:offset})
  else{
   let own=supabase.from('rc_service_fees').select('visit_id,rc_number,rc_court,operation_kind,business_date,tracking_code,tracking_email')
   if(search)own=own.eq('rc_number',search)
   query=own.order('created_at',{ascending:false}).order('visit_id').range(offset,offset+pageSize)
  }
  void Promise.resolve(query).then(({data,error})=>{
   if(!live)return
   if(error){setLoadError(true);setRows([])}
   else{
    const result=(data||[]) as Row[]
    if(!result.length&&page>0){setPage(page-1);return}
    setRows(result.slice(0,pageSize));setHasMore(result.length>pageSize)
   }
   setLoading(false)
  }).catch(()=>{if(live){setLoadError(true);setLoading(false)}})
  return()=>{live=false}
 },[search,page,revision,isAdmin])
 function submit(event:React.FormEvent){
  event.preventDefault()
  const rc=parseRcNumber(filter)
  if(filter.trim()&&!rc){setError(true);return}
  setError(false);setSearch(rc||'');setPage(0)
 }
 return <section className="space-y-3 rounded-xl bg-white p-4" aria-label="Opérations du registre du commerce">
  <h2 className="font-bold">Opérations RC</h2>
  <RcFollowFavourite/>
  {!isAdmin&&<p className="text-sm text-slate-600">Pour supprimer une opération, transmets le numéro RC et la date à l’administrateur.</p>}
  <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
   <label>Rechercher par numéro RC<input className="input" inputMode="numeric" value={filter} maxLength={20} onChange={e=>setFilter(e.target.value)}/></label>
   <button type="submit" className="guided-button guided-button-secondary">Rechercher</button>
   {search&&<button type="button" className="guided-button guided-button-secondary" onClick={()=>{setFilter('');setSearch('');setPage(0);setError(false)}}>Voir toutes les opérations</button>}
  </form>
  {error&&<p role="alert">Saisissez un numéro RC en chiffres.</p>}
  {notice&&<p role="status" className="text-emerald-900">{notice}</p>}
  {loading?<p role="status">Chargement…</p>:loadError?<p role="alert">Historique RC indisponible.</p>:rows.length?
   <ul className="dossier-grid">
    {rows.map(row=>{
     const admin=isAdmin&&'owner_id' in row?row as AdminRow:null
     return <RcDossierCard key={admin?admin.owner_id+':'+row.visit_id:row.visit_id}
      title={row.operation_kind||'Opération RC'} operator={admin?.operator_name} subtitle="Registre du commerce" reference={row.rc_number}
      details={<>
       <div><dt><CalendarDays size={15} aria-hidden="true"/> Date</dt><dd><time dateTime={row.business_date}>{businessDate.format(new Date(row.business_date+'T00:00:00Z'))}</time></dd></div>
       <div><dt><Landmark size={15} aria-hidden="true"/> Tribunal</dt><dd>{row.rc_court||'Non renseigné'}</dd></div>
       {row.tracking_code&&<div><dt>Code de demande</dt><dd dir="ltr">{row.tracking_code}</dd></div>}
       {admin&&<div><dt><Wallet size={15} aria-hidden="true"/> Frais de service</dt><dd>{amount(Number(admin.service_fee))}</dd></div>}
      </>}
      actions={<>
       {row.tracking_code&&<RcTrackingActions tracking={{code:row.tracking_code,email:row.tracking_email??null}} primary/>}
       <button type="button" className={row.tracking_code?'dossier-edit':'dossier-follow'} onClick={()=>setTicket(row)}>Ticket de dépôt</button>
       {admin&&<>
        <button type="button" className="dossier-edit" onClick={()=>{setNotice('');setChange({kind:'edit',row:admin})}}><Pencil size={15} aria-hidden="true"/> Modifier</button>
        <button type="button" className="dossier-remove" onClick={()=>{setNotice('');setChange({kind:'delete',row:admin})}} aria-label="Supprimer" title="Supprimer"><Trash2 size={16} aria-hidden="true"/></button>
       </>}
      </>}/>
    })}
   </ul>:<div className="dossier-empty"><FolderOpen size={26} aria-hidden="true"/><h3>Aucune opération RC trouvée.</h3></div>}
   {!loading&&!loadError&&(hasMore||page>0)&&<div className="flex gap-3">
    <button type="button" disabled={page===0} onClick={()=>setPage(page-1)}>Précédent</button>
    <button type="button" disabled={!hasMore} onClick={()=>setPage(page+1)}>Suivant</button>
   </div>}
   {ticket&&<DepositTicketDialog close={()=>setTicket(null)} ticket={{firstName:'',lastName:'',service:ticket.operation_kind||'Registre du commerce',businessDate:ticket.business_date,rc:{number:ticket.rc_number,court:ticket.rc_court}}}/>}
   {isAdmin&&change&&<ManageRcOperation change={change} defaultEmail={defaultEmail} close={()=>setChange(null)} onSaved={message=>{setChange(null);setNotice(message);onChanged()}}/>}
 </section>
}

function ManageRcOperation({change,close,onSaved,defaultEmail}:{change:Change;defaultEmail:string;close:()=>void;onSaved:(message:string)=>void}){
 const {row,kind}=change
 const isDelete=kind==='delete'
 const [number,setNumber]=useState(row.rc_number||'')
 const [court,setCourt]=useState(row.rc_court||'')
 const [operation,setOperation]=useState(row.operation_kind||standardRcOperation)
 const [price,setPrice]=useState(String(row.service_fee))
 const [code,setCode]=useState(row.tracking_code??'')
 const [email,setEmail]=useState<string|null>(row.tracking_email??null)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const writing=useRef(false)
 async function save(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||writing.current)return
  const parsedNumber=parseRcNumber(number),fee=parseRcFee(price)
  if(!isDelete&&(!parsedNumber||!operation.trim()||fee===null)){setError('Vérifie le numéro RC, la nature de l’opération et le prix.');return}
  const tracking=!isDelete&&code.trim()?readRcTracking(code,email??defaultEmail):null
  if(!isDelete&&code.trim()&&!tracking){setError('Vérifie le code de demande et l’adresse e-mail du dépôt.');return}
  writing.current=true;setBusy(true);setError('')
  try{
   const {data,error}=await supabase.rpc('admin_manage_rc_tracking_operation',{
    p_owner_id:row.owner_id,p_visit_id:row.visit_id,p_version:row.version,p_delete:isDelete,
    p_rc_number:isDelete?null:parsedNumber,p_rc_court:isDelete?null:court.trim()||null,
    p_operation_kind:isDelete?null:operation.trim(),p_service_fee:isDelete?null:fee,
    p_tracking_code:tracking?.code??null,p_tracking_email:tracking?.email??null
   })
   if(error)throw error
   if(data!==true){setError('Cette opération a changé entre-temps. Ferme la fenêtre et recharge la liste.');return}
   onSaved(isDelete?'Opération supprimée de la liste et des totaux.':'Opération modifiée. Les totaux sont mis à jour.')
  }catch{setError('Action impossible. Vérifie ta connexion et tes droits, puis réessaie.')}
  finally{writing.current=false;setBusy(false)}
 }
 return <GuidedDialog title={isDelete?'Supprimer l’opération RC ?':'Modifier l’opération RC'} onCancel={()=>{if(!busy)close()}}>
  <form className="space-y-3" onSubmit={e=>void save(e)}>
   {isDelete
    ? <p><strong>{row.rc_number?'RC '+row.rc_number:'Opération sans numéro RC'}</strong> · {row.operation_kind||'Opération RC'} · {amount(Number(row.service_fee))}. Elle sera retirée de l’historique et des totaux. Les autres opérations restent intactes.</p>
    : <fieldset disabled={busy} className="space-y-3">
      <label>Numéro RC<input className="input" value={number} required inputMode="numeric" pattern="[0-9]{1,20}" maxLength={20} onChange={e=>setNumber(e.target.value)}/></label>
      <label>Tribunal d’immatriculation (facultatif)<input className="input" value={court} maxLength={160} onChange={e=>setCourt(e.target.value)}/></label>
      <label>Opération<input className="input" value={operation} required maxLength={100} onChange={e=>setOperation(e.target.value)}/></label>
      <label>Prix du service (DH)<input className="input" value={price} required inputMode="decimal" maxLength={11} onChange={e=>setPrice(e.target.value)}/></label>
      <label>Code de demande<input className="input" dir="ltr" value={code} maxLength={120} onChange={e=>setCode(e.target.value)}/></label>
      <label>Adresse e-mail du dépôt<input className="input" dir="ltr" type="email" value={email??(code.trim()?defaultEmail:'')} maxLength={254} required={!!code.trim()} onChange={e=>setEmail(e.target.value)}/></label>
     </fieldset>}
   {error&&<p role="alert" className="text-red-700">{error}</p>}
   <div className="guided-dialog-actions">
    <button type="button" disabled={busy} autoFocus={isDelete} className="guided-button guided-button-secondary" onClick={close}>Annuler</button>
    <button type="submit" disabled={busy} className={'guided-button guided-button-primary '+(isDelete?'bg-red-700':'')}>{isDelete?'Confirmer la suppression':'Enregistrer les modifications'}</button>
   </div>
  </form>
 </GuidedDialog>
}
