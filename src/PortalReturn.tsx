import {useEffect,useRef,useState} from 'react'
import {supabase} from './session'
import {parseRcVisit,type RcVisit} from './rcPortalFee'
import GuidedDialog from './GuidedDialog'
import PortalOperationForm from './PortalOperationForm'
import {portalServices,type PortalService} from './portalServices'

export function usePortalReturn(accountId:string,onSaved:(portal:PortalService)=>void,available:boolean){
 const key='igl-portal-visit:'+accountId
 const current=useRef<(RcVisit&{portal:PortalService})|null>(null)
 const away=useRef(false),writing=useRef(false)
 const [pending,setPending]=useState<PortalService|null>(null)
 const [panel,setPanel]=useState<'question'|'form'|null>(null)
 const [notice,setNotice]=useState('')
 useEffect(()=>{
  try{
   const raw=sessionStorage.getItem(key)
   const v=parseRcVisit(raw),portal=raw?JSON.parse(raw).portal:null
   current.current=v&&(portal==='urbanisme'||portal==='ziara')?{...v,portal}:null
  }catch{current.current=null}
  away.current=!!current.current
  setPending(current.current?.portal??null);setPanel(null);setNotice('')
  const leave=()=>{if(current.current)away.current=true}
  const back=()=>{
   if(document.visibilityState==='hidden'||!away.current||!current.current)return
   away.current=false
   setPanel(old=>old??'question')
  }
  const visible=()=>document.visibilityState==='hidden'?leave():back()
  document.addEventListener('visibilitychange',visible)
  window.addEventListener('blur',leave)
  window.addEventListener('focus',back)
  window.addEventListener('pageshow',back)
  if(document.hasFocus())back()
  return()=>{
   document.removeEventListener('visibilitychange',visible)
   window.removeEventListener('blur',leave)
   window.removeEventListener('focus',back)
   window.removeEventListener('pageshow',back)
  }
 },[key])
 function opened(portal:PortalService){
  if(writing.current)return
  const same=current.current?.portal===portal&&parseRcVisit(JSON.stringify(current.current))
  if(!same)current.current={portal,id:crypto.randomUUID(),openedAt:Date.now()}
  away.current=false;setPending(portal);setPanel(null);setNotice('')
  try{sessionStorage.setItem(key,JSON.stringify(current.current))}catch{/* state is retained in the tab */}
 }
 function finish(message=''){
  current.current=null;away.current=false;setPending(null);setPanel(null);setNotice(message)
  try{sessionStorage.removeItem(key)}catch{/* storage can be disabled */}
 }
 const content=<>
  {pending&&(!panel||!available)&&<button type="button" className="guided-button guided-button-secondary" onClick={()=>setPanel('question')}>Reprendre le suivi · {portalServices[pending].label}</button>}
  {notice&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
  {available&&pending&&panel&&<GuidedDialog title={panel==='question'?portalServices[pending].question:'Enregistrer · '+portalServices[pending].label}
   onCancel={()=>{if(!writing.current)setPanel(null)}}>
   {panel==='question'?<>
    <p>Confirme pour enregistrer une fiche client dans l’agent. Rien ne sera envoyé au portail.</p>
    <div className="guided-dialog-actions">
     <button type="button" className="guided-button guided-button-secondary" onClick={()=>finish()}>Non, rien à enregistrer</button>
     <button type="button" className="guided-button guided-button-primary" onClick={()=>setPanel('form')}>Oui, enregistrer</button>
    </div>
   </>:<PortalOperationForm portal={pending} cancel={()=>setPanel('question')} save={async value=>{
    const visit=current.current
    if(!supabase||!visit||visit.portal!==pending)throw new Error('Session indisponible. Rouvre le portail depuis le menu.')
    writing.current=true
    try{
     const {error}=await supabase.from('portal_service_operations').insert({visit_id:visit.id,portal:visit.portal,...value})
     if(error&&error.code!=='23505')throw new Error('Enregistrement impossible. Les données saisies sont conservées.')
     finish(error?'Cette ouverture avait déjà été enregistrée.':'Opération enregistrée dans l’agent.')
     onSaved(visit.portal)
    }finally{writing.current=false}
   }}/>}
  </GuidedDialog>}
 </>
 return {opened,content}
}
