import { useId, useState } from 'react'

function Selector({ nombre, valor, opciones, disabled, onChange }) {
  const id = useId()
  const [creando, setCreando] = useState(false)
  return (
    <div className="carga-selector">
      <label htmlFor={id}>{nombre}</label>
      <select id={id} disabled={disabled} required={!creando} value={creando ? 'nuevo' : valor ? 'valor:' + valor : ''}
        onChange={event => {
          const seleccion = event.target.value
          setCreando(seleccion === 'nuevo')
          onChange(seleccion.startsWith('valor:') ? seleccion.slice(6) : '')
        }}>
        <option value="">{disabled ? 'Selecciona primero un componente' : 'Selecciona una opción'}</option>
        {opciones.map(opcion => <option key={opcion} value={'valor:' + opcion}>{opcion}</option>)}
        <option value="nuevo">+ Nuevo...</option>
      </select>
      {creando && <label className="carga-nueva-opcion">
        {nombre + ' nuevo'}
        <input required disabled={disabled} value={valor} onChange={event => onChange(event.target.value)} />
      </label>}
    </div>
  )
}

export function ClasificacionDocumento({ opciones, valores, onChange }) {
  const { componente, entregable } = valores
  const componentes = (opciones.componentes ?? []).filter(valor => valor !== 'Todos')
  const porComponente = opciones.entregablesPorComponente ?? {}
  const entregables = Object.hasOwn(porComponente, componente) ? porComponente[componente] : []
  return (
    <>
      <Selector nombre="Componente" valor={componente} opciones={componentes}
        onChange={valor => onChange({ componente: valor, entregable: '' })} />
      <Selector key={componente} nombre="Entregable" valor={entregable} opciones={entregables}
        disabled={!componente.trim()} onChange={valor => onChange({ entregable: valor })} />
    </>
  )
}
