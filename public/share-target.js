// Riceve un file condiviso con l'app ("Condividi" → Spese). Lo mette da parte; è l'app a chiedere conferma.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || !url.pathname.endsWith('/share-target')) return
  event.respondWith(
    (async () => {
      const file = (await event.request.formData()).get('file')
      if (file && typeof file !== 'string') {
        const cache = await caches.open('file-condiviso')
        await cache.put('file', new Response(await file.text()))
      }
      return Response.redirect('./?condiviso=1', 303)
    })(),
  )
})
