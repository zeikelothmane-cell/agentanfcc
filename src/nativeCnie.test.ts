import {expect,it} from 'vitest'
import {parseNativeScan,preferNativeFields} from './nativeCnie'
const jpeg='/9j/AAAA'
it('only accepts sized JPEG payloads and the six identity fields',()=>{
 expect(parseNativeScan({front:jpeg,back:'https://example.com/photo',fields:{}})).toBeNull()
 expect(parseNativeScan({front:jpeg,back:jpeg,fields:{cin:'AB 123456',first:'AMINE',firstAr:'بطاقة وطنية',telephone:'non',address:'العنوان: حي النور فاس'}})?.fields)
 .toEqual({cin:'AB123456',first:'AMINE',address:'حي النور فاس'})
})
it('does not replace fields already read by Apple',()=>{
 expect(preferNativeFields({first:'AMINE',cin:'AB123456'},{first:'AUTRE',firstAr:'أمين'}))
 .toEqual({first:'AMINE',firstAr:'أمين',cin:'AB123456'})
})
