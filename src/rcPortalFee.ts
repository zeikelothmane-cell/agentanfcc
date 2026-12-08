export type RcVisit = {id:string;openedAt:number}
const maximumAge=12*60*60*1000
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
export function parseRcVisit(raw:string|null,now=Date.now()):RcVisit|null{
 if(!raw)return null
 try{
  const item=JSON.parse(raw)
  if(typeof item?.id!=='string'||!uuid.test(item.id)||typeof item.openedAt!=='number'||item.openedAt>now||now-item.openedAt>maximumAge)return null
  return {id:item.id,openedAt:item.openedAt}
 }catch{return null}
}

export function parseRcFee(raw:string):number|null{
 const text=raw.trim().replace(',','.')
 return /^\d{1,8}(?:\.\d{1,2})?$/.test(text)?Number(text):null
}

export const standardRcOperation='Demande d’extrait RC'

export function parseRcNumber(raw:string):string|null{
 const value=raw.trim()
 return /^\d{1,20}$/.test(value)?value:null
}
