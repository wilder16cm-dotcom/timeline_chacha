# AGENTS.md — Control Documentario Chachapoyas

## Contexto y arquitectura

Aplicación para el control documentario y la Línea de Tiempo contractual del corredor vial Chachapoyas–Soritor, a cargo del Consorcio Conservial Selva.

- El frontend vive en `frontend/`. Usa React y Vite, con barra lateral oscura colapsable, Línea de Tiempo, plano llave, visor PDF y anexos. El reporte usa `window.print()` y estilos `@media print`, con tarjetas sin cortes, encabezado repetido y acciones de edición ocultas.
- Vercel ejecuta las funciones Node.js de `frontend/api/` como rutas `/api/*`. Las funciones se conectan a Neon PostgreSQL con `@neondatabase/serverless` y `DATABASE_URL`. El flujo actual prescinde de Google Sheets, Apps Script, FastAPI y Render.
- Invitado es el rol predeterminado y puede consultar e imprimir la Línea de Tiempo. El Modo Editor se habilita desde la barra lateral con `UPLOAD_PIN`. `/api/verify-pin` devuelve una sesión firmada con caducidad. El navegador guarda el token en `sessionStorage` y lo envía en `Authorization`. Salir del modo Editor limpia la sesión de la pestaña.
- Cargar Documento permite revisar los metadatos que extrae Gemini mediante `gemini-2.5-flash`. Si el PDF supera el umbral de envío a la función, el navegador rasteriza su primera página para la extracción. Los bytes originales del PDF y los anexos se envían directamente a Google Drive mediante sesiones *Resumable Upload* iniciadas por el servidor con OAuth2. Sin anexos, el PDF se guarda como `{nro_doc}.pdf` en la carpeta configurada. Con anexos, se crea una subcarpeta `{nro_doc}` y los anexos conservan sus nombres.

## Datos y operaciones

- `control_documentario` contiene los metadatos, la clasificación por componente y entregable y el identificador del registro. `links_drive` relaciona los nombres y carpetas con las URLs del documento y sus anexos. Conserva la compatibilidad con los registros históricos.
- Las consultas de la Línea de Tiempo, filtros y enlaces son de lectura. Las escrituras requieren autorización en el servidor, incluso cuando las acciones están ocultas en React.
- `POST /api/drive-init` inicia la subida resumible. `POST /api/save-doc` verifica los archivos y registra los metadatos y enlaces en una transacción. `PATCH /api/update-doc` actualiza los metadatos y conserva los enlaces al cambiar el número. `POST /api/duplicate-doc` copia el registro a otra clasificación y reutiliza sus URLs. `DELETE /api/delete-doc` elimina solo el registro confirmado y conserva los enlaces y archivos.

## Reglas de mantenimiento

- Conserva el diseño corporativo y el comportamiento del reporte impreso. Mantén el encabezado `#1E293B`, el plano llave, los colores de Enviadas, Recibidas e Hitos, el visor derecho y los chips de anexos.
- Restringe las escrituras en Neon a las operaciones autorizadas y parametrizadas. Usa datos aislados para comprobar escrituras y borrados. Conserva los archivos de Drive en las operaciones sobre los metadatos.
- Lee credenciales desde `process.env`. Evita publicar valores, enviarlos al cliente mediante variables `VITE_*` o incorporarlos al historial Git.
- Conserva los archivos históricos de Python y Render salvo instrucción explícita de retirarlos. Para comandos, variables y configuración de Vercel, consulta [README.md](README.md).
