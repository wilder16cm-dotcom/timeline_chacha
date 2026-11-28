import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import './ReporteImpresion.css'

function Tarjeta({ carta, ultima }) {
  const esHito = carta.TIPO_EVENTO?.toUpperCase().includes('HITO')
  const esEnviada = carta.ORIGEN_DOC?.toUpperCase().includes('ENV')
  const tipo = esHito ? 'hito' : esEnviada ? 'enviada' : 'recibida'
  const etiqueta = esHito ? 'HITO CONTRACTUAL' : esEnviada ? 'ENVIADA' : 'RECIBIDA'

  return (
    <tr>
      <td>
        <div className={ultima ? 'reporte-fila reporte-fila-final' : 'reporte-fila'}>
          <div className={`reporte-evento reporte-${tipo}`}>
            <span className="reporte-marcador" aria-hidden="true" />
            <article className="reporte-tarjeta">
              <strong className="reporte-etiqueta">{etiqueta}</strong>
              <div className="reporte-fecha">{carta.FECHA_STR}</div>
              {!esHito && carta.NRO_DOC && <div className="reporte-documento">{carta.NRO_DOC}</div>}
              <div className="reporte-asunto">{carta.ASUNTO}</div>
            </article>
          </div>
        </div>
      </td>
    </tr>
  )
}

export default function ReporteImpresion({ cartas, componente, entregable, listo }) {
  const reporte = useRef(null)
  const [cortes, setCortes] = useState([])

  useEffect(() => {
    // WebKit no repite thead al paginar. Medimos las filas y damos un encabezado a cada hoja.
    if (!CSS.supports('font', '-apple-system-body')) return

    function paginar() {
      const vista = reporte.current
      const tabla = vista.querySelector('table')
      const siguientesCortes = []
      vista.classList.add('reporte-medicion')
      try {
        const alturaEncabezado = tabla.tHead.getBoundingClientRect().height
        const capacidad = vista.querySelector('.reporte-altura').getBoundingClientRect().height
        let altura = alturaEncabezado
        vista.querySelectorAll('tbody tr').forEach((fila, indice) => {
          const altoFila = fila.getBoundingClientRect().height
          if (indice > 0 && altura > alturaEncabezado && altura + altoFila > capacidad) {
            siguientesCortes.push(indice)
            altura = alturaEncabezado
          }
          altura += altoFila
        })
      } finally {
        vista.classList.remove('reporte-medicion')
      }
      flushSync(() => setCortes(siguientesCortes))
    }

    const restaurar = () => setCortes([])
    window.addEventListener('beforeprint', paginar)
    window.addEventListener('afterprint', restaurar)
    return () => {
      window.removeEventListener('beforeprint', paginar)
      window.removeEventListener('afterprint', restaurar)
    }
  }, [])

  return (
    <section ref={reporte} className="reporte-impresion">
      <div className="reporte-altura" aria-hidden="true" />
      {[0, ...cortes].map((inicio, pagina) => (
        <div className="reporte-pagina" key={inicio}>
          <table className="reporte-tabla">
            <thead>
              <tr>
                <th>
                  <header className="reporte-encabezado">
                    <h1>CHACHAPOYAS <span>/ Control Documentario</span></h1>
                    <h2>Reporte de Línea de Tiempo: {componente} | {entregable}</h2>
                  </header>
                </th>
              </tr>
            </thead>
            <tbody>
              {cartas.slice(inicio, cortes[pagina]).map((carta, indice) => (
                <Tarjeta
                  key={inicio + indice}
                  carta={carta}
                  ultima={inicio + indice === cartas.length - 1}
                />
              ))}
              {cartas.length === 0 && (
                <tr>
                  <td>{listo ? 'No hay cartas para los filtros seleccionados.' : 'Los resultados de los filtros aún no están disponibles.'}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  )
}
