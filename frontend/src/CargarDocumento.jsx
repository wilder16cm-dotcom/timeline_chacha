import { useEffect, useRef, useState } from 'react'
import { prepararLectura } from './lecturaDocumento.js'
import './CargarDocumento.css'
import { ClasificacionDocumento } from './CamposDocumento.jsx'
import { solicitar } from './sesionDocumentaria.js'

const inicial = {
  fecha_doc: '', nro_doc: '', asunto: '', origen_doc: '', componente: '', entregable: '', tipo_doc: '', hito: false,
}

function enviarDrive(sesion, blob, rango, signal, progreso) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', sesion.url)
    xhr.setRequestHeader('Content-Type', sesion.mimeType)
    if (rango) xhr.setRequestHeader('Content-Range', rango)
    if (progreso) xhr.upload.onprogress = event => progreso(event.loaded)
    xhr.onload = () => resolve(xhr)
    xhr.onerror = () => reject(new Error('Se interrumpió la conexión con Drive. Puedes volver a intentar el guardado.'))
    const abortar = () => xhr.abort()
    xhr.onabort = () => reject(signal.reason)
    xhr.onloadend = () => signal.removeEventListener('abort', abortar)
    signal.addEventListener('abort', abortar, { once: true })
    xhr.send(blob)
  })
}

async function subir(file, sesion, reintento, signal, progreso) {
  let inicio = 0
  if (reintento && file.size) {
    const estado = await enviarDrive(sesion, null, `bytes */${file.size}`, signal)
    if (estado.status >= 200 && estado.status < 300) return
    if (estado.status !== 308) {
      throw new Error(`Drive no pudo recuperar la carga de «${file.name}» (${estado.status}).`)
    }
    const rango = estado.getResponseHeader('Range')?.match(/^bytes=0-(\d+)$/)
    if (rango) inicio = Number(rango[1]) + 1
  }
  const rango = inicio ? `bytes ${inicio}-${file.size - 1}/${file.size}` : null
  const response = await enviarDrive(sesion, file.slice(inicio), rango, signal, bytes => progreso(inicio + bytes))
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`Drive rechazó la subida de «${file.name}» (${response.status}).`)
  }
}

function CajaArchivos({ titulo, archivos, multiple, onFiles, onRemove }) {
  const [arrastrando, setArrastrando] = useState(false)
  return (
    <div className="carga-archivos">
      <label className={arrastrando ? 'carga-drop activa' : 'carga-drop'}
        onDragOver={event => { event.preventDefault(); setArrastrando(true) }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={event => {
          event.preventDefault()
          setArrastrando(false)
          if (!event.currentTarget.closest('fieldset').disabled) onFiles(Array.from(event.dataTransfer.files))
        }}>
        <strong>{multiple && archivos.length ? `Anexos (${archivos.length})` : titulo}</strong>
        <span>{multiple ? 'Arrastra archivos o selecciónalos' : 'Arrastra un PDF o selecciónalo'}</span>
        <input type="file" aria-label={titulo} multiple={multiple} accept={multiple ? undefined : 'application/pdf,.pdf'}
          onChange={event => { onFiles(Array.from(event.target.files)); event.target.value = '' }} />
      </label>
      {archivos.length > 0 && <ul className={multiple ? 'carga-lista-anexos' : undefined}>{archivos.map((file, index) => (
        <li key={index}><span className="carga-nombre-archivo" title={file.name}>{file.name}</span><button type="button" onClick={() => onRemove(index)}
          aria-label={`Quitar ${file.name}`}>Quitar</button></li>
      ))}</ul>}
    </div>
  )
}

export default function CargarDocumento({ opciones, onGuardado, token, onSesion }) {
  const [reinicio, setReinicio] = useState(0)
  const [form, setForm] = useState(inicial)
  const [principal, setPrincipal] = useState(null)
  const [anexos, setAnexos] = useState([])
  const [ocupado, setOcupado] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const [avance, setAvance] = useState(null)
  const lectura = useRef(null)
  const lote = useRef(null)
  const guardado = useRef(null)
  useEffect(() => () => {
    lectura.current?.abort()
    guardado.current?.abort()
  }, [])

  const manejarError = error => {
    if (error.status === 401 && token) {
      onSesion(null)
    }
    setError(error.message)
  }

  async function elegirPrincipal(files) {
    if (files.length && (files.length !== 1 || !/\.pdf$/i.test(files[0].name) || !files[0].size)) {
      setError('Selecciona un solo PDF válido como documento principal.')
      return
    }
    lectura.current?.abort()
    const controller = new AbortController()
    lectura.current = controller
    lote.current = null
    const file = files[0] ?? null
    setPrincipal(file)
    setError('')
    setExito('')
    setEstado('')
    setLeyendo(Boolean(file))
    setForm(actual => ({ ...actual, fecha_doc: '', nro_doc: '', asunto: '', origen_doc: '' }))
    if (!file) return
    try {
      const contenido = await prepararLectura(file)
      if (controller.signal.aborted) return
      const campos = await solicitar('extract-doc', contenido, token, controller.signal)
      if (!controller.signal.aborted) {
        setForm(actual => ({ ...actual, ...Object.fromEntries(Object.entries(campos).filter(([key]) => !actual[key])) }))
        setEstado('Revisa los datos extraídos antes de guardar.')
      }
    } catch (error) {
      if (!controller.signal.aborted) manejarError(error)
    } finally {
      if (!controller.signal.aborted) setLeyendo(false)
    }
  }

  async function guardar(event) {
    event.preventDefault()
    if (!principal) {
      setError('Selecciona el documento principal.')
      return
    }
    const controller = new AbortController()
    guardado.current = controller
    const { signal } = controller
    setOcupado(true)
    setError('')
    setExito('')
    setAvance(0)
    const archivos = [principal, ...anexos]
    const total = archivos.reduce((sum, file) => sum + file.size, 0)
    try {
      const nro_doc = form.nro_doc.trim().replace(/[/\\]/g, '-')
      setEstado('Preparando la carga en Drive…')
      if (lote.current?.numero !== nro_doc) {
        const inicio = await solicitar('drive-init', {
          nro_doc, archivos: archivos.map(({ name, size, type }) => ({ name, size, type })),
        }, token, signal)
        lote.current = { ...inicio, numero: nro_doc, completados: 0, intentados: 0 }
      }
      const carga = lote.current
      let acumulado = archivos.slice(0, carga.completados).reduce((sum, file) => sum + file.size, 0)
      for (let index = carga.completados; index < archivos.length; index += 1) {
        setEstado(`Subiendo archivo ${index + 1} de ${archivos.length} a Drive…`)
        const reintento = index < carga.intentados
        carga.intentados = index + 1
        await subir(archivos[index], carga.sesiones[index], reintento, signal, bytes => setAvance((acumulado + bytes) / total * 100))
        acumulado += archivos[index].size
        carga.completados += 1
        setAvance(acumulado / total * 100)
      }
      setEstado('Guardando el registro…')
      const resultado = await solicitar('save-doc', { ...form, nro_doc, plan: carga.plan }, token, signal)
      if (signal.aborted) return
      lote.current = null
      setForm(inicial)
      setReinicio(actual => actual + 1)
      setPrincipal(null)
      setAnexos([])
      setExito(`Documento ${nro_doc} guardado.`)
      onGuardado(resultado)
    } catch (error) {
      if (!signal.aborted) manejarError(error)
    } finally {
      guardado.current = null
      if (!signal.aborted) {
        setEstado('')
        setAvance(null)
        setOcupado(false)
      }
    }
  }

  function editar(event) {
    const { name, value, checked, type } = event.target
    setForm(actual => ({ ...actual, [name]: type === 'checkbox' ? checked : value }))
  }

  function cambiarAnexos(archivos) {
    lote.current = null
    setAnexos(archivos)
    setExito('')
  }

  return (
    <main id="cargar-documento" className="modulo-carga">
      <section className="carga-panel">
        <h1>Cargar Documento</h1>
        <form onSubmit={guardar}>
          <fieldset disabled={ocupado}>
            <div className="carga-distribucion">
              <div className="carga-columna-archivos">
                <CajaArchivos titulo="Documento Principal" archivos={principal ? [principal] : []}
                  onFiles={elegirPrincipal} onRemove={() => elegirPrincipal([])} />
                <CajaArchivos titulo="Anexos (opcional)" archivos={anexos} multiple
                  onFiles={files => cambiarAnexos([...anexos, ...files])}
                  onRemove={index => cambiarAnexos(anexos.filter((_, i) => i !== index))} />
              </div>
              <div className="carga-metadatos">
                <div className="carga-grilla">
                  <label>Fecha del documento<input required type="date" name="fecha_doc" value={form.fecha_doc} onChange={editar} /></label>
                  <label>Número de documento<input required maxLength={200} name="nro_doc" value={form.nro_doc} onChange={editar} /></label>
                  <label className="carga-ancho">Asunto<textarea required name="asunto" rows={2} value={form.asunto} onChange={editar} /></label>
                  <label>Origen<select required name="origen_doc" value={form.origen_doc} onChange={editar}>
                    <option value="">Selecciona el origen</option><option value="ENVIADA">Enviada</option><option value="RECIBIDA">Recibida</option>
                  </select></label>
                  <label>Tipo de documento (opcional)<input name="tipo_doc" value={form.tipo_doc} onChange={editar} /></label>
                  <ClasificacionDocumento key={reinicio} opciones={opciones} valores={form}
                    onChange={cambios => setForm(actual => ({ ...actual, ...cambios }))} />
                  <label className="carga-hito"><input type="checkbox" name="hito" checked={form.hito} onChange={editar} /> Hito contractual</label>
                </div>
                {avance !== null && <progress aria-label="Progreso de carga" max={100} value={avance} />}
                <p role="status">{leyendo ? 'Leyendo el membrete con Gemini…' : estado || exito}</p>
                {error && <p role="alert">{error}</p>}
                <button type="submit" disabled={ocupado || leyendo}>Guardar documento</button>
              </div>
            </div>
          </fieldset>
        </form>
      </section>
    </main>
  )
}
