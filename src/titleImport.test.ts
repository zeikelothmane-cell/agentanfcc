import {describe,it,expect} from 'vitest'
import {importTitles,duplicateTitle} from './titleImport'
const base={office:'FES',number:'123',index:'07',special:''}
describe('title import',()=>{
 it('imports Excel and inherits index for number-only rows',()=>{
  expect(importTitles('456\t07\n789',base,[base]).added).toEqual([{...base,number:'456'},{...base,number:'789'}])
 })
 it('skips duplicate numbers with leading zeroes',()=>{
  expect(importTitles('00123/07\n456/07\n456/07',base,[base])).toEqual({added:[{...base,number:'456'}],duplicates:2})
  expect(duplicateTitle([base,{...base,number:'00123'}])).toBe(1)
 })
 it('rejects invalid lines before adding any titles',()=>{
  expect(()=>importTitles('456/07\n789/INVALID',base,[base])).toThrow('Ligne 2')
 })
})
