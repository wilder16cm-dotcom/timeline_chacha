import { useEffect, useRef, useState } from 'react'
import { ClasificacionDocumento } from './CamposDocumento.jsx'
import { solicitar } from './sesionDocumentaria.js'
import './RegistroDialogo.css'

export default function RegistroDialogo({ modo, carta, opciones, onCerrar, onGuardar, token, onSesion }) {
  const duplicar = modo === 'duplicar'
  const eliminar = modo === 'eliminar'
  const titulo = eliminar ? 'Eliminar registro' : duplicar ? 'Duplicar registro' : 'Editar registro'
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [form, setForm] = useState(() => ({
    fecha_doc: (carta.FECHA_STR || '').split('/').reverse().join('-'),
    nro_doc: carta.NRO_DOC,
    asunto: carta.ASUNTO,
    origen_doc: /ENV/i.test(carta.ORIGEN_DOC) ? 'ENVIADA' : /REC/i.test(carta.ORIGEN_DOC) ? 'RECIBIDA' : '',
    tipo_doc: carta.TIPO_DOC,
    componente: duplicar ? '' : carta.COMPONENTE,
    entregable: duplicar ? '' : carta.ENTREGABLE,
    hito: /HITO/i.test(carta.TIPO_EVENTO),
  }))
  const dialogo = useRef(null)
  useEffect(() => {
    const elemento = dialogo.current
    elemento.showModal()
    return () => elemento.close()
  }, [])

  const cambiar = cambios => setForm(actual => ({ ...actual, ...cambios }))
  const editar = ({ target }) => cambiar({ [target.name]: target.type === 'checkbox' ? target.checked : target.value })
  async function enviar(event) {
    event.preventDefault()
    setOcupado(true)
    setError('')
    try {
      const { componente, entregable, asunto } = form
      const datos = eliminar ? {} : duplicar ? { componente, entregable, asunto } : form
      const ruta = eliminar ? 'delete-doc' : duplicar ? 'duplicate-doc' : 'update-doc'
      const metodo = eliminar ? 'DELETE' : duplicar ? 'POST' : 'PATCH'
      const resultado = await solicitar(ruta, { ...datos, id: carta.ID_REGISTRO }, token, undefined, metodo)
      onGuardar(resultado)
    } catch (error) {
      if (error.status === 401 && token) {
        onSesion(null)
      }
      setError(error.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <dialog ref={dialogo} className="carga-panel registro-dialogo" aria-labelledby="registro-titulo"
      onCancel={event => { event.preventDefault(); if (!ocupado) onCerrar() }}>
      <h1 id="registro-titulo">{titulo}</h1>
      <form onSubmit={enviar}>
        <fieldset disabled={ocupado}>
          {eliminar ? <p>
            Se eliminará el registro <strong>{carta.NRO_DOC || '#' + carta.ID_REGISTRO}</strong> de Neon.
            Los archivos y sus anexos se conservarán en Google Drive.
          </p> : <div className="carga-grilla">
            {!duplicar && <>
              <label>Fecha del documento<input type="date" name="fecha_doc" required value={form.fecha_doc} onChange={editar} /></label>
              <label>Número de documento<input name="nro_doc" required={!form.hito} maxLength={200} value={form.nro_doc} onChange={editar} /></label>
              <label>Origen<select name="origen_doc" required={!form.hito} value={form.origen_doc} onChange={editar}>
                <option value="">{form.hito ? 'Sin especificar' : 'Selecciona el origen'}</option>
                <option value="ENVIADA">Enviada</option><option value="RECIBIDA">Recibida</option>
              </select></label>
              <label>Tipo de documento<input name="tipo_doc" value={form.tipo_doc} onChange={editar} /></label>
            </>}
            <ClasificacionDocumento opciones={opciones} valores={form} onChange={cambiar} />
            <label className="carga-ancho">Asunto{duplicar ? ' (opcional)' : ''}
              <textarea name="asunto" required={!duplicar} rows={2} value={form.asunto} onChange={editar} />
            </label>
            {!duplicar && <label className="carga-hito">
              <input type="checkbox" name="hito" checked={form.hito} onChange={editar} /> Hito contractual
            </label>}
          </div>}
          {error && <p role="alert">{error}</p>}
          <div className="registro-acciones">
            <button type="button" className="registro-cancelar" autoFocus={eliminar} onClick={onCerrar}>Cancelar</button>
            <button type="submit" className={eliminar ? 'registro-eliminar' : undefined}>
              {eliminar ? 'Eliminar registro' : duplicar ? 'Duplicar registro' : 'Guardar cambios'}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  )
}
