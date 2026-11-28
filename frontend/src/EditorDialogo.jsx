import { useEffect, useRef, useState } from 'react'
import { solicitar } from './sesionDocumentaria.js'

export default function EditorDialogo({ onCerrar, onActivar }) {
  const [pin, setPin] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const dialogo = useRef(null)

  useEffect(() => {
    const elemento = dialogo.current
    elemento.showModal()
    return () => elemento.close()
  }, [])

  async function verificar(event) {
    event.preventDefault()
    setError('')
    setOcupado(true)
    try {
      const { token } = await solicitar('verify-pin', { pin })
      onActivar(token)
    } catch (error) {
      setError(error.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <dialog ref={dialogo} className="carga-panel registro-dialogo editor-dialogo" aria-labelledby="editor-titulo"
      onCancel={event => { event.preventDefault(); if (!ocupado) onCerrar() }}>
      <h1 id="editor-titulo">Modo Editor</h1>
      <form onSubmit={verificar}>
        <fieldset disabled={ocupado}>
          <label>PIN de acceso<input type="password" autoComplete="off" required value={pin}
            onChange={event => setPin(event.target.value)} /></label>
          {error && <p role="alert">{error}</p>}
          <div className="registro-acciones">
            <button type="button" className="registro-cancelar" onClick={onCerrar}>Cancelar</button>
            <button type="submit">{ocupado ? 'Verificando…' : 'Activar Editor'}</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  )
}
