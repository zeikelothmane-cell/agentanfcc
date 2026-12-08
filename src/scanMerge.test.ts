import {expect,it} from 'vitest'
import {fieldsFromScanSide,mergeScan} from './identity'
const old={last:'ANCIEN',first:'ANCIEN',lastAr:null,firstAr:null,cin:'',address:''}
it('remplit les champs existants avec les valeurs scannées, sans translittération',()=>{
 expect(mergeScan(old,{last:'EXEMPLE',first:'AMINE',lastAr:'مثال',firstAr:'أمين'},new Set())).toMatchObject({last:'EXEMPLE',first:'AMINE',lastAr:'مثال',firstAr:'أمين'})
 expect(mergeScan(old,{last:'EXEMPLE'},new Set()).lastAr).toBe('')
})
it('préserve les corrections manuelles et les données du recto après le verso',()=>{
 expect(mergeScan({...old,first:'CORRIGE',lastAr:'مثال'},{first:'ERREUR',address:'FES'},new Set(['first']))).toMatchObject({first:'CORRIGE',lastAr:'مثال',address:'FES'})
})

it('le recto fournit les cinq champs d’identité, le verso uniquement l’adresse',()=>{
 const fields={last:'EXEMPLE',first:'AMINE',lastAr:'مثال',firstAr:'أمين',cin:'AB123456',address:'12 RUE TEST'}
 expect(fieldsFromScanSide('front',fields)).toEqual({last:'EXEMPLE',first:'AMINE',lastAr:'مثال',firstAr:'أمين',cin:'AB123456'})
 expect(fieldsFromScanSide('back',fields)).toEqual({address:'12 RUE TEST'})
})
it('n’invente pas de nom arabe si les deux photos sont illisibles',()=>{
 expect(mergeScan(old,{},new Set())).toMatchObject({lastAr:'',firstAr:''})
})

it('efface uniquement les anciennes valeurs OCR non relues et conserve les corrections',()=>{
 expect(mergeScan({...old,address:'ancien OCR',last:'CORRECTION',first:'SAISIE'}, {},new Set(['last']),new Set(['last','address'])))
  .toMatchObject({last:'CORRECTION',first:'SAISIE',address:''})
})
