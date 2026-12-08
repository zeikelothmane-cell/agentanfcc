import { useEffect, useState } from 'react'
import { amount, businessDate, serviceOptions, services, type AncfccService } from './ancfccServices'
import { supabase } from './session'

type Entry = {
  id: string
  business_date: string
  first_name: string
  last_name: string
  phone: string
  cpp: string
  service: AncfccService
  service_fee: number
}
type Summary = { period: string; service: AncfccService; dossiers: number; fees: number }
type Period = 'day' | 'month' | 'year'
const pageSize = 25

function dateRange(date: string, period: Period) {
  const [year, month, day] = date.split('-').map(Number)
  const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10)
  if (period === 'year') return [iso(year, 1, 1), iso(year + 1, 1, 1)]
  if (period === 'month') return [iso(year, month, 1), iso(year, month + 1, 1)]
  return [date, iso(year, month, day + 1)]
}

export default function ServiceRegister({ revision }: { revision: number }) {
  const [date, setDate] = useState(businessDate)
  const [period, setPeriod] = useState<Period>('day')
  const [page, setPage] = useState(0)
  const [entries, setEntries] = useState<Entry[]>([])
  const [summary, setSummary] = useState<Summary[]>([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState(false)
  const [total, setTotal] = useState(0)
  useEffect(() => {
    if (!supabase || !date) return
    let active = true
    setBusy(true)
    setError(false)
    const [start, end] = dateRange(date, period)
    void Promise.all([
      supabase.from('ancfcc_service_register')
        .select('id,business_date,first_name,last_name,phone,cpp,service,service_fee')
        .gte('business_date', start).lt('business_date', end)
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1),
      supabase.rpc('ancfcc_service_summary', {
        period_start: start, period_end: end, period_grouping: period === 'year' ? 'month' : 'day',
      }),
    ]).then(([history, stats]) => {
      if (!active) return
      if (history.error || stats.error) { setError(true); return }
      setEntries(history.data as Entry[])
      setSummary(stats.data as Summary[])
      setTotal((stats.data as Summary[]).reduce((sum, row) => sum + Number(row.dossiers), 0))
    }).catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [date, period, page, revision])

  const fees = summary.reduce((sum, row) => sum + Math.round(Number(row.fees) * 100), 0) / 100
  const byPeriod = new Map<string, { count: number; cents: number }>()
  for (const row of summary) {
    const current = byPeriod.get(row.period) ?? { count: 0, cents: 0 }
    current.count += Number(row.dossiers)
    current.cents += Math.round(Number(row.fees) * 100)
    byPeriod.set(row.period, current)
  }
  return <section className="space-y-3 rounded-2xl bg-white p-5">
    <h2 className="text-lg font-bold">Historique et frais de service</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>Période<select className="input" value={period} onChange={e => { setPeriod(e.target.value as Period); setPage(0) }}>
        <option value="day">Jour</option><option value="month">Mois</option><option value="year">Année</option>
      </select></label>
      <label>Date de référence<input className="input" type="date" min="2000-01-01" max="9998-12-31" value={date} onChange={e => {
        if (e.target.value && e.target.validity.valid) { setDate(e.target.value); setPage(0) }
      }}/></label>
    </div>
    {busy ? <p role="status">Chargement…</p> : error ? <p role="alert">L’historique est indisponible.</p> : <>
      <p className="font-semibold">{total} dossier(s) · {amount(fees)} de frais de service facturés</p>
      <ul className="text-sm">{serviceOptions.map(service => <li key={service}>{services[service].label} · {summary.filter(row => row.service === service).reduce((sum, row) => sum + Number(row.dossiers), 0)}</li>)}</ul>
      {period !== 'day' && byPeriod.size > 0 && <table className="w-full text-left text-sm">
        <thead><tr><th>{period === 'year' ? 'Mois' : 'Jour'}</th><th>Dossiers</th><th>Frais de service</th></tr></thead>
        <tbody>{[...byPeriod].map(([key, value]) => <tr key={key} className="border-t"><td>{period === 'year' ? key.slice(0, 7) : key}</td><td>{value.count}</td><td>{amount(value.cents / 100)}</td></tr>)}</tbody>
      </table>}
      {entries.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr>{['Date', 'Client', 'Téléphone', 'Service', 'CPP', 'Frais de service'].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead>
        <tbody>{entries.map(entry => <tr key={entry.id} className="border-t">
          <td className="p-2">{entry.business_date}</td><td className="p-2">{entry.first_name} {entry.last_name}</td>
          <td className="p-2">{entry.phone}</td><td className="p-2">{services[entry.service].label}</td>
          <td className="p-2">{entry.cpp}</td><td className="p-2">{amount(entry.service_fee)}</td>
        </tr>)}</tbody>
      </table></div>}
      {(page > 0 || total > pageSize) && <div className="flex gap-4">
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Précédent</button>
        <button type="button" disabled={(page + 1) * pageSize >= total} onClick={() => setPage(page + 1)}>Suivant</button>
      </div>}
    </>}
  </section>
}
