import { createHmac, timingSafeEqual } from 'node:crypto'

export class ErrorCarga extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function configurarPin() {
  const pin = process.env.UPLOAD_PIN
  if (!pin) throw new ErrorCarga(503, 'El módulo de carga no está configurado.')
  return pin
}

function firma(value) {
  const secret = process.env.GOOGLE_CLIENT_SECRET
  if (!secret) throw new ErrorCarga(503, 'El módulo de carga no está configurado.')
  return createHmac('sha256', secret).update(configurarPin()).update('\0').update(value).digest()
}

export function pinValido(pin) {
  const esperado = Buffer.from(configurarPin())
  const recibido = Buffer.from(typeof pin === 'string' ? pin : '')
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado)
}

export function sellar(tipo, datos, duracion) {
  const payload = Buffer.from(JSON.stringify({ tipo, datos, hasta: Date.now() + duracion })).toString('base64url')
  return payload + '.' + firma(payload).toString('base64url')
}

export function abrir(tipo, token) {
  const [payload, firmaRecibida, extra] = typeof token === 'string' ? token.split('.') : []
  if (!payload || !firmaRecibida || extra !== undefined) return null
  const recibida = Buffer.from(firmaRecibida, 'base64url')
  const esperada = firma(payload)
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null
  const contenido = JSON.parse(Buffer.from(payload, 'base64url').toString())
  return contenido.tipo === tipo && contenido.hasta > Date.now() ? contenido.datos : null
}

export function cargaEndpoint(handler, protegido = true, metodo = 'POST') {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== metodo) {
      res.setHeader('Allow', metodo)
      return res.status(405).json({ error: 'Método no permitido.' })
    }
    try {
      if (protegido && !abrir('sesion', req.headers.authorization?.replace(/^Bearer /, '')) &&
        !pinValido(req.headers['x-upload-pin'])) {
        throw new ErrorCarga(401, 'Desbloquea el módulo con el PIN.')
      }
      let body = req.body
      if (Buffer.isBuffer(body)) body = body.toString()
      if (typeof body === 'string') {
        try { body = JSON.parse(body) } catch { throw new ErrorCarga(400, 'JSON inválido.') }
      }
      return res.status(200).json(await handler(body ?? {}, req))
    } catch (error) {
      if (error instanceof ErrorCarga) return res.status(error.status).json({ error: error.message })
      console.error('Error en módulo de carga', error.code ?? error.name)
      return res.status(500).json({ error: 'No se pudo completar la operación.' })
    }
  }
}

export function texto(valor) {
  return typeof valor === 'string' ? valor.trim().replace(/\0/g, '') : ''
}

export function numeroDocumento(valor) {
  return texto(valor).replace(/[/\\]/g, '-')
}

export function fechaValida(fecha) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha.startsWith('0000')) return false
  const date = new Date(fecha)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === fecha
}
