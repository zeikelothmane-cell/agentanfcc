import type { AncfccService } from './ancfccServices'

// Options du formulaire public ANCFCC, relevées le 27 novembre 2026.
export const officeIndices: Readonly<Record<string, readonly string[]>> = {
  "AGADIR": ["09", "60", "M", "S"],
  "AL HAOUZ": ["04", "43", "65", "M"],
  "AL HOCEIMA": ["11", "24", "N"],
  "AZEMMOUR": ["08", "53", "75", "84", "C", "D", "J", "Z"],
  "AZILAL": ["10", "22", "55", "B", "C", "M", "T"],
  "BEN GUERIR": ["22", "72", "M"],
  "BENI MELLAL": ["10", "68", "B", "C", "T"],
  "BENSLIMANE": ["03", "15", "16", "25", "26", "29", "53", "C", "D", "E", "L", "R"],
  "BERKANE": ["02", "40", "O"],
  "BERRECHID": ["01", "08", "12", "15", "25", "33", "34", "47", "53", "63", "86", "C", "D", "D1", "D2", "E", "T"],
  "BOULMANE MISSOUR": ["07", "21", "41", "42", "74", "77", "F", "TM"],
  "CASA AIN CHOCK": ["01", "12", "33", "34", "47", "63", "64", "71", "73", "C", "D"],
  "CASA AIN SBAA HAY MOHAMMADI": ["01", "12", "32", "45", "49", "C", "C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "D", "D2"],
  "CASA ANFA": ["01", "08", "12", "33", "34", "46", "47", "63", "71", "73", "C", "C1", "C13", "C3", "C4", "C5", "C6", "C7", "CD", "D", "D1", "D2", "DS"],
  "CASA ELFIDA MERS SULTAN": ["01", "12", "33", "34", "71", "73", "C", "D", "D2", "S"],
  "CASA HAY HASSANI": ["01", "12", "33", "34", "47", "63", "64", "C", "CD", "D", "D1", "D2"],
  "CASA MAARIF": ["01", "12", "33", "34", "46", "47", "71", "73", "C", "D"],
  "CASA NOUACER": ["01", "12", "15", "33", "34", "47", "53", "63", "85", "86", "C", "D", "D2", "E", "T"],
  "CASA SIDI EL BERNOUSSI- ZNATA": ["12", "26", "32", "45", "49", "C", "D", "D2", "د"],
  "CASA SIDI OTHMANE": ["01", "12", "15", "26", "34", "47", "48", "49", "53", "85", "C", "CA", "D", "D2", "E"],
  "CHICHAOUA": ["04", "23", "35", "43", "66", "M"],
  "CHTOUKA AIT BAHA": ["09", "60", "80", "MS", "S"],
  "DAKHLA": ["17", "62"],
  "DAR BOUAZZA": ["01", "12", "15", "33", "34", "47", "53", "63", "86", "87", "C", "D", "D2", "E", "T"],
  "EL HAJEB": ["05", "57", "59", "67", "K", "PRK"],
  "EL JADIDA": ["08", "44", "53", "75", "84", "C", "D", "E", "J", "Z"],
  "EL KELAA DES SRAGHNA": ["22", "M"],
  "ERRACHIDIA": ["14", "A", "K", "TM"],
  "ESSAOUIRA": ["23", "35", "M", "S"],
  "FES": ["07", "41", "69", "F", "K"],
  "FES ZOUAGHA": ["07", "69", "F", "K", "KF"],
  "FQUIH BEN SALEH": ["10", "68", "82", "B", "C", "T"],
  "GUELMIM": ["09", "31", "56", "S"],
  "GUERCIF": ["21", "79", "F", "KF", "O"],
  "HAD SOUALEM": ["01", "08", "12", "15", "25", "33", "47", "53", "63", "86", "C", "D", "D2", "E", "J", "T"],
  "HARHOURA-SKHIRAT": ["03", "1", "2", "25", "29", "38", "50", "78", "C", "CR", "R"],
  "IFRANE": ["05", "07", "41", "57", "F", "K"],
  "INEZGANE AIT MELLOUL": ["09", "60", "M", "MS", "S"],
  "KARIAT BA MOHAMED": ["07", "37", "54", "F", "K", "ف"],
  "KENITRA": ["13", "52", "C", "CR", "H", "R", "RA", "RH"],
  "KHEMISSET": ["16", "20", "K", "KR", "L", "R"],
  "KHENIFRA": ["27", "K", "R"],
  "KHOURIBGA": ["18", "C", "D", "KG", "T"],
  "LAAYOUNE": ["17", "Y"],
  "LARACHE": ["13", "19", "36", "61", "G", "RL", "TN"],
  "MARRAKECH GUELIZ": ["04", "43", "65", "83", "M"],
  "MARRAKECH MENARA": ["04", "22", "43", "65", "83", "M", "م"],
  "MARRAKECH SIDI YOUSSEF BEN ALI": ["04", "22", "43", "65", "83", "M"],
  "M'DIQ FNIDEQ": ["19", "61", "76", "G", "GTN", "RH", "TN"],
  "MEDYOUNA": ["01", "12", "15", "26", "34", "47", "48", "49", "53", "85", "C", "CA", "D", "D2", "E"],
  "MEKNES AL ISMAILIA": ["05", "13", "59", "67", "K", "R", "RK"],
  "MEKNES EL MENZEH": ["05", "59", "67", "K", "R"],
  "MIDELT": ["14", "27", "42", "K"],
  "MOHAMMADIA": ["12", "25", "26", "49", "C", "D", "D2", "E", "س"],
  "NADOR": ["11", "N"],
  "OUARZAZATE": ["28", "M"],
  "OUJDA": ["02", "77", "K", "O"],
  "OUJDA ANGAD": ["02", "77", "O"],
  "RABAT HASSAN": ["03", "50", "C", "R"],
  "RABAT RYAD": ["03", "38", "50", "C", "CR", "R"],
  "ROMMANI": ["16", "29", "L", "R"],
  "SAFI": ["23", "C", "D", "J", "M", "Z"],
  "SALÉ": ["20", "58", "C", "R"],
  "SALÉ EL JADIDA": ["20", "29", "58", "C", "R"],
  "SEFROU": ["07", "21", "41", "F", "K"],
  "SETTAT": ["15", "53", "C", "D", "D2", "E", "T"],
  "SIDI BENNOUR": ["08", "44", "75", "C", "D", "J", "Z"],
  "SIDI KACEM": ["13", "19", "30", "52", "C", "H", "R", "RH"],
  "SIDI SLIMANE": ["13", "30", "70", "CR", "H", "R", "R2", "RA"],
  "SIDI SMAIL ZEMAMRA": ["08", "44", "75", "C", "D", "J", "Z"],
  "SOUK LARBAA": ["13", "30", "36", "52", "C", "H", "R"],
  "SOUK SEBT OULED NEMMA": ["10", "68", "82", "B", "C", "T"],
  "TAMESNA": ["03", "25", "29", "38", "50", "78", "88", "C", "CR", "R"],
  "TANGER BENI MAKADA": ["06", "19", "61", "76", "G", "GTN", "TN", "ط"],
  "TANGER VILLE": ["06", "61", "G"],
  "TAOUNATE": ["07", "21", "37", "F", "K", "KF"],
  "TAOURIRT": ["02", "51", "O"],
  "TAROUDANT": ["09", "39", "S"],
  "TAZA": ["03", "21", "79", "F", "K", "KF", "OF"],
  "TEMARA": ["03", "38", "50", "78", "C", "R"],
  "TETOUAN": ["19", "30", "61", "76", "G", "R", "TN"],
  "TIFELT": ["16", "20", "81", "K", "KR", "L", "R", "RL"],
  "TIZNIT": ["09", "31", "S"],
}

export const officeSpecialIndices: Readonly<Record<string, readonly string[]>> = {
  "AGADIR": ["BIS", "BIS2", "TER"],
  "AL HAOUZ": ["BIS"],
  "AL HOCEIMA": ["BIS"],
  "AZEMMOUR": ["BIS"],
  "AZILAL": ["BIS"],
  "BEN GUERIR": ["BIS"],
  "BENI MELLAL": ["BIS"],
  "BENSLIMANE": ["A", "BIS"],
  "BERKANE": ["BIS", "TER"],
  "BERRECHID": ["03", "2", "BIS"],
  "BOULMANE MISSOUR": ["M", "TER", "TM"],
  "CASA AIN CHOCK": ["01", "12", "33", "47", "BIS", "C", "D"],
  "CASA AIN SBAA HAY MOHAMMADI": ["01", "02", "03", "04", "05", "06", "07", "08", "09", "BIS"],
  "CASA ANFA": ["1", "10", "11", "12", "13", "2", "3", "3BIS", "4", "4BIS", "5", "55BIS", "5BIS", "6", "6BIS", "7", "7BIS", "8", "9", "A", "BIS", "C", "TER"],
  "CASA ELFIDA MERS SULTAN": ["01", "04", "05", "06", "07", "08", "09", "10", "2", "BIS"],
  "CASA HAY HASSANI": ["01", "A", "BIS"],
  "CASA MAARIF": ["BIS"],
  "CASA NOUACER": ["BIS"],
  "CASA SIDI EL BERNOUSSI- ZNATA": ["BIS"],
  "CASA SIDI OTHMANE": ["01", "A", "ABIS", "BIS"],
  "CHICHAOUA": ["BIS", "TM"],
  "CHTOUKA AIT BAHA": ["BIS"],
  "DAKHLA": ["BIS"],
  "DAR BOUAZZA": ["BIS"],
  "EL HAJEB": ["BIS", "BIS1", "BIS2", "BIS3", "BIS4", "M"],
  "EL JADIDA": ["BIS", "BIS1", "BIS10", "BIS2", "BIS3", "BIS4", "BIS5", "BIS6", "BIS7", "BIS8", "BIS9", "TER"],
  "EL KELAA DES SRAGHNA": ["A", "BIS", "TM"],
  "ERRACHIDIA": ["BIS", "TRI"],
  "ESSAOUIRA": ["BI1", "BI2", "BIS", "BIS1", "BIS2", "CIN", "HUI", "QU1", "QUA", "QUI", "SEP", "SEX", "TER", "TER1"],
  "FES": ["BIS", "BIS1", "BIS10", "BIS11", "BIS12", "BIS13", "BIS14", "BIS15", "BIS16", "BIS17", "BIS18", "BIS2", "BIS3", "BIS4", "BIS5", "BIS6", "BIS7", "BIS8", "BIS9", "TER"],
  "FES ZOUAGHA": ["BIS", "TER"],
  "FQUIH BEN SALEH": ["BIS1", "BIS2"],
  "GUELMIM": ["BIS"],
  "GUERCIF": ["02", "177", "221", "246", "733", "BIS", "DF", "FD", "HGF", "T", "TER", "ف", "مكر", "وف"],
  "HAD SOUALEM": ["2", "BIS"],
  "HARHOURA-SKHIRAT": ["1", "2", "A"],
  "IFRANE": ["BIS", "BIS1"],
  "INEZGANE AIT MELLOUL": ["BIS", "BIS1", "BIS2", "BIS3"],
  "KARIAT BA MOHAMED": ["BIS"],
  "KENITRA": ["04", "8TER", "A", "BIS", "BIS1", "BIS2", "BIS3", "BIS5", "BIS6", "BIS9", "TER", "TERBI"],
  "KHEMISSET": ["A", "BIS", "BIS1"],
  "KHENIFRA": ["BIS"],
  "KHOURIBGA": ["BIS", "M"],
  "LAAYOUNE": ["17", "BIS"],
  "LARACHE": ["BIS", "TM"],
  "MARRAKECH GUELIZ": ["BIS", "BIS1", "BIS2", "BIS3", "BIS4", "BIS5", "BIS6"],
  "MARRAKECH MENARA": ["BIS"],
  "MARRAKECH SIDI YOUSSEF BEN ALI": ["BIS", "BIS1", "BIS2"],
  "M'DIQ FNIDEQ": ["BIS"],
  "MEDYOUNA": ["01", "A", "ABIS"],
  "MEKNES AL ISMAILIA": ["A", "BIS", "BIS1", "BIS2", "BIS3", "BIS4", "BIS5"],
  "MEKNES EL MENZEH": ["BIS", "BIS1", "BIS2", "BIS3", "BIS4", "TER"],
  "MIDELT": ["BIS", "BIS1"],
  "MOHAMMADIA": ["BIS"],
  "NADOR": ["BIS"],
  "OUARZAZATE": ["BIS"],
  "OUJDA": ["BIS", "BIS1", "TER"],
  "OUJDA ANGAD": ["BIS", "TER"],
  "RABAT HASSAN": ["A", "BIS", "BIS1", "BIS10", "BIS1A", "BIS2", "BIS3", "BIS4", "BIS5", "BIS6", "BIS7", "BIS8", "TER"],
  "RABAT RYAD": ["01", "02", "A", "BIS", "BIS1", "C12", "CO1", "CO2", "COP", "R"],
  "ROMMANI": ["BIS"],
  "SAFI": ["BIS", "C", "TER"],
  "SALÉ": ["00", "01", "02", "03", "04", "07", "08", "11", "111", "12", "15", "17", "1A", "20", "20A", "21A", "22A", "240", "241", "2A", "30", "31", "3A", "4A", "50", "51", "6A", "8A", "A", "A1", "A10", "A11", "A12", "A13", "A14", "A15", "A16", "A17", "A18", "A19", "A2", "A20", "A21", "A22", "A23", "A24", "A25", "A26", "A27", "A28", "A29", "A3", "A30", "A31", "A32", "A33", "A34", "A35", "A4", "A5", "A6", "A7", "A8", "A9", "AA", "B1", "B2", "BIS", "BIS1", "BIS2", "BIS3", "C", "C1", "CO1", "CR", "F", "HGK", "HV", "R", "S", "TER", "TES", "أ", "أ11", "شق"],
  "SALÉ EL JADIDA": ["20", "A", "BIS", "R"],
  "SEFROU": ["BIS", "TER"],
  "SETTAT": ["A", "BIS", "TER"],
  "SIDI BENNOUR": ["BIS"],
  "SIDI KACEM": ["A", "BIS", "BIS2"],
  "SIDI SLIMANE": ["02", "BIS", "BIS2"],
  "SIDI SMAIL ZEMAMRA": ["BIS"],
  "SOUK LARBAA": ["A", "BIS", "BIS1", "BIS2"],
  "SOUK SEBT OULED NEMMA": ["BIS"],
  "TAMESNA": ["1", "2", "A", "BIS"],
  "TANGER BENI MAKADA": ["BIS"],
  "TANGER VILLE": ["01", "BIS", "BIS3", "BIS4", "TER"],
  "TAOUNATE": ["37", "BIS"],
  "TAOURIRT": ["BIS"],
  "TAROUDANT": ["BIS"],
  "TAZA": ["02", "177", "221", "246", "3", "733", "BIS", "DF", "FD", "HGF", "O", "T", "TER"],
  "TEMARA": ["A", "BIS"],
  "TETOUAN": [],
  "TIFELT": ["A", "BIS", "BIS1"],
  "TIZNIT": ["BIS"],
}

function officeKey(name: string) {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
}

const officialNames = new Map(Object.keys(officeIndices).map(name => [officeKey(name), name]))
officialNames.set('ZOUAGHA', 'FES ZOUAGHA')
officialNames.set('ZOUAGHA MLY YAACOUB', 'FES ZOUAGHA')

export function normalizeTitle<T extends { office: string; index: string }>(title: T, service: AncfccService = 'property') {
  const names = service === 'property' ? officialNames : cadastralNames
  return {
    ...title,
    office: names.get(officeKey(title.office)) ?? title.office,
    index: title.index.trim().toUpperCase(),
  }
}

// The Plan cadastral and Calcul de contenance forms share this official list.
const cadastralOffices = [
  'AGADIR', 'AL HAOUZ', 'AL HOCEIMA', 'AZILAL', 'BEN GUERIR', 'BENI MELLAL',
  'BENSLIMANE', 'BERKANE', 'BERRECHID', 'CASA AIN CHOCK', 'CASA AIN SBAA',
  'CASA ANFA FIDA MAARIF', 'CASA HAY HASSANI', 'CASA NOUACER - DAR BOUAZZA',
  'CASA SIDI EL BERNOUSSI- ZNATA', 'CASA SIDI OTHMANE', 'CHICHAOUA',
  'CHTOUKA AIT BAHA', 'DAKHLA', 'EL HAJEB', 'EL JADIDA - AZEMMOUR',
  'EL KELAA DES SRAGHNA', 'ERRACHIDIA', 'ESSAOUIRA', 'FES', 'ZOUAGHA MY YACOUB',
  'FQUIH BEN SALEH', 'GUELMIME', 'GUERCIF', 'HAD SOUALEM', 'HARHOURA-SKHIRAT',
  'IFRANE', 'INEZGANE AIT MELLOUL', 'KARIAT BA MOHAMED', 'KENITRA - SOUK LARBAA',
  'KHEMISSET', 'KHENIFRA', 'KHOURIBGA', 'LAAYOUNE', 'LARACHE', 'MARRAKECH GUELIZ',
  'MARRAKECH MENARA SYBA', "M'DIQ FNIDEQ", 'MEKNES ISMAILIA', 'MEKNES',
  'MIDELT', 'MOHAMMADIA', 'NADOR', 'OUARZAZATE', 'OUJDA - OUJDA ANGAD',
  'RABAT HASSAN- RYAD', 'ROMMANI', 'SAFI', 'SALE', 'SALÉ EL JADIDA',
  'SEFROU - BOULMANE MISSOUR', 'SETTAT', 'SIDI BENNOUR', 'SIDI KACEM',
  'SIDI SLIMANE', 'SIDI SMAIL ZEMAMRA', 'SOUK SEBT OULED NEMMA', 'TAMESNA',
  'TANGER BENI MAKADA', 'TANGER', 'TAOUNATE', 'TAOURIRT', 'TAROUDANT', 'TAZA',
  'TEMARA', 'TETOUAN', 'TIFELT', 'TIZNIT',
]

const cadastralOfficeSources: Readonly<Record<string, readonly string[]>> = {
  'CASA AIN SBAA': ['CASA AIN SBAA HAY MOHAMMADI'],
  'CASA ANFA FIDA MAARIF': ['CASA ANFA', 'CASA ELFIDA MERS SULTAN', 'CASA MAARIF'],
  'CASA NOUACER - DAR BOUAZZA': ['CASA NOUACER', 'DAR BOUAZZA'],
  'EL JADIDA - AZEMMOUR': ['EL JADIDA', 'AZEMMOUR'],
  'ZOUAGHA MY YACOUB': ['FES ZOUAGHA'],
  'GUELMIME': ['GUELMIM'],
  'KENITRA - SOUK LARBAA': ['KENITRA', 'SOUK LARBAA'],
  'MARRAKECH MENARA SYBA': ['MARRAKECH MENARA', 'MARRAKECH SIDI YOUSSEF BEN ALI'],
  'MEKNES ISMAILIA': ['MEKNES AL ISMAILIA'],
  'MEKNES': ['MEKNES EL MENZEH'],
  'OUJDA - OUJDA ANGAD': ['OUJDA', 'OUJDA ANGAD'],
  'RABAT HASSAN- RYAD': ['RABAT HASSAN', 'RABAT RYAD'],
  'SALE': ['SALÉ'],
  'SEFROU - BOULMANE MISSOUR': ['SEFROU', 'BOULMANE MISSOUR'],
  'TANGER': ['TANGER VILLE'],
}

function cadastralIndices(source: typeof officeIndices) {
  return Object.fromEntries(cadastralOffices.map(name => [
    name, [...new Set((cadastralOfficeSources[name] ?? [name]).flatMap(office => source[office]))],
  ]))
}

const propertyOptions = { indices: officeIndices, specials: officeSpecialIndices }
const cadastralOptions = { indices: cadastralIndices(officeIndices), specials: cadastralIndices(officeSpecialIndices) }
export const officeOptions = (service: AncfccService) => service === 'property' ? propertyOptions : cadastralOptions

const cadastralNames = new Map(cadastralOffices.map(name => [officeKey(name), name]))
for (const [name, sources] of Object.entries(cadastralOfficeSources)) {
  for (const source of sources) cadastralNames.set(officeKey(source), name)
}
cadastralNames.set('ZOUAGHA', 'ZOUAGHA MY YACOUB')

// Keep the existing title keys for offices with a one-to-one cadastral alias.
for (const [name, sources] of Object.entries(cadastralOfficeSources)) {
  if (sources.length === 1) officialNames.set(officeKey(name), sources[0])
}
cadastralNames.set('ZOUAGHA MLY YAACOUB', 'ZOUAGHA MY YACOUB')
