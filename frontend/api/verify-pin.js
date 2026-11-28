import { cargaEndpoint, ErrorCarga, pinValido, sellar } from '../server/carga.js'

export default cargaEndpoint(({ pin }) => {
  if (!pinValido(pin)) throw new ErrorCarga(401, 'PIN incorrecto.')
  return { token: sellar('sesion', true, 8 * 60 * 60 * 1000) }
}, false)
