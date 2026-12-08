import { expect, it } from 'vitest'
import { cleanPrintedAddress, cleanPrintedName, readIdentity } from './identity'

it('lit les libellés bilingues sur une ou deux lignes', () => {
  expect(readIdentity('Nom : EXEMPLE\nPrénom\nTEST\nالإسم العائلي: مثال\nالاسم الشخصي\nتجربة\nAdresse: Fès\nAB 123456')).toEqual({
    first:'TEST',last:'EXEMPLE',firstAr:'تجربة',lastAr:'مثال',address:'Fès',cin:'AB123456'
  })
})
it('laisse une CIN ambiguë vide', () => {
  expect(readIdentity('AA123456 BB234567').cin).toBe('')
})
it('récupère les noms français sur une zone lisible au verso sans libellés',()=>{
  const text=['IDMARAB123456<4'.padEnd(30,'<'),'8001014M3001019MAR'.padEnd(30,'<'),'EL<MANSOURI<<AMINE'.padEnd(30,'<')].join('\n')
  expect(readIdentity(text)).toMatchObject({last:'EL MANSOURI',first:'AMINE'})
})

it('reconnaît une paire de noms sans libellés avant la naissance',()=>{
 expect(readIdentity('ROYAUME DU MAROC\nCARTE NATIONALE D IDENTITE\nAMINE\nEXEMPLE\nأمين\nمثال\nNé le 01.01.1980')).toMatchObject({last:'EXEMPLE',first:'AMINE',lastAr:'مثال',firstAr:'أمين'})
})
it('ne prend pas un libellé pour une valeur',()=>{
 expect(readIdentity('Nom\nPrénom\nAMINE\nAdresse\nValable jusqu’au 2030')).toMatchObject({last:'',first:'AMINE',address:''})
})
it('lit une adresse sur plusieurs lignes sans inclure les parents ni la MRZ',()=>{
 expect(readIdentity('Adresse : 12 RUE TEST\nQUARTIER EXEMPLE\nFES\nFils de TEST\nIDMARAB123456', 'back').address).toBe('12 RUE TEST QUARTIER EXEMPLE FES')
 expect(readIdentity('العنوان\nحي النور\nفاس\nتاريخ الولادة 1980', 'back').address).toBe('حي النور فاس')
})
it('ne devine pas la paire quand plusieurs noms sont possibles',()=>{
 expect(readIdentity('EXEMPLE\nAMINE\nAUTRE\n01.01.1980').last).toBe('')
})

it('exclut les suites numériques et ne prend pas le numéro de support pour la CIN',()=>{
 expect(cleanPrintedAddress('العنوان: حي النور فاس 85 3 7 2089118')).toBe('حي النور فاس')
 expect(cleanPrintedAddress('12 RUE TEST FES 30001')).toBe('12 RUE TEST FES 30001')
 const mrz=['IDMARAB123456<4'.padEnd(30,'<'),'8001014M3001019MAR'.padEnd(30,'<'),'EXEMPLE<<AMINE'.padEnd(30,'<')].join('\n')
 expect(readIdentity(mrz,'back').cin).toBe('')
})

it('rejects partial Arabic card headings as names',()=>{
 expect(cleanPrintedName('ب الوطنية للتعرب','ara')).toBe('')
})
