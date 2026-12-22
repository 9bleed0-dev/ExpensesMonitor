/** Scambio di file con Claude: il backup da mandare e il file di allineamento da caricare. */
import { addPack, exportData, setMeta, type Pack } from '../db'
import { todayISO } from './format'

/** Scarica tutti i dati in un file, da allegare a Claude */
export async function saveForClaude() {
  const data = await exportData()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  a.download = `spese-per-claude-${todayISO()}.json`
  a.click()
  URL.revokeObjectURL(a.href)
  await setMeta('lastBackup', Date.now())
  return a.download
}

/** Legge un file di allineamento; un backup o un file qualsiasi vengono rifiutati (non si cancella mai niente) */
export function parsePack(text: string): Pack {
  let data: Pack | undefined
  try {
    data = JSON.parse(text)
  } catch {
    /* gestito sotto */
  }
  if (data?.app !== 'expenses-monitor-pack') throw new Error('Non è un file di Claude')
  return data
}

export async function loadPack(pack: Pack) {
  const n = await addPack(pack)
  return `Allineato: ${n.movements} movimenti nuovi, ${n.plans} piani di rate e ${n.recurring} spese fisse nuove ✓`
}
