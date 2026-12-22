import { Plus } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Background } from './components/Background'
import { ExpenseForm } from './components/ExpenseForm'
import { ImportFlow } from './components/ImportFlow'
import { Nav, TABS, type TabId } from './components/Nav'
import { RecurringForm } from './components/RecurringForm'
import { SharedFile } from './components/SharedFile'
import { Sheet } from './components/Sheet'
import { ToastProvider } from './components/Toast'
import { useUpcomingBills } from './lib/hooks'
import type { Expense, Income, Recurring } from './db'
import { Dashboard } from './pages/Dashboard'
import { Expenses } from './pages/Expenses'
import { PlansPage } from './pages/Plans'
import { RecurringPage } from './pages/Recurring'
import { SettingsPage } from './pages/Settings'
import { YearPage } from './pages/Year'

export interface Period {
  year: number
  month: number
}

export interface AppActions {
  period: Period
  setPeriod: (p: Period) => void
  openExpense: (initial?: Partial<Expense>) => void
  openIncome: (initial?: Partial<Income>) => void
  openRecurring: (initial?: Partial<Recurring>) => void
  openImport: () => void
  goTo: (tab: TabId) => void
}

type SheetState =
  | ({ kind: 'expense'; initial?: Partial<Expense> } | { kind: 'income'; initial?: Partial<Income> } | { kind: 'recurring'; initial?: Partial<Recurring> } | { kind: 'import'; initial?: undefined }) & { nonce: number }
  | null

export default function App() {
  const now = new Date()
  const [tab, setTab] = useState<TabId>('dashboard')
  const [period, setPeriod] = useState<Period>({ year: now.getFullYear(), month: now.getMonth() })
  // Il contenuto dello sheet resta montato durante l'animazione di chiusura
  const [sheet, setSheet] = useState<SheetState>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const close = useCallback(() => setSheetOpen(false), [])
  const upcoming = useUpcomingBills(7)

  // Direzione della transizione tra schede: verso destra se la scheda è più avanti nella barra
  const tabIndex = TABS.findIndex((t) => t.id === tab)
  const prevIndex = useRef(tabIndex)
  const dir = tabIndex >= prevIndex.current ? 1 : -1
  useEffect(() => {
    prevIndex.current = tabIndex
  }, [tabIndex])

  const actions: AppActions = {
    period,
    setPeriod,
    openExpense: (initial) => {
      setSheet({ kind: 'expense', initial, nonce: Date.now() })
      setSheetOpen(true)
    },
    openIncome: (initial) => {
      setSheet({ kind: 'income', initial, nonce: Date.now() })
      setSheetOpen(true)
    },
    openRecurring: (initial) => {
      setSheet({ kind: 'recurring', initial, nonce: Date.now() })
      setSheetOpen(true)
    },
    openImport: () => {
      setSheet({ kind: 'import', nonce: Date.now() })
      setSheetOpen(true)
    },
    goTo: (t) => {
      setTab(t)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
  }

  // Scorciatoia da tastiera: "n" apre una nuova spesa (fuori dai campi di testo)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key !== 'n' || e.metaKey || e.ctrlKey || e.altKey || sheetOpen || t.closest('input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      setSheet({ kind: 'expense', nonce: Date.now() })
      setSheetOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheetOpen])

  const pages: Record<TabId, React.ReactNode> = {
    dashboard: <Dashboard {...actions} />,
    expenses: <Expenses {...actions} />,
    recurring: <RecurringPage {...actions} />,
    plans: <PlansPage />,
    year: <YearPage {...actions} />,
    settings: <SettingsPage {...actions} />,
  }

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
      <SharedFile />
      <Background />
      <div className="lg:pl-64">
      <main className="mx-auto max-w-5xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-36 lg:pb-12 lg:pl-8 min-[1400px]:max-w-6xl">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={tab}
            custom={dir}
            variants={{
              // Niente blur: sui telefoni costa e rallenta il cambio scheda
              enter: (d: number) => ({ opacity: 0, x: d * 20 }),
              center: { opacity: 1, x: 0 },
              exit: (d: number) => ({ opacity: 0, x: d * -20, transition: { duration: 0.1 } }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {pages[tab]}
          </motion.div>
        </AnimatePresence>
      </main>
      </div>

      <AnimatePresence>
        {tab !== 'settings' && tab !== 'plans' && (
          <motion.button
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, rotate: 90 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 400, damping: 20 }}
            onClick={() => (tab === 'recurring' ? actions.openRecurring() : actions.openExpense())}
            className="fixed right-5 bottom-28 z-40 grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 text-white shadow-xl shadow-violet-500/40 lg:right-10 lg:bottom-10 light:from-violet-600 light:to-cyan-600 light:shadow-violet-600/30"
            aria-label="Aggiungi"
            title="Aggiungi (N)"
          >
            <Plus size={28} strokeWidth={2.6} className="relative" />
          </motion.button>
        )}
      </AnimatePresence>

      <Nav tab={tab} onChange={actions.goTo} badge={upcoming.length} />

      <Sheet
        open={sheetOpen && (sheet?.kind === 'expense' || sheet?.kind === 'income')}
        onClose={close}
        title={sheet?.initial?.id == null ? 'Nuovo movimento' : sheet.kind === 'income' ? 'Modifica entrata' : 'Modifica spesa'}
      >
        {sheet?.kind === 'expense' && <ExpenseForm key={sheet.nonce} initial={sheet.initial} onDone={close} />}
        {sheet?.kind === 'income' && <ExpenseForm key={sheet.nonce} initialIncome={sheet.initial ?? {}} onDone={close} />}
      </Sheet>
      <Sheet open={sheetOpen && sheet?.kind === 'recurring'} onClose={close} title={sheet?.initial?.id != null ? 'Modifica ricorrenza' : 'Nuova ricorrenza'}>
        {sheet?.kind === 'recurring' && <RecurringForm key={sheet.nonce} initial={sheet.initial} onDone={close} />}
      </Sheet>
      <Sheet open={sheetOpen && sheet?.kind === 'import'} onClose={close} title="Importa estratto conto">
        {sheet?.kind === 'import' && <ImportFlow key={sheet.nonce} onDone={close} onShowRecurring={() => actions.goTo('recurring')} />}
      </Sheet>
      </ToastProvider>
    </MotionConfig>
  )
}
