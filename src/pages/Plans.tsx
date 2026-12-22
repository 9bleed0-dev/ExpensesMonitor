import { Check, ChevronDown, HandCoins, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { Card, SectionTitle, staggerContainer } from '../components/Card'
import { useToast } from '../components/Toast'
import { EmptyState } from '../components/ui'
import { db, type Plan } from '../db'
import { formatEur, formatShortDate, MONTHS, todayISO } from '../lib/format'
import { haptic } from '../lib/haptics'
import { sumAmounts, usePlans } from '../lib/hooks'
import { byMonth, openInstallments } from '../lib/plans'

const monthLabel = (key: string) => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`

export function PlansPage() {
  const plans = usePlans()
  const open = openInstallments(plans)
  const months = byMonth(open)
  const max = Math.max(1, ...months.map(([, v]) => v))
  const groups = [...new Set(plans.map((p) => p.group))]

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
      <header className="pb-2">
        <h1 className="text-3xl font-extrabold tracking-tight">
          Rate e <span className="text-gradient">debiti</span>
        </h1>
      </header>
      {plans.length === 0 ? (
        <Card>
          <EmptyState icon={<HandCoins size={22} />} title="Nessuna rata" text="Carica il file dei tuoi dati da Opzioni, con lo stesso pulsante del ripristino backup." />
        </Card>
      ) : (
        <>
          <Card>
            <p className="text-sm font-medium text-ink-soft">Restano da pagare</p>
            <div className="tabular mt-1 text-4xl font-extrabold">{formatEur(sumAmounts(open))}</div>
            <ul className="mt-4 space-y-2">
              {months.map(([key, value]) => (
                <li key={key}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{monthLabel(key)}</span>
                    <span className="tabular font-semibold">{formatEur(value)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-fg/5">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: `${(value / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          {groups.map((group) => (
            <Card key={group}>
              <SectionTitle>{group}</SectionTitle>
              <ul className="divide-y divide-fg/10">
                {plans
                  .filter((p) => p.group === group)
                  .map((p) => (
                    <PlanRow key={p.id} plan={p} />
                  ))}
              </ul>
            </Card>
          ))}
        </>
      )}
    </motion.div>
  )
}

function PlanRow({ plan }: { plan: Plan }) {
  const [shown, setShown] = useState(false)
  const toast = useToast()
  const paid = plan.installments.filter((r) => r.paid).length
  const left = sumAmounts(plan.installments.filter((r) => !r.paid))
  const next = plan.installments.find((r) => !r.paid)

  const toggle = (index: number) => {
    haptic('tap')
    void db.plans.update(plan.id!, { installments: plan.installments.map((r, i) => (i === index ? { ...r, paid: !r.paid } : r)) })
  }

  const remove = async () => {
    await db.plans.delete(plan.id!)
    toast({ text: `Eliminato “${plan.name}”`, action: { label: 'Annulla', onClick: () => void db.plans.add(plan) } })
  }

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <button onClick={() => setShown(!shown)} aria-expanded={shown} className="flex w-full items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{plan.name}</span>
          <span className={`block text-xs ${next && next.date < todayISO() ? 'text-bad' : 'text-muted'}`}>
            {paid} di {plan.installments.length} pagate
            {next && ` · prossima ${formatShortDate(next.date)}: ${formatEur(next.amount)}`}
          </span>
        </span>
        <span className="tabular shrink-0 text-sm font-bold">{left ? formatEur(left) : 'Finito'}</span>
        <ChevronDown size={16} className={`shrink-0 text-muted transition-transform ${shown ? 'rotate-180' : ''}`} />
      </button>
      {shown && (
        <div className="mt-3 space-y-1.5">
          {plan.note && <p className="text-xs text-muted">{plan.note}</p>}
          {plan.installments.map((r, i) => (
            <button key={i} onClick={() => toggle(i)} aria-pressed={!!r.paid} className="flex w-full items-center gap-3 rounded-xl bg-fg/5 px-3 py-2 text-sm">
              <span className={`grid h-5 w-5 place-items-center rounded-full ${r.paid ? 'bg-good/20 text-good' : 'border border-fg/25'}`}>
                {r.paid && <Check size={12} strokeWidth={3} />}
              </span>
              <span className={`flex-1 text-left ${r.paid ? 'text-faint line-through' : ''}`}>
                {formatShortDate(r.date)} {r.date.slice(0, 4)}
              </span>
              <span className="tabular font-semibold">{formatEur(r.amount)}</span>
            </button>
          ))}
          <button onClick={() => void remove()} className="flex items-center gap-1.5 pt-1 text-xs font-semibold text-bad">
            <Trash2 size={13} /> Elimina il piano
          </button>
        </div>
      )}
    </li>
  )
}
