import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, getMeta, setMeta } from '../db'
import { forecast, guessAssumptions, type Assumptions } from '../lib/forecast'
import { centsToInput, formatEur, MONTHS, parseAmount, todayISO } from '../lib/format'
import { useAccountBalance, usePlans, useRecurring } from '../lib/hooks'
import { Card, SectionTitle } from './Card'
import { Button, Field, Input } from './ui'

const FIELDS: { key: keyof Assumptions; label: string }[] = [
  { key: 'salary', label: 'Stipendio netto al mese' },
  { key: 'other', label: 'Altre entrate al mese' },
  { key: 'variable', label: 'Spese di tutti i giorni al mese' },
]

/** In Home: quanto resta a fine mese, mese per mese, con ipotesi modificabili */
export function ForecastCard() {
  const balance = useAccountBalance()
  const plans = usePlans()
  const recurring = useRecurring()
  const data = useLiveQuery(async () => ({
    expenses: await db.expenses.toArray(),
    incomes: await db.incomes.toArray(),
    saved: await getMeta<Partial<Assumptions>>('forecast', {}),
  }))
  const [draft, setDraft] = useState<Record<keyof Assumptions, string> | null>(null)
  if (!balance || !data) return null

  const today = todayISO()
  const a = { ...guessAssumptions(data.expenses, data.incomes, today), ...data.saved }
  const months = forecast({ balance: balance.current, today, months: 7, assumptions: a, recurring, plans, expenses: data.expenses, incomes: data.incomes })
  const monthly = months[months.length - 1]

  const save = async () => {
    const values = Object.fromEntries(FIELDS.map(({ key }) => [key, parseAmount(draft![key] || '0')]))
    if (Object.values(values).some((v) => !Number.isFinite(v))) return
    await setMeta('forecast', values)
    setDraft(null)
  }

  return (
    <Card>
      <SectionTitle>Il tuo bilancio</SectionTitle>
      <p className="text-sm text-ink-soft">
        {monthly.income - monthly.fixed - monthly.installments - monthly.variable < 0 ? 'Ogni mese esce più di quanto entra' : 'Ogni mese ti restano'}
      </p>
      <div className={`tabular text-3xl font-extrabold ${monthly.income - monthly.fixed - monthly.installments - monthly.variable < 0 ? 'text-bad' : 'text-good'}`}>
        {formatEur(monthly.income - monthly.fixed - monthly.installments - monthly.variable)}
      </div>
      <p className="mt-1 text-xs text-muted">
        Entrate {formatEur(monthly.income)} · fisse {formatEur(monthly.fixed)} · rate {formatEur(monthly.installments)} · quotidiane {formatEur(monthly.variable)}
      </p>
      <p className="mt-4 mb-1 text-xs font-semibold text-muted uppercase">Saldo previsto a fine mese</p>
      <ul className="divide-y divide-fg/10">
        {months.map((m) => (
          <li key={m.key} className="flex justify-between gap-3 py-1.5 text-sm">
            <span>
              {MONTHS[Number(m.key.slice(5)) - 1]} {m.key.slice(0, 4)}
              {m.installments > 0 && <span className="block text-xs text-muted">rate {formatEur(m.installments)}</span>}
            </span>
            <span className={`tabular font-semibold ${m.end < 0 ? 'text-bad' : ''}`}>{formatEur(m.end)}</span>
          </li>
        ))}
      </ul>
      {draft ? (
        <div className="mt-4 space-y-3">
          {FIELDS.map(({ key, label }) => (
            <Field key={key} label={label}>
              <Input inputMode="decimal" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
            </Field>
          ))}
          <Button onClick={() => void save()} className="w-full">
            Salva
          </Button>
        </div>
      ) : (
        <button
          onClick={() => setDraft({ salary: centsToInput(a.salary), other: centsToInput(a.other), variable: centsToInput(a.variable) })}
          className="mt-3 text-xs font-semibold text-accent"
        >
          Cambia stipendio, altre entrate e spese
        </button>
      )}
    </Card>
  )
}
