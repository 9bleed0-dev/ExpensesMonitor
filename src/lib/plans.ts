import type { Plan } from '../db'

export interface OpenInstallment {
  plan: Plan
  index: number
  date: string
  amount: number
}

/** Rate non ancora pagate, dalla più vicina */
export function openInstallments(plans: Plan[]): OpenInstallment[] {
  return plans
    .flatMap((plan) => plan.installments.map((r, index) => ({ plan, index, date: r.date, amount: r.amount, paid: r.paid })))
    .filter((r) => !r.paid)
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Totale da pagare per mese (chiave YYYY-MM) */
export function byMonth(open: OpenInstallment[]) {
  const out = new Map<string, number>()
  for (const r of open) out.set(r.date.slice(0, 7), (out.get(r.date.slice(0, 7)) ?? 0) + r.amount)
  return [...out.entries()]
}
