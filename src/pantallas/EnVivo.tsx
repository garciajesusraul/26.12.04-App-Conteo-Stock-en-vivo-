/**
 * Pantalla grande de PC para Victoria y Victoria 2 (Fase 4).
 * Dos pestañas: CARGA EN VIVO y ARTÍCULOS SUMADOS.
 * Se actualiza cada 3 segundos por actualizado_en y cada 60 segundos completa.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  calcularArticulosSumados,
  cargarCambiosDesde,
  cargarTodoEnVivo,
  descripcionDe,
  industriaDe,
  keyArticulo,
  stockTotales,
  ultimasSumas,
  usuariosQueSumaron,
  ubicacionDe,
  type RegistroEnVivo,
} from '../lib/envivo';
import { IconoEngranaje, IconoLupa } from '../comp/Iconos';
import { Modal } from '../comp/Modal';

type Pestana = 'carga' | 'sumados';
type FiltroFecha = 'hoy' | '7dias' | 'todo';
type Tema = 'claro' | 'oscuro';

interface ConfigEnVivo {
  espacio: number;
  tamanoLetra: number;
  tema: Tema;
  sonido: boolean;
  colorSuma: string;
}

interface Props {
  usuario: string;
  onCerrarSesion: () => void;
  onCambioTema: (tema: Tema) => void;
}

const COLUMNAS_CARGA = ['✓', 'Usuario', 'Línea', 'Artículo', 'Industria', 'Descripción', 'Stock Total', 'Ubicación'];
const COLUMNAS_SUMADOS = ['Artículo', 'Descripción', 'Total sumado', 'Veces', 'Quiénes sumaron'];
const LS_MARCADOS = 'envivo_chequeados';
const LS_CONFIG = 'envivo_config';

const CONFIG_INICIAL: ConfigEnVivo = {
  espacio: 0.45,
  tamanoLetra: 1.1,
  tema: 'oscuro',
  sonido: true,
  colorSuma: '#F59E0B',
};

function leerConfig(): ConfigEnVivo {
  try {
    const guardada = JSON.parse(localStorage.getItem(LS_CONFIG) || '{}');
    return { ...CONFIG_INICIAL, ...guardada };
  } catch {
    return CONFIG_INICIAL;
  }
}

function leerMarcados(): Set<string> {
  try {
    const guardados = JSON.parse(localStorage.getItem(LS_MARCADOS) || '[]');
    return new Set(Array.isArray(guardados) ? guardados.map(String) : []);
  } catch {
    return new Set();
  }
}

export default function EnVivo({ usuario, onCerrarSesion, onCambioTema }: Props) {
  const [registros, setRegistros] = useState<RegistroEnVivo[]>([]);
  const [pestana, setPestana] = useState<Pestana>('carga');
  const [buscar, setBuscar] = useState('');
  const [verSumas, setVerSumas] = useState(true);
  const [filtroUsuario, setFiltroUsuario] = useState('');
  const [filtroFecha, setFiltroFecha] = useState<FiltroFecha>('todo');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ahora, setAhora] = useState(() => new Date());
  const [enLinea, setEnLinea] = useState(() => navigator.onLine);
  const [ultimaSync, setUltimaSync] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(() => leerMarcados());
  const [config, setConfig] = useState<ConfigEnVivo>(() => leerConfig());
  const [configAbierta, setConfigAbierta] = useState(false);

  const cursorRef = useRef(new Date(Date.now() - 5000).toISOString());
  const registrosRef = useRef<RegistroEnVivo[]>([]);
  const cargandoTodoRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
  const sumasVistasRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    registrosRef.current = registros;
  }, [registros]);

  // Los tildes se recuerdan en esta PC aunque se recargue la pantalla.
  useEffect(() => {
    try {
      localStorage.setItem(LS_MARCADOS, JSON.stringify([...marcados]));
    } catch {
      // si el navegador no permite guardar, los tildes siguen funcionando en la sesión
    }
  }, [marcados]);

  // Configuración de esta PC (tamaño, espacio, tema, sonido y color de las filas con suma).
  useEffect(() => {
    try {
      localStorage.setItem(LS_CONFIG, JSON.stringify(config));
    } catch {
      // si no se puede guardar, la configuración sigue sirviendo en la sesión
    }
    onCambioTema(config.tema);
  }, [config, onCambioTema]);

  const sonarAviso = useCallback(() => {
    try {
      const Ctx: any = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx: AudioContext = audioRef.current ?? new Ctx();
      audioRef.current = ctx;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1180, ctx.currentTime + 0.12);
      vol.gain.setValueAtTime(0.0001, ctx.currentTime);
      vol.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      osc.connect(vol);
      vol.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.38);
    } catch {
      // sin sonido: no interrumpe la pantalla
    }
  }, []);

  const alternarMarcado = (id: string) => {
    setMarcados((antes) => {
      const nuevo = new Set(antes);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  };

  const recargarTodo = useCallback(async () => {
    if (cargandoTodoRef.current) return;
    cargandoTodoRef.current = true;
    try {
      const datos = await cargarTodoEnVivo();
      registrosRef.current = datos;
      setRegistros(datos);
      let marca = new Date(cursorRef.current).getTime();
      for (const r of datos) {
        const t = new Date(r.actualizado_en).getTime();
        if (t > marca) marca = t;
      }
      if (datos.length > 0) cursorRef.current = new Date(marca).toISOString();
      setUltimaSync(new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setError(null);
    } catch (e: any) {
      setError('No se pudieron traer los datos: ' + (e?.message || 'error desconocido'));
    } finally {
      setCargando(false);
      cargandoTodoRef.current = false;
    }
  }, []);

  useEffect(() => {
    void recargarTodo();

    const cambios = setInterval(async () => {
      if (!navigator.onLine) return;
      try {
        const llegan = await cargarCambiosDesde(cursorRef.current);
        if (llegan.length > 0) {
          const mapa = new Map<string, RegistroEnVivo>();
          for (const r of registrosRef.current) mapa.set(r.id, r);
          let marca = new Date(cursorRef.current).getTime();
          for (const r of llegan) {
            mapa.set(r.id, r);
            const t = new Date(r.actualizado_en).getTime();
            if (t > marca) marca = t;
          }
          cursorRef.current = new Date(marca).toISOString();
          const unidos = [...mapa.values()].sort((a, b) => b.creado_en.localeCompare(a.creado_en));
          registrosRef.current = unidos;
          setRegistros(unidos);
        }
        setUltimaSync(new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setError(null);
      } catch {
        // Silencio: se vuelve a probar en 3 segundos.
      }
    }, 3000);

    const completa = setInterval(() => void recargarTodo(), 60000);
    const reloj = setInterval(() => setAhora(new Date()), 1000);

    return () => {
      clearInterval(cambios);
      clearInterval(completa);
      clearInterval(reloj);
    };
  }, [recargarTodo]);

  useEffect(() => {
    const alVolver = () => setEnLinea(true);
    const alCortarse = () => setEnLinea(false);
    window.addEventListener('online', alVolver);
    window.addEventListener('offline', alCortarse);
    return () => {
      window.removeEventListener('online', alVolver);
      window.removeEventListener('offline', alCortarse);
    };
  }, []);

  const totales = useMemo(() => stockTotales(registros), [registros]);
  // Artículos a los que se les sumó: se resaltan TODAS sus filas, estén donde estén.
  const clavesConSuma = useMemo(
    () => new Set(registros.filter((r) => r.sumas.length > 0).map(keyArticulo)),
    [registros],
  );
  
  const cantidadArticulos = useMemo(() => new Set(registros.map(keyArticulo)).size, [registros]);
  const cargadosSiac = useMemo(() => registros.filter((r) => marcados.has(r.id)).length, [registros, marcados]);
  const sumasRecientes = useMemo(() => ultimasSumas(registros, 20), [registros]);
  const usuariosSuma = useMemo(() => usuariosQueSumaron(registros), [registros]);
  const clavesSumas = useMemo(
    () => registros.flatMap((r) => r.sumas.map((_, i) => `${r.id}-${i}`)),
    [registros],
  );

  // Aviso con sonido cuando aparece una suma nueva (la primera carga no suena).
  useEffect(() => {
    const vistas = sumasVistasRef.current;
    if (!vistas) {
      sumasVistasRef.current = new Set(clavesSumas);
      return;
    }
    const nuevas = clavesSumas.filter((k) => !vistas.has(k));
    const actuales = new Set(clavesSumas);
    for (const k of nuevas) vistas.add(k);
    for (const k of [...vistas]) if (!actuales.has(k)) vistas.delete(k);
    if (nuevas.length > 0 && config.sonido) sonarAviso();
  }, [clavesSumas, config.sonido, sonarAviso]);

  const filasCarga = useMemo(() => {
    // Los registros vienen del más nuevo al más viejo: se dan vuelta para
    // mostrar primero lo que se cargó primero y abajo lo último.
    const ordenadas = registros.slice(0, 200).reverse();
    const texto = buscar.trim().toLowerCase();
    if (!texto) return ordenadas;
    return ordenadas.filter(
      (r) =>
        r.codigo.toLowerCase().includes(texto) ||
        (r.descripcion_manual ?? '').toLowerCase().includes(texto) ||
        (r.descripcion_auto ?? '').toLowerCase().includes(texto),
    );
  }, [registros, buscar]);

  // La primera vez que aparece un artículo queda normal; desde la segunda se marca,
  // en naranja si el artículo tiene sumas y en rojo si todavía no sumó.
  const tiposFila = useMemo(() => {
    const vistas = new Set<string>();
    return filasCarga.map((r) => {
      const clave = keyArticulo(r);
      const yaAparecia = vistas.has(clave);
      vistas.add(clave);
      return yaAparecia ? (clavesConSuma.has(clave) ? 'suma' : 'repetido') : 'normal';
    });
  }, [filasCarga, clavesConSuma]);

  const articulos = useMemo(
    () => calcularArticulosSumados(registros, { usuario: filtroUsuario, fecha: filtroFecha, ahora }),
    [registros, filtroUsuario, filtroFecha, ahora],
  );

  const fechaHora = ahora.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const th: CSSProperties = {
    padding: `0.5rem ${config.espacio}rem`,
    textAlign: 'left',
    fontSize: `${config.tamanoLetra}rem`,
    fontWeight: 800,
    color: '#FFFFFF',
    background: 'var(--barra)',
    whiteSpace: 'nowrap',
    borderBottom: '2px solid var(--borde)',
  };
  type TipoFila = 'normal' | 'suma' | 'repetido';
  const td = (i: number, tachado = false, tipo: TipoFila = 'normal'): CSSProperties => ({
    padding: `0.45rem ${config.espacio}rem`,
    fontSize: `${config.tamanoLetra}rem`,
    whiteSpace: 'nowrap',
    background:
      tipo === 'suma'
        ? config.colorSuma
        : tipo === 'repetido'
          ? '#DC2626'
          : tachado
            ? 'var(--rojo-suave)'
            : i % 2 === 0
              ? 'var(--tarjeta)'
              : 'var(--tarjeta-suave)',
    borderBottom: '1px solid var(--borde)',
    color: tipo === 'suma' ? '#111827' : tipo === 'repetido' ? '#FDE047' : undefined,
    fontWeight: tipo === 'normal' ? undefined : 800,
    ...(tachado ? { textDecoration: 'line-through', opacity: 0.6 } : {}),
  });

  const descargarExcelSumados = async () => {
    if (typeof ExcelJS === 'undefined') {
      setError('Excel no está disponible (sin conexión). Probá de nuevo cuando vuelva la señal.');
      return;
    }
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = '26.11 APP CONTEO STOCK';
      const hoja = wb.addWorksheet('Artículos sumados');
      hoja.addRow(['Artículo', 'Descripción', 'Total sumado', 'Veces', 'Quiénes sumaron']);
      hoja.getRow(1).font = { bold: true };
      for (const a of articulos) hoja.addRow([a.codigo, a.descripcion, a.total, a.veces, a.quienes]);
      [22, 42, 16, 10, 36].forEach((ancho, i) => (hoja.getColumn(i + 1).width = ancho));
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `Articulos_sumados_${new Date().toISOString().slice(0, 10)}.xlsx`;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e: any) {
      setError('No se pudo generar el Excel: ' + (e?.message || 'error desconocido'));
    }
  };

  const cambiarConfig = (cambios: Partial<ConfigEnVivo>) => setConfig((c) => ({ ...c, ...cambios }));

  const botonPestana = (id: Pestana, texto: string): CSSProperties => ({
    height: '3.2rem',
    padding: '0 1.3rem',
    fontSize: '1rem',
    fontWeight: 800,
    background: pestana === id ? 'var(--rojo)' : 'var(--tarjeta)',
    color: pestana === id ? '#FFFFFF' : 'var(--texto)',
    borderColor: pestana === id ? 'var(--rojo)' : 'var(--borde)',
  });

  return (
    <div className="app min-h-100dvh" style={{ background: 'var(--fondo)' }}>
      <header className="barra-top">
        <div className="marca">
          <span className="titulo">CONTEO EN VIVO</span>
          <span className="text-sm" style={{ opacity: 0.85 }}>
            {usuario}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span
            className="text-sm"
            style={{
              fontWeight: 800,
              color: enLinea ? '#4ADE80' : '#9AA3B2',
              whiteSpace: 'nowrap',
            }}
          >
            {enLinea ? '● EN VIVO' : '○ SIN CONEXIÓN'}
          </span>
          <span className="text-sm" style={{ opacity: 0.9, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            {fechaHora}
          </span>
          <button
            type="button"
            className="btn-c"
            style={{ width: '2.7rem', height: '2.7rem', color: '#FFFFFF', background: 'transparent', borderColor: 'rgba(255,255,255,0.4)' }}
            title="Configuración"
            aria-label="Configuración de la pantalla en vivo"
            onClick={() => setConfigAbierta(true)}
          >
            <IconoEngranaje size={20} />
          </button>
          <button
            type="button"
            className="btn-c"
            style={{ height: '2.7rem', padding: '0 0.9rem', fontSize: '0.9rem', color: '#FFFFFF', background: 'transparent', borderColor: 'rgba(255,255,255,0.4)' }}
            onClick={onCerrarSesion}
          >
            CERRAR SESIÓN
          </button>
        </div>
      </header>

      <main className="p-4" style={{ width: '100%', maxWidth: 'none', margin: 0 }}>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <button type="button" className="btn-c" style={botonPestana('carga', 'CARGA EN VIVO')} onClick={() => setPestana('carga')}>
            CARGA EN VIVO
          </button>
          <button type="button" className="btn-c" style={botonPestana('sumados', 'ARTÍCULOS SUMADOS')} onClick={() => setPestana('sumados')}>
            ARTÍCULOS SUMADOS
          </button>
          <span
            className="text-sm"
            style={{
              marginLeft: 'auto',
              fontWeight: 800,
              whiteSpace: 'nowrap',
              padding: '0.4rem 0.7rem',
              borderRadius: '0.7rem',
              background: 'var(--tarjeta)',
              border: '1px solid var(--borde)',
            }}
          >
            ARTÍCULOS: {cantidadArticulos} · REGLONES: {registros.length} · A SIAC: {cargadosSiac}
          </span>
          <span className="texto-sec text-sm" style={{ whiteSpace: 'nowrap' }}>
            Actualizado: {ultimaSync || '—'} · cada 3 s
          </span>
        </div>

        {cargando && <p className="texto-sec mb-3">Cargando datos…</p>}

        {error && (
          <div className="tarjeta-c p-3 mb-3" style={{ borderColor: 'var(--rojo)', color: 'var(--rojo)', fontWeight: 700 }}>
            {error}{' '}
            <button type="button" className="btn-c" style={{ padding: '0 0.7rem', height: '2rem', marginLeft: '0.5rem' }} onClick={() => void recargarTodo()}>
              Reintentar
            </button>
          </div>
        )}

        {verSumas ? (
          sumasRecientes.length > 0 && (
            <div className="tarjeta-c p-3 mb-3" style={{ background: 'var(--rojo-suave)', borderColor: 'var(--rojo)' }}>
              <div className="flex items-center justify-between mb-2">
                <strong style={{ color: 'var(--rojo)', fontSize: '1.05rem' }}>⚡ ÚLTIMAS SUMAS ({sumasRecientes.length})</strong>
                <button type="button" className="btn-c" style={{ height: '2rem', padding: '0 0.7rem' }} onClick={() => setVerSumas(false)}>
                  ✕ CERRAR
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto">
                {sumasRecientes.map((s) => (
                  <span key={s.id} className="chip-c" style={{ whiteSpace: 'nowrap', fontSize: '0.95rem', fontWeight: 700 }}>
                    ⚡ {s.usuario} sumó {s.cantidad} — {s.codigo} {s.descripcion} ({s.ubicacion})
                  </span>
                ))}
              </div>
            </div>
          )
        ) : (
          sumasRecientes.length > 0 && (
            <button type="button" className="btn-c mb-3" style={{ height: '2.4rem', padding: '0 0.8rem' }} onClick={() => setVerSumas(true)}>
              ⚡ Ver últimas sumas ({sumasRecientes.length})
            </button>
          )
        )}

        {pestana === 'carga' ? (
          <>
            <div className="tarjeta-c p-3 mb-3 flex items-center gap-3 flex-wrap">
              <span className="texto-rojo flex">
                <IconoLupa size={22} />
              </span>
              <input
                className="campo-c flex-1"
                style={{ height: '3rem', minWidth: '14rem' }}
                placeholder="Buscar por código o descripción"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
              />
              <span className="texto-sec text-sm" style={{ fontWeight: 700 }}>
                {filasCarga.length} renglones · {marcados.size} tildados
              </span>
            </div>

            <div className="tarjeta-c envivo-scroll">
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '880px' }}>
                <thead>
                  <tr>
                    {COLUMNAS_CARGA.map((c) => (
                      <th key={c} style={th}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filasCarga.map((r, i) => {
                    const tachado = marcados.has(r.id);
                    const clave = keyArticulo(r);
                    const tipo = tiposFila[i];
                    return (
                      <tr key={r.id}>
                        <td style={{ ...td(i, tachado, tipo), width: '2.8rem', textAlign: 'center', textDecoration: 'none', opacity: 1 }}>
                          <input
                            type="checkbox"
                            checked={tachado}
                            onChange={() => alternarMarcado(r.id)}
                            aria-label={`Marcar ${r.codigo} como cargado`}
                            style={{ width: '1.35rem', height: '1.35rem', cursor: 'pointer', accentColor: 'var(--rojo)' }}
                          />
                        </td>
                        <td style={td(i, tachado, tipo)}>{r.usuario}</td>
                        <td style={td(i, tachado, tipo)}>{r.linea ?? 1}</td>
                        <td style={{ ...td(i, tachado, tipo), fontWeight: 800 }}>{r.codigo}</td>
                        <td style={td(i, tachado, tipo)}>{industriaDe(r)}</td>
                        <td style={td(i, tachado, tipo)}>{descripcionDe(r)}</td>
                        <td
                          style={{
                            ...td(i, tachado, tipo),
                            fontWeight: 800,
                            color: tipo === 'suma' ? '#111827' : tipo === 'repetido' ? '#FDE047' : 'var(--rojo)',
                          }}
                        >
                          {totales.get(clave) ?? r.cantidad}
                        </td>
                        <td style={td(i, tachado, tipo)}>{ubicacionDe(r)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filasCarga.length === 0 && !cargando && (
                <p className="texto-sec text-center p-4" style={{ fontWeight: 700 }}>
                  No hay renglones para mostrar.
                </p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="tarjeta-c p-3 mb-3 flex items-center gap-4 flex-wrap">
              <label className="text-sm texto-sec" style={{ fontWeight: 700 }}>
                Usuario
                <select className="campo-c mt-1" style={{ height: '2.8rem', minWidth: '11rem' }} value={filtroUsuario} onChange={(e) => setFiltroUsuario(e.target.value)}>
                  <option value="">Todos</option>
                  {usuariosSuma.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm texto-sec" style={{ fontWeight: 700 }}>
                Fecha
                <select className="campo-c mt-1" style={{ height: '2.8rem', minWidth: '11rem' }} value={filtroFecha} onChange={(e) => setFiltroFecha(e.target.value as FiltroFecha)}>
                  <option value="todo">Todo</option>
                  <option value="hoy">Hoy</option>
                  <option value="7dias">Últimos 7 días</option>
                </select>
              </label>
              <span className="texto-sec text-sm" style={{ fontWeight: 700 }}>
                {articulos.length} artículos
              </span>
              <button
                type="button"
                className="btn-c"
                style={{ height: '2.8rem', padding: '0 1rem', fontSize: '0.95rem', marginLeft: 'auto' }}
                onClick={() => void descargarExcelSumados()}
              >
                BAJAR EXCEL
              </button>
            </div>

            <div className="tarjeta-c envivo-scroll">
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                <thead>
                  <tr>
                    {COLUMNAS_SUMADOS.map((c) => (
                      <th key={c} style={th}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {articulos.map((a, i) => (
                    <tr key={a.key}>
                      <td style={{ ...td(i), fontWeight: 800 }}>{a.codigo}</td>
                      <td style={td(i)}>{a.descripcion}</td>
                      <td style={{ ...td(i), fontWeight: 800, color: 'var(--rojo)' }}>{a.total}</td>
                      <td style={td(i)}>{a.veces}</td>
                      <td style={td(i)}>{a.quienes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {articulos.length === 0 && !cargando && (
                <p className="texto-sec text-center p-4" style={{ fontWeight: 700 }}>
                  No hay artículos con sumas para este filtro.
                </p>
              )}
            </div>
          </>
        )}
      </main>

      <Modal abierto={configAbierta} titulo="Configuración del en vivo" onCerrar={() => setConfigAbierta(false)} ancho="30rem">
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span style={{ fontWeight: 700 }}>Espacio entre columnas ({config.espacio.toFixed(2)} rem)</span>
            <input
              type="range"
              min={0.1}
              max={1.2}
              step={0.05}
              value={config.espacio}
              onChange={(e) => cambiarConfig({ espacio: Number(e.target.value) })}
              style={{ width: '100%' }}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span style={{ fontWeight: 700 }}>Tamaño de la letra ({config.tamanoLetra.toFixed(2)} rem)</span>
            <input
              type="range"
              min={0.9}
              max={1.5}
              step={0.05}
              value={config.tamanoLetra}
              onChange={(e) => cambiarConfig({ tamanoLetra: Number(e.target.value) })}
              style={{ width: '100%' }}
            />
          </label>

          <div>
            <span style={{ fontWeight: 700 }}>Modo</span>
            <div className="flex gap-2 mt-1">
              {(['claro', 'oscuro'] as Tema[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`btn-c ${config.tema === t ? 'btn-rojo' : ''}`}
                  style={{ flex: 1, height: '2.8rem', fontWeight: 800, textTransform: 'uppercase' }}
                  onClick={() => cambiarConfig({ tema: t })}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.sonido}
              onChange={(e) => cambiarConfig({ sonido: e.target.checked })}
              style={{ width: '1.3rem', height: '1.3rem', cursor: 'pointer' }}
            />
            <span style={{ fontWeight: 700 }}>Avisar con sonido cuando suman</span>
          </label>

          <label className="flex items-center gap-3">
            <input
              type="color"
              value={config.colorSuma}
              onChange={(e) => cambiarConfig({ colorSuma: e.target.value })}
              style={{ width: '3rem', height: '2.6rem', border: 'none', background: 'transparent', cursor: 'pointer' }}
            />
            <span style={{ fontWeight: 700 }}>Color de las filas que suman</span>
          </label>

          <button type="button" className="btn-c btn-rojo w-full" style={{ height: '3rem', fontWeight: 800 }} onClick={() => setConfigAbierta(false)}>
            LISTO
          </button>
        </div>
      </Modal>
    </div>
  );
}
