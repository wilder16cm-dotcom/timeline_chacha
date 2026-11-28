import { cargaEndpoint, ErrorCarga, fechaValida, texto } from '../server/carga.js'
import { neonSql } from '../server/documentos.js'
import { destinoDocumento, escribirDocumento, idDocumento } from '../server/edicion.js'

export default cargaEndpoint(async body => {
  const id = idDocumento(body.id)
  const { componente, entregable } = destinoDocumento(body)
  const fecha = texto(body.fecha_doc)
  const numero = texto(body.nro_doc)
  const asunto = texto(body.asunto)
  const tipo = texto(body.tipo_doc)
  const origen = texto(body.origen_doc)
  const hito = body.hito === true
  const origenHistorico = origen === 'ENVIADA' ? 'ENVIADOS ' : origen === 'RECIBIDA' ? 'RECIBIDOS' : null

  if (!fechaValida(fecha) || !asunto || (!numero && !hito) || numero.length > 200 ||
    (!origenHistorico && !(hito && !origen))) {
    throw new ErrorCarga(400, 'Revisa los metadatos obligatorios.')
  }

  const sql = neonSql()
  return escribirDocumento(sql, sql`
    WITH origen AS (
      SELECT *, upper(trim(coalesce("NRO_DOC", ''))) AS clave,
        upper(${numero}) AS nueva_clave
      FROM control_documentario WHERE "ID_REGISTRO" = ${id}
    ), conflicto AS (
      SELECT 1 FROM origen WHERE nueva_clave <> '' AND (
        EXISTS (SELECT 1 FROM control_documentario AS otro
          WHERE otro."ID_REGISTRO" <> ${id} AND upper(trim(otro."NRO_DOC")) = nueva_clave
            AND (nueva_clave <> clave OR (otro."COMPONENTE" = ${componente} AND otro."ENTREGABLE" = ${entregable}
              AND (origen."COMPONENTE", origen."ENTREGABLE") IS DISTINCT FROM (${componente}::text, ${entregable}::text))))
        OR (nueva_clave <> clave AND EXISTS (SELECT 1 FROM links_drive
          WHERE upper(trim("NOMBRE")) IN (nueva_clave, nueva_clave || '.PDF') OR upper(trim("CARPETA")) = nueva_clave))
      )
      UNION ALL
      SELECT 1 FROM origen WHERE clave <> '' AND nueva_clave = ''
        AND EXISTS (SELECT 1 FROM links_drive WHERE upper(trim("NOMBRE")) IN (clave, clave || '.PDF')
          OR upper(trim("CARPETA")) = clave)
    ), principal AS (
      SELECT link."URL", link."CARPETA" FROM links_drive AS link, origen
      WHERE clave <> '' AND nueva_clave <> clave AND nueva_clave <> ''
        AND upper(trim(link."NOMBRE")) IN (clave, clave || '.PDF')
      ORDER BY (coalesce(link."CARPETA", '') = '') DESC
      LIMIT 1
    ), actualizado AS (
      UPDATE control_documentario AS doc
      SET "FECHA_DOC" = ${fecha}, "NRO_DOC" = ${numero}, "ASUNTO" = ${asunto},
        "ORIGEN_DOC" = CASE
          WHEN ${origenHistorico}::text IS NULL THEN origen."ORIGEN_DOC"
          WHEN (${origen} = 'ENVIADA' AND origen."ORIGEN_DOC" ILIKE '%ENV%')
            OR (${origen} = 'RECIBIDA' AND origen."ORIGEN_DOC" ILIKE '%REC%') THEN origen."ORIGEN_DOC"
          ELSE ${origenHistorico} END,
        "TIPO_DOC" = CASE WHEN trim(coalesce(origen."TIPO_DOC", '')) = ${tipo} THEN origen."TIPO_DOC" ELSE nullif(${tipo}, '') END,
        "COMPONENTE" = ${componente}, "ENTREGABLE" = ${entregable},
        "TIPO_EVENTO" = CASE
          WHEN ${hito} = coalesce(origen."TIPO_EVENTO" ILIKE '%HITO%', false) THEN origen."TIPO_EVENTO"
          WHEN ${hito} THEN 'Hito Contractual' ELSE 'Trazabilidad' END
      FROM origen
      WHERE doc."ID_REGISTRO" = origen."ID_REGISTRO" AND NOT EXISTS (SELECT 1 FROM conflicto)
      RETURNING doc."ID_REGISTRO", doc."COMPONENTE", doc."ENTREGABLE"
    ), enlaces AS (
      INSERT INTO links_drive ("NOMBRE", "URL", "CARPETA")
      SELECT ${numero} || '.pdf', "URL", '' FROM principal WHERE EXISTS (SELECT 1 FROM actualizado)
      UNION ALL
      SELECT link."NOMBRE", link."URL", ${numero} FROM links_drive AS link, origen
      WHERE clave <> '' AND nueva_clave <> '' AND clave <> nueva_clave AND upper(trim(link."CARPETA")) = clave
        AND (EXISTS (SELECT 1 FROM principal WHERE coalesce("CARPETA", '') = '')
          OR upper(trim(link."NOMBRE")) NOT IN (clave, clave || '.PDF'))
        AND EXISTS (SELECT 1 FROM actualizado)
    )
    SELECT *, null::text AS error FROM actualizado
    UNION ALL
    SELECT null, null, null, 'El número indicado ya está en uso o es necesario para conservar los enlaces.'
    WHERE EXISTS (SELECT 1 FROM conflicto)
  `, true)
}, true, 'PATCH')
