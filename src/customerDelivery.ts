import type { AncfccService } from './ancfccServices'

export type PaymentStatus = 'paid'|'on_account'
export type DeliveryChannel = 'pickup'|'whatsapp'
export type CustomerFollowUp = { payment: PaymentStatus|''; due: string; delivery: DeliveryChannel|'' }
export const emptyFollowUp:CustomerFollowUp={payment:'',due:'',delivery:''}

export function customerFollowUpFields(values:CustomerFollowUp) {
 const raw=values.due.trim().replace(',','.')
 if(values.payment==='on_account'&&(!/^\d{1,8}(\.\d{1,2})?$/.test(raw)||Number(raw)<=0))
  throw new Error('Indiquez le montant restant à encaisser, en DH.')
 return {customer_payment_status:values.payment||null,customer_due:values.payment==='on_account'?Number(raw):null,delivery_channel:values.delivery||null}
}

export function whatsappNumber(phone:string){
 const value=phone.trim().replace(/[\s.()-]/g,'')
 if(/^0[5-7]\d{8}$/.test(value))return '212'+value.slice(1)
 if(/^(?:\+|00)?212[5-7]\d{8}$/.test(value))return value.replace(/^(?:\+|00)/,'')
 if(/^(?:\+|00)?212/.test(value))return ''
 if(/^(?:\+|00)[1-9]\d{7,14}$/.test(value))return value.replace(/^(?:\+|00)/,'')
 return ''
}
export type DeliveryService=AncfccService|'commercial_register'
const documents:Record<DeliveryService,string>={property:'votre certificat de propriété',plan:'votre plan cadastral',area:'votre calcul de contenance',commercial_register:'votre extrait du registre du commerce'}
export function deliveryMessage(service:DeliveryService){
 return 'Bonjour,\nVous trouverez en pièce jointe '+documents[service]+'.\nBonne journée,\nIGL Fès'
}
export function whatsappDraft(phone:string,message:string){
 const number=whatsappNumber(phone)
 if(!number||!message.trim())return ''
 return 'https://wa.me/'+number+'?text='+encodeURIComponent(message.trim())
}
export async function isPdf(file:File) {
 if(file.size<5||!file.name.toLowerCase().endsWith('.pdf'))return false
 return (await file.slice(0,5).text())==='%PDF-'
}
