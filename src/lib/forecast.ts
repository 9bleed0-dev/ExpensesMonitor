/** Previsione del bilancio: saldo di oggi, più le entrate, meno rate, spese fisse e spese di tutti i giorni. */
import type { Expense, Income, Plan, Recurring } from '../db'
import { daysInMonth, monthKey, shiftMonth } from './format.ts'
import { dueDateIn } from './recurring.ts'
import { openInstallments } from './plans.ts'

export interface Assumptions {
  /** Centesimi al mese */
  salary: number
  other: number
  variable: number
}

export interface ForecastMonth {
  key: string
  income: number
  fixed: number
  installments: number
  variable: number
  /** Saldo stimato a fine mese */
  end: number
}

// Categorie già contate fra spese fisse e rate
const NOT_VARIABLE = new Set(['rate', 'casa', 'bollette', 'abbonamenti'])
const isSalary = (i: Income) => /stipendio|emolumenti/i.test(i.description)

const median = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)] : 0)

/** Valori proposti: stipendio tipico degli ultimi 6, media delle spese quotidiane degli ultimi 3 mesi completi */
export function guessAssumptions(expenses: Expense[], incomes: Income[], today: string): Assumptions {
  const now = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }
  const last = [1, 2, 3].map((n) => {
    const p = shiftMonth(now, -n)
    return monthKey(p.year, p.month)
  })
  const usual = expenses.filter((e) => e.recurringId == null && !NOT_VARIABLE.has(e.categoryId) && last.includes(e.date.slice(0, 7)))
  const months = new Set(usual.map((e) => e.date.slice(0, 7))).size
  const salaries = incomes.filter(isSalary).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
  return {
    salary: median(salaries.map((i) => i.amount)),
    other: 0,
    variable: months ? Math.round(usual.reduce((s, e) => s + e.amount, 0) / months) : 0,
  }
}

export function forecast(opts: {
  balance: number
  today: string
  months: number
  assumptions: Assumptions
  recurring: Recurring[]
  expenses: Expense[]
  incomes: Income[]
  plans: Plan[]
}): ForecastMonth[] {
  const { today, assumptions: a, recurring, expenses, incomes, plans } = opts
  const start = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }
  const open = openInstallments(plans)
  let balance = opts.balance
  return Array.from({ length: opts.months }, (_, n) => {
    const { year, month } = shiftMonth(start, n)
    const key = monthKey(year, month)
    const current = n === 0
    const days = daysInMonth(year, month)
    // Il mese in corso conta solo quello che manca: le rate scadute e non pagate restano da pagare
    const installments = open.filter((r) => r.date.slice(0, 7) === key || (current && r.date.slice(0, 7) < key)).reduce((s, r) => s + r.amount, 0)
    const fixed = recurring
      .filter((r) => r.active && dueDateIn(r, year, month))
      .filter((r) => !(current && expenses.some((e) => e.recurringId === r.id && e.date.startsWith(key))))
      .reduce((s, r) => s + r.amount, 0)
    const paidSalary = current && incomes.some((i) => isSalary(i) && i.date.startsWith(key))
    // Nel mese in corso stipendio e altre entrate si contano a parte: ciascuno finché non è arrivato
    // Il rimborso si riconosce dalla causale (anche se l'importo cambia) o, senza causale, dall'importo
    const paidOther = current && incomes.some((i) => !isSalary(i) && i.date.startsWith(key) && (/affitto/i.test(i.description) || i.amount === a.other))
    const income = (paidSalary ? 0 : a.salary) + (paidOther ? 0 : a.other)
    const variable = current ? Math.round((a.variable * (days - Number(today.slice(8, 10)))) / days) : a.variable
    balance += income - fixed - installments - variable
    return { key, income, fixed, installments, variable, end: balance }
  })
}
