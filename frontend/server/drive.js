import { ErrorCarga } from './carga.js'

const driveApi = 'https://www.googleapis.com/drive/v3'
export const rootFolder = () => process.env.GOOGLE_DRIVE_FOLDER_ID

export async function driveToken() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN || !rootFolder()) {
    throw new ErrorCarga(503, 'La conexión con Google Drive no está configurada.')
  }
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token',
    }),
  })
  if (!response.ok) throw new ErrorCarga(502, 'Google rechazó la autenticación de Drive.')
  return (await response.json()).access_token
}

export async function driveRequest(token, path, { method = 'GET', body, headers, upload = false } = {}) {
  const response = await fetch((upload ? 'https://www.googleapis.com/upload/drive/v3' : driveApi) + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }), ...headers },
    body: body && JSON.stringify(body),
  })
  if (response.status === 404) throw new ErrorCarga(409, 'No se encontró el archivo o la carpeta en Drive.')
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}))
    if (error?.errors?.some(({ reason }) => reason === 'accessNotConfigured')) {
      throw new ErrorCarga(503, 'Activa Google Drive API en el proyecto de Google Cloud de las credenciales OAuth.')
    }
    throw new ErrorCarga(502, 'Google Drive rechazó la operación.')
  }
  return response
}
