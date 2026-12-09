import {services,type AncfccService} from './ancfccServices'

export type DepositTicket = {
 firstName:string; lastName:string; service:string; businessDate?:string
 customerDue?:number|null
 cpp?:string; titles?:readonly string[]
 rc?: {number:string|null; court:string|null; business?:string}
}

export function ancfccDepositTicket(entry:{
 first_name:string; last_name:string; service:AncfccService; business_date:string; cpp:string
 title_keys:readonly string[]; customer_payment_status?:string|null; customer_due?:number|null
}):DepositTicket {
 return {
  firstName:entry.first_name, lastName:entry.last_name, service:services[entry.service].label,
  businessDate:entry.business_date, cpp:entry.cpp, titles:entry.title_keys,
  customerDue:entry.customer_payment_status==='on_account'?entry.customer_due:null,
 }
}

export function depositTitle(key:string):{office:string; reference:string} {
 try {
  const parts:unknown=JSON.parse(key)
  if(Array.isArray(parts)&&parts.length>=3&&parts.length<=4&&parts.every(part=>typeof part==='string')&&parts[0]&&parts[1]&&parts[2]){
   const [office,number,index,special]=parts as string[]
   return {office,reference:[number,index,special].filter(Boolean).join(' / ')}
  }
 } catch { /* Keep the exact stored reference of legacy entries. */ }
 return {office:'',reference:key}
}
