import {expect,it} from 'vitest'
import {arabicValues,editIdentity,emptyIdentity} from './identityEntryState'
import {mergeScan} from './identity'

it('propose l’arabe après une lecture CIN incomplète, seulement si on saisit le français',()=>{
 const scanned=mergeScan(emptyIdentity,{first:'AMINE'},new Set())
 expect(arabicValues(scanned).firstAr).toBe('')
 expect(arabicValues(editIdentity(scanned,'first','Amina')).firstAr).toBe('أمينة')
})
it('conserve une valeur arabe corrigée même si le français change',()=>{
 const identity=editIdentity(editIdentity(emptyIdentity,'firstAr','أمين'),'first','Amin')
 expect(arabicValues(identity).firstAr).toBe('أمين')
 expect(arabicValues(editIdentity(identity,'first','Omar')).firstAr).toBe('أمين')
})
it('chaque zone est indépendante, et effacer le français efface sa suggestion',()=>{
 let identity=editIdentity(editIdentity(emptyIdentity,'last','El Mansouri'),'first','Abd El Karim')
 expect(arabicValues(identity)).toEqual({lastAr:'المنصوري',firstAr:'عبد الكريم'})
 identity=editIdentity(identity,'first','')
 expect(arabicValues(identity)).toEqual({lastAr:'المنصوري',firstAr:''})
})
