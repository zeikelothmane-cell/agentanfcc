import { expect,it } from 'vitest'
import { arabicSpellingOptions, suggestArabic } from './arabicName'
it('propose une orthographe marocaine pour des noms composés et accentués',()=>{
  expect(suggestArabic('SAÏD')).toBe('سعيد')
  expect(suggestArabic('El-Mansouri')).toBe('المنصوري')
  expect(suggestArabic('Fatima Zahra')).toBe('فاطمة زهراء')
})
it('transcrit un nom absent du lexique sans envoyer de données',()=>{
  expect(suggestArabic('Zakhmi')).toBe('زاخمي')
  expect(suggestArabic('')).toBe('')
})
it('prend en compte les graphies et les séparateurs du français',()=>{
  expect(suggestArabic('Abd er-Rahmane')).toBe('عبد الرحمن')
  expect(suggestArabic('Nour-Eddine')).toBe('نور الدين')
  expect(suggestArabic('Fatima Zahrae')).toBe('فاطمة زهراء')
})

it('garde la graphie principale et propose des variantes cliquables',()=>{
  expect(arabicSpellingOptions('Nour-Eddine')).toEqual(['نور الدين','نورالدين'])
  expect(arabicSpellingOptions('Amine')).toEqual(['أمين','امين'])
  expect(arabicSpellingOptions('Fatima')).toEqual(['فاطمة'])
  expect(arabicSpellingOptions('')).toEqual([])
})
it('propose une autre voyelle pour un nom hors lexique, sans modifier la valeur principale',()=>{
  expect(arabicSpellingOptions('Berlan')).toEqual(['برلان','بارلان','بيرلان'])
  expect(arabicSpellingOptions('Berlan Gelmar').length).toBeLessThanOrEqual(4)
})
