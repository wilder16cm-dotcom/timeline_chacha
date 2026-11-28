# Control Documentario — Chachapoyas

Aplicación del Consorcio Conservial Selva para consultar y mantener la Línea de Tiempo contractual del corredor vial Chachapoyas–Soritor. Permite filtrar registros por componente y entregable, visualizar el PDF y sus anexos, e imprimir un reporte desde el navegador.

## Stack

- **Frontend** · React, Vite y CSS de impresión nativo.
- **Backend** · Vercel Functions en Node.js y Neon PostgreSQL.
- **Documentos** · Google Drive con OAuth2 y cargas reanudables directas. Gemini API (`gemini-2.5-flash`) extrae metadatos que se pueden revisar y corregir antes de guardar.

## Flujo de trabajo

- **Invitado** · Consulta la Línea de Tiempo, abre archivos e imprime reportes. Los permisos de acceso a los archivos los administra Google Drive.
- **Editor** · Activa el modo con el PIN desde la barra lateral. Puede cargar, editar, duplicar o eliminar registros. Duplicar reutiliza las URLs y eliminar conserva el respaldo en Drive. La sesión se guarda en la pestaña y se puede cerrar desde la barra lateral.

## Variables de entorno

Guarda estas variables en `frontend/.env.local` para desarrollo y en la configuración del proyecto de Vercel para el despliegue. Son variables de servidor y se configuran con estos nombres.

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión a Neon PostgreSQL |
| `GEMINI_API_KEY` | Autenticación con Gemini API |
| `GOOGLE_CLIENT_ID` | Identificador del cliente OAuth2 |
| `GOOGLE_CLIENT_SECRET` | Secreto del cliente OAuth2 |
| `GOOGLE_REFRESH_TOKEN` | Renovación del acceso a Google Drive |
| `GOOGLE_DRIVE_FOLDER_ID` | Carpeta raíz para la carga de documentos |
| `UPLOAD_PIN` | Autorización del Modo Editor |

Habilita Google Drive API en el proyecto de Google Cloud asociado al cliente OAuth2. La cuenta que otorgó el acceso debe poder crear archivos en la carpeta configurada.

## Desarrollo local

Usa Node.js 24 y ejecuta desde la raíz del repositorio:

```bash
cd frontend
npm ci
npm run dev
```

Abre [http://localhost:5173](http://localhost:5173). Vite atiende también las rutas de API en desarrollo. Para compilar, ejecuta `npm run build` desde `frontend/`.

## Vercel

Configura **Root Directory** como `frontend`, el preset como **Vite**, el runtime como **Node.js 24.x**, el comando de build como `npm run build` y el directorio de salida como `dist`. Las rutas en `frontend/api/` se publican como funciones. [Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Configuración del proyecto](https://vercel.com/docs/project-configuration/project-settings)
