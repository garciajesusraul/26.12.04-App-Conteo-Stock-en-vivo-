import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { generarExcelStock, compartirExcel, compartirArchivo } from './lib/exportar';
import { cargarAjustes, guardarTema, guardarEscala, guardarUsuario, leerModoTotal, guardarModoTotal, Tema, Escala } from './lib/ajustes';
import { obtenerEstadoApp, permisosDe, type EstadoApp, type PermisosUsuario } from './lib/retiros';
import { hayInternet, cuantosPendientes, subirPendientes } from './lib/pendientes';
import Carga from './pantallas/Carga';
import Ver from './pantallas/Ver';
import Retiros from './pantallas/Retiros';
import EnVivo from './pantallas/EnVivo';
import { PanelOpciones } from './comp/PanelOpciones';
import { PantallaBloqueo } from './comp/PantallaBloqueo';
import { cerrarSesion, estaDesbloqueado } from './lib/seguridad';
import { IconoExcel, IconoWhatsapp } from './comp/Iconos';

type Pantalla = 'carga' | 'ver' | 'retiros' | 'ingresos' | 'egresos';

const SIN_TILDES = (t: string) =>
  (t ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export default function App() {
  // Los ajustes se leen una sola vez, al arrancar (así no se pisan con el valor inicial)
  const [ajustesIniciales] = useState(() => cargarAjustes());

  const [pantalla, setPantalla] = useState<Pantalla>('carga');
  const [abrirOpciones, setAbrirOpciones] = useState(false);
  const [tema, setTema] = useState<Tema>(ajustesIniciales.tema);
  const [escala, setEscala] = useState<Escala>(ajustesIniciales.escala);
  const [exportando, setExportando] = useState(false);
  const [exportProgreso, setExportProgreso] = useState('');
  const [archivoCompartir, setArchivoCompartir] = useState<{ blob: Blob; nombre: string } | null>(null);
  const [usuarioActual, setUsuarioActual] = useState(ajustesIniciales.usuario);
  const [modoPendiente, setModoPendiente] = useState<'exportar' | 'compartir' | null>(null);
  const [bloqueado, setBloqueado] = useState(!estaDesbloqueado());

  // ---------- Modo TOTAL de Raúl (para probar todas las pantallas) ----------
  const [modoTotal, setModoTotal] = useState(() => leerModoTotal());

  // ---------- Conexión y cosas guardadas en el celular ----------
  const [enLinea, setEnLinea] = useState(() => hayInternet());
  const [nPendientes, setNPendientes] = useState(() => cuantosPendientes());
  const [subiendo, setSubiendo] = useState(false);
  const [avisoPend, setAvisoPend] = useState<string | null>(null);

  const refrescarPendientes = useCallback(() => setNPendientes(cuantosPendientes()), []);
  // Para que no se suba dos veces si React vuelve a montar el efecto
  const subiendoRef = useRef(false);
  const subirTodo = useCallback(async () => {
    if (subiendoRef.current) return;
    if (!hayInternet()) return;
    if (cuantosPendientes() === 0) return;
    subiendoRef.current = true;
    setSubiendo(true);
    try {
      const r = await subirPendientes();
      refrescarPendientes();
      if (r.subidos > 0) setAvisoPend(`Se subieron ${r.subidos} registro(s) que quedaron guardados en el celular.`);
      if (r.fallaron > 0) setAvisoPend(`No se pudieron subir ${r.fallaron} registro(s). Se prueban de nuevo la próxima vez que entres.`);
    } catch {
      // silencio: se prueba la próxima
    } finally {
      subiendoRef.current = false;
      setSubiendo(false);
    }
  }, [refrescarPendientes]);

  // Al arrancar: si hay cosas guardadas en el celular y hay internet, se suben
  useEffect(() => {
    void subirTodo();
  }, [subirTodo]);

  // Avisar cuando se corta o vuelve la conexión
  useEffect(() => {
    const alCortarse = () => {
      setEnLinea(false);
      setAvisoPend('Se cortó la conexión. Lo que cargues se guarda en el celular y se sube cuando vuelva la señal.');
    };
    const alVolver = () => {
      setEnLinea(true);
      if (cuantosPendientes() > 0) {
        void subirTodo();
      } else {
        setAvisoPend('Volvi la conexion.');
      }
    };
    window.addEventListener('offline', alCortarse);
    window.addEventListener('online', alVolver);
    return () => {
      window.removeEventListener('offline', alCortarse);
      window.removeEventListener('online', alVolver);
    };
  }, [subirTodo]);

  // ---------- Estado de la app (cierre, modo) y permisos del usuario ----------
  const [estadoApp, setEstadoApp] = useState<EstadoApp | null>(null);
  const [permisos, setPermisos] = useState<PermisosUsuario | null>(null);
  const [cargandoEstado, setCargandoEstado] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  const esRaul = SIN_TILDES(usuarioActual) === 'raul';
  // Victoria y Victoria 2 solo ven la pantalla grande en vivo (Fase 4 y 5).
  const esSoloMirar = /^victoria\s*2?$/.test(SIN_TILDES(usuarioActual));
  // En MODO TOTAL, Ra�l ve todas las pantallas aunque todav�a no llegue la fecha.
  const todoAbierto = modoTotal && esRaul;

  const revisarEstado = useCallback(async () => {
    try {
      const [est, perm] = await Promise.all([obtenerEstadoApp(), permisosDe(usuarioActual)]);
      setEstadoApp(est);
      setPermisos(perm);
      if (est.aviso === 'FALTA_CERRAR_CONTEO' && est.modo === 'RETIROS') {
        setAviso('Falta cerrar el conteo. Hacelo desde Opciones antes de seguir.');
      } else if (est.aviso) {
        setAviso(est.aviso);
      }
      return { est, perm };
    } catch {
      // si falla la revisión, la app sigue con lo que tenía
      return null;
    } finally {
      setCargandoEstado(false);
    }
  }, [usuarioActual]);

  useEffect(() => {
    void revisarEstado();
  }, [revisarEstado]);

  // Pantalla inicial según el modo y los permisos (se fija una sola vez al abrir)
  const [pantallaFijada, setPantallaFijada] = useState(false);
  useEffect(() => {
    if (pantallaFijada || !estadoApp || !permisos) return;
    if (!permisos.entra) return;
    if ((estadoApp.modo === 'RETIROS' || todoAbierto) && (permisos.retira || todoAbierto)) {
      setPantalla('egresos');
    } else if (estadoApp.conteo_cerrado) {
      // Entre el cierre y el 07/12 la app abre en VER
      setPantalla('ver');
    } else {
      setPantalla(permisos.carga_conteo ? 'carga' : 'ver');
    }
    setPantallaFijada(true);
  }, [estadoApp, permisos, pantallaFijada, todoAbierto]);

  useEffect(() => {
    document.documentElement.setAttribute('data-tema', tema);
    document.documentElement.style.setProperty('--escala', String(escala));
    guardarTema(tema);
    guardarEscala(escala);
  }, [tema, escala]);

  useEffect(() => {
    const irAVer = () => setPantalla('ver');
    const irAVerSinGuardar = () => setPantalla('ver');
    window.addEventListener('ir-a-ver', irAVer);
    window.addEventListener('ir-a-ver-sin-guardar', irAVerSinGuardar);
    return () => {
      window.removeEventListener('ir-a-ver', irAVer);
      window.removeEventListener('ir-a-ver-sin-guardar', irAVerSinGuardar);
    };
  }, []);

  const nombreExcel = () =>
    `Conteo_stock_${new Date().toISOString().slice(0, 10)}_${new Date().toISOString().slice(11, 13)}${new Date().toISOString().slice(14, 16)}.xlsx`;

  /** Genera el Excel con los registros elegidos y hace lo que pidió el usuario. */
  const ejecutarAccion = async (accion: 'exportar' | 'compartir', todosLosUsuarios: boolean) => {
    setExportando(true);
    setExportProgreso('Buscando registros…');
    try {
      const { listarTodosRegistros } = await import('./lib/api');
      const todos = await listarTodosRegistros();
      // Por defecto, solo lo que cargó el usuario actual
      const registros = todosLosUsuarios ? todos : todos.filter((r) => r.usuario === usuarioActual);
      setExportProgreso(`Preparando Excel con ${registros.length} registros…`);
      // El Excel completo: Stock al día + MOVIMIENTOS + Conteo con fotos
      const blob = await generarExcelStock(registros);
      const nombre = nombreExcel();
      setExportando(false);
      setExportProgreso('');

      if (accion === 'exportar') {
        await compartirExcel(blob, nombre);
      } else {
        // Si el celular no abre la hoja de compartir, mostramos el botón con un gesto fresco
        const listo = await compartirArchivo(blob, nombre);
        if (!listo) setArchivoCompartir({ blob, nombre });
      }
    } catch (e: any) {
      setExportando(false);
      setExportProgreso('');
      alert('No se pudo preparar el Excel: ' + (e.message || 'error desconocido'));
    }
  };

  /** Solo Raúl elige si quiere sus registros o los de todos. */
  const pedirModo = (accion: 'exportar' | 'compartir') => {
    if (esRaul) setModoPendiente(accion);
    else void ejecutarAccion(accion, false);
  };

  const cambiarUsuario = (u?: string) => {
    if (u) {
      setUsuarioActual(u);
      guardarUsuario(u);
      // Recalcula los permisos del usuario nuevo
      void revisarEstado();
    }
  };

  // ---------- Pantallas disponibles (barra de abajo en modo RETIROS) ----------
  // En MODO TOTAL, Raúl ve todas las pantallas aunque todavía no llegue la fecha.
  const pestanas = useMemo(() => {
    if (!estadoApp || !permisos) return [];
    if (estadoApp.modo !== 'RETIROS' && !todoAbierto) return [];
    const lista: Array<{ id: Pantalla; texto: string }> = [];
    // INGRESOS (compras) es solo de Raúl
    if (esRaul || todoAbierto) lista.push({ id: 'ingresos', texto: 'INGRESOS' });
    if (permisos.retira || todoAbierto) lista.push({ id: 'egresos', texto: 'EGRESOS' });
    lista.push({ id: 'ver', texto: 'VER' });
    return lista;
  }, [estadoApp, permisos, esRaul, todoAbierto]);

  // ---------- Pantallas bloqueadas ----------
  if (cargandoEstado && !estadoApp) {
    return (
      <div className="min-h-100dvh flex items-center justify-center" style={{ background: 'var(--fondo)' }}>
        <p className="texto-sec" style={{ fontWeight: 700 }}>
          Abriendo…
        </p>
      </div>
    );
  }

  const sinPermiso = permisos && !permisos.entra;
  const appBloqueada = estadoApp?.app_bloqueada && !esRaul;

  if (appBloqueada) {
    return (
      <div className="min-h-100dvh flex flex-col items-center justify-center gap-3 p-6" style={{ background: 'var(--fondo)' }}>
        <div style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--texto)', textAlign: 'center' }}>La app está bloqueada</div>
        <p className="text-sm texto-sec text-center" style={{ fontWeight: 600 }}>
          Solo Raúl puede entrar. Si necesitás usarla, avisale.
        </p>
      </div>
    );
  }

  if (sinPermiso) {
    return (
      <div className="min-h-100dvh flex flex-col items-center justify-center gap-3 p-6" style={{ background: 'var(--fondo)' }}>
        <div style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--rojo)', textAlign: 'center' }}>No tenés permiso para entrar</div>
        <p className="text-sm texto-sec text-center" style={{ fontWeight: 600 }}>
          Hablelo con Raúl para que te habilite el acceso.
        </p>
      </div>
    );
  }

  const soloLectura = !!estadoApp?.conteo_cerrado || (permisos ? !permisos.edita : false);
  const modoRetiros = estadoApp?.modo === 'RETIROS';

  return (
    <div className="app min-h-100dvh">
      {esSoloMirar ? (
        <EnVivo
          usuario={usuarioActual}
          onCerrarSesion={() => {
            cerrarSesion();
            setBloqueado(true);
          }}
          onCambioTema={setTema}
        />
      ) : pantalla === 'carga' ? (
        <Carga
          onAbrirOpciones={(u) => {
            cambiarUsuario(u);
            setAbrirOpciones(true);
          }}
          onUsuarioCambio={(u) => cambiarUsuario(u)}
          avisarPendientes={() => refrescarPendientes()}
          trabado={!!estadoApp?.conteo_cerrado && !todoAbierto}
          ocultarBarraInferior={false}
          desplazadaAbajo={(modoRetiros || todoAbierto) && pestanas.length > 1}
          soloLectura={soloLectura && !todoAbierto}
        />
      ) : (pantalla === 'retiros' || pantalla === 'egresos' || pantalla === 'ingresos') && (permisos?.retira || todoAbierto) ? (
        <Retiros
          key={pantalla}
          usuario={usuarioActual}
          esAdmin={esRaul}
          forzarIngreso={todoAbierto}
          pestanaInicial={pantalla === 'ingresos' ? 'INGRESO' : 'RETIRO'}
          titulo={pantalla === 'ingresos' ? 'INGRESOS' : 'EGRESOS'}
          avisarPendientes={() => refrescarPendientes()}
          onVolver={() => setPantalla('ver')}
          onAbrirOpciones={(u) => {
            cambiarUsuario(u);
            setAbrirOpciones(true);
          }}
        />
      ) : (
        <Ver
          onVolver={() => setPantalla(modoRetiros && permisos?.retira ? 'retiros' : 'carga')}
          onAbrirOpciones={() => setAbrirOpciones(true)}
          soloLectura={soloLectura}
        />
      )}

      {/* ─── Barra de pantallas (solo en modo RETIROS) ─── */}
      {!esSoloMirar && (modoRetiros || todoAbierto) && pestanas.length > 1 && (
        <div className="barra-bottom" style={{ justifyContent: 'center' }}>
          {pestanas.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPantalla(p.id)}
              className="btn-c"
              style={{
                flex: 1,
                maxWidth: '10rem',
                height: '3rem',
                fontSize: '0.82rem',
                fontWeight: 800,
                background: pantalla === p.id ? 'var(--rojo)' : 'var(--tarjeta-suave)',
                color: pantalla === p.id ? '#FFFFFF' : 'var(--texto)',
                borderColor: pantalla === p.id ? 'var(--rojo)' : 'var(--borde)',
              }}
            >
              {p.texto}
            </button>
          ))}
        </div>
      )}

      {/* ─── Cartel fijo: sin internet ─── */}
      {!enLinea && (
        <div
          className="text-center"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            zIndex: 60,
            background: '#B45309',
            color: '#FFFFFF',
            fontWeight: 800,
            fontSize: '0.85rem',
            padding: '0.5rem 0.9rem',
          }}
        >
          SIN INTERNET · se guarda en el celular
          {nPendientes > 0 ? ` (${nPendientes})` : ''}
        </div>
      )}

      {/* ─── Cartel fijo: hay cosas sin subir ─── */}
      {enLinea && nPendientes > 0 && !subiendo && (
        <div
          className="text-center"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            zIndex: 60,
            background: 'var(--rojo)',
            color: '#FFFFFF',
            fontWeight: 800,
            fontSize: '0.85rem',
            padding: '0.5rem 0.9rem',
          }}
        >
          HAY {nPendientes} REGISTRO(S) GUARDADO(S) EN EL CELULAR
        </div>
      )}

      {/* ─── Aviso de pendientes ─── */}
      {avisoPend && (
        <div className="modal-fondo">
          <div className="velo" onClick={() => setAvisoPend(null)} />
          <div className="modal-caja" style={{ maxWidth: '24rem' }}>
            <div className="modal-cuerpo">
              <div className="flex flex-col gap-3 items-center text-center">
                <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--texto)' }}>{avisoPend}</div>
                <button type="button" className="btn-c btn-rojo w-full" style={{ height: '3.2rem', fontWeight: 800 }} onClick={() => setAvisoPend(null)}>
                  ENTENDIDO
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Aviso del estado de la app ─── */}
      {aviso && (
        <div className="modal-fondo">
          <div className="velo" onClick={() => setAviso(null)} />
          <div className="modal-caja" style={{ maxWidth: '24rem' }}>
            <div className="modal-cuerpo">
              <div className="flex flex-col gap-3 items-center text-center">
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--rojo)' }}>{aviso}</div>
                <button type="button" className="btn-c btn-rojo w-full" style={{ height: '3.2rem', fontWeight: 800 }} onClick={() => setAviso(null)}>
                  ENTENDIDO
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {abrirOpciones && (
        <PanelOpciones
          abierto={true}
          onCerrar={() => setAbrirOpciones(false)}
          tema={tema}
          setTema={setTema}
          escala={escala}
          setEscala={setEscala}
          onExportar={() => pedirModo('exportar')}
          onCompartir={() => pedirModo('compartir')}
          usuarioActual={usuarioActual}
          modoTotal={modoTotal}
          onCerrarSesion={() => setBloqueado(true)}
          onAbrirHacerStock={() => setPantalla('carga')}
          onCambioModoTotal={(v) => {
            setModoTotal(v);
            guardarModoTotal(v);
          }}
          esAdmin={esRaul}
          estadoApp={estadoApp}
          onCambioEstado={() => void revisarEstado()}
        />
      )}

      {exportando && (
        <div className="modal-fondo">
          <div className="velo" />
          <div className="modal-caja" style={{ maxWidth: '22rem' }}>
            <div className="modal-cuerpo">
              <div className="flex flex-col items-center gap-3">
                <span className="texto-rojo flex">
                  <IconoExcel size={36} />
                </span>
                <div style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--texto)' }}>Exportando a Excel</div>
                {exportProgreso && (
                  <div className="text-sm texto-medio text-center" style={{ fontWeight: 600 }}>
                    {exportProgreso}
                  </div>
                )}
                <div className="barra-progreso-c w-full" style={{ marginTop: '0.4rem' }}>
                  <span />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {archivoCompartir && (
        <div className="modal-fondo">
          <div className="velo" />
          <div className="modal-caja" style={{ maxWidth: '24rem' }}>
            <div className="modal-cuerpo">
              <div className="flex flex-col items-center gap-3">
                <span
                  className="flex"
                  style={{
                    width: '3.6rem',
                    height: '3.6rem',
                    borderRadius: 9999,
                    background: '#25D366',
                    color: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <IconoWhatsapp size={30} />
                </span>
                <div style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--texto)', textAlign: 'center' }}>
                  Excel listo para compartir
                </div>
                <p className="text-sm texto-medio text-center" style={{ fontWeight: 600 }}>
                  Tocá el botón y elegí WhatsApp y el contacto (3576461465).
                </p>
                <button
                  type="button"
                  className="w-full"
                  style={{
                    height: '3.4rem',
                    borderRadius: '0.9rem',
                    background: '#25D366',
                    color: '#FFFFFF',
                    border: 'none',
                    fontWeight: 800,
                    fontSize: '1.05rem',
                    cursor: 'pointer',
                  }}
                  onClick={async () => {
                    const ok = await compartirArchivo(archivoCompartir.blob, archivoCompartir.nombre);
                    if (!ok) compartirExcel(archivoCompartir.blob, archivoCompartir.nombre);
                    setArchivoCompartir(null);
                  }}
                >
                  COMPARTIR EXCEL
                </button>
                <button type="button" className="btn-c w-full" style={{ height: '3rem' }} onClick={() => setArchivoCompartir(null)}>
                  CANCELAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {bloqueado && (
        <PantallaBloqueo
          onDesbloquear={(u) => {
            cambiarUsuario(u);
            setPantallaFijada(false);
            setBloqueado(false);
          }}
        />
      )}

      {modoPendiente && (
        <div className="modal-fondo">
          <div className="velo" />
          <div className="modal-caja" style={{ maxWidth: '24rem' }}>
            <div className="modal-cuerpo">
              <div className="flex flex-col gap-3">
                <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--texto)', textAlign: 'center' }}>
                  ¿Qué registros querés incluir?
                </div>
                <button
                  type="button"
                  className="btn-c btn-rojo w-full"
                  style={{ height: '3.2rem', fontSize: '0.95rem' }}
                  onClick={() => {
                    const accion = modoPendiente;
                    setModoPendiente(null);
                    void ejecutarAccion(accion, false);
                  }}
                >
                  SOLO LO QUE CARGUÉ YO
                </button>
                <button
                  type="button"
                  className="btn-c w-full"
                  style={{ height: '3.2rem', fontSize: '0.95rem' }}
                  onClick={() => {
                    const accion = modoPendiente;
                    setModoPendiente(null);
                    void ejecutarAccion(accion, true);
                  }}
                >
                  TODO LO DE TODOS LOS USUARIOS
                </button>
                <button type="button" className="btn-c w-full" style={{ height: '3rem', background: 'transparent', border: 'none' }} onClick={() => setModoPendiente(null)}>
                  CANCELAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
