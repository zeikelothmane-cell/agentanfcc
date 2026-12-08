import {expect,it} from 'vitest'
import {parseRcFee,parseRcVisit,parseRcNumber} from './rcPortalFee'
it('requires an explicit price in DH and allows a free service',()=>{
 expect(parseRcFee(' 150,50 ')).toBe(150.5)
 expect(parseRcFee('0')).toBe(0)
 for(const v of ['','-1','1.999','1e2','150 DH','Infinity','100000000'])expect(parseRcFee(v)).toBeNull()
})
it('does not reopen expired or corrupted portal visits',()=>{
 const id='00000000-0000-4000-8000-000000000001'
 const now=Date.now()
 expect(parseRcVisit(JSON.stringify({id,openedAt:now-1000}),now)?.id).toBe(id)
 expect(parseRcVisit(JSON.stringify({id,openedAt:now-13*3600_000}),now)).toBeNull()
 expect(parseRcVisit('garbage',now)).toBeNull()
 expect(parseRcVisit(JSON.stringify({id:'ab',openedAt:now}),now)).toBeNull()
})

it('conserve les zéros du numéro RC et rejette les formats non numériques',()=>{
 expect(parseRcNumber(' 000421 ')).toBe('000421')
 expect(parseRcNumber('RC-421')).toBeNull()
 expect(parseRcNumber('')).toBeNull()
})
