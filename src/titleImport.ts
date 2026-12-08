import type { AncfccService } from './ancfccServices'
import { normalizeTitle, officeOptions } from './conservations'

export type LandTitle = {office:string; number:string; index:string; special:string}
export function titleKey(title:LandTitle) {
  const t=normalizeTitle(title)
  return JSON.stringify([t.office,t.number.trim().replace(/^0+(?=\d)/,''),t.index,t.special.trim().toUpperCase()])
}
export function duplicateTitle(titles:LandTitle[]) {
  const seen=new Set<string>()
  for(const [i,title] of titles.entries()) {
    if(!title.number.trim() || !title.index || !title.office)continue
    const key=titleKey(title)
    if(seen.has(key))return i
    seen.add(key)
  }
  return -1
}
export function importTitles(text:string, template:LandTitle, existing:LandTitle[], service:AncfccService = 'property') {
  const {office,index}=normalizeTitle(template,service)
  const {indices:officeIndices,specials:officeSpecialIndices}=officeOptions(service)
  if(!Object.hasOwn(officeIndices,office))throw new Error('Choisissez d’abord la conservation du premier titre.')
  const rows=text.split(/\r?\n/).filter(line=>line.trim())
  if(!rows.length)throw new Error('Collez au moins un titre.')
  const added:LandTitle[]=[]
  const seen=new Set(existing.filter(t=>t.number.trim()).map(titleKey))
  let duplicates=0
  for(const [i,line] of rows.entries()) {
    const parts=line.trim().split(/[\t;/]/).map(s=>s.trim().toUpperCase())
    const [number,code=index,special='']=parts
    if(parts.length>3 || !/^\d+$/.test(number) || !officeIndices[office].includes(code) ||
        (special && !officeSpecialIndices[office].includes(special))) {
      throw new Error(`Ligne ${i+1} — vérifiez le numéro, l’indice et l’indice spécial.`)
    }
    const title={office,number,index:code,special}
    const key=titleKey(title)
    if(seen.has(key)){duplicates++;continue}
    seen.add(key)
    added.push(title)
  }
  return {added,duplicates}
}
