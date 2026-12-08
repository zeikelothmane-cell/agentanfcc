import {expect,it} from 'vitest'
import {placeLatinNames} from './cnieLayout'

it('keeps a displaced first name in the first slot when only it is legible',()=>{
 expect(placeLatinNames([{value:'AMINE',y:.321,confidence:90}],{first:.286,last:.392})).toEqual({first:'AMINE'})
})
it('never shifts a legible second line into the first slot',()=>{
 expect(placeLatinNames([{value:'EXEMPLE',y:.405,confidence:90}],{first:.26,last:.371})).toEqual({last:'EXEMPLE'})
})
it('does not guess which slot when a reading is between the two rows',()=>{
 expect(placeLatinNames([{value:'AMBIGU',y:.333,confidence:90}],{first:.25,last:.36})).toEqual({})
})
it('leaves a lone French line unassigned when Arabic anchors are unreliable',()=>{
 expect(placeLatinNames([{value:'AMINE',y:.363,confidence:92}],{first:.213})).toEqual({})
})
