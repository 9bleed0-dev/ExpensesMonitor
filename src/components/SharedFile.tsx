import { useEffect } from 'react'
import { loadPack, parsePack } from '../lib/files'
import { useToast } from './Toast'

/** File arrivato con "Condividi": si carica solo dopo la conferma, perché può venire da chiunque */
export function SharedFile() {
  const toast = useToast()
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('condiviso')) return
    history.replaceState(null, '', location.pathname)
    void (async () => {
      try {
        const cache = await caches.open('file-condiviso')
        const res = await cache.match('file')
        if (!res) return
        await cache.delete('file')
        const pack = parsePack(await res.text())
        const count = (pack.expenses?.length ?? 0) + (pack.incomes?.length ?? 0)
        if (!confirm(`Caricare il file ricevuto? Contiene ${count} movimenti e ${pack.plans?.length ?? 0} piani di rate. Fallo solo se te lo ha preparato Claude.`)) return
        toast({ text: await loadPack(pack) })
      } catch (e) {
        toast({ text: e instanceof Error ? e.message : 'File non leggibile' })
      }
    })()
  }, [toast])
  return null
}
