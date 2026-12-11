import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,Copy} from 'lucide-react'
import GuidedDialog from './GuidedDialog'
import {rcTrackingFavourite,rcTrackingFilled,rcTrackingOrigin,rcTrackingRequest,rcTrackingUrl} from './rcTrackingFavourite'

export type RcTracking={code:string;email:string|null}
export function readRcTracking(code:string,email:string):RcTracking|null{
 const c=code.trim(),e=email.trim()
 return c.length>0&&c.length<=120&&!/[\u0000-\u001f\u007f]/.test(c)&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)?{code:c,email:e}:null
}

function copyNow(value:string,origin:HTMLElement){
 // A tab opening can make async clipboard writes fail. Try synchronous copy
 // within the click gesture before the browser changes focus, including inside dialogs.
 const active=document.activeElement
 const field=document.createElement('textarea')
 field.value=value
 field.readOnly=true
 field.tabIndex=-1
 field.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;font-size:16px;'
 const parent=origin.closest('dialog')??document.body
 parent.append(field)
 try{
  field.focus({preventScroll:true})
  field.select()
  field.setSelectionRange(0,value.length)
  return typeof document.execCommand==='function'&&document.execCommand('copy')
 }catch{return false}
 finally{
  field.remove()
  if(active instanceof HTMLElement&&active.isConnected)active.focus({preventScroll:true})
 }
}

async function copyWhileFocused(value:string,origin:HTMLElement){
 if(copyNow(value,origin))return true
 try{await navigator.clipboard.writeText(value);return true}catch{return false}
}

const codeCopied='Code copié. Colle-le dans « رقم الطلب ».'
const emailCopied='E-mail copié. Colle-le dans « البريد الإلكتروني ».'
const linkClass='guided-button guided-button-secondary'
const portalLink=<a className={linkClass} href={rcTrackingUrl} target="_blank" rel="noopener noreferrer">Ouvrir le portail <ArrowUpRight size={16} aria-hidden="true"/></a>

function RcTrackingDialog({tracking,close}:{tracking:RcTracking;close:()=>void}){
 const [status,setStatus]=useState('')
 const code=useRef<HTMLInputElement>(null),email=useRef<HTMLInputElement>(null)
 async function copy(value:string,origin:HTMLElement,isEmail=false){
  const ok=await copyWhileFocused(value,origin)
  if(ok){setStatus(isEmail?emailCopied:codeCopied);return}
  const field=isEmail?email.current:code.current
  field?.focus()
  field?.select()
  setStatus('Le champ est sélectionné. Appuie sur ⌘C sur Mac, Ctrl+C sur Windows, ou « Copier » sur mobile.')
 }
 return <GuidedDialog title="Suivre la demande RC" onCancel={close}>
  <div className="space-y-3">
   <p className="text-sm text-slate-600">Choisis le suivi par code de demande sur le portail. Copie et colle les deux champs séparément.</p>
   <div className="flex flex-wrap items-end gap-2">
    <label className="min-w-0 flex-1">Code de demande <bdi lang="ar">رقم الطلب</bdi><input ref={code} readOnly dir="ltr" className="input" value={tracking.code} onFocus={e=>e.target.select()}/></label>
    <button type="button" className={linkClass} onClick={e=>void copy(tracking.code,e.currentTarget)}><Copy size={15} aria-hidden="true"/> Copier le code</button>
   </div>
   {tracking.email&&<div className="flex flex-wrap items-end gap-2">
    <label className="min-w-0 flex-1">Adresse e-mail <bdi lang="ar">البريد الإلكتروني</bdi><input ref={email} readOnly dir="ltr" className="input" value={tracking.email} onFocus={e=>e.target.select()}/></label>
    <button type="button" className={linkClass} onClick={e=>void copy(tracking.email!,e.currentTarget,true)}>Copier l’e-mail</button>
   </div>}
   {status&&<p role="status">{status}</p>}
   <div className="guided-dialog-actions">
    <button type="button" className={linkClass} onClick={close}>Fermer</button>
    {portalLink}
   </div>
  </div>
 </GuidedDialog>
}

export function RcFollowFavourite(){
 const [notice,setNotice]=useState(''),[address,setAddress]=useState('')
 return <details className="text-sm">
  <summary className="cursor-pointer font-semibold">Installer le favori « Remplir RC »</summary>
  <p className="my-2">Sur ton Mac, crée un favori nommé « Remplir RC », puis remplace son URL par l’adresse copiée. Cette installation se fait une seule fois.</p>
  <button className={linkClass} type="button" onClick={async e=>{
   const value=rcTrackingFavourite(window.location.origin)
   setAddress('');setNotice('')
   if(await copyWhileFocused(value,e.currentTarget))setNotice('Adresse du favori copiée.')
   else setAddress(value)
  }}>Copier l’adresse du favori RC</button>
  {address&&<textarea readOnly aria-label="Adresse du favori RC" className="input" rows={3} value={address} onFocus={e=>e.target.select()}/>}
  {notice&&<p role="status">{notice}</p>}
 </details>
}

export function RcTrackingActions({tracking,primary=false}:{tracking:RcTracking;primary?:boolean}){
 const [details,setDetails]=useState(false),[status,setStatus]=useState('')
 const pending=useRef<{tab:Window;code:string;email:string;expires:number}|null>(null)
 const transfer=useRef<MessagePort|null>(null)
 useEffect(()=>{
  const receive=(event:MessageEvent)=>{
   const job=pending.current,port=event.ports[0]
   if(!job||event.source!==job.tab||event.origin!==rcTrackingOrigin||event.data!==rcTrackingRequest||
      !port||Date.now()>=job.expires)return
   pending.current=null
   transfer.current?.close()
   transfer.current=port
   port.onmessage=reply=>{
    if(reply.data===rcTrackingFilled)setStatus('Code et e-mail remplis sur le portail. Saisis le code de vérification sur le portail.')
    port.close();if(transfer.current===port)transfer.current=null
   }
   port.postMessage({code:job.code,email:job.email})
   setStatus('Données transmises au favori. Vérifie les deux champs sur le portail.')
  }
  window.addEventListener('message',receive)
  return ()=>{window.removeEventListener('message',receive);pending.current=null;transfer.current?.close()}
 },[tracking.code,tracking.email])
 function follow(){
  if(!tracking.email){setDetails(true);return}
  const tab=window.open(rcTrackingUrl,'_blank')
  if(!tab){setStatus('Autorise l’ouverture du portail dans un nouvel onglet.');return}
  transfer.current?.close();transfer.current=null
  pending.current={tab,code:tracking.code,email:tracking.email,expires:Date.now()+600_000}
  setStatus('Dans l’onglet officiel, clique sur le favori « Remplir RC ».')
 }
 async function copyEmail(origin:HTMLElement){
  if(!tracking.email)return
  if(await copyWhileFocused(tracking.email,origin))setStatus(emailCopied)
  else {setDetails(true);setStatus('La copie automatique est bloquée : sélectionne l’e-mail dans la fenêtre.')}
 }
 return <>
  <button type="button" className={'guided-button '+(primary?'guided-button-primary':'guided-button-secondary')} onClick={follow}>
   Suivre la demande <ArrowUpRight size={16} aria-hidden="true"/>
  </button>
  {tracking.email&&<button type="button" className="dossier-edit guided-button guided-button-secondary" onClick={e=>void copyEmail(e.currentTarget)}>Copier l’e-mail</button>}
  <button type="button" className="dossier-edit guided-button guided-button-secondary" onClick={()=>setDetails(true)}>Code et e-mail</button>
  {status&&<p role="status" className="w-full text-xs text-slate-600">{status}</p>}
  {details&&<RcTrackingDialog tracking={tracking} close={()=>setDetails(false)}/>}
 </>
}
