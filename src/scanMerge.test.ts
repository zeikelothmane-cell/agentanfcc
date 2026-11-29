import {expect,it} from 'vitest'
import {mergeScan} from './identity'
const old={last:'ANCIEN',first:'ANCIEN',lastAr:null,firstAr:null,cin:'',address:''}
it('remplit les champs existants avec les valeurs scannées, sans translittération',()=>{
 expect(mergeScan(old,{last:'EXEMPLE',first:'AMINE',lastAr:'مثال',firstAr:'أمين'},new Set())).toMatchObject({last:'EXEMPLE',first:'AMINE',lastAr:'مثال',firstAr:'أمين'})
 expect(mergeScan(old,{last:'EXEMPLE'},new Set()).lastAr).toBe('')
})
it('préserve les corrections manuelles et les données du recto après le verso',()=>{
 expect(mergeScan({...old,first:'CORRIGE',lastAr:'مثال'},{first:'ERREUR',address:'FES'},new Set(['first']))).toMatchObject({first:'CORRIGE',lastAr:'مثال',address:'FES'})
})
