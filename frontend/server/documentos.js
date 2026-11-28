import { neon } from '@neondatabase/serverless'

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
      console.error('Error al consultar documentos', error.code ?? error.name)
      if (fallback !== undefined) return res.status(200).json(fallback)
      return res.status(500).json({ error: 'No se pudieron consultar los documentos' })
    }
  }
}

export function neonSql() {
  return neon(process.env.DATABASE_URL)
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
