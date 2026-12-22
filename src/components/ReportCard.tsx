import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta, type Report } from '../db'
import { formatShortDate } from '../lib/format'
import { Card, SectionTitle } from './Card'

/** In Home: l'ultimo resoconto arrivato con un file di allineamento */
export function ReportCard() {
  const report = useLiveQuery(() => getMeta<Report | null>('report', null))
  if (!report) return null
  return (
    <Card>
      <SectionTitle>Resoconto del {formatShortDate(report.date)}</SectionTitle>
      <ul className="space-y-2 text-sm text-ink-soft">
        {report.lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </Card>
  )
}
