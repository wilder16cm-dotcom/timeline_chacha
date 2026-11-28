import { useState, useEffect, useRef } from 'react'
import './InterfazDocumentaria.css'
import CargarDocumento from './CargarDocumento.jsx'
import { claveSesion, vencimientoSesion } from './sesionDocumentaria.js'
import EditorDialogo from './EditorDialogo.jsx'
import RegistroDialogo from './RegistroDialogo.jsx'
import ReporteImpresion from './ReporteImpresion.jsx'

function normalizarTexto(texto) {
  return (texto ?? '').replace(/\s+/g, '').toLowerCase();
}

function App() {
  const [hash, setHash] = useState(() => location.hash)
  const [revision, setRevision] = useState(0)
  const [opcionesCarga, setOpcionesCarga] = useState({ componentes: [], entregables: [] })
  const [token, setToken] = useState(() => {
    const guardado = sessionStorage.getItem(claveSesion)
    return guardado && vencimientoSesion(guardado) > Date.now() ? guardado : null
  })
  const isEditor = Boolean(token)
  const vista = isEditor && hash === '#cargar-documento' ? 'carga' : 'tiempo'
  const [accesoEditor, setAccesoEditor] = useState(false)
  const [registroDialogo, setRegistroDialogo] = useState(null)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const botonMenu = useRef(null)
  const [{ cartas, consultaCargada }, setResultado] = useState({ cartas: [], consultaCargada: null })
  const [links, setLinks] = useState([])
  const [filtrosOpciones, setFiltrosOpciones] = useState({ componentes: [], entregables: [] })
  
  // Filtros por defecto activados
  const [componente, setComponente] = useState('PGV')
  const [entregable, setEntregable] = useState('Segundo Informe')
  const [busqueda, setBusqueda] = useState('')
  
  const [docSeleccionado, setDocSeleccionado] = useState(null)
  const [pdfActual, setPdfActual] = useState(null)
  const [anexos, setAnexos] = useState([])

  useEffect(() => {
    if (!token) return
    const expirar = () => {
      sessionStorage.removeItem(claveSesion)
      setRegistroDialogo(null)
      setToken(null)
    }
    const restante = vencimientoSesion(token) - Date.now()
    if (restante <= 0) {
      const id = window.setTimeout(expirar, 0)
      return () => window.clearTimeout(id)
    }
    const id = window.setTimeout(expirar, restante)
    return () => window.clearTimeout(id)
  }, [token])

  useEffect(() => {
    const actualizarVista = () => {
      if (!isEditor && location.hash === '#cargar-documento') {
        history.replaceState(null, '', '#linea-de-tiempo')
      }
      setHash(location.hash)
    }
    actualizarVista()
    window.addEventListener('hashchange', actualizarVista)
    return () => window.removeEventListener('hashchange', actualizarVista)
  }, [isEditor])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/filtros', { signal: controller.signal })
      .then(res => res.json())
      .then(setOpcionesCarga)
      .catch(error => {
        if (!controller.signal.aborted) console.error('No se pudieron cargar las opciones de documento', error)
      })
    return () => controller.abort()
  }, [revision])

  useEffect(() => {
    fetch(`/api/filtros?${new URLSearchParams({ componente })}`)
      .then(res => res.json())
      .then(data => setFiltrosOpciones(data))
      
    fetch('/api/links')
      .then(res => res.json())
      .then(data => setLinks(data))
  }, [componente, revision])

  const params = new URLSearchParams();
  if (componente && componente !== 'Todos') params.append('componente', componente);
  if (entregable && entregable !== 'Todos') params.append('entregable', entregable);
  if (busqueda) params.append('busqueda', busqueda);
  const consultaCartas = `/api/cartas?${params}`;
  const claveConsulta = `${consultaCartas}|${revision}`;
  const reporteListo = consultaCargada === claveConsulta;

  useEffect(() => {
    const controller = new AbortController();
    fetch(consultaCartas, { signal: controller.signal })
      .then(res => res.json())
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data)) {
          setResultado({ cartas: data.reverse(), consultaCargada: claveConsulta });
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) console.error('No se pudieron cargar las cartas', error);
      });
    return () => controller.abort();
  }, [consultaCartas, claveConsulta]);

  const parseDate = (dStr) => {
    if (!dStr) return new Date().getTime();
    const parts = dStr.split('/');
    if (parts.length === 3) return new Date(parts[2], parts[1] - 1, parts[0]).getTime();
    return new Date().getTime();
  };

  const cartasConTs = cartas.map(c => ({ ...c, ts: parseDate(c.FECHA_STR) }));
  const lineaTiempo = [...cartasConTs].sort((a, b) => b.ts - a.ts);
  const minTs = cartasConTs.length > 0 ? Math.min(...cartasConTs.map(c => c.ts)) : 0;
  const maxTs = cartasConTs.length > 0 ? Math.max(...cartasConTs.map(c => c.ts)) : 0;
  const timeRange = maxTs - minTs || 1; 

  const nodosPlanoLlave = {};
  cartasConTs.forEach(c => {
    if (!nodosPlanoLlave[c.FECHA_STR]) {
      nodosPlanoLlave[c.FECHA_STR] = { ts: c.ts, hasHito: false, hasEnv: false, hasRec: false, fechaStr: c.FECHA_STR, docs: [] };
    }
    // Guardamos el nombre del documento para el tooltip
    nodosPlanoLlave[c.FECHA_STR].docs.push(c.NRO_DOC);
    
    if (c.TIPO_EVENTO?.toUpperCase().includes('HITO')) nodosPlanoLlave[c.FECHA_STR].hasHito = true;
    else if (c.ORIGEN_DOC?.toUpperCase().includes('ENV')) nodosPlanoLlave[c.FECHA_STR].hasEnv = true;
    else nodosPlanoLlave[c.FECHA_STR].hasRec = true;
  });
  const nodosUnicos = Object.values(nodosPlanoLlave);

  const tituloContexto = componente !== 'Todos' ? `${componente} ${entregable !== 'Todos' ? `| ${entregable}` : ''}` : 'Visión General de Proyecto';

  const handleSeleccionarDocumento = (carta) => {
    setDocSeleccionado(carta);
    const nroDocLimpiado = carta.NRO_DOC.trim().toUpperCase();
    if (!nroDocLimpiado) {
      setPdfActual(null);
      setAnexos([]);
      return;
    }
    const nombrePdfEsperado = `${nroDocLimpiado}.PDF`;

    const esNombrePrincipal = link => {
      const nombre = (link.Nombre || '').trim().toUpperCase();
      return nombre === nombrePdfEsperado || nombre === nroDocLimpiado;
    };
    // Las cargas web identifican el principal con CARPETA vacía.
    const principalCarga = links.find(link => link.Carpeta === '' && esNombrePrincipal(link));
    const matchPrincipal = principalCarga || links.find(esNombrePrincipal);
    const matchAnexos = links.filter(link =>
      (link.Carpeta || '').trim().toUpperCase() === nroDocLimpiado &&
      (principalCarga || !esNombrePrincipal(link))
    );

    if (matchPrincipal && matchPrincipal.URL) {
      let urlLimpia = matchPrincipal.URL.trim();
      if (urlLimpia.includes("drive.google.com") && urlLimpia.includes("/view")) {
        urlLimpia = urlLimpia.split("/view")[0] + "/preview";
      }
      setPdfActual({ nombre: 'Documento Principal', url: urlLimpia, esPrincipal: true, urlPrincipal: urlLimpia });
    } else {
      setPdfActual(null);
    }
    setAnexos(matchAnexos);
  };

  const guardarSesion = nuevoToken => {
    if (nuevoToken) sessionStorage.setItem(claveSesion, nuevoToken)
    else {
      sessionStorage.removeItem(claveSesion)
      history.replaceState(null, '', '#linea-de-tiempo')
      setHash('#linea-de-tiempo')
      setRegistroDialogo(null)
      setMenuAbierto(false)
    }
    setToken(nuevoToken)
  }

  const refrescarDocumento = destino => {
    if (destino) {
      setComponente(destino.componente)
      setEntregable(destino.entregable)
      setBusqueda('')
    }
    setDocSeleccionado(null)
    setPdfActual(null)
    setAnexos([])
    setRevision(actual => actual + 1)
  }

  const cerrarConEscape = (event) => {
    if (event.key === 'Escape' && menuAbierto) {
      setMenuAbierto(false);
      botonMenu.current?.focus();
    }
  };

  return [
    <div key="interfaz" onKeyDown={cerrarConEscape} className="interfaz-documentaria" style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100%', backgroundColor: '#F3F4F6', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      
      {/* NAVBAR */}
      <header className="cabecera-documentaria">
        <button
          ref={botonMenu}
          type="button"
          className="boton-menu"
          aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuAbierto}
          aria-controls="menu-documentario"
          onClick={() => setMenuAbierto(abierto => !abierto)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </button>
        <h2 style={{ margin: 0, color: '#F8FAFC', fontSize: '1.15rem', whiteSpace: 'nowrap', marginRight: 'auto', letterSpacing: '0.5px' }}>
          CHACHAPOYAS <span style={{ color: '#94A3B8', fontSize: '0.9rem', fontWeight: '400' }}>/ Control Documentario</span>
        </h2>
        {vista === 'tiempo' && <div className="controles-documentarios">
          <input type="text" placeholder="Búsqueda por asunto..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} style={{ width: '220px', padding: '6px 12px', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0F172A', color: 'white', outline: 'none', fontSize: '0.85rem' }} />
          <select value={componente} onChange={(e) => { setComponente(e.target.value); setEntregable('Todos'); }} style={{ width: '160px', padding: '6px 12px', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0F172A', color: 'white', outline: 'none', fontSize: '0.85rem' }}>
            {filtrosOpciones.componentes?.map(comp => <option key={comp} value={comp}>{comp}</option>)}
          </select>
          <select className="selector-entregable" value={entregable} onChange={(e) => setEntregable(e.target.value)} style={{ width: '160px', padding: '6px 12px', borderRadius: '4px', border: '1px solid #475569', backgroundColor: '#0F172A', color: 'white', outline: 'none', fontSize: '0.85rem' }}>
            {filtrosOpciones.entregables?.map(ent => <option key={ent} value={ent}>{ent}</option>)}
          </select>
          <button 
            onClick={() => window.print()}
            disabled={!reporteListo}
            style={{ backgroundColor: '#2563EB', color: 'white', border: 'none', padding: '7px 14px', borderRadius: '4px', fontSize: '0.85rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', boxShadow: '0 1px 2px rgba(0,0,0,0.1)', transition: 'background-color 0.2s' }}
            onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#1D4ED8'}
            onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#2563EB'}
          >
            📄 Generar PDF
          </button>
        </div>}
      </header>

      <div className="area-documentaria">
        <aside id="menu-documentario" className="menu-documentario" hidden={!menuAbierto}>
          <nav aria-label="Módulos">
            <a href="#linea-de-tiempo" aria-current={vista === 'tiempo' ? 'page' : undefined} onClick={() => setMenuAbierto(false)}>
              Línea de Tiempo
            </a>
            {isEditor && <a href="#cargar-documento" aria-current={vista === 'carga' ? 'page' : undefined} onClick={() => setMenuAbierto(false)}>
              Cargar Documento
            </a>}
          </nav>
          <div>
            <div className="menu-editor">
              {isEditor ? <>
                <span className="menu-editor-activo" role="status">Editor activo</span>
                <button type="button" onClick={() => guardarSesion(null)}>Salir de Editor</button>
              </> : <button type="button" onClick={() => setAccesoEditor(true)}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="5" y="10" width="14" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                Modo Editor
              </button>}
            </div>
            <footer>Desarrollado por Wilder Ccopa</footer>
          </div>
        </aside>

      {isEditor && <div className="pantalla-carga" hidden={vista !== 'carga'}>
        <CargarDocumento opciones={opcionesCarga} onGuardado={refrescarDocumento} token={token} onSesion={guardarSesion} />
      </div>}

      {vista === 'tiempo' && <>
      {/* PLANO LLAVE */}
      <div style={{ backgroundColor: 'white', borderBottom: '1px solid #E5E7EB', padding: '16px 32px', flexShrink: 0 }}>
        
        {/* CABECERA Y LEYENDA */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h3 style={{ margin: 0, fontSize: '0.75rem', color: '#6B7280', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: '600' }}>{tituloContexto}</h3>
          
          <div style={{ display: 'flex', gap: '16px', fontSize: '0.7rem', fontWeight: '600', color: '#6B7280' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: 0, height: 0, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '6px solid #1E3A8A' }}></div> ENVIADAS</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: 0, height: 0, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderBottom: '6px solid #D97706' }}></div> RECIBIDAS</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: '8px', height: '8px', backgroundColor: '#9F1239', transform: 'rotate(45deg)' }}></div> HITOS</div>
          </div>
        </div>
        
        {/* LÍNEA DE TIEMPO CON ESCALA TEMPORAL (Eje de meses) */}
        <div style={{ position: 'relative', height: '70px', margin: '0 20px' }}>
          
          {/* Línea base central */}
          <div style={{ position: 'absolute', top: '30px', left: 0, right: 0, height: '2px', backgroundColor: '#E5E7EB' }}></div>
          
          {/* REGLA DE MESES (MARCADORES) */}
          {(() => {
             const marcadores = [];
             if (minTs && maxTs) {
               let cur = new Date(minTs);
               cur.setDate(1); // Forzamos al día 1 del mes para dibujar el marcador
               
               while (cur.getTime() <= maxTs + 86400000 * 31) {
                 const t = cur.getTime();
                 if (t >= minTs && t <= maxTs) {
                   const percent = ((t - minTs) / timeRange) * 100;
                   const nombreMes = cur.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }).toUpperCase().replace('.', '');
                   marcadores.push(
                     <div key={`mes-${t}`} style={{ position: 'absolute', left: `${percent}%`, top: '26px', display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 1 }}>
                       <div style={{ height: '10px', width: '2px', backgroundColor: '#D1D5DB' }}></div>
                       <div style={{ fontSize: '0.6rem', color: '#9CA3AF', fontWeight: '700', marginTop: '4px', letterSpacing: '0.5px' }}>{nombreMes}</div>
                     </div>
                   );
                 }
                 cur.setMonth(cur.getMonth() + 1);
               }
             }
             return marcadores;
          })()}

          {/* NODOS INTERACTIVOS (Con área de hover expandida y eventos click) */}
          {nodosUnicos.map((nodo, index) => {
             const leftPercent = ((nodo.ts - minTs) / timeRange) * 100;
             const fechaCorta = nodo.fechaStr.substring(0,5);
             const tooltipText = `${fechaCorta} - ${nodo.docs.join(' | ')}`; 
             
             // Hace que hacer clic en el gráfico cargue automáticamente el PDF en el visor
             const handleNodoClick = () => {
                const cartaBuscada = cartas.find(c => c.NRO_DOC === nodo.docs[0]);
                if (cartaBuscada) handleSeleccionarDocumento(cartaBuscada);
             };
             
             return (
               <div key={`keyplan-${index}`} style={{ position: 'absolute', left: `${leftPercent}%`, top: '30px', display: 'flex', flexDirection: 'column', alignItems: 'center', zIndex: 3 }}>
                 
                 {/* ENVIADAS */}
                 {nodo.hasEnv && (
                   <div 
                     title={tooltipText} 
                     onClick={handleNodoClick}
                     style={{ position: 'absolute', bottom: '-4px', padding: '6px', cursor: 'pointer', zIndex: 4, display: 'flex', justifyContent: 'center', alignItems: 'flex-end' }}
                   >
                     <div style={{ width: 0, height: 0, borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderTop: '8px solid #1E3A8A', transition: 'transform 0.1s' }} onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.5)'} onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}></div>
                   </div>
                 )}

                 {/* HITOS */}
                 {nodo.hasHito && (
                   <div 
                     title={tooltipText} 
                     onClick={handleNodoClick}
                     style={{ position: 'absolute', top: '-11px', padding: '6px', cursor: 'pointer', zIndex: 5, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
                   >
                     <div style={{ width: '12px', height: '12px', backgroundColor: '#9F1239', transform: 'rotate(45deg)', border: '1px solid white', boxShadow: '0 0 0 1px #9F1239', transition: 'transform 0.1s' }} onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.4) rotate(45deg)'} onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1) rotate(45deg)'}></div>
                   </div>
                 )}

                 {/* RECIBIDAS */}
                 {nodo.hasRec && (
                   <div 
                     title={tooltipText} 
                     onClick={handleNodoClick}
                     style={{ position: 'absolute', top: '-4px', padding: '6px', cursor: 'pointer', zIndex: 3, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}
                   >
                     <div style={{ width: 0, height: 0, borderLeft: '6px solid transparent', borderRight: '6px solid transparent', borderBottom: '8px solid #D97706', transition: 'transform 0.1s' }} onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.5)'} onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}></div>
                   </div>
                 )}
               </div>
             )
          })}
        </div>
      </div>



      {/* ÁREA DE TRABAJO */}
      <div className="paneles-documentarios">
        
        {/* PANEL VERTICAL (Invertido: de más nuevo a más viejo) */}
        <div id="linea-de-tiempo" tabIndex={-1} className="panel-linea-tiempo" style={{ backgroundColor: '#FAFAFA', borderRight: '1px solid #E5E7EB', display: 'flex', flexDirection: 'column' }}>
          <div className="scroll-documentario" style={{ flex: 1, overflowY: 'auto', padding: '24px 32px' }}>
            {lineaTiempo.map((carta, index) => {
              const esEnviada = carta.ORIGEN_DOC?.toUpperCase().includes('ENV');
              const esHito = carta.TIPO_EVENTO?.toUpperCase().includes('HITO');
              const isActive = docSeleccionado === carta || (carta.ID_REGISTRO && docSeleccionado?.ID_REGISTRO === carta.ID_REGISTRO);
              
              if (esHito) {
                const asuntoDuplicado = normalizarTexto(carta.NRO_DOC) === normalizarTexto(carta.ASUNTO);
                return (
                  <div key={index} onClick={() => handleSeleccionarDocumento(carta)} style={{ marginBottom: '24px', padding: '16px', backgroundColor: isActive ? '#FFE4E6' : '#FFF1F2', border: '1px solid #FCA5A5', borderLeft: '4px solid #9F1239', borderRadius: '6px', boxShadow: isActive ? '0 0 0 2px #9F1239' : '0 1px 2px rgba(0,0,0,0.02)', cursor: 'pointer', transition: 'all 0.2s' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.65rem', fontWeight: '700', color: '#9F1239', letterSpacing: '0.5px' }}>HITO CONTRACTUAL</span>
                      <span style={{ fontSize: '0.7rem', color: '#9F1239', fontWeight: '500' }}>{carta.FECHA_STR}</span>
                    </div>
                    {carta.NRO_DOC && (
                      <div style={{ fontWeight: '600', color: '#881337', fontSize: '0.9rem', marginBottom: carta.ASUNTO && !asuntoDuplicado ? '4px' : 0 }}>{carta.NRO_DOC}</div>
                    )}
                    {carta.ASUNTO && !asuntoDuplicado && (
                      <div style={{ fontSize: '0.75rem', color: '#9F1239' }}>{carta.ASUNTO}</div>
                    )}
                  </div>
                );
              }

              let mainColor = esEnviada ? '#1E3A8A' : '#D97706';
              let bgColor = esEnviada ? (isActive ? '#DBEAFE' : '#EFF6FF') : (isActive ? '#FEF3C7' : '#FFFBEB');
              let borderColor = esEnviada ? '#BFDBFE' : '#FDE68A';
              let tagText = esEnviada ? 'ENVIADA' : 'RECIBIDA';

              return (
                <div key={index} onClick={() => handleSeleccionarDocumento(carta)} style={{ position: 'relative', paddingLeft: '24px', marginBottom: '20px' }}>
                  <div style={{ position: 'absolute', left: '5px', top: '16px', bottom: '-20px', width: '1px', backgroundColor: '#E5E7EB', zIndex: 1 }}></div>
                  <div style={{ position: 'absolute', left: '0', top: '10px', width: '9px', height: '9px', borderRadius: '50%', backgroundColor: mainColor, border: '2px solid #FAFAFA', zIndex: 2 }}></div>

                  <div style={{ backgroundColor: bgColor, border: `1px solid ${borderColor}`, borderRadius: '6px', padding: '14px 16px', cursor: 'pointer', transition: 'all 0.15s ease-in-out', boxShadow: isActive ? `0 0 0 2px ${mainColor}` : '0 1px 2px rgba(0,0,0,0.02)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.65rem', fontWeight: '600', color: mainColor, letterSpacing: '0.5px' }}>{tagText}</span>
                      <span style={{ fontSize: '0.7rem', color: '#6B7280', fontWeight: '500' }}>{carta.FECHA_STR}</span>
                    </div>
                    <div style={{ fontWeight: '600', color: '#111827', fontSize: '0.85rem', marginBottom: '6px', wordBreak: 'break-word', lineHeight: '1.3' }}>{carta.NRO_DOC}</div>
                    <div style={{ fontSize: '0.75rem', color: '#4B5563', lineHeight: '1.4', wordBreak: 'break-word' }}>{carta.ASUNTO}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* VISOR PDF */}
        <div style={{ flex: 1, minWidth: 0, backgroundColor: '#E5E7EB', display: 'flex', flexDirection: 'column', padding: '24px' }}>
          {docSeleccionado ? (
            <div style={{ flex: 1, minHeight: 0, backgroundColor: 'white', borderRadius: '8px', border: '1px solid #D1D5DB', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' }}>
              
              {/* Cabecera del Visor */}
              <div style={{ padding: '12px 20px', borderBottom: '1px solid #E5E7EB', backgroundColor: '#F9FAFB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <span style={{ overflowWrap: 'anywhere', fontWeight: '600', color: '#111827', fontSize: '0.9rem' }}>{docSeleccionado.NRO_DOC}</span>
                  {isEditor && docSeleccionado.ID_REGISTRO && <div className="visor-acciones">
                    <button type="button" onClick={() => setRegistroDialogo('editar')}>Editar</button>
                    <button type="button" onClick={() => setRegistroDialogo('duplicar')}>Duplicar</button>
                    <button type="button" className="visor-eliminar" onClick={() => setRegistroDialogo('eliminar')}>Eliminar</button>
                  </div>}
                  {pdfActual && !pdfActual.esPrincipal && (
                    <span style={{ fontSize: '0.75rem', color: '#6B7280', backgroundColor: '#E5E7EB', padding: '2px 8px', borderRadius: '12px' }}>
                      Anexo seleccionado
                    </span>
                  )}
                </div>
                
                {pdfActual && !pdfActual.esPrincipal && pdfActual.urlPrincipal && (
                  <button onClick={() => setPdfActual({ ...pdfActual, url: pdfActual.urlPrincipal, nombre: 'Documento Principal', esPrincipal: true })} style={{ padding: '6px 12px', fontSize: '0.75rem', backgroundColor: '#EFF6FF', color: '#1E3A8A', border: '1px solid #BFDBFE', borderRadius: '4px', cursor: 'pointer', fontWeight: '600', transition: 'all 0.2s' }}>
                    🏠 Volver al Principal
                  </button>
                )}
              </div>

              {/* Contenedor del Iframe */}
              <div className="marco-visor-pdf">
                {pdfActual ? (
                  <iframe src={pdfActual.url} style={{ display: 'block', width: '100%', height: '100%', border: 'none' }} title={pdfActual.nombre} />
                ) : (
                  <div style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#64748B' }}>
                    <div style={{ fontSize: '2rem', marginBottom: '12px' }}>⚠️</div>
                    <p style={{ margin: 0, fontSize: '0.9rem' }}>No se encontró el enlace en Drive para este documento.</p>
                  </div>
                )}
              </div>

              {/* Barra Inferior de Anexos */}
              {anexos.length > 0 && (
                <div style={{ padding: '12px 20px', borderTop: '1px solid #E5E7EB', backgroundColor: '#F9FAFB', flexShrink: 0 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: '700', color: '#6B7280', marginBottom: '10px', letterSpacing: '0.5px' }}>
                    📎 ANEXOS DISPONIBLES ({anexos.length})
                  </div>
                  <div className="scroll-documentario" style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '6px' }}>
                    {anexos.map((anx, i) => {
                      let anURL = anx.URL;
                      if (anURL.includes("drive.google.com") && anURL.includes("/view")) anURL = anURL.split("/view")[0] + "/preview";
                      const isSelected = pdfActual && pdfActual.url === anURL;
                      
                      return (
                        <button 
                          key={i} 
                          onClick={() => setPdfActual({ nombre: anx.Nombre, url: anURL, esPrincipal: false, urlPrincipal: pdfActual?.urlPrincipal })} 
                          style={{ flexShrink: 0, whiteSpace: 'nowrap', padding: '8px 16px', fontSize: '0.75rem', backgroundColor: isSelected ? '#1E3A8A' : 'white', color: isSelected ? 'white' : '#475569', border: `1px solid ${isSelected ? '#1E3A8A' : '#CBD5E1'}`, borderRadius: '6px', cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}
                        >
                          {anx.Nombre}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ flex: 1, backgroundColor: 'white', borderRadius: '8px', border: '1px solid #D1D5DB', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' }}>
              <div style={{ textAlign: 'center', color: '#9CA3AF' }}>
                <div style={{ fontSize: '2rem', marginBottom: '12px' }}>📄</div>
                <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: '500' }}>Selecciona un registro para visualizar el documento</p>
              </div>
            </div>
          )}
        </div>

      </div>
      </>}
      </div>
    </div>,
    accesoEditor && !isEditor && <EditorDialogo key="editor-dialogo" onCerrar={() => setAccesoEditor(false)}
      onActivar={nuevoToken => { guardarSesion(nuevoToken); setAccesoEditor(false) }}
    />,
    isEditor && vista === 'tiempo' && registroDialogo && docSeleccionado && <RegistroDialogo
      key="registro-dialogo" modo={registroDialogo} carta={docSeleccionado} opciones={opcionesCarga}
      token={token} onSesion={guardarSesion}
      onCerrar={() => setRegistroDialogo(null)}
      onGuardar={resultado => { setRegistroDialogo(null); refrescarDocumento(registroDialogo === 'eliminar' ? null : resultado) }}
    />,
    <ReporteImpresion
      key="reporte"
      cartas={reporteListo ? lineaTiempo : []}
      componente={componente}
      entregable={entregable}
      listo={reporteListo}
    />,
  ]
}

export default App
