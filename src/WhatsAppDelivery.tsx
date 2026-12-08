import {useRef,useState} from 'react'
import {deliveryMessage,isPdf,whatsappDraft,whatsappNumber,type DeliveryService} from './customerDelivery'
import {services} from './ancfccServices'
import GuidedDialog from './GuidedDialog'

export default function WhatsAppDelivery({name,phone,service,onClose,onConfirmSent,sent}:{
 name:string;phone:string;service:DeliveryService;onClose:()=>void;onConfirmSent:()=>Promise<boolean>;sent:boolean
}){
 const [pdf,setPdf]=useState<File|null>(null)
 const [message,setMessage]=useState(()=>deliveryMessage(service))
 const [ack,setAck]=useState(false)
 const [confirm,setConfirm]=useState(false)
 const [busy,setBusy]=useState(false)
 const [status,setStatus]=useState('')
 const version=useRef(0)
 const number=whatsappNumber(phone)
 const draft=whatsappDraft(phone,message)
 const canShare=!!pdf&&!!navigator.canShare?.({files:[pdf]})
 async function choose(file:File|null){
  const id=++version.current
  setPdf(null);setAck(false);setStatus('')
  if(!file)return
  const valid=await isPdf(file).catch(()=>false)
  if(id!==version.current)return
  if(valid)setPdf(file)
  else setStatus('Choisissez un vrai document PDF.')
 }
 async function share(){
  if(!pdf||!number||!ack||!canShare)return
  try{
   await navigator.share({text:message.trim(),files:[pdf]})
   setStatus('Vérifiez dans WhatsApp que le message et le PDF sont bien partis. Le dossier ne sera pas marqué envoyé automatiquement.')
  }catch(e){
   if(!(e instanceof DOMException&&e.name==='AbortError'))setStatus('Partage direct indisponible : ouvrez WhatsApp et joignez le PDF manuellement.')
  }
 }
 async function markSent(){
  if(!confirm||busy||sent||!number)return
  setBusy(true);setStatus('')
  try{
   if(!await onConfirmSent())setStatus('Impossible de mettre à jour le dossier. Réessayez.')
  }catch{setStatus('Impossible de mettre à jour le dossier. Réessayez.')}
  finally{setBusy(false)}
 }
 return <GuidedDialog title="Préparer la remise WhatsApp" onCancel={onClose}>
  <p><strong>{name}</strong> · {service==='commercial_register'?'Extrait du registre du commerce':services[service].label}<br/>Numéro du dossier : <strong dir="ltr">{number?'+'+number:phone||'non renseigné'}</strong></p>
  {!number&&<p role="alert">Corrigez le numéro dans le dossier avant de partager.</p>}
  <label>Message à envoyer<textarea className="input" rows={4} maxLength={900} value={message} onChange={e=>{setMessage(e.target.value);setAck(false)}}/></label>
  <label>PDF du dossier (depuis Fichiers / Téléchargements)<input className="input" type="file" accept=".pdf,application/pdf" onChange={e=>{void choose(e.target.files?.[0]??null)}}/></label>
  <p className="text-sm text-slate-600">Le PDF est pris sur cet appareil. Il n’est pas enregistré sur le serveur. Si tu ouvres le chat par le lien, joins le PDF toi-même avant l’envoi.</p>
  <label className="flex items-start gap-2"><input type="checkbox" checked={ack} disabled={!number||!pdf} onChange={e=>setAck(e.target.checked)}/> J’ai vérifié le numéro et le PDF du bon client.</label>
  <div className="flex flex-wrap gap-3">
   {ack&&draft&&<a href={draft} target="_blank" rel="noopener noreferrer" className="guided-button guided-button-secondary">Ouvrir le chat avec le message</a>}
   {canShare&&<button type="button" disabled={!ack||!draft} onClick={()=>void share()} className="guided-button guided-button-primary">Partager le PDF et le message</button>}
  </div>
  {canShare&&<p className="text-xs text-slate-600">Dans le menu de partage, choisis WhatsApp puis vérifie le destinataire et la présence du message.</p>}
  {!sent&&<div className="space-y-2 border-t pt-3">
   <label className="flex items-start gap-2"><input type="checkbox" checked={confirm} disabled={!number||busy} onChange={e=>setConfirm(e.target.checked)}/> J’ai vérifié dans WhatsApp que le message et le PDF ont été envoyés.</label>
   <button type="button" disabled={!confirm||!number||busy} onClick={()=>void markSent()} className="guided-button guided-button-secondary">Marquer envoyé</button>
  </div>}
  {sent&&<p role="status">Envoi marqué effectué dans le dossier.</p>}
  {status&&<p role="status">{status}</p>}
  <button type="button" onClick={onClose} className="guided-button guided-button-secondary">Fermer</button>
 </GuidedDialog>
}
