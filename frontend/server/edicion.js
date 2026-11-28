import { ErrorCarga, texto } from './carga.js'

export function destinoDocumento(body) {
  const componente = texto(body.componente)
  const entregable = texto(body.entregable)
  if (!componente || !entregable || /^todos$/i.test(componente) || /^todos$/i.test(entregable)) {
    throw new ErrorCarga(400, 'Elige un componente y un entregable.')
  }
  return { componente, entregable }
}

export function idDocumento(valor) {
  if (!Number.isSafeInteger(valor) || valor < 1) throw new ErrorCarga(400, 'Identificador de registro inválido.')
  return valor
}

export async function escribirDocumento(sql, consulta, conEnlaces = false) {
  const [, , [resultado]] = await sql.transaction([
    sql`SET LOCAL lock_timeout = '5s'`,
    conEnlaces
      ? sql`LOCK TABLE control_documentario, links_drive IN SHARE ROW EXCLUSIVE MODE`
      : sql`LOCK TABLE control_documentario IN SHARE ROW EXCLUSIVE MODE`,
    consulta,
  ])
  if (!resultado) throw new ErrorCarga(404, 'El registro ya no está disponible.')
  if (resultado.ID_REGISTRO == null) throw new ErrorCarga(409, resultado.error)
  return { id: Number(resultado.ID_REGISTRO), componente: resultado.COMPONENTE, entregable: resultado.ENTREGABLE }
}
