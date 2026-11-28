import { endpoint, fillEmpty, filterValue, neonSql } from '../server/documentos.js'

export default endpoint(async ({ componente, entregable, busqueda }) => {
  const search = (Array.isArray(busqueda) ? busqueda.at(-1) : busqueda) || null
  const component = filterValue(componente)
  const deliverable = filterValue(entregable)
  const sql = neonSql()

  const query = sql`
    SELECT *, to_char(NULLIF("FECHA_DOC", '')::date, 'DD/MM/YYYY') AS "FECHA_STR"
    FROM control_documentario
    WHERE (${component}::text IS NULL OR "COMPONENTE" = ${component})
      AND (${deliverable}::text IS NULL OR "ENTREGABLE" = ${deliverable})
      AND (${search}::text IS NULL OR "ASUNTO" ~* ${search} OR "NRO_DOC" ~* ${search})
    ORDER BY "FECHA_DOC" DESC
  `

  const rows = search
    ? (await sql.transaction([sql`SET LOCAL statement_timeout = '5s'`, query]))[1]
    : await query

  return rows
    .map(row => Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key.toUpperCase(), value]),
    ))
    .map(row => {
      const expediente = String(row.NRO_EXPENDIENTE ?? '').trim()
      return {
        ...fillEmpty(row),
        NRO_EXPENDIENTE: /^(none|nan)$/i.test(expediente) ? '' : expediente,
      }
    })
})
