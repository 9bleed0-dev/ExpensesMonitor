import { Download, Upload } from 'lucide-react'
import { useRef } from 'react'
import { haptic } from '../lib/haptics'
import { loadPack, parsePack, saveForClaude } from '../lib/files'
import { Card, SectionTitle } from './Card'
import { useToast } from './Toast'
import { Button } from './ui'

/** In Opzioni: i due soli pulsanti che servono per il giro mensile */
export function ClaudeCard() {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const fail = (e: unknown) => toast({ text: e instanceof Error ? e.message : 'Non ci sono riuscito' })

  return (
    <Card>
      <SectionTitle>Con Claude</SectionTitle>
      <div className="grid gap-3">
        <Button onClick={() => void saveForClaude().then((name) => toast({ text: `Salvato nei Download: ${name}` }), fail)}>
          <Download size={18} /> Salva il file per Claude
        </Button>
        <Button variant="ghost" onClick={() => input.current?.click()}>
          <Upload size={18} /> Carica il file di Claude
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted">Il primo finisce nella cartella Download. Il secondo aggiunge e aggiorna, senza cancellare.</p>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          void file
            .text()
            .then((t) => loadPack(parsePack(t)))
            .then((text) => {
              haptic('success')
              toast({ text })
            }, fail)
        }}
      />
    </Card>
  )
}
