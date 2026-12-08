import {normalizePhone} from './ancfccServices'
import {customerFollowUpFields,emptyFollowUp,whatsappNumber,type CustomerFollowUp,type DeliveryChannel,type PaymentStatus} from './customerDelivery'
export const justiceRC='https://servicesenligne.justice.gov.ma/#/home'
export const justiceRCPdf='https://servicesenligne.justice.gov.ma/#/delivranceDemande'
export const ompicRC='https://www.ompic.ma/fr/rcc/formulaires-rcc'
export type RCStatus='draft'|'submitted'|'ready'
export const rcStatuses:Record<RCStatus,string>={draft:'À déposer',submitted:'Déposée · en attente',ready:'PDF disponible'}
export type RCDraft={
 clientId:string; business:string; court:string; rc:string; first:string; last:string; phone:string; email:string;
 code:string; stage:RCStatus; customer:CustomerFollowUp
}
export const emptyRC:RCDraft={clientId:'',business:'',court:'',rc:'',first:'',last:'',phone:'',email:'',code:'',stage:'draft',customer:emptyFollowUp}
export function rcPayload(form:RCDraft){
 const rc=form.rc.trim(),court=form.court.trim(),business=form.business.trim()
 const first=form.first.trim(),last=form.last.trim(),phone=normalizePhone(form.phone),email=form.email.trim(),code=form.code.trim()
 if(!/^\d{1,20}$/.test(rc)||!court||!business)throw new Error('Indiquez le numéro RC, le tribunal et l’entreprise.')
 if(!first||!last)throw new Error('Indiquez le nom et le prénom du client.')
 if(phone&&!/^\+?\d{8,15}$/.test(phone))throw new Error('Vérifiez le téléphone.')
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Vérifiez l’adresse e-mail.')
 if(form.stage!=='draft'&&!code)throw new Error('Saisissez le code de demande obtenu sur le portail.')
 if(form.customer.delivery==='whatsapp'&&!whatsappNumber(phone))throw new Error('Vérifiez le numéro destiné à WhatsApp.')
 return {client_id:form.clientId||null,business_name:business,court,rc_number:rc,
  first_name:first,last_name:last,phone:phone||null,email:email||null,request_code:code||null,
  stage:form.stage,...customerFollowUpFields(form.customer)}
}
export type RCRow=ReturnType<typeof rcPayload>&{id:string;created_at:string;updated_at:string;whatsapp_sent_at:string|null}
export function editRC(row:RCRow):RCDraft{
 return {clientId:row.client_id||'',business:row.business_name,court:row.court,rc:row.rc_number,
  first:row.first_name,last:row.last_name,phone:row.phone||'',email:row.email||'',code:row.request_code||'',stage:row.stage,
  customer:{payment:(row.customer_payment_status||'') as PaymentStatus|'',due:row.customer_due===null?'':String(row.customer_due),delivery:(row.delivery_channel||'') as DeliveryChannel|''}}
}
