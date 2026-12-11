import {useEffect,useRef,useState,type FormEvent} from 'react'
import {CarFront,Clock3,Pencil,Plus,Trash2} from 'lucide-react'
import {amount,businessDate} from './ancfccServices'
import {parseRcFee} from './rcPortalFee'
import {supabase} from './session'
import GuidedDialog from './GuidedDialog'
import RcDossierCard from './RcDossierCard'
import type {Client} from './types'

type Plate={id:string;client_name:string;registration?:string|null;price:number;created_at:string;operator_name:string|null;version:number}
type Totals={key:string;name:string;count:number;amount:number}
type Day={count:number;total:number;clients:Totals[];plates:Plate[]}
type Edit={plate:Plate;remove:boolean}
const clock=new Intl.DateTimeFormat('fr-MA',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Casablanca'})
const pageSize=25

export default function PlateRegister({clients,isAdmin,onChanged}:{clients:Client[];isAdmin:boolean;onChanged:()=>void}){
 const [day,setDay]=useState(businessDate),[page,setPage]=useState(0),[revision,refresh]=useState(0)
 const [data,setData]=useState<Day|null>(null),[state,setState]=useState<'loading'|'ready'|'error'>('loading')
 const [clientId,setClientId]=useState(''),[registration,setRegistration]=useState(''),[price,setPrice]=useState('')
 const [notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [edit,setEdit]=useState<Edit|null>(null)
 const write=useRef(false),attempt=useRef<{key:string;payload:string}|null>(null)
 const selected=clients.find(c=>c.id===clientId)
 const today=businessDate()

 useEffect(()=>{
  if(!supabase){setState('error');return}
  let active=true
  setState('loading');setData(null)
  void Promise.resolve(supabase.rpc('plate_register_day',{p_day:day,p_offset:page*pageSize})).then(({data:value,error})=>{
   if(!active)return
   if(error||!value){setState('error');return}
   const result=value as Day
   const last=Math.max(0,Math.ceil(result.count/pageSize)-1)
   if(page>last){setPage(last);return}
   setData(result);setState('ready')
  }).catch(()=>{if(active)setState('error')})
  return()=>{active=false}
 },[day,page,revision])

 function changed(){
  refresh(i=>i+1)
  onChanged()
 }
 async function add(event:FormEvent){
  event.preventDefault()
  if(!supabase||write.current)return
  const fee=parseRcFee(price),plate=registration.trim().replace(/\s+/g,' ')
  if(plate.length>60||!/[0-9٠-٩۰-۹]/.test(plate)){setError('Saisis le numéro d’immatriculation tel qu’il figure sur la plaque.');return}
  if(fee===null){setError('Indique le prix d’une plaque en DH, avec au plus deux décimales.');return}
  const args={p_client_id:selected?.id??null,p_registration:plate,p_price:fee}
  const signature=JSON.stringify(args)
  if(attempt.current&&attempt.current.payload!==signature){setError('Une saisie reste à vérifier. Rétablis l’immatriculation et le prix précédents, puis réessaie avant de saisir une autre plaque.');return}
  const key=attempt.current?.key??crypto.randomUUID()
  attempt.current={key,payload:signature}
  write.current=true;setBusy(true);setNotice('');setError('')
  try{
   const {data:saved,error:failure}=await supabase.rpc('plate_register_add_vehicle',{p_id:key,...args})
   if(failure){
    if(['22023','42501','23503','23505'].includes(failure.code))attempt.current=null
    throw new Error(failure.code==='22023'?'Vérifie l’immatriculation et le prix.':'Enregistrement non confirmé. Réessaie avec les mêmes données avant d’ajouter une autre plaque.')
   }
   if(typeof saved!=='string')throw new Error('Enregistrement non confirmé. Réessaie avec les mêmes données.')
   attempt.current=null
   setDay(saved);setPage(0);changed()
   setNotice('Plaque enregistrée (+1).')
  }catch(e){setError(e instanceof Error?e.message:'Enregistrement non confirmé. Réessaie avec les mêmes données.')}
  finally{write.current=false;setBusy(false)}
 }
 return <section className="space-y-5" aria-label="Registre des plaques">
  <header className="studio-page-header"><div><h1>Immatriculations</h1><p>Enregistre chaque plaque réalisée et retrouve les quantités et les montants par immatriculation et par jour.</p></div></header>
  <form className="space-y-3 rounded-xl bg-white p-4" onSubmit={e=>void add(e)}>
   <h2 className="font-bold">Enregistrer une plaque aujourd’hui</h2>
   <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
    <label>Numéro d’immatriculation<input className="input" dir="auto" autoComplete="off" autoCapitalize="characters" required maxLength={60} value={registration} onChange={e=>setRegistration(e.target.value)}/></label>
    {clients.length>0&&<label>Fiche client (facultatif) <select className="input" value={clientId} onChange={e=>setClientId(e.target.value)}>
     <option value="">Aucune fiche client</option>
     {clients.map(c=><option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
    </select></label>}
    <label>Prix par plaque (DH)<input className="input" inputMode="decimal" required maxLength={11} value={price} onChange={e=>setPrice(e.target.value)}/></label>
   </fieldset>
   <button type="submit" disabled={busy} className="guided-button guided-button-primary"><Plus size={18} aria-hidden="true"/>{busy?'Enregistrement…':'+1 plaque'}</button>
   <p className="text-xs text-slate-600">L’immatriculation et le prix restent préremplis pour ajouter une deuxième plaque au même véhicule.</p>
   {error&&<p role="alert" className="text-red-700">{error}</p>}
   {notice&&<p role="status" className="text-emerald-900">{notice}</p>}
  </form>
  <section className="space-y-4 rounded-xl bg-white p-4">
   <label className="block max-w-xs">Jour à consulter<input className="input" type="date" max={today} value={day} onChange={e=>{if(e.target.value){setDay(e.target.value);setPage(0)}}}/></label>
   {state==='loading'?<p role="status">Chargement…</p>:state==='error'?<p role="alert">Le registre est indisponible. <button type="button" className="underline" onClick={()=>refresh(n=>n+1)}>Réessayer</button></p>:data&&<>
    <dl className="studio-metrics">
     <div><dt>Plaques du jour</dt><dd>{data.count}</dd></div>
     <div><dt>Total facturé</dt><dd>{amount(Number(data.total))}</dd></div>
    </dl>
    {data.clients.length>0&&<>
     <h2 className="font-bold">Par immatriculation</h2>
     <ul className="divide-y rounded-xl border" aria-label="Totaux par immatriculation">
      {data.clients.map(c=><li key={c.key} className="flex flex-wrap items-center justify-between gap-2 p-3"><strong className="break-all" dir="auto">{c.name}</strong><span>{c.count} {c.count===1?'plaque':'plaques'} · {amount(Number(c.amount))}</span></li>)}
     </ul>
    </>}
    <h2 className="font-bold">Détail des plaques</h2>
    {data.plates.length?<ul className="dossier-grid">{data.plates.map(p=><RcDossierCard key={p.id}
     title={p.registration||p.client_name} subtitle="Plaque d’immatriculation" operator={p.operator_name??undefined} reference={null} showReference={false}
     details={<><div><dt><CarFront size={15} aria-hidden="true"/> Prix</dt><dd>{amount(Number(p.price))}</dd></div><div><dt><Clock3 size={15} aria-hidden="true"/> Heure</dt><dd><time dateTime={p.created_at}>{clock.format(new Date(p.created_at))}</time></dd></div></>}
     actions={isAdmin?<><button type="button" className="dossier-edit" onClick={()=>setEdit({plate:p,remove:false})}><Pencil size={15} aria-hidden="true"/> Modifier le prix</button>
      <button type="button" aria-label={'Supprimer la plaque '+(p.registration||p.client_name)} className="dossier-remove" onClick={()=>setEdit({plate:p,remove:true})}><Trash2 size={16} aria-hidden="true"/></button></>:null}
    />)}</ul>:<p>Aucune plaque enregistrée ce jour.</p>}
    {(page>0||data.count>(page+1)*pageSize)&&<div className="flex gap-3"><button disabled={!page} type="button" onClick={()=>setPage(p=>p-1)}>Précédent</button><button disabled={data.count<=(page+1)*pageSize} type="button" onClick={()=>setPage(p=>p+1)}>Suivant</button></div>}
   </>}
  </section>
  {isAdmin&&edit&&<EditPlate edit={edit} close={()=>setEdit(null)} saved={()=>{setNotice(edit.remove?'Plaque retirée du registre et des totaux.':'Prix de la plaque modifié.');setEdit(null);changed()}}/>}
 </section>
}

function EditPlate({edit,close,saved}:{edit:Edit;close:()=>void;saved:()=>void}){
 const [price,setPrice]=useState(String(edit.plate.price)),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const writing=useRef(false)
 async function submit(e:FormEvent){
  e.preventDefault()
  if(!supabase||writing.current)return
  const value=edit.remove?null:parseRcFee(price)
  if(value===null&&!edit.remove){setError('Vérifie le prix de la plaque.');return}
  writing.current=true;setBusy(true);setError('')
  try{
   const {data,error}=await supabase.rpc('admin_plate_register_change',{p_id:edit.plate.id,p_version:edit.plate.version,p_remove:edit.remove,p_price:value})
   if(error)throw Error('Action impossible.')
   if(data!==true)throw Error('Cette plaque a déjà changé. Recharge le registre.')
   saved()
  }catch(e){setError(e instanceof Error?e.message:'Action impossible.')}
  finally{writing.current=false;setBusy(false)}
 }
 return <GuidedDialog title={edit.remove?'Supprimer cette plaque ?':'Modifier le prix de la plaque'} onCancel={()=>{if(!writing.current)close()}}>
   <form className="space-y-3" onSubmit={e=>void submit(e)}>
    <p className="break-words">{edit.plate.registration||edit.plate.client_name} · {clock.format(new Date(edit.plate.created_at))}</p>
    {edit.remove?<p>La plaque sera retirée du compteur et des totaux de l’agent.</p>:<label>Prix par plaque (DH)<input className="input" required inputMode="decimal" maxLength={11} value={price} onChange={e=>setPrice(e.target.value)} disabled={busy}/></label>}
    {error&&<p role="alert">{error}</p>}
    <div className="guided-dialog-actions"><button type="button" className="guided-button guided-button-secondary" disabled={busy} onClick={close}>Annuler</button><button type="submit" className="guided-button guided-button-primary" disabled={busy}>{edit.remove?'Confirmer la suppression':'Enregistrer le prix'}</button></div>
   </form>
 </GuidedDialog>
}
