import { cargaEndpoint, texto } from '../server/carga.js'
import { neonSql } from '../server/documentos.js'
import { destinoDocumento, escribirDocumento, idDocumento } from '../server/edicion.js'

export default cargaEndpoint(async body => {
  const id = idDocumento(body.id)
  const { componente, entregable } = destinoDocumento(body)
  const asunto = texto(body.asunto)
  const sql = neonSql()

  // El visor resuelve el principal y los anexos por NRO_DOC, compartido con el original.
  return escribirDocumento(sql, sql`
    WITH origen AS (
      SELECT * FROM control_documentario WHERE "ID_REGISTRO" = ${id}
    ), conflicto AS (
      SELECT 1
      FROM control_documentario AS destino
      JOIN origen ON (CASE WHEN nullif(trim(origen."NRO_DOC"), '') IS NOT NULL
        THEN upper(trim(destino."NRO_DOC")) = upper(trim(origen."NRO_DOC"))
        ELSE destino."NRO_DOC" IS NOT DISTINCT FROM origen."NRO_DOC"
          AND destino."FECHA_DOC" IS NOT DISTINCT FROM origen."FECHA_DOC"
          AND destino."ASUNTO" IS NOT DISTINCT FROM CASE WHEN ${asunto} = '' OR ${asunto} = trim(origen."ASUNTO") THEN origen."ASUNTO" ELSE ${asunto} END
        END)
      WHERE destino."COMPONENTE" = ${componente} AND destino."ENTREGABLE" = ${entregable}
    ), insertado AS (
      INSERT INTO control_documentario ("ID_REGISTRO", "TIPO_DOC", "NRO_DOC", "FECHA_DOC", "FECHA_RECEP",
        "REMITENTE", "ASUNTO", "NRO_EXPEDIENTE", "ORIGEN_DOC", "COMPONENTE", "ENTREGABLE", "TIPO_EVENTO")
      SELECT (SELECT coalesce(max("ID_REGISTRO"), 0) + 1 FROM control_documentario),
        "TIPO_DOC", "NRO_DOC", "FECHA_DOC", "FECHA_RECEP", "REMITENTE", CASE WHEN ${asunto} = '' OR ${asunto} = trim("ASUNTO") THEN "ASUNTO" ELSE ${asunto} END,
        "NRO_EXPEDIENTE", "ORIGEN_DOC", ${componente}, ${entregable}, "TIPO_EVENTO"
      FROM origen
      WHERE ("COMPONENTE", "ENTREGABLE") IS DISTINCT FROM (${componente}::text, ${entregable}::text)
        AND NOT EXISTS (SELECT 1 FROM conflicto)
      RETURNING "ID_REGISTRO", "COMPONENTE", "ENTREGABLE"
    )
    SELECT *, null::text AS error FROM insertado
    UNION ALL
    SELECT null, null, null, 'Elige otro destino. Este documento ya figura en esa clasificación.'
    FROM origen WHERE NOT EXISTS (SELECT 1 FROM insertado)
  `)
})
