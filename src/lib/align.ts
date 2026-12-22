/** Regole per allineare l'app a un file di resoconto senza cancellare né raddoppiare. Logica pura. */
import type { Expense, Installment, Recurring } from '../db'
import { daysBetween } from './format.ts'
import { dueDateIn } from './recurring.ts'

type Movement = { date: string; amount: number; importKey?: string }

/** Giorni fra quando si segna una spesa a mano e quando la banca la contabilizza */
const BANK_DELAY = 4

/** Le righe del file che nell'app non ci sono ancora. Ogni movimento esistente copre una sola riga. */
export function newMovements<T extends Movement>(rows: T[], existing: Movement[]): T[] {
  const used = new Set<number>()
  const take = (match: (e: Movement) => boolean) => {
    const i = existing.findIndex((e, n) => !used.has(n) && match(e))
    if (i >= 0) used.add(i)
    return i >= 0
  }
  // Prima le corrispondenze esatte, poi quelle a mano registrate qualche giorno prima o dopo
  const left = rows.filter((r) => !take((e) => (!!r.importKey && e.importKey === r.importKey) || (e.date === r.date && e.amount === r.amount)))
  return left.filter((r) => !take((e) => !e.importKey && e.amount === r.amount && Math.abs(daysBetween(e.date, r.date)) <= BANK_DELAY))
}

/** Rate del file, tenendo come pagate quelle già segnate nell'app */
export function mergeInstallments(app: Installment[], file: Installment[]): Installment[] {
  const paid = new Set(app.filter((r) => r.paid).map((r) => r.date))
  return file.map((r) => (paid.has(r.date) ? { ...r, paid: true } : r))
}

/** Spese fisse già uscite: movimento con lo stesso importo entro 7 giorni dalla scadenza */
export function paidRecurring(recurring: Recurring[], expenses: Expense[]): { id: number; recurringId: number }[] {
  const links: { id: number; recurringId: number }[] = []
  const used = new Set<number>()
  for (const r of recurring.filter((r) => r.active)) {
    for (const e of expenses) {
      if (e.recurringId != null || used.has(e.id!) || e.amount !== r.amount) continue
      const due = dueDateIn(r, Number(e.date.slice(0, 4)), Number(e.date.slice(5, 7)) - 1)
      if (!due || Math.abs(daysBetween(due, e.date)) > 7) continue
      if (expenses.some((x) => x.recurringId === r.id && x.date.slice(0, 7) === e.date.slice(0, 7))) continue
      if (links.some((l) => l.recurringId === r.id && expenses.find((x) => x.id === l.id)!.date.slice(0, 7) === e.date.slice(0, 7))) continue
      links.push({ id: e.id!, recurringId: r.id! })
      used.add(e.id!)
    }
  }
  return links
}
