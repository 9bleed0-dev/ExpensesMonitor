import test from 'node:test'
import assert from 'node:assert/strict'
import { forecast, guessAssumptions } from '../src/lib/forecast.ts'
import { mergeInstallments, newMovements, paidRecurring } from '../src/lib/align.ts'

const salary = { amount: 200000, description: 'Stipendio', date: '2026-01-27', createdAt: 0 }

test('il mese in corso conta solo quello che manca', () => {
  const [first, second] = forecast({
    balance: 100000,
    today: '2026-01-31',
    months: 2,
    assumptions: { salary: 200000, other: 10000, variable: 31000 },
    recurring: [{ id: 1, name: 'Affitto', amount: 50000, categoryId: 'casa', frequency: 'monthly', startDate: '2026-02-01', active: true }],
    expenses: [],
    incomes: [salary],
    plans: [{ name: 'x', group: 'g', installments: [{ date: '2025-12-10', amount: 1000 }, { date: '2026-02-10', amount: 2000 }, { date: '2026-02-11', amount: 9999, paid: true }] }],
  })
  assert.deepEqual([first.income, first.installments, first.fixed, first.variable, first.end], [10000, 1000, 0, 0, 109000])
  assert.equal(second.end, 109000 + 210000 - 50000 - 2000 - 31000)
})

test('stipendio tipico e spese quotidiane senza rate e affitto', () => {
  const e = (date: string, amount: number, categoryId: string) => ({ date, amount, categoryId, description: '', createdAt: 0 })
  const a = guessAssumptions([e('2026-03-02', 3000, 'spesa'), e('2026-02-02', 1000, 'spesa'), e('2026-02-03', 500000, 'rate'), e('2026-04-01', 7777, 'spesa')], [salary], '2026-04-10')
  assert.deepEqual(a, { salary: 200000, other: 0, variable: 2000 })
})

test('allineamento: niente doppioni, rate pagate conservate, spese fisse collegate', () => {
  const rows = [{ date: '2026-01-10', amount: 500 }, { date: '2026-01-10', amount: 500 }, { date: '2026-01-20', amount: 700 }]
  assert.equal(newMovements(rows, [{ date: '2026-01-07', amount: 500 }, { date: '2026-01-19', amount: 700, importKey: 'a' }]).length, 2)
  const merged = mergeInstallments([{ date: '2026-01-01', amount: 1, paid: true }], [{ date: '2026-01-01', amount: 1 }, { date: '2026-02-01', amount: 1 }])
  assert.deepEqual(merged.map((r) => !!r.paid), [true, false])
  const rec = { id: 9, name: 'Affitto', amount: 500, categoryId: 'casa', frequency: 'monthly' as const, startDate: '2026-01-29', active: true }
  const e = (id: number, date: string) => ({ id, date, amount: 500, categoryId: 'casa', description: '', createdAt: 0 })
  assert.deepEqual(paidRecurring([rec], [e(1, '2026-01-30'), e(2, '2026-01-28')]), [{ id: 1, recurringId: 9 }])
})

test('il rimborso si riconosce dalla causale anche con un importo diverso', () => {
  const opts = { balance: 0, today: '2026-01-31', months: 1, assumptions: { salary: 0, other: 30000, variable: 0 }, recurring: [], expenses: [], plans: [] }
  const inc = (description: string) => [{ amount: 32000, description, date: '2026-01-23', createdAt: 0 }]
  assert.equal(forecast({ ...opts, incomes: inc('Mia parte affitto') })[0].income, 0)
  assert.equal(forecast({ ...opts, incomes: inc('Vacanze') })[0].income, 30000)
})
