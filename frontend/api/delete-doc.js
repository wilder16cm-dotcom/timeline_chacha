import { cargaEndpoint } from '../server/carga.js'
import { neonSql } from '../server/documentos.js'
import { escribirDocumento, idDocumento } from '../server/edicion.js'

export default cargaEndpoint(async body => {
  const id = idDocumento(body.id)
  const sql = neonSql()
  // Los enlaces se conservan porque pueden estar compartidos con otros registros.
  return escribirDocumento(sql, sql`
    WITH coincidencias AS (
      SELECT count(*) AS total FROM control_documentario WHERE "ID_REGISTRO" = ${id}
    ), eliminado AS (
      DELETE FROM control_documentario WHERE "ID_REGISTRO" = ${id}
        AND (SELECT total FROM coincidencias) = 1
      RETURNING "ID_REGISTRO", "COMPONENTE", "ENTREGABLE"
    )
    SELECT *, null::text AS error FROM eliminado
    UNION ALL
    SELECT null, null, null, 'El identificador corresponde a varios registros.'
    FROM coincidencias WHERE total > 1
  `)
}, true, 'DELETE')
