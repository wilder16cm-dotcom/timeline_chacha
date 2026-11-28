import { endpoint, fillEmpty, neonSql } from '../server/documentos.js'

export default endpoint(async () => {
  const sql = neonSql()
  const rows = await sql`
    SELECT cartas.*, links."URL" AS drive_url
    FROM control_documentario AS cartas
    LEFT JOIN links_drive AS links ON links."NOMBRE" = cartas."NRO_DOC" || '.pdf'
      AND (COALESCE(links."CARPETA", '') = '' OR NOT EXISTS (
        SELECT 1 FROM links_drive AS principal
        WHERE principal."NOMBRE" = links."NOMBRE" AND principal."CARPETA" = ''
      ))
    ORDER BY cartas."FECHA_DOC" DESC
  `
  return rows.map(({ drive_url, ...row }) => {
    if (!Object.hasOwn(row, 'URL')) return fillEmpty({ ...row, URL: drive_url })
    const { URL, ...carta } = row
    return fillEmpty({ ...carta, URL_x: URL, URL_y: drive_url })
  })
}, { error: 'No se pudieron consultar las cartas completas' })
