import { endpoint, fillEmpty, neonSql } from '../server/documentos.js'

export default endpoint(async () => {
  const sql = neonSql()
  const rows = await sql`SELECT * FROM links_drive`
  return rows.map(({ NOMBRE, CARPETA, ...row }) => fillEmpty({
    ...row,
    Nombre: NOMBRE,
    Carpeta: CARPETA,
  }))
}, [])
