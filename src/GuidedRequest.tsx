import { TriangleAlert, ArrowRight, ArrowUpRight, FileCheck2, FolderOpen, IdCard, Landmark, Layers3, Map, Plus, Ruler, Ticket, Trash2 } from 'lucide-react'
import IdentityEntry, { emptyIdentity, arabicValues, type Identity } from './IdentityEntry'
import { useState, useEffect, useRef } from 'react'
import { supabase } from './session'
import {api} from './api'
import CustomerFollowUp from './CustomerFollowUp'
import {customerFollowUpFields,emptyFollowUp,whatsappNumber} from './customerDelivery'
import type { Client } from './types'

import { normalizeTitle, officeOptions } from './conservations'
import TitlePaste from './TitlePaste'
import PortalLaunch from './PortalLaunch'
import GuidedDialog from './GuidedDialog'
import ServiceRegister from './ServiceRegister'
import DepositTicketDialog from './DepositTicketDialog'
import {ancfccDepositTicket,type DepositTicket} from './depositTicket'
import { duplicateTitle, titleKey } from './titleImport'
import { amount, businessDate, normalizeCpp, normalizePhone, officialUrl, serviceOptions, services, type AncfccService } from './ancfccServices'
type Title = { office: string; number: string; index: string; special: string }
type Saved = {service:AncfccService;phone:string|null;last_fr:string|null;first_fr:string|null;identity_number:string|null;id:string;client_id:string|null;last_ar:string;first_ar:string;address:string;email:string;titles:Title[];step:number;cpp:string;updated_at:string}
const emptyTitle = (): Title => ({office:'',number:'',index:'',special:''})
const serviceIcons = { property: FileCheck2, plan: Map, area: Ruler }
export default function GuidedRequest({clients,showSummary,onClientSaved}:{clients:Client[];showSummary:boolean;onClientSaved:(client:Client)=>void}) {
 const [clientId,setClientId]=useState('')
 const [identity,setIdentity]=useState<Identity>(emptyIdentity)
 const [entryKey,setEntryKey]=useState(0)
 const {lastAr,firstAr}=arabicValues(identity)
 const address=identity.address
 const [email,setEmail]=useState('')
 const [titles,setTitles]=useState<Title[]>([emptyTitle()])
 const [step,setStep]=useState(0)
 const [cpp,setCpp]=useState('')
 const [selectedService,setService]=useState<AncfccService | null>(null)
 const service=selectedService ?? 'property'
 const { indices: officeIndices, specials: officeSpecialIndices } = officeOptions(service)
 const [phone,setPhone]=useState('')
 const [fee,setFee]=useState('')
 const [customer,setCustomer]=useState(emptyFollowUp)
 const [clientNotice,setClientNotice]=useState('')
 const [revision,setRevision]=useState(0)
 const [lastTicket,setLastTicket]=useState<DepositTicket|null>(null)
 const [ticketOpen,setTicketOpen]=useState(false)
 const saving=useRef(false)
 const feeInput=useRef<HTMLInputElement>(null)
 const serviceInput=useRef<HTMLButtonElement>(null)
 const [titleCheck,setTitleCheck]=useState<{ query:string; service:AncfccService; keys:string[] } | null>(null)
 const [duplicateAlarm,setDuplicateAlarm]=useState(false)
 const lastAlarm=useRef('')
 const audio=useRef<AudioContext | null>(null)
 const picker=useRef<HTMLElement>(null)
 function enableSound(){
  if(!window.AudioContext)return
  try{
   audio.current??=new AudioContext()
   if(audio.current.state==='suspended')void audio.current.resume().catch(()=>{})
  }catch { /* The visual warning remains available. */ }
 }
 useEffect(()=>()=>{if(audio.current)void audio.current.close().catch(()=>{});audio.current=null},[])
 function changeService(){
  requestAnimationFrame(()=>{
   picker.current?.scrollIntoView({block:'start',behavior:'smooth'})
   serviceInput.current?.focus({preventScroll:true})
  })
 }
 const titleQuery=JSON.stringify(titles.filter(t=>t.office&&t.index&&t.number.trim()).map(titleKey))
 const matchingCheck=titleCheck?.query===titleQuery&&titleCheck.service===selectedService ? titleCheck : null
 const duplicateKeys=matchingCheck?.keys ?? []
 const duplicateSignature=duplicateKeys.length ? service+':'+JSON.stringify([...duplicateKeys].sort()) : ''
 useEffect(()=>{
  if(!duplicateSignature)return
  if(lastAlarm.current===duplicateSignature)return
  lastAlarm.current=duplicateSignature
  setDuplicateAlarm(true)
  const context=audio.current
  if(context?.state!=='running')return
  const now=context.currentTime
  for(const [index,frequency] of [770,510].entries()){
   const tone=context.createOscillator()
   const gain=context.createGain()
   const start=now+index*0.19
   tone.frequency.value=frequency
   gain.gain.setValueAtTime(0.001,start)
   gain.gain.exponentialRampToValueAtTime(0.14,start+0.025)
   gain.gain.exponentialRampToValueAtTime(0.001,start+0.14)
   tone.connect(gain).connect(context.destination)
   tone.start(start)
   tone.stop(start+0.15)
  }
 },[duplicateSignature])
 useEffect(()=>{
  const client=supabase
  const keys=JSON.parse(titleQuery) as string[]
  if(!client||!selectedService||!keys.length)return
  let active=true
  const wait=window.setTimeout(async()=>{
   const result=await client.from('ancfcc_daily_titles').select('title_key')
    .eq('business_date',businessDate()).eq('service',selectedService).filter('title_key','in','('+keys.map(key=>JSON.stringify(key)).join(',')+')')
   if(active&&!result.error)setTitleCheck({query:titleQuery,service:selectedService,keys:result.data.map(row=>row.title_key)})
  },250)
  return()=>{active=false;window.clearTimeout(wait)}
 },[titleQuery,revision,selectedService])
 const [registerMessage,setRegisterMessage]=useState('')
 const [saved,setSaved]=useState<Saved[]>([])
 const [id,setId]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const [scanBusy,setScanBusy]=useState(false)
 async function load() {
  if(!supabase)return
  const {data,error}=await supabase.from('guided_cases').select('*').order('updated_at',{ascending:false})
  if(error){setMessage('Lecture impossible');return}
  setSaved((data||[]) as Saved[])
 }
 useEffect(()=>{void load()},[])
 function openCase(d:Saved){fillIdentity(d.client_id??'',d);setId(d.id);setClientId(d.client_id??'');setEmail(d.email);setTitles(d.titles.length?d.titles.map(title=>normalizeTitle(title,d.service)):[emptyTitle()]);setStep(d.step);setCpp(d.cpp||'');setFee('');setCustomer(emptyFollowUp);setClientNotice('');setService(d.service||'property');setRegisterMessage('');setMessage('Dossier chargé')}
 function reset(){lastAlarm.current='';setDuplicateAlarm(false);fillIdentity('');setId('');setClientId('');setEmail('');setTitles([emptyTitle()]);setStep(0);setCpp('');setFee('');setCustomer(emptyFollowUp);setClientNotice('');setService(null);setRegisterMessage('');setMessage('')}
 async function save(){
  if(!supabase||(!clientId&&!id)||busy)return
  setBusy(true);setMessage('')
  try{
   const payload={client_id:clientId||null,last_fr:identity.last,first_fr:identity.first,identity_number:identity.cin,last_ar:lastAr,first_ar:firstAr,address,email,titles,step,cpp,service,phone,updated_at:new Date().toISOString()}
   const result=id?await supabase.from('guided_cases').update(payload).eq('id',id).select().single():await supabase.from('guided_cases').insert(payload).select().single()
   if(result.error)throw result.error
   setId(result.data.id);await load();setMessage('Dossier enregistré')
  }catch{setMessage('Échec de la sauvegarde. Réessayez.')}finally{setBusy(false)}
 }
 async function storeClient(){
  if(busy||scanBusy||clientId)return
  const firstName=identity.first.trim(),lastName=identity.last.trim(),cin=identity.cin.trim().toUpperCase()
  const telephone=normalizePhone(phone)
  if(!firstName||!lastName||!cin||!/^\+?[0-9]{8,15}$/.test(telephone)){
   setClientNotice('Saisissez le nom, le prénom, la CIN et le téléphone avant de créer la fiche client.');return
  }
  const existing=clients.find(c=>c.cin.trim().toUpperCase()===cin)
  if(existing){
   setClientNotice('Cette CIN existe déjà. Sélectionnez le client dans la liste pour réutiliser sa fiche.');return
  }
  setBusy(true);setClientNotice('')
  try{
   const client=await api.clients.create({firstName,lastName,cin,address,phone:telephone,landTitle:'',firstAr,lastAr})
   onClientSaved(client);setClientId(client.id);setClientNotice('Fiche client enregistrée. Elle pourra être réutilisée dans un autre dossier.')
  }catch(e){setClientNotice(e instanceof Error?e.message:'Enregistrement de la fiche client impossible.')}
  finally{setBusy(false)}
 }
 async function recordService(){
  if(!supabase||!selectedService||busy||scanBusy||saving.current)return
  const code=normalizeCpp(cpp)
  const telephone=normalizePhone(phone)
  const completeTitles=titles.filter(t=>t.office||t.index||t.number.trim()||t.special)
  if(!completeTitles.length||completeTitles.some(t=>!t.office||!t.index||!/^\d+$/.test(t.number))){
   setRegisterMessage('Renseignez la conservation, le numéro et l’indice de chaque titre foncier.')
   return
  }
  if(duplicateTitle(completeTitles)>=0){
   setRegisterMessage('Le même titre foncier figure plusieurs fois dans ce formulaire.')
   return
  }
  const price=fee.trim().replace(',','.')
  if(!identity.last.trim()||!identity.first.trim()||!/^\+?[0-9]{8,15}$/.test(telephone)||!code||code.length>100){
   setRegisterMessage('Vérifiez le nom, le prénom, le téléphone et le code CPP.')
   return
  }
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(price)){
   setRegisterMessage('Saisissez les frais de service en DH. Indiquez 0 si le service est offert.')
   feeInput.current?.focus()
   return
  }
  let followUp:ReturnType<typeof customerFollowUpFields>
  try{followUp=customerFollowUpFields(customer)}catch(e){setRegisterMessage((e as Error).message);return}
  if(customer.delivery==='whatsapp'&&!whatsappNumber(telephone)){
   setRegisterMessage('Pour WhatsApp, vérifiez le téléphone marocain ou utilisez le format international.');return
  }
  saving.current=true
  setBusy(true)
  setRegisterMessage('')
  try{
   const {error}=await supabase.from('ancfcc_service_register').insert({
    service,last_name:identity.last.trim(),first_name:identity.first.trim(),
    phone:telephone,cpp:code,service_fee:Number(price),title_keys:completeTitles.map(titleKey),
    client_id:clientId||null,...followUp,
   })
   if(error?.code==='23505'){
    setRegisterMessage('Un titre foncier de ce dossier a déjà été enregistré aujourd’hui pour ce service.')
    setRevision(value=>value+1)
    return
   }
   if(error)throw error
   setLastTicket(ancfccDepositTicket({first_name:identity.first.trim(),last_name:identity.last.trim(),service,cpp:code,business_date:businessDate(),title_keys:completeTitles.map(titleKey),...followUp}))
   reset()
   setRevision(value=>value+1)
   setMessage('')
   setRegisterMessage('Dossier enregistré. Choisissez le service du client suivant.')
   requestAnimationFrame(()=>serviceInput.current?.focus())
  }catch{
   setRegisterMessage('Enregistrement indisponible. Les informations saisies sont conservées.')
  }finally{
   saving.current=false
   setBusy(false)
  }
 }
 async function removeDraft(){
  if(!supabase||!id||busy||!window.confirm('Supprimer définitivement ce brouillon ?'))return
  setBusy(true)
  try{
   const {data,error}=await supabase.from('guided_cases').delete().eq('id',id).select('id').maybeSingle()
   if(error||!data)throw new Error()
   reset()
   await load()
   setMessage('Brouillon supprimé.')
  }catch{setMessage('Suppression du brouillon impossible.')}
  finally{setBusy(false)}
 }
 function fillIdentity(value:string,snapshot?:Saved){
  const c=clients.find(c=>c.id===value)
  setPhone(snapshot?.phone??c?.phone??'')
  setEntryKey(old=>old+1)
  setIdentity({last:snapshot?.last_fr??c?.lastName??'',first:snapshot?.first_fr??c?.firstName??'',cin:snapshot?.identity_number??c?.cin??'',
    lastAr:(snapshot?snapshot.last_ar:c?.lastAr)||null,firstAr:(snapshot?snapshot.first_ar:c?.firstAr)||null,address:(snapshot?snapshot.address:c?.address)||''})

 }
 const change=(i:number,key:keyof Title,value:string)=>setTitles(old=>old.map((t,j)=>i===j?{...t,[key]:value}:t))
 return <section className="guided-shell" onPointerDownCapture={enableSound} onKeyDownCapture={enableSound}>
 <header className="guided-hero">
  <div className="guided-hero-mark" aria-hidden="true"><Landmark size={26} strokeWidth={1.5}/></div>
  <div className="relative">
   <h1>Assistant ANCFCC</h1>
   <p>Choisissez le document demandé par votre client.</p>
  </div>
 </header>
 <section ref={picker} aria-labelledby="guided-services" className="space-y-3 scroll-mt-24">
  <div className="guided-toolbar">
   <h2 id="guided-services">Choisir un service</h2>
   <label className="guided-drafts"><FolderOpen size={17} aria-hidden="true"/>
    <select aria-label="Ouvrir un brouillon" disabled={busy||scanBusy} value={id} onChange={e=>{const d=saved.find(x=>x.id===e.target.value);if(d)openCase(d);else reset()}}>
     <option value="">Ouvrir un brouillon</option>
     {saved.map(d=><option key={d.id} value={d.id}>{d.last_fr||clients.find(c=>c.id===d.client_id)?.lastName||'Client'} · {new Date(d.updated_at).toLocaleDateString('fr-MA')}</option>)}
    </select>
   </label>
  </div>
  <div className="guided-services" aria-label="Service demandé">
   {serviceOptions.map((option,index)=>{
    const Icon=serviceIcons[option]
    return <button key={option} ref={index===0?serviceInput:undefined} type="button" className="guided-service" data-service={option}
     disabled={busy||scanBusy} aria-pressed={selectedService===option} aria-controls={selectedService?'guided-form':undefined}
     onClick={()=>{if(option!==selectedService){lastAlarm.current='';setDuplicateAlarm(false);setRegisterMessage('')}setService(option);setTitles(old=>old.map(title=>normalizeTitle(title,option)))}}>
     <span className="guided-service-icon"><Icon size={23} strokeWidth={1.7}/></span>
     <span className="guided-service-copy">
      <strong>{services[option].label}</strong>
      <span>{amount(services[option].fee)} <span aria-hidden="true">·</span> Tarif ANCFCC</span>
     </span>
     <span className="guided-service-arrow"><ArrowUpRight size={19} aria-hidden="true"/></span>
    </button>
   })}
  </div>
 </section>
 {registerMessage.startsWith('Dossier enregistré')&&<div className="guided-success flex flex-wrap items-center gap-3"><p role="status">{registerMessage}</p>
  {lastTicket&&<button type="button" className="guided-button guided-button-secondary" onClick={()=>setTicketOpen(true)}>Ticket de dépôt</button>}</div>}
 {ticketOpen&&lastTicket&&<DepositTicketDialog ticket={lastTicket} close={()=>setTicketOpen(false)}/>}
 {message&&!selectedService&&<p role="status">{message}</p>}
 {selectedService&&<div id="guided-form" className="guided-form studio-section-enter">
  <div className="guided-form-title">
   <h2>{services[service].label}</h2>
   <button type="button" disabled={busy||scanBusy} onClick={reset} className="guided-button guided-button-secondary"><Plus size={17}/> Nouveau dossier</button>
  </div>
  <div className="guided-panel space-y-4">
   <h3 className="guided-panel-heading"><IdCard size={20}/> Informations du client</h3>
 <label>Client<select className="input" value={clientId} disabled={scanBusy||busy} onChange={e=>{setId('');setClientId(e.target.value);fillIdentity(e.target.value);setEmail('');setTitles([emptyTitle()]);setCpp('');setFee('');setCustomer(emptyFollowUp);setClientNotice('');setRegisterMessage('');setStep(0)}}><option value="">Choisir un client</option>{clients.map(c=><option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</select></label>
 <IdentityEntry key={entryKey} value={identity} update={setIdentity} busy={busy||scanBusy} onScan={setScanBusy}/>
 <div className="grid gap-4 sm:grid-cols-2"><label>Téléphone du client<input className="input" type="tel" autoComplete="tel" disabled={busy} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
 <label>Email<input className="input" type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label></div>
 {!clientId&&<button type="button" disabled={busy||scanBusy} onClick={()=>void storeClient()} className="guided-button guided-button-secondary">Enregistrer la fiche client</button>}
 {clientNotice&&<p role="status" className="text-sm">{clientNotice}</p>}
 </div>
 <div className="guided-panel space-y-4"><h3 className="guided-panel-heading"><Layers3 size={20}/> Titres fonciers</h3>
 {titles.map((t,i)=>{
 const indices=Object.hasOwn(officeIndices,t.office)?officeIndices[t.office]:[]
 const specials=Object.hasOwn(officeSpecialIndices,t.office)?officeSpecialIndices[t.office]:[]
 return <div key={i} className="guided-title-row grid gap-4 sm:grid-cols-2">
 <label>Conservation foncière<select className="input" value={t.office} onChange={e=>{const office=e.target.value;setTitles(old=>old.map((row,j)=>j===i?{...row,office,index:'',special:''}:row))}}>
   <option value="">Choisir une conservation</option>
   {t.office&&!Object.hasOwn(officeIndices,t.office)&&<option value={t.office}>{t.office} (valeur enregistrée)</option>}
   {Object.keys(officeIndices).map(name=><option key={name}>{name}</option>)}
 </select></label>
 <label>Numéro<input className="input" inputMode="numeric" value={t.number} onChange={e=>change(i,'number',e.target.value.replace(/[^0-9]/g,''))}/></label>
 <label>Indice<select className="input" value={t.index} disabled={!t.office} onChange={e=>change(i,'index',e.target.value)}>
   <option value="">{t.office?'Choisir un indice':'Choisir d’abord la conservation'}</option>
   {t.index&&!indices.includes(t.index)&&<option value={t.index}>{t.index} (valeur enregistrée)</option>}
   {indices.map(value=><option key={value}>{value}</option>)}
 </select></label>
 <label>Indice spécial<select className="input" disabled={!t.office} value={t.special} onChange={e=>change(i,'special',e.target.value)}><option value="">Aucun</option>{t.special&&!specials.includes(t.special)&&<option value={t.special}>{t.special} (valeur enregistrée)</option>}{specials.map(value=><option key={value}>{value}</option>)}</select></label>
 {titles.length>1&&<button type="button" className="guided-delete" onClick={()=>setTitles(old=>old.filter((_,j)=>j!==i))}><Trash2 size={15}/> Retirer ce titre</button>}
 </div>})}
 <button type="button" className="guided-button guided-button-secondary" onClick={()=>setTitles(old=>[...old,{...emptyTitle(),office:old[0]?.office||''}])}><Plus size={17}/> Ajouter un titre</button>
 <TitlePaste service={service} titles={titles} setTitles={setTitles}/>
 {duplicateKeys.length>0&&<p role="alert" className="font-medium text-red-700">
  Déjà enregistré aujourd’hui : {titles.filter(t=>duplicateKeys.includes(titleKey(t))).map(t=>[t.office,t.number,t.index,t.special].filter(Boolean).join(' / ')).join(', ')}. Service demandé : {services[service].label}.
 </p>}
 {duplicateAlarm&&duplicateKeys.length>0&&<GuidedDialog title="Dossier déjà enregistré aujourd’hui" onCancel={()=>setDuplicateAlarm(false)}>
  <p className="flex items-start gap-2"><TriangleAlert size={21} className="shrink-0 text-red-700" aria-hidden="true"/><span>Le service <strong>{services[service].label}</strong> a déjà été enregistré aujourd’hui pour les titres suivants.</span></p>
  <ul>{titles.filter(t=>duplicateKeys.includes(titleKey(t))).map((t,index)=><li key={index}>{[t.office,t.number,t.index,t.special].filter(Boolean).join(' / ')}</li>)}</ul>
  <div className="guided-dialog-actions">
   <button type="button" className="guided-button guided-button-secondary" onClick={()=>{setDuplicateAlarm(false);changeService()}}>Changer le service</button>
   <button type="button" autoFocus className="guided-button guided-button-primary" onClick={()=>setDuplicateAlarm(false)}>Compris</button>
  </div>
 </GuidedDialog>}
 {duplicateKeys.length===0&&<PortalLaunch service={service} onChangeService={changeService} draft={{fields:{TextBoxNom:identity.last,TextBoxPrenom:identity.first,TextBoxIdentifiant:identity.cin,TextBoxNomAr:lastAr,TextBoxPrenomAr:firstAr,TextBoxAdresse:address,TextBoxEmail:email},titles}}/>}
 {duplicateKeys.length===0&&<a href={officialUrl(service)} target="_blank" rel="noopener noreferrer" className="guided-inline-link">Ouvrir le portail en saisie manuelle</a>}
 </div>
 <div className="guided-panel space-y-4"><h3 className="guided-panel-heading"><Ticket size={20}/> Enregistrer le dossier et le CPP</h3>
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();void recordService()}}>
 <label>Code de suivi CPP<input className="input" value={cpp} disabled={busy} maxLength={100} onChange={e=>setCpp(e.target.value)} onPaste={e=>{
  const code=normalizeCpp(e.clipboardData.getData('text'))
  if(!code||code.length>100)return
  e.preventDefault()
  setCpp(code)
  requestAnimationFrame(()=>feeInput.current?.focus())
 }} autoComplete="off" required/></label>
 {cpp.trim()&&<label>Combien avez-vous demandé au client en frais de service (DH) ?
 <input ref={feeInput} className="input" type="text" inputMode="decimal" maxLength={11} disabled={busy} value={fee} onChange={e=>setFee(e.target.value)} required/>
 </label>}
 <CustomerFollowUp value={customer} update={setCustomer} disabled={busy||scanBusy}/>
 <button disabled={busy||scanBusy||!cpp.trim()||duplicateKeys.length>0} className="guided-button guided-button-primary">{busy?'Enregistrement…':'Enregistrer le dossier'} <ArrowRight size={16}/></button>
 {registerMessage&&!registerMessage.startsWith('Dossier enregistré')&&<p className="text-sm text-red-700" role="alert">{registerMessage}</p>}
 </form>
 </div>
 <div className="guided-draft-actions"><button disabled={busy||scanBusy||(!clientId&&!id)} onClick={save} className="guided-button guided-button-secondary">{busy?'Enregistrement…':'Enregistrer le brouillon'}</button>
 {id&&<button type="button" disabled={busy||scanBusy} className="guided-delete" onClick={()=>void removeDraft()}><Trash2 size={15}/> Supprimer le brouillon</button>}</div>
 <p role="status">{message}</p>
 {showSummary&&<ServiceRegister revision={revision}/>}
 </div>}
 </section>
}
