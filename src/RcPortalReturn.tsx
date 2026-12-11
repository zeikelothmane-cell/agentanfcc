import {useEffect,useRef,useState} from 'react'
import {supabase} from './session'
import GuidedDialog from './GuidedDialog'
import {amount} from './ancfccServices'
import {RcFollowFavourite,RcTrackingActions,readRcTracking,type RcTracking} from './RcTracking'
import {parseRcFee,parseRcVisit,parseRcNumber,standardRcOperation,type RcVisit} from './rcPortalFee'

export function useRcPortalReturn(accountId:string,onSaved:()=>void){
 const key='igl-rc-fee:'+accountId
 const visit=useRef<RcVisit|null>(null)
 const left=useRef(false)
 const writing=useRef(false)
 const [pending,setPending]=useState(false)
 const [panel,setPanel]=useState<'question'|'price'|null>(null)
 const [price,setPrice]=useState('')
 const [number,setNumber]=useState('')
 const [court,setCourt]=useState('')
 const [operation,setOperation]=useState(standardRcOperation)
 const [notice,setNotice]=useState('')
 const [defaultEmail,setDefaultEmail]=useState('')
 const [email,setEmail]=useState<string|null>(null)
 const [code,setCode]=useState('')
 const [savedTracking,setSavedTracking]=useState<RcTracking|null>(null)
 useEffect(()=>{
  let active=true
  setDefaultEmail('')
  if(supabase&&accountId)void Promise.resolve(supabase.rpc('rc_tracking_default_email')).then(({data,error})=>{
   if(active&&!error&&typeof data==='string')setDefaultEmail(data)
  }).catch(()=>{})
  return()=>{active=false}
 },[accountId])
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)

 useEffect(()=>{
  const read=()=>{try{return parseRcVisit(sessionStorage.getItem(key))}catch{return null}}
  visit.current=read()
  left.current=!!visit.current
  setPending(!!visit.current)
  const away=()=>{if(visit.current)left.current=true}
  const back=()=>{
   if(!visit.current||!left.current||document.visibilityState==='hidden')return
   left.current=false
   setPanel(current=>current||'question')
  }
  const visibility=()=>{if(document.visibilityState==='hidden')away();else back()}
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('blur',away)
  window.addEventListener('focus',back)
  window.addEventListener('pageshow',back)
  if(document.hasFocus())back()
  return()=>{
   document.removeEventListener('visibilitychange',visibility)
   window.removeEventListener('blur',away)
   window.removeEventListener('focus',back)
   window.removeEventListener('pageshow',back)
  }
 },[key])

 function opened(){
  const current=visit.current?parseRcVisit(JSON.stringify(visit.current)):null
  visit.current=current??{id:crypto.randomUUID(),openedAt:Date.now()}
  left.current=false
  setPending(true)
  setNotice('');setSavedTracking(null)
  try{sessionStorage.setItem(key,JSON.stringify(visit.current))}catch{/* Still available while this page is open. */}
 }

 function finish(message=''){
  visit.current=null
  left.current=false
  setPending(false);setPanel(null);setError('');setPrice('');setNumber('');setCourt('');setCode('');setEmail(null);setOperation(standardRcOperation);setNotice(message)
  try{sessionStorage.removeItem(key)}catch{/* Storage may be disabled. */}
 }

 async function save(e:React.FormEvent){
  e.preventDefault()
  if(!supabase||!visit.current||writing.current)return
  const rc=parseRcNumber(number)
  if(rc===null){setError('Saisissez le numéro RC en chiffres, tel qu’il figure sur le document.');return}
  if(!operation.trim()){setError('Indiquez le type d’opération.');return}
  const value=parseRcFee(price)
  if(value===null){setError('Saisissez un montant en DH, avec au plus deux décimales.');return}
  const tracking=readRcTracking(code,email??defaultEmail)
  if(!tracking){setError('Saisis le code de demande et l’adresse e-mail utilisée lors du dépôt.');return}
  const id=visit.current.id
  writing.current=true;setBusy(true);setError('')
  try{
   const {error:failure}=await supabase.from('rc_service_fees').insert({visit_id:id,service_fee:value,rc_number:rc,rc_court:court.trim()||null,operation_kind:operation.trim(),tracking_code:tracking.code,tracking_email:tracking.email})
   if(failure&&failure.code!=='23505')throw failure
   finish(failure?'Les frais de cette ouverture avaient déjà été enregistrés.':'Opération RC '+rc+' enregistrée : '+amount(value)+'.')
   if(!failure)setSavedTracking(tracking)
   onSaved()
  }catch{setError('Enregistrement impossible. Le montant saisi est conservé. Réessayez.')}
  finally{writing.current=false;setBusy(false)}
 }

 const content=<>
  {pending&&!panel&&<button type="button" className="guided-button guided-button-secondary" onClick={()=>setPanel('question')}>Reprendre le suivi de la demande RC</button>}
  {notice&&<div className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><p role="status">{notice}</p>
   {savedTracking&&<><RcTrackingActions tracking={savedTracking}/><div className="w-full"><RcFollowFavourite/></div></>}
  </div>}
  {panel&&<GuidedDialog title={panel==='question'?'As-tu envoyé une demande de RC ?':'Enregistrer l’opération RC'} onCancel={()=>{if(!busy)setPanel(null)}}>
   {panel==='question'?<>
    <p>Confirme le dépôt sur le portail Justice pour enregistrer tes frais de service.</p>
    <div className="guided-dialog-actions">
     <button type="button" className="guided-button guided-button-secondary" onClick={()=>finish()}>Non, pas de demande envoyée</button>
     <button type="button" className="guided-button guided-button-primary" onClick={()=>setPanel('price')}>Oui, demande envoyée</button>
    </div>
   </>:<form className="space-y-3" onSubmit={e=>void save(e)}>
    <label>Numéro RC<input autoFocus className="input" value={number} maxLength={20} required inputMode="numeric" pattern="[0-9]{1,20}" disabled={busy} onChange={e=>setNumber(e.target.value)}/></label>
    <label>Tribunal d’immatriculation (facultatif)<input className="input" value={court} maxLength={160} disabled={busy} onChange={e=>setCourt(e.target.value)}/></label>
    <label>Opération<input className="input" value={operation} maxLength={100} required disabled={busy} onChange={e=>setOperation(e.target.value)}/></label>
    <label>Prix du service (DH)<input className="input" value={price} maxLength={11} required inputMode="decimal" disabled={busy} onChange={e=>setPrice(e.target.value)}/></label>
    <label>Code de demande<input className="input" dir="ltr" value={code} maxLength={120} required disabled={busy} onChange={e=>setCode(e.target.value)}/></label>
    <label>Adresse e-mail du dépôt<input className="input" dir="ltr" type="email" value={email??defaultEmail} maxLength={254} required disabled={busy} onChange={e=>setEmail(e.target.value)}/></label>
    <p className="text-sm text-slate-600">Indique les frais de ton service, pas les frais du portail. Cela n’enregistre aucun paiement reçu.</p>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    <div className="guided-dialog-actions">
     <button type="button" disabled={busy} className="guided-button guided-button-secondary" onClick={()=>setPanel('question')}>Retour</button>
     <button type="submit" disabled={busy} className="guided-button guided-button-primary">{busy?'Enregistrement…':'Enregistrer les frais RC'}</button>
    </div>
   </form>}
  </GuidedDialog>}
 </>
 return {opened,content,active:!!panel,defaultEmail}
}
