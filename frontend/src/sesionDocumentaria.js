export const claveSesion = 'documentaria-token-carga'

export function vencimientoSesion(token) {
  try {
    const payload = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')
    const { tipo, hasta } = JSON.parse(atob(payload))
    return tipo === 'sesion' && Number.isFinite(hasta) ? hasta : 0
  } catch {
    return 0
  }
}

export async function solicitar(ruta, body, token, signal, method = 'POST') {
  const response = await fetch('/api/' + ruta, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
    signal,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error || 'No se pudo completar la solicitud.')
    error.status = response.status
    throw error
  }
  return data
}

