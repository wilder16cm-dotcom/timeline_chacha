import { endpoint, filterValue, neonSql } from '../server/documentos.js'

export default endpoint(async ({ componente }) => {
  const component = filterValue(componente)
  const sql = neonSql()
  const rows = await sql`SELECT "COMPONENTE", "ENTREGABLE" FROM control_documentario`

  const componentes = new Set()
  const entregables = new Set()
  const porComponente = new Map()
  for (const row of rows) {
    if (row.COMPONENTE) {
      componentes.add(row.COMPONENTE)
      if (!porComponente.has(row.COMPONENTE)) porComponente.set(row.COMPONENTE, new Set())
      if (row.ENTREGABLE) porComponente.get(row.COMPONENTE).add(row.ENTREGABLE)
    }
    if (row.ENTREGABLE && (component === null || row.COMPONENTE === component)) {
      entregables.add(row.ENTREGABLE)
    }
  }

  return {
    componentes: ['Todos', ...componentes],
    entregables: ['Todos', ...entregables],
    entregablesPorComponente: Object.fromEntries([...porComponente].map(([key, values]) => [key, [...values]])),
  }
})
