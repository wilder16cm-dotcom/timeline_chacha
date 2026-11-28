function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer el PDF.'))
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.readAsDataURL(blob)
  })
}

export async function prepararLectura(pdf) {
  if (pdf.size <= 3_000_000) {
    return { mimeType: 'application/pdf', data: await base64(pdf) }
  }

  const [{ getDocument, GlobalWorkerOptions }, { default: worker }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  GlobalWorkerOptions.workerSrc = worker
  const carga = getDocument({ data: await pdf.arrayBuffer(), isEvalSupported: false })
  try {
    const documento = await carga.promise
    const pagina = await documento.getPage(1)
    const original = pagina.getViewport({ scale: 1 })
    const viewport = pagina.getViewport({ scale: 1800 / Math.max(original.width, original.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await pagina.render({ canvas, viewport }).promise
    const data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1]
    return { mimeType: 'image/jpeg', data }
  } finally {
    await carga.destroy()
  }
}
