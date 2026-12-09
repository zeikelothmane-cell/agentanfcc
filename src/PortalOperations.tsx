import {CalendarDays,FolderOpen,Pencil,Phone,Trash2,Wallet} from 'lucide-react'
import {useEffect,useRef,useState} from 'react'
import {amount,normalizePhone} from './ancfccServices'
import {supabase} from './session'
import GuidedDialog from './GuidedDialog'
import DepositTicketDialog from './DepositTicketDialog'
import RcDossierCard from './RcDossierCard'
import PortalOperationForm from './PortalOperationForm'
import {portalKind,portalServices,type PortalAdminRow,type PortalRow,type PortalService} from './portalServices'

const dateFormat=new Intl.DateTimeFormat('fr-MA',{dateStyle:'long',timeZone:'UTC'})
const size=20
type Change={row:PortalAdminRow;action:'edit'|'delete'}

export default function PortalOperations({portal,admin,revision,onChanged}:{portal:PortalService;admin:boolean;revision:number;onChanged:()=>void}){
 const [rows,setRows]=useState<PortalRow[]>([]),[state,setState]=useState<'loading'|'ready'|'error'>('loading')
 const [filter,setFilter]=useState(''),[phone,setPhone]=useState(''),[page,setPage]=useState(0),[filterError,setFilterError]=useState('')
 const [ticket,setTicket]=useState<PortalRow|null>(null),[change,setChange]=useState<Change|null>(null),[notice,setNotice]=useState('')
 useEffect(()=>{
  if(!supabase){setState('error');return}
  let active=true
  setState('loading');setRows([])
  let own=supabase.from('portal_service_operations').select('visit_id,business_date,first_name,last_name,phone,operation_kind').eq('portal',portal)
  if(phone)own=own.eq('phone',phone)
  const query=admin?supabase.rpc('admin_portal_operations',{p_portal:portal,p_phone:phone||null,p_offset:page*size})
   :own.order('created_at',{ascending:false}).order('visit_id').range(page*size,(page+1)*size)
  void Promise.resolve(query).then(({data,error})=>{
   if(!active)return
   if(error){setState('error');return}
   const result=(data??[]) as PortalRow[]
   if(!result.length&&page){setPage(p=>p-1);return}
   setRows(result);setState('ready')
  }).catch(()=>{if(active)setState('error')})
  return()=>{active=false}
 },[portal,admin,revision,phone,page])
 return <section className="space-y-3 rounded-xl bg-white p-4" aria-label={portalServices[portal].history}>
  <h2 className="font-bold">{portalServices[portal].history}</h2>
  {!admin&&<p className="text-sm text-slate-600">Pour supprimer une opération, indique au responsable le nom du client et la date.</p>}
  <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{
   e.preventDefault();const value=normalizePhone(filter)
   if(filter.trim()&&!/^\+?[0-9]{8,15}$/.test(value)){setFilterError('Vérifie le numéro de téléphone.');return}
   setPhone(value);setPage(0);setFilterError('')
  }}>
   <label>Rechercher par téléphone<input className="input" type="tel" maxLength={32} value={filter} onChange={e=>setFilter(e.target.value)}/></label>
   <button type="submit" className="guided-button guided-button-secondary">Rechercher</button>
   {phone&&<button type="button" className="guided-button guided-button-secondary" onClick={()=>{setFilter('');setPhone('');setPage(0);setFilterError('')}}>Toutes les opérations</button>}
  </form>
  {filterError&&<p role="alert">{filterError}</p>}
  {notice&&<p role="status" className="text-emerald-900">{notice}</p>}
  {state==='loading'?<p role="status">Chargement…</p>:state==='error'?<p role="alert">Historique indisponible.</p>:rows.length?
   <ul className="dossier-grid">{rows.slice(0,size).map(row=>{
    const managed=admin&&'owner_id' in row?row as PortalAdminRow:null
    const name=[row.first_name,row.last_name].join(' ')
    return <RcDossierCard key={managed?managed.owner_id+':'+row.visit_id:row.visit_id} title={name}
      operator={managed?.operator_name} subtitle={portalKind(portal,row.operation_kind)} reference={null} showReference={false}
      details={<>
       <div><dt><Phone size={15} aria-hidden="true"/> Téléphone</dt><dd><a href={'tel:'+row.phone}>{row.phone}</a></dd></div>
       <div><dt><CalendarDays size={15} aria-hidden="true"/> Date</dt><dd><time dateTime={row.business_date}>{dateFormat.format(new Date(row.business_date+'T00:00:00Z'))}</time></dd></div>
       {managed&&<div><dt><Wallet size={15} aria-hidden="true"/> Frais de service</dt><dd>{amount(Number(managed.service_fee))}</dd></div>}
      </>}
      actions={<>
       <button type="button" className="dossier-follow" onClick={()=>setTicket(row)}>Ticket de dépôt</button>
       {managed&&<>
        <button type="button" className="dossier-edit" onClick={()=>{setNotice('');setChange({row:managed,action:'edit'})}}><Pencil size={15} aria-hidden="true"/> Modifier</button>
        <button type="button" className="dossier-remove" title="Supprimer" aria-label={'Supprimer le dossier de '+name} onClick={()=>{setNotice('');setChange({row:managed,action:'delete'})}}><Trash2 size={16} aria-hidden="true"/></button>
       </>}
      </>}/>
   })}</ul>:<div className="dossier-empty"><FolderOpen size={26} aria-hidden="true"/><h3>Aucune opération trouvée.</h3></div>}
  {state==='ready'&&(page>0||rows.length>size)&&<div className="flex gap-3">
   <button type="button" disabled={!page} onClick={()=>setPage(p=>p-1)}>Précédent</button>
   <button type="button" disabled={rows.length<=size} onClick={()=>setPage(p=>p+1)}>Suivant</button>
  </div>}
  {ticket&&<DepositTicketDialog close={()=>setTicket(null)} ticket={{firstName:ticket.first_name,lastName:ticket.last_name,service:portalKind(portal,ticket.operation_kind),businessDate:ticket.business_date}}/>}
  {admin&&change&&<ManagePortalOperation portal={portal} change={change} close={()=>setChange(null)} saved={message=>{setChange(null);setNotice(message);onChanged()}}/>}
 </section>
}

function ManagePortalOperation({portal,change,close,saved}:{portal:PortalService;change:Change;close:()=>void;saved:(message:string)=>void}){
 const {row,action}=change
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const writing=useRef(false)
 const initial={firstName:row.first_name,lastName:row.last_name,phone:row.phone,kind:row.operation_kind,price:String(row.service_fee)}
 async function manage(value?:{first_name:string;last_name:string;phone:string;operation_kind:string;service_fee:number}){
  if(!supabase||writing.current)throw new Error('Action indisponible.')
  writing.current=true;setBusy(true)
  try{
   const {data,error}=await supabase.rpc('admin_manage_portal_operation',{p_portal:portal,p_owner_id:row.owner_id,p_visit_id:row.visit_id,p_version:row.version,p_delete:!value,
    p_first_name:value?.first_name??null,p_last_name:value?.last_name??null,p_phone:value?.phone??null,p_kind:value?.operation_kind??null,p_fee:value?.service_fee??null})
   if(error)throw new Error('Action impossible. Vérifie ta connexion et tes droits.')
   if(data!==true)throw new Error('L’opération a changé. Ferme la fenêtre et recharge la liste.')
   saved(value?'Opération modifiée.':'Opération retirée de l’historique et des totaux.')
  }finally{writing.current=false;setBusy(false)}
 }
 return <GuidedDialog title={action==='edit'?'Modifier l’opération':'Supprimer cette opération ?'} onCancel={()=>{if(!writing.current)close()}}>
  {action==='edit'?<PortalOperationForm portal={portal} initial={initial} save={manage} cancel={close}/>:
   <div className="space-y-3">
    <p><strong>{row.first_name} {row.last_name}</strong> · {portalKind(portal,row.operation_kind)}. Cette opération sera retirée de l’agent et des totaux, sans annuler une demande sur le portail.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="guided-dialog-actions">
     <button autoFocus type="button" disabled={busy} className="guided-button guided-button-secondary" onClick={close}>Annuler</button>
     <button type="button" disabled={busy} className="guided-button guided-button-primary" onClick={()=>void manage().catch(e=>setError(e.message))}>Confirmer la suppression</button>
    </div>
   </div>}
 </GuidedDialog>
}
