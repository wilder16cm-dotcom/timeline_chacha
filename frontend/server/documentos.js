import { neon } from '@neondatabase/serverless'

function limpiarConexion(valor) {
  return (valor ?? '').trim().replace(/^["']|["']$/g, '').trim()
}

function ocultarCredenciales(valor) {
  if (valor == null) return undefined
  let detalle = String(valor).replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, '[conexión oculta]')
  for (const variable of [process.env.DB_URL, process.env.DATABASE_URL]) {
    const conexion = limpiarConexion(variable)
    if (!conexion) continue
    detalle = detalle.replaceAll(conexion, '[conexión oculta]')
    try {
      const { password } = new URL(conexion)
      if (!password) continue
      detalle = detalle.replaceAll(password, '[oculto]')
      detalle = detalle.replaceAll(decodeURIComponent(password), '[oculto]')
    } catch {
      // El error de conexión puede contener una URL inválida.
    }
  }
  return detalle
}

export function endpoint(read, fallback) {
  return async (req, res) => {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      return res.status(405).json({ error: 'Método no permitido' })
    }

    try {
      const data = await read(req.query ?? {})
      return res.status(200).json(data)
    } catch (error) {
      if (error.code === '2201B') {
        return res.status(400).json({ error: 'Expresión de búsqueda inválida' })
      }
      const cause = error.cause
      console.error('Error al consultar documentos', {
        name: ocultarCredenciales(error.name),
        message: ocultarCredenciales(error.message),
        code: ocultarCredenciales(error.code),
        cause: cause && typeof cause === 'object' ? {
          name: ocultarCredenciales(cause.name),
          message: ocultarCredenciales(cause.message),
          code: ocultarCredenciales(cause.code),
        } : ocultarCredenciales(cause),
      })
      if (fallback !== undefined) return res.status(200).json(fallback)
      return res.status(500).json({ error: 'No se pudieron consultar los documentos' })
    }
  }
}

export function neonSql() {
  const conexion = limpiarConexion(process.env.DB_URL) || limpiarConexion(process.env.DATABASE_URL)
  if (!conexion) throw new Error('Define DB_URL o DATABASE_URL en el entorno del servidor.')
  return neon(conexion)
}

export function filterValue(value) {
  const last = Array.isArray(value) ? value.at(-1) : value
  return last && last !== 'Todos' ? last : null
}

export function fillEmpty(row) {
  const record = Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, value ?? '']),
  )
  if (record.ID_REGISTRO) record.ID_REGISTRO = Number(record.ID_REGISTRO)
  return record
}
