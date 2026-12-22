import Dexie, { type EntityTable } from 'dexie'
import { mergeInstallments, newMovements, paidRecurring } from './lib/align'
import type { ImportSource } from './lib/importer'

export type PaymentMethod = 'cash' | 'card' | 'transfer'

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: 'Contanti',
  card: 'Carta',
  transfer: 'Bonifico',
}

export type Frequency = 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly'

export interface Category {
  id: string
  name: string
  color: string
  icon: string
  order: number
  /** Budget mensile opzionale della categoria, in centesimi */
  budget?: number
}

export interface Expense {
  id?: number
  /** Importo in centesimi, per evitare errori di arrotondamento */
  amount: number
  categoryId: string
  description: string
  /** Data in formato YYYY-MM-DD */
  date: string
  recurringId?: number
  /** Metodo di pagamento (opzionale) */
  method?: PaymentMethod
  note?: string
  /** Da dove arriva la spesa, se importata da un estratto conto */
  source?: ImportSource
  /** Data|importo|descrizione originale: evita di importare due volte la stessa riga */
  importKey?: string
  createdAt: number
}

export interface Recurring {
  id?: number
  name: string
  /** Importo stimato in centesimi */
  amount: number
  categoryId: string
  frequency: Frequency
  /** Prima scadenza (YYYY-MM-DD): definisce giorno e mese di partenza */
  startDate: string
  active: boolean
  /** Chiave della descrizione bancaria con cui riconoscerla negli import (vedi normalizeDesc) */
  matchKey?: string
}

/** Entrata (stipendio, rimborso, regalo…): tabella a parte, così i conteggi delle spese restano invariati */
export interface Income {
  id?: number
  /** Importo in centesimi, positivo */
  amount: number
  description: string
  /** Data in formato YYYY-MM-DD */
  date: string
  note?: string
  source?: ImportSource
  importKey?: string
  createdAt: number
}

/** Saldo del conto corrente a una certa data (salvato in meta, chiave `accountBalance`) */
export interface AccountBalance {
  /** Saldo in centesimi (può essere negativo) */
  amount: number
  /** Data del saldo (YYYY-MM-DD): le spese con data successiva lo riducono */
  date: string
}

export interface Installment {
  /** Scadenza YYYY-MM-DD */
  date: string
  /** Importo in centesimi */
  amount: number
  paid?: boolean
}

/** Rate e debiti con un piano a scadenze: finanziamenti, "paga in rate", accordi */
export interface Plan {
  id?: number
  name: string
  /** Gruppo mostrato nella scheda Rate (es. "PayPal", "Avvocato") */
  group: string
  note?: string
  installments: Installment[]
}

/** Resoconto scritto insieme a un file di allineamento */
export interface Report {
  date: string
  lines: string[]
}

export interface Meta {
  key: string
  value: unknown
}

export const db = new Dexie('expenses-monitor') as Dexie & {
  expenses: EntityTable<Expense, 'id'>
  recurring: EntityTable<Recurring, 'id'>
  categories: EntityTable<Category, 'id'>
  meta: EntityTable<Meta, 'key'>
  incomes: EntityTable<Income, 'id'>
  plans: EntityTable<Plan, 'id'>
}

// Nota: note, method, source, importKey, matchKey e budget di categoria sono campi non indicizzati,
// quindi non serve una nuova versione dello schema.
db.version(1).stores({
  expenses: '++id, date, categoryId, recurringId',
  recurring: '++id, categoryId',
  categories: 'id, order',
  meta: 'key',
})
// v2: entrate
db.version(2).stores({ incomes: '++id, date' })
// v3: rate e debiti
db.version(3).stores({ plans: '++id' })

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'bollette', name: 'Bollette', color: '#c98500', icon: 'Zap', order: 0 },
  { id: 'casa', name: 'Casa', color: '#9085e9', icon: 'House', order: 1 },
  { id: 'spesa', name: 'Spesa', color: '#199e70', icon: 'ShoppingCart', order: 2 },
  { id: 'trasporti', name: 'Trasporti', color: '#3987e5', icon: 'Car', order: 3 },
  { id: 'ristoranti', name: 'Ristoranti', color: '#d95926', icon: 'Utensils', order: 4 },
  { id: 'abbonamenti', name: 'Abbonamenti', color: '#d55181', icon: 'Tv', order: 5 },
  { id: 'salute', name: 'Salute', color: '#e66767', icon: 'HeartPulse', order: 6 },
  { id: 'assicurazioni', name: 'Assicurazioni', color: '#008300', icon: 'Shield', order: 7 },
  { id: 'svago', name: 'Svago', color: '#b07cf0', icon: 'Sparkles', order: 8 },
  { id: 'tasse', name: 'Tasse', color: '#a87b4f', icon: 'Landmark', order: 9 },
  { id: 'altro', name: 'Altro', color: '#8a8a85', icon: 'Ellipsis', order: 10 },
]

db.on('populate', (tx) => {
  tx.table('categories').bulkAdd(DEFAULT_CATEGORIES)
  tx.table('meta').put({ key: 'monthlyBudget', value: 150000 })
})

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key)
  return (row?.value as T) ?? fallback
}

export function setMeta(key: string, value: unknown) {
  return db.meta.put({ key, value })
}

/** Backup completo del database in JSON (versione 3: con entrate e rate) */
export async function exportData() {
  const [expenses, incomes, recurring, categories, meta, plans] = await Promise.all([
    db.expenses.toArray(),
    db.incomes.toArray(),
    db.recurring.toArray(),
    db.categories.toArray(),
    db.meta.toArray(),
    db.plans.toArray(),
  ])
  return { app: 'expenses-monitor', version: 3, exportedAt: new Date().toISOString(), expenses, incomes, recurring, categories, meta, plans }
}

type Backup = Awaited<ReturnType<typeof exportData>>
const TABLES = () => [db.expenses, db.incomes, db.recurring, db.categories, db.meta, db.plans]

export async function importData(data: Omit<Backup, 'incomes' | 'plans'> & { incomes?: Income[]; plans?: Plan[] }) {
  if (data?.app !== 'expenses-monitor') throw new Error('File di backup non valido')
  await db.transaction('rw', TABLES(), async () => {
    await Promise.all(TABLES().map((t) => t.clear()))
    await db.categories.bulkAdd(data.categories)
    await db.recurring.bulkAdd(data.recurring)
    await db.expenses.bulkAdd(data.expenses)
    await db.incomes.bulkAdd(data.incomes ?? []) // i backup della versione 1 non hanno entrate
    await db.plans.bulkAdd(data.plans ?? [])
    await db.meta.bulkAdd(data.meta)
  })
}

/** File "dati da aggiungere": si somma a quello che c'è, senza cancellare niente */
export interface Pack {
  app: 'expenses-monitor-pack'
  /** Categorie da creare se mancano */
  categories?: Category[]
  expenses?: Omit<Expense, 'id' | 'createdAt'>[]
  incomes?: Omit<Income, 'id' | 'createdAt'>[]
  recurring?: Omit<Recurring, 'id'>[]
  plans?: Omit<Plan, 'id'>[]
  balance?: AccountBalance
  report?: Report
  /** Ipotesi per la previsione del bilancio, in centesimi al mese */
  assumptions?: { salary?: number; other?: number; variable?: number }
}

export async function addPack(pack: Pack) {
  const added = { movements: 0, recurring: 0, plans: 0 }
  await db.transaction('rw', TABLES(), async () => {
    const now = Date.now()
    const ids = new Set((await db.categories.toArray()).map((c) => c.id))
    await db.categories.bulkAdd((pack.categories ?? []).filter((c) => !ids.has(c.id)))
    for (const table of ['expenses', 'incomes'] as const) {
      const fresh = newMovements(pack[table] ?? [], await db[table].toArray())
      await db[table].bulkAdd(fresh.map((row) => ({ categoryId: 'altro', ...row, createdAt: now })))
      added.movements += fresh.length
    }
    // Il file aggiorna importi e rate; quello che è segnato pagato nell'app resta pagato
    const recurring = await db.recurring.toArray()
    for (const r of pack.recurring ?? []) {
      const old = recurring.find((x) => x.name.toLowerCase() === r.name.toLowerCase())
      if (old) await db.recurring.update(old.id!, { amount: r.amount, categoryId: r.categoryId, active: r.active })
      else await db.recurring.add(r)
      if (!old) added.recurring++
    }
    const plans = await db.plans.toArray()
    for (const p of pack.plans ?? []) {
      const old = plans.find((x) => x.name === p.name)
      if (old) await db.plans.update(old.id!, { ...p, installments: mergeInstallments(old.installments, p.installments) })
      else await db.plans.add(p)
      if (!old) added.plans++
    }
    for (const link of paidRecurring(await db.recurring.toArray(), await db.expenses.toArray())) {
      await db.expenses.update(link.id, { recurringId: link.recurringId })
    }
    if (pack.report) await setMeta('report', pack.report)
    if (pack.balance) await setMeta('accountBalance', pack.balance)
    // Quello che è già stato cambiato a mano nell'app vince sul file
    if (pack.assumptions) await setMeta('forecast', { ...pack.assumptions, ...((await db.meta.get('forecast'))?.value as object) })
  })
  return added
}

export async function resetData() {
  await db.delete()
  await db.open()
}
