import { HandCoins } from 'lucide-react'
import { addDays, formatEur, formatShortDate, relativeDue, todayISO } from '../lib/format'
import { sumAmounts, usePlans } from '../lib/hooks'
import { openInstallments } from '../lib/plans'
import { LinkBtn } from '../pages/Dashboard'
import { Card, SectionTitle } from './Card'

/** In Home: le rate scadute o dei prossimi 30 giorni */
export function PlansCard({ onOpen }: { onOpen: () => void }) {
  const limit = addDays(todayISO(), 30)
  const soon = openInstallments(usePlans()).filter((r) => r.date <= limit)
  if (!soon.length) return null
  return (
    <Card>
      <SectionTitle action={<LinkBtn onClick={onOpen}>Tutte</LinkBtn>}>Rate nei prossimi 30 giorni</SectionTitle>
      <div className="mb-3 flex items-center gap-3">
        <HandCoins size={20} className="text-accent" />
        <span className="tabular text-2xl font-extrabold">{formatEur(sumAmounts(soon))}</span>
      </div>
      <ul className="space-y-2">
        {soon.slice(0, 5).map((r) => (
          <li key={`${r.plan.id}-${r.index}`} className="flex justify-between gap-3 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{r.plan.name}</span>
              <span className={`text-xs ${r.date < todayISO() ? 'text-bad' : 'text-muted'}`}>
                {formatShortDate(r.date)} · {relativeDue(r.date)}
              </span>
            </span>
            <span className="tabular shrink-0 font-semibold">{formatEur(r.amount)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
