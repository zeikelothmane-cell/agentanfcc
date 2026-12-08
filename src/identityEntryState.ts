import {suggestArabic} from './arabicName'

export type Identity = {last:string; first:string; lastAr:string|null; firstAr:string|null; cin:string; address:string}
export const emptyIdentity: Identity = {last:'',first:'',lastAr:null,firstAr:null,cin:'',address:''}

export function arabicValues(value:Identity) {
 return {lastAr:value.lastAr ?? suggestArabic(value.last),firstAr:value.firstAr ?? suggestArabic(value.first)}
}

// A failed scan uses an empty string to avoid inventing what is on the card.
// Typing in French is a separate action: restore suggestions for that field only.
export function editIdentity(value:Identity,key:keyof Identity,text:string):Identity{
 const updated={...value,[key]:text}
 if(key==='first'&&!value.firstAr)updated.firstAr=null
 if(key==='last'&&!value.lastAr)updated.lastAr=null
 return updated
}
