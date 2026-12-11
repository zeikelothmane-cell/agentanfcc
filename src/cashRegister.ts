import {amount} from './ancfccServices'
import {parseRcFee} from './rcPortalFee'

export const denominations=[
 [20000,'Billet de 200 DH'],[10000,'Billet de 100 DH'],[5000,'Billet de 50 DH'],[2000,'Billet de 20 DH'],
 [1000,'Pièce de 10 DH'],[500,'Pièce de 5 DH'],[200,'Pièce de 2 DH'],[100,'Pièce de 1 DH'],
 [50,'Pièce de 50 c'],[20,'Pièce de 20 c'],[10,'Pièce de 10 c'],[5,'Pièce de 5 c'],[1,'Pièce de 1 c'],
] as const
export const cashMoney=(cents:number)=>amount(cents/100)
export type Count=Record<string,number>
export const countTotal=(counts:Count)=>denominations.reduce((sum,[value])=>sum+value*(counts[value]??0),0)
export const payments={cash:'Espèces',card:'Carte',transfer:'Virement',other:'Autre'} as const
export const cashKinds={sale:'Vente librairie / Divers',service:'Encaissement d’un service',out:'Sortie d’espèces'} as const
export type CashKind=keyof typeof cashKinds
export type Payment=keyof typeof payments
export type CashEntry={id:string;kind:CashKind;label:string;qty:number;unit_cents:number;payment:Payment;created_at:string;operator?:string;voided?:boolean;void_reason?:string}
export type CashDay={
 day:string;is_admin:boolean;status:'absent'|'open'|'closed';revision?:number;
 opening?:Count;closing?:Count|null;opening_cents?:number;closing_cents?:number|null;expected_cents?:number;difference_cents?:number|null;
 opened_by?:string;closed_by?:string|null;opened_at?:string;closed_at?:string|null;close_note?:string|null;
 cash_in?:number;cash_out?:number;totals?:Partial<Record<Payment,number>>;
 entries:CashEntry[];
}
export function unitCents(value:string){
 const n=parseRcFee(value)
 return n===null||n<=0?null:Math.round(n*100)
}
export const entryTotal=(entry:CashEntry)=>entry.qty*entry.unit_cents
export const cashTime=new Intl.DateTimeFormat('fr-MA',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Casablanca'})
