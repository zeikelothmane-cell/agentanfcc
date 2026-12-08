export const services = {
  property: { label: 'Certificat de propriété', fee: 100, path: '/certificatspage/' },
  plan: { label: 'Plan cadastral', fee: 100, path: '/Plancadastralpage' },
  area: { label: 'Calcul de contenance', fee: 15, path: '/CalculeAndMapPage' },
} as const

export type AncfccService = keyof typeof services
export const serviceOptions = Object.keys(services) as AncfccService[]
export const officialUrl = (service: AncfccService) => 'https://www.ancfcc.gov.ma' + services[service].path

export const normalizeCpp = (value: string) => value.trim().replace(/\s+/g, '').toUpperCase()
export const normalizePhone = (value: string) => value.trim().replace(/[\s().-]/g, '')
export const amount = (value: number) =>
  new Intl.NumberFormat('fr-MA', { style: 'currency', currency: 'MAD' }).format(value)

export function businessDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('fr', {
    timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const value = (type: string) => parts.find(part => part.type === type)?.value
  return `${value('year')}-${value('month')}-${value('day')}`
}
