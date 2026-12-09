import {describe,it,expect} from 'vitest'
import {ancfccDepositTicket,depositTitle} from './depositTicket'
describe('ticket de dépôt',()=>{
 it('keeps the saved office, title and full indices, without normalizing historical references',()=>{
  expect(depositTitle('["FES ZOUAGHA","00123","07","BIS"]')).toEqual({office:'FES ZOUAGHA',reference:'00123 / 07 / BIS'})
  expect(depositTitle('ancienne référence')).toEqual({office:'',reference:'ancienne référence'})
 })
 it('includes the exact named service, all titles and the shared CPP, without other private fields',()=>{
  const item={first_name:'Élodie',last_name:'Test',service:'area' as const,business_date:'2026-12-09',cpp:'CPPX42',title_keys:['one','two'],phone:'secret',customer_payment_status:'on_account',customer_due:20}
  expect(ancfccDepositTicket(item)).toEqual({firstName:'Élodie',lastName:'Test',service:'Calcul de contenance',businessDate:'2026-12-09',cpp:'CPPX42',titles:['one','two'],customerDue:20})
  expect(ancfccDepositTicket({...item,customer_payment_status:'paid'}).customerDue).toBeNull()
 })
})
