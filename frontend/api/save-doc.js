import { abrir, cargaEndpoint, ErrorCarga, fechaValida, numeroDocumento, texto } from '../server/carga.js'
import { neonSql } from '../server/documentos.js'
import { driveRequest, driveToken } from '../server/drive.js'

export default cargaEndpoint(async (body) => {
  const plan = abrir('drive', body.plan)
  const numero = numeroDocumento(body.nro_doc)
  const fecha = texto(body.fecha_doc)
  const asunto = texto(body.asunto)
  const componente = texto(body.componente)
  const entregable = texto(body.entregable)
  const origen = texto(body.origen_doc)
  const hito = body.hito === true
  if (!plan || plan.numero !== numero) throw new ErrorCarga(400, 'La sesión de carga no corresponde al documento.')
  if (!fechaValida(fecha) || !asunto || !componente || !entregable ||
    !['ENVIADA', 'RECIBIDA'].includes(origen) || /^todos$/i.test(componente) || /^todos$/i.test(entregable)) {
    throw new ErrorCarga(400, 'Revisa los datos obligatorios del documento.')
  }
  const token = await driveToken()
  const links = []
  for (const file of plan.manifest) {
    const meta = await (await driveRequest(token, '/files/' + file.id +
      '?supportsAllDrives=true&fields=id,name,parents,size,trashed,webViewLink')).json()
    if (meta.trashed || meta.name !== file.name || !meta.parents?.includes(plan.folder) ||
      meta.size !== String(file.size)) {
      throw new ErrorCarga(409, 'Drive todavía no confirma todos los archivos de esta carga.')
    }
    links.push({ nombre: file.name, carpeta: links.length ? numero : '', url: meta.webViewLink ?? `https://drive.google.com/file/d/${file.id}/view` })
  }

  const sql = neonSql()
  const origenHistorico = hito ? 'HITO' : origen === 'ENVIADA' ? 'ENVIADOS ' : 'RECIBIDOS'
  const tipoDoc = texto(body.tipo_doc)
  const evento = hito ? 'Hito Contractual' : 'Trazabilidad'
  const [, , [resultado]] = await sql.transaction([
    sql`SET LOCAL lock_timeout = '5s'`,
    sql`LOCK TABLE control_documentario, links_drive IN SHARE ROW EXCLUSIVE MODE`,
    sql`
      WITH existente AS (
        SELECT "ID_REGISTRO" FROM control_documentario WHERE upper(trim("NRO_DOC")) = upper(${numero})
      ), insertado AS (
        INSERT INTO control_documentario
          ("ID_REGISTRO", "TIPO_DOC", "NRO_DOC", "FECHA_DOC", "ASUNTO", "ORIGEN_DOC", "COMPONENTE", "ENTREGABLE", "TIPO_EVENTO")
        SELECT COALESCE((SELECT MAX("ID_REGISTRO") FROM control_documentario), 0) + 1,
          NULLIF(${tipoDoc}, ''), ${numero}, ${fecha}, ${asunto}, ${origenHistorico}, ${componente}, ${entregable}, ${evento}
        WHERE NOT EXISTS (SELECT 1 FROM existente)
          AND NOT EXISTS (SELECT 1 FROM links_drive WHERE upper(trim("NOMBRE")) IN (upper(${links[0].nombre}), upper(${numero})))
        RETURNING "ID_REGISTRO"
      ), enlaces AS (
        INSERT INTO links_drive ("NOMBRE", "URL", "CARPETA")
        SELECT nombre, url, carpeta
        FROM jsonb_to_recordset(${JSON.stringify(links)}::jsonb) AS link(nombre text, url text, carpeta text)
        WHERE EXISTS (SELECT 1 FROM insertado)
      )
      SELECT "ID_REGISTRO" FROM insertado
      UNION ALL
      SELECT "ID_REGISTRO" FROM existente WHERE EXISTS (
        SELECT 1 FROM links_drive WHERE "NOMBRE" = ${links[0].nombre} AND "URL" = ${links[0].url}
      )
      LIMIT 1
    `,
  ])
  if (!resultado) throw new ErrorCarga(409, 'Ya existe un registro o enlace con ese número de documento.')
  return { id: resultado.ID_REGISTRO, componente, entregable }
})
