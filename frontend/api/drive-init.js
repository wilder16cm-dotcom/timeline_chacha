import { cargaEndpoint, ErrorCarga, numeroDocumento, sellar } from '../server/carga.js'
import { driveRequest, driveToken, rootFolder } from '../server/drive.js'
import { neonSql } from '../server/documentos.js'

export default cargaEndpoint(async ({ nro_doc, archivos }, req) => {
  const numero = numeroDocumento(nro_doc)
  if (!numero || numero.length > 200 || !Array.isArray(archivos) || !archivos.length || archivos.length > 100) {
    throw new ErrorCarga(400, 'Indica el número de documento y entre 1 y 100 archivos.')
  }
  const principal = numero + '.pdf'
  const files = archivos.map((file, index) => {
    if (!file || !Number.isSafeInteger(file.size) || file.size < 0 ||
      (!index && file.size === 0) || typeof file.name !== 'string' || !file.name ||
      file.name.length > 255 || Array.from(file.name).some(char => char.charCodeAt(0) < 32)) {
      throw new ErrorCarga(400, 'Hay un archivo inválido.')
    }
    return {
      name: index ? file.name : principal,
      size: file.size,
      mimeType: index
        ? (/^[\w.+-]+\/[\w.+-]+$/.test(file.type ?? '') && !file.type.startsWith('application/vnd.google-apps.')
          ? file.type : 'application/octet-stream')
        : 'application/pdf',
    }
  })

  const sql = neonSql()
  const [existente] = await sql`SELECT 1 FROM control_documentario WHERE upper(trim("NRO_DOC")) = upper(${numero}) LIMIT 1`
  if (existente) throw new ErrorCarga(409, 'Ya existe un registro con este número de documento.')

  const token = await driveToken()
  const conAnexos = files.length > 1
  const count = files.length + Number(conAnexos)
  const { ids } = await (await driveRequest(token, '/files/generateIds?count=' + count)).json()
  const folder = conAnexos ? ids.pop() : rootFolder()
  if (conAnexos) {
    await driveRequest(token, '/files?supportsAllDrives=true&fields=id', {
      method: 'POST',
      body: { id: folder, name: numero, mimeType: 'application/vnd.google-apps.folder', parents: [rootFolder()] },
    })
  }
  const manifest = files.map((file, index) => ({ ...file, id: ids[index] }))
  const sesiones = []
  for (const file of manifest) {
    const response = await driveRequest(token, '/files?uploadType=resumable&supportsAllDrives=true&fields=id', {
      method: 'POST',
      upload: true,
      headers: {
        'X-Upload-Content-Type': file.mimeType,
        'X-Upload-Content-Length': String(file.size),
        ...(req.headers.origin && { Origin: req.headers.origin }),
      },
      body: { id: file.id, name: file.name, mimeType: file.mimeType, parents: [folder] },
    })
    const url = response.headers.get('location')
    if (!url || !url.startsWith('https://www.googleapis.com/upload/')) {
      throw new ErrorCarga(502, 'Drive no devolvió una sesión de carga válida.')
    }
    sesiones.push({ url, mimeType: file.mimeType })
  }
  return { sesiones, plan: sellar('drive', { numero, folder, manifest }, 24 * 60 * 60 * 1000) }
})
