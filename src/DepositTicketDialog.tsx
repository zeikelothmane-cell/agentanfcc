import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {Printer} from 'lucide-react'
import {amount} from './ancfccServices'
import {depositTitle,type DepositTicket} from './depositTicket'
import GuidedDialog from './GuidedDialog'
import './depositTicket.css'

const dateFormat=new Intl.DateTimeFormat('fr-MA',{dateStyle:'long',timeZone:'UTC'})
function TicketSheet({ticket,print=false}:{ticket:DepositTicket;print?:boolean}){
 const date=ticket.businessDate?new Date(ticket.businessDate+'T00:00:00Z'):null
 return <article className={print?'deposit-ticket deposit-ticket-print':'deposit-ticket deposit-ticket-preview'}>
  <header className="deposit-ticket-header">
   <p>STE IGL · FÈS</p>
   <h1>Ticket de dépôt</h1>
   {date&&!Number.isNaN(date.valueOf())&&<time dateTime={ticket.businessDate}>Enregistré le {dateFormat.format(date)}</time>}
  </header>
  <dl className="deposit-ticket-identity">
   <div><dt>Nom</dt><dd dir="auto">{ticket.lastName}</dd></div>
   <div><dt>Prénom</dt><dd dir="auto">{ticket.firstName}</dd></div>
   <div className="deposit-ticket-wide"><dt>Service demandé</dt><dd>{ticket.service}</dd></div>
   {ticket.rc?.number&&<div><dt>Numéro RC</dt><dd dir="auto">{ticket.rc.number}</dd></div>}
   {ticket.rc?.court&&<div><dt>Tribunal</dt><dd dir="auto">{ticket.rc.court}</dd></div>}
   {ticket.rc?.business&&<div className="deposit-ticket-wide"><dt>Entreprise</dt><dd dir="auto">{ticket.rc.business}</dd></div>}
  </dl>
  {ticket.cpp&&<p className="deposit-ticket-code"><span>Code de suivi CPP du dossier</span><strong dir="ltr">{ticket.cpp}</strong></p>}
  {!!ticket.titles?.length&&<>
   <h3 className="deposit-ticket-title">Titres fonciers demandés ({ticket.titles.length})</h3>
   <table className="deposit-ticket-table"><thead><tr><th scope="col">Conservation</th><th scope="col">Titre / indice</th></tr></thead>
    <tbody>{ticket.titles.map((key,i)=>{
     const {office,reference}=depositTitle(key)
     return <tr key={i}><td dir="auto">{office||'Non renseignée'}</td><td dir="ltr">{reference}</td></tr>
    })}</tbody>
   </table>
  </>}
  {ticket.customerDue!=null&&ticket.customerDue>0&&<p className="deposit-ticket-due">Reste à payer : <strong>{amount(ticket.customerDue)}</strong></p>}
  <p className="deposit-ticket-disclaimer">Justificatif de dépôt chez STE IGL. Ne remplace pas le document officiel.</p>
 </article>
}

export default function DepositTicketDialog({ticket,close}:{ticket:DepositTicket;close:()=>void}){
 const needsIdentity=!ticket.firstName.trim()||!ticket.lastName.trim()
 const [name,setName]=useState({firstName:ticket.firstName,lastName:ticket.lastName})
 const current={...ticket,firstName:name.firstName.trim(),lastName:name.lastName.trim()}
 const ready=!!current.firstName&&!!current.lastName
 useEffect(()=>{
  if(!ready)return
  document.body.classList.add('deposit-ticket-print-mode')
  return()=>document.body.classList.remove('deposit-ticket-print-mode')
 },[ready])
 return <>
  <GuidedDialog title="Aperçu du ticket de dépôt" onCancel={close}>
   {needsIdentity&&<div className="my-3 grid gap-2 sm:grid-cols-2">
    <label>Nom du client<input autoComplete="off" className="input" value={name.lastName} maxLength={120} onChange={e=>setName({...name,lastName:e.target.value})}/></label>
    <label>Prénom du client<input autoComplete="off" className="input" value={name.firstName} maxLength={120} onChange={e=>setName({...name,firstName:e.target.value})}/></label>
    <p className="text-xs text-slate-600 sm:col-span-2">Ces noms servent uniquement au ticket et ne sont pas enregistrés dans l’opération RC.</p>
   </div>}
   <TicketSheet ticket={current}/>
   <div className="guided-dialog-actions">
    <button type="button" className="guided-button guided-button-secondary" onClick={close}>Fermer</button>
    <button type="button" className="guided-button guided-button-primary" disabled={!ready} onClick={()=>window.print()}><Printer size={16} aria-hidden="true"/> Imprimer / PDF</button>
   </div>
  </GuidedDialog>
  {ready&&createPortal(<TicketSheet ticket={current} print/>,document.body)}
 </>
}
