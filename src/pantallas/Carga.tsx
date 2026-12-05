import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, SUPABASE_URL } from '../lib/supabase';
import {
  listarUsuarios,
  agregarUsuario,
  buscarDescripcion,
  buscarDescripcionAlternativa,
  buscarToyako,
  tieneSustitucion,
  buscarDuplicado,
  buscarMismoLugar,
  guardarConteo,
} from '../lib/api';
import { subirFoto } from '../lib/fotos';
import { claveCodigo, ubicacionTexto } from '../lib/texto';
import { hayInternet, agregarPendiente, archivoABase64 } from '../lib/pendientes';
import { guardarUsuario, cargarAjustes } from '../lib/ajustes';
import { raulEstaAutorizado, autorizarRaul, claveCorrecta, CLAVE_RAUL_POR_DEFECTO } from '../lib/seguridad';
import { Selector } from '../comp/Selector';
import { TecladoAlfa } from '../comp/TecladoAlfa';
import { TecladoNum } from '../comp/TecladoNum';
import { GrillaCantidad } from '../comp/GrillaCantidad';
import { VisorFotos } from '../comp/VisorFotos';
import { AvisoDuplicado } from '../comp/AvisoDuplicado';
import { Modal } from '../comp/Modal';
import {
  IconoSector,
  IconoColumna,
  IconoFila,
  IconoEngranaje,
  IconoUsuario,
  IconoTeclado,
  IconoGuardar,
  IconoImagen,
  IconoPantallaCompleta,
  IconoClonar,
} from '../comp/Iconos';
import type { Usuario } from '../lib/tipos';

const SECTORES: Array<{ valor: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'; etiqueta: string }> = [
  { valor: 'A', etiqueta: 'Sector A' },
  { valor: 'B', etiqueta: 'Sector B' },
  { valor: 'C', etiqueta: 'Sector C' },
  { valor: 'D', etiqueta: 'Sector D' },
  { valor: 'E', etiqueta: 'Sector E' },
  { valor: 'F', etiqueta: 'Sector F' },
];

// Columnas y filas de la grilla nueva: 00 a 15
const COLUMNAS = Array.from({ length: 16 }, (_, i: number) => i);
const FILAS = Array.from({ length: 16 }, (_, i: number) => i);
const dos = (n: number) => String(n).padStart(2, '0');

// Ancho de la app en rem: al cambia el tamaño de la app (%), el ancho se achica o crece con todo lo demas
const ANCHO_PANTALLA = '28.125rem';

// Victoria y Victoria 2 son las que miran la pantalla en vivo: no cargan stock.
const ES_SOLO_MIRAR = (nombre: string) => /^victoria\s*2?$/i.test((nombre ?? '').trim());

export default function Carga({
  onAbrirOpciones,
  onUsuarioCambio: avisarUsuario,
  trabado = false,
  ocultarBarraInferior = false,
  desplazadaAbajo = false,
  avisarPendientes = () => {},
  soloLectura = false,
}: {
  onAbrirOpciones?: (usuario?: string) => void;
  /** Avisa a la app cuando cambia el usuario (para recalcular permisos). */
  onUsuarioCambio?: (usuario: string) => void;
  /** El conteo está cerrado: no se puede cargar ni editar. */
  trabado?: boolean;
  /** En modo RETIROS la barra de abajo la pone la app (para no pisarla). */
  ocultarBarraInferior?: boolean;
  /** Si la app muestra su barra de navegación abajo, esta barra se sube un poco para no taparla. */
  desplazadaAbajo?: boolean;
  /** El usuario no tiene permiso de edición: solo mira. */
  soloLectura?: boolean;
  /** Avisa que se guardó algo en el celular (sin internet) o que se subió. */
  avisarPendientes?: () => void;
}) {
  // ---------- Ajustes ----------
  // Arranca con el usuario que quedó guardado la última vez (no con el primero de la lista)
  const [usuario, setUsuario] = useState(() => cargarAjustes().usuario);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [abrirAgregarUsuario, setAbrirAgregarUsuario] = useState(false);
  const [nuevoUsuario, setNuevoUsuario] = useState('');
  const [claveRaulAbierta, setClaveRaulAbierta] = useState(false);
  const [claveRaul, setClaveRaul] = useState('');
  const [errorClaveRaul, setErrorClaveRaul] = useState(false);

  // ---------- Ubicación ----------
  const [sector, setSector] = useState<'A' | 'B' | 'C' | 'D' | 'E' | 'F'>('A');
  const [columna, setColumna] = useState<number | null>(null);
  const [fila, setFila] = useState<number | null>(null);
  const [linea, setLinea] = useState<1 | 2>(1);

  // ---------- Artículo ----------
  const [codigo, setCodigo] = useState('');
  const [descripcionAuto, setDescripcionAuto] = useState<string | null>(null);
  const [descripcionToyako, setDescripcionToyako] = useState<string | null>(null);
  const [descripcionAlternativa, setDescripcionAlternativa] = useState<string | null>(null);
  const [descripcionManual, setDescripcionManual] = useState('');
  const [buscandoDescripcion, setBuscandoDescripcion] = useState(false);
  const [tieneSust, setTieneSust] = useState(false);

  // ---------- Cantidad (arranca en 1) ----------
  const [cantidad, setCantidad] = useState<number>(1);

  // ---------- Fotos ----------
  const [fotosPendientes, setFotosPendientes] = useState<{ file: File; url: string }[]>([]);
  const [fotosRutas, setFotosRutas] = useState<string[]>([]);
  const [visorAbierto, setVisorAbierto] = useState(false);
  const [visorIndice, setVisorIndice] = useState(0);
  const inputCamaraRef = useRef<HTMLInputElement>(null);

  // ---------- Teclados y grilla ----------
  const [tecladoAlfaAbierto, setTecladoAlfaAbierto] = useState(false);
  const [tecladoNumAbierto, setTecladoNumAbierto] = useState(false);
  const [grillaAbierta, setGrillaAbierta] = useState(false);

  // ---------- Duplicados ----------
  const [duplicadoAbierto, setDuplicadoAbierto] = useState(false);
  const [mismoLugar, setMismoLugar] = useState<any>(null);
  const [duplicado, setDuplicado] = useState<any>(null);

  // ---------- Botón GUARDAR ----------
  const [guardarEstado, setGuardarEstado] = useState<'normal' | 'guardando' | 'guardado'>('normal');
  // Confirmación breve después de guardar: los campos ya quedan limpios para la próxima carga.
  const [guardadoFlash, setGuardadoFlash] = useState(false);

  // ---------- Preguntar antes de ir a VER/SIG ----------
  const [preguntaPara, setPreguntaPara] = useState<'ver' | 'sig' | null>(null);
  const [preguntaPendiente, setPreguntaPendiente] = useState(false);

  // ---------- Pantalla completa ----------
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const pantallaCompletaFallback = useRef(false);

  useEffect(() => {
    (async () => {
      const todos = await listarUsuarios();
      const us = todos.filter((u) => !ES_SOLO_MIRAR(u.nombre));
      setUsuarios(us);
      // Solo se elige el primero si NO hay un usuario guardado de antes
      const guardado = cargarAjustes().usuario;
      const existe = us.some((u) => u.nombre === guardado);
      if (!existe && us.length > 0) {
        setUsuario(us[0].nombre);
        guardarUsuario(us[0].nombre);
      }
    })();
  }, []);

  // Si el usuario sale con Escape u otra tecla, el botón vuelve a su estado
  useEffect(() => {
    const alCambiar = () => {
      if (!pantallaCompletaFallback.current) setPantallaCompleta(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', alCambiar);
    return () => document.removeEventListener('fullscreenchange', alCambiar);
  }, []);

  // El cartel "OK" se muestra un momento y después vuelve al ícono de guardar.
  useEffect(() => {
    if (!guardadoFlash) return;
    const t = setTimeout(() => setGuardadoFlash(false), 1500);
    return () => clearTimeout(t);
  }, [guardadoFlash]);

  const alternarPantallaCompleta = async () => {
    if (pantallaCompleta) {
      if (pantallaCompletaFallback.current) {
        pantallaCompletaFallback.current = false;
        setPantallaCompleta(false);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        setPantallaCompleta(false);
      }
      return;
    }

    if (document.documentElement.requestFullscreen) {
      try {
        await document.documentElement.requestFullscreen();
        setPantallaCompleta(true);
        return;
      } catch {
        // Algunos celulares (iPhone) no permiten fullscreen nativo: usamos el modo interno
      }
    }
    pantallaCompletaFallback.current = true;
    setPantallaCompleta(true);
  };

  const esVacio = claveCodigo(codigo) === '';

  const obligatoriosFaltan: string[] = [];
  if (!usuario) obligatoriosFaltan.push('Usuario');
  if (!descripcionManual.trim()) obligatoriosFaltan.push('Descripción');
  if (columna === null) obligatoriosFaltan.push('Columna');
  if (fila === null) obligatoriosFaltan.push('Fila');

  // ---------- Handlers ----------
  const esRaul = (nombre: string) =>
    nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() === 'raul';

  const verificarClaveRaul = () => {
    if (claveCorrecta(claveRaul, CLAVE_RAUL_POR_DEFECTO)) {
      autorizarRaul();
      setClaveRaulAbierta(false);
      setClaveRaul('');
      setErrorClaveRaul(false);
      onUsuarioCambio('Raúl');
    } else {
      setErrorClaveRaul(true);
      setClaveRaul('');
    }
  };

  const onUsuarioCambio = useCallback(
    (v: string) => {
      if (v === '+ Agregar usuario') {
        setAbrirAgregarUsuario(true);
        return;
      }
      setUsuario(v);
      guardarUsuario(v);
      avisarUsuario?.(v);
    },
    [avisarUsuario]
  );

  const agregarUsuarioHandler = async () => {
    if (!nuevoUsuario.trim()) return;
    try {
      const u = await agregarUsuario(nuevoUsuario.trim());
      setUsuarios((prev) => [...prev, u]);
      setUsuario(u.nombre);
      guardarUsuario(u.nombre);
      avisarUsuario?.(u.nombre);
      setAbrirAgregarUsuario(false);
      setNuevoUsuario('');
    } catch (e: any) {
      alert(e.message || 'No se pudo agregar el usuario');
    }
  };

  const onSectorCambio = (v: string) => {
    const s = v as 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
    setSector(s);
    setColumna(null);
    setFila(null);
  };

  const onFilaCambio = (v: string) => setFila(Number(v));
  const onColumnaCambio = (v: string) => setColumna(Number(v));

  const flechaFila = (delta: number) => {
    const actual = fila ?? 0;
    setFila(Math.min(Math.max(actual + delta, 0), 15));
  };

  const onCodigoCambio = (v: string) => setCodigo(v.replace(/[^A-Za-zÑñ0-9 ]/g, '').toUpperCase());

  // Busca las descripciones. Si viene del teclado del celular, se pasa el texto
// directo del cuadro (porque el ultimo caracter a veces llega despues del blur).
const confirmarCodigo = useCallback(
  async (valor?: string) => {
    const texto = valor ?? codigo;
    const key = claveCodigo(texto);
    if (!key) {
      setDescripcionAuto(null);
      setDescripcionAlternativa(null);
      setDescripcionToyako(null);
      setTieneSust(false);
      return;
    }
    setBuscandoDescripcion(true);
    try {
      const [desc, alt, sust, toy] = await Promise.all([
        buscarDescripcion(texto),
        buscarDescripcionAlternativa(texto),
        tieneSustitucion(texto),
        buscarToyako(texto),
      ]);
      setDescripcionAuto(desc);
      setDescripcionAlternativa(alt);
      setDescripcionToyako(toy);
      setTieneSust(sust);
    } finally {
      setBuscandoDescripcion(false);
    }
  },
  [codigo]
);

// Con el teclado del celular no hace falta salir del cuadro: se busca sola.
useEffect(() => {
  if (!claveCodigo(codigo)) return;
  const t = setTimeout(() => {
    void confirmarCodigo(codigo);
  }, 400);
  return () => clearTimeout(t);
}, [codigo, confirmarCodigo]);

  const cambiarCantidad = (delta: number) => setCantidad(Math.max(1, cantidad + delta));

  const abrirGrilla = () => setGrillaAbierta(true);
  const cerrarGrilla = () => setGrillaAbierta(false);
  const seleccionarCantidad = (n: number) => {
    setCantidad(n);
    setGrillaAbierta(false);
  };

  const sacarFoto = () => inputCamaraRef.current?.click();

  const borrarFotoPendiente = (i: number) =>
    setFotosPendientes((prev) => prev.filter((_, idx) => idx !== i));

  const agregarFotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(e.target.files ?? []);
    if (archivos.length > 0) {
      const nuevas = archivos.map((f) => ({ file: f, url: URL.createObjectURL(f) }));
      setFotosPendientes((prev) => [...prev, ...nuevas]);
      // NO abrimos el visor: la foto se ve directo en el cuadro de la pantalla principal
    }
    e.target.value = '';
  };

  const abrirVisor = (i: number) => {
    setVisorIndice(i);
    setVisorAbierto(true);
  };
  const cerrarVisor = () => setVisorAbierto(false);

  const borrarFotoSubida = async (path: string) => {
    try {
      await supabase.storage.from('fotos').remove([path]);
      setFotosRutas((prev) => prev.filter((p) => p !== path));
    } catch {
      // ignorar
    }
  };

  const todasLasFotos = () => [
    ...fotosRutas.map((p, i) => ({ id: `subida-${i}`, storage_path: p, orden: i })),
    ...fotosPendientes.map((f, i) => ({
      id: `pendiente-${i}`,
      storage_path: f.url,
      orden: fotosRutas.length + i,
    })),
  ];

  // ---------- GUARDAR ----------
  const manejarGuardar = async (desdePregunta = false, ignorarMismoLugar = false): Promise<boolean> => {
    if (guardarEstado === 'guardado' || guardadoFlash) return true;
    if (obligatoriosFaltan.length > 0) {
      alert('Faltan datos: ' + obligatoriosFaltan.join(', '));
      return false;
    }
    setGuardarEstado('guardando');
    try {
      // ¿Ya cargaste este mismo articulo en este mismo lugar? Es el error mas facil de hacer contando.
      if (!esVacio && !ignorarMismoLugar) {
        const yaAca = await buscarMismoLugar({
          codigo,
          sector,
          columna,
          fila,
          casillero: null,
          posicion: null,
          linea,
        });
        if (yaAca) {
          setMismoLugar(yaAca);
          setGuardarEstado('normal');
          return false;
        }
      }
      const duplicados = await buscarDuplicado(codigo);
      if (duplicados.length > 0 && !esVacio) {
        setDuplicado({
          codigo,
          descripcion_auto: duplicados[0].descripcion_auto,
          cantidad: duplicados[0].cantidad,
          sector: duplicados[0].sector,
          columna: duplicados[0].columna,
          fila: duplicados[0].fila,
          casillero: duplicados[0].casillero,
          posicion: duplicados[0].posicion,
          linea: duplicados[0].linea,
          usuario: duplicados[0].usuario,
          creado_en: duplicados[0].creado_en,
          fotos: duplicados[0].fotos,
        });
        setDuplicadoAbierto(true);
        setGuardarEstado('normal');
        if (desdePregunta) setPreguntaPendiente(true);
        return false;
      }

      // ---- Sin internet: se guarda en el celular y se sube cuando vuelva la señal ----
      if (!hayInternet()) {
        let fotosBase64: Array<{ nombre: string; base64: string }> = [];
        try {
          fotosBase64 = await Promise.all(
            fotosPendientes.map(async (f, i) => ({
              nombre: `foto-${i}.jpg`,
              base64: await archivoABase64(f.file),
            }))
          );
        } catch {
          alert('No se pudo preparar la foto para guardarla sin internet.');
          setGuardarEstado('normal');
          return false;
        }
        const entro = agregarPendiente({
          tipo: 'conteo',
          id: `pend-${Date.now()}`,
          usuario,
          codigo,
          cantidad,
          sector,
          columna,
          fila,
          casillero: null,
          posicion: null,
          linea,
          descripcion_auto: descripcionAuto,
          descripcion_manual: descripcionManual || null,
          tiene_sustitucion: tieneSust,
          fotos: fotosBase64,
          guardado_en: new Date().toISOString(),
        });
        if (!entro) {
          alert('Se llenó la memoria del celular. Conectate a internet para subir lo que quedó guardado.');
          setGuardarEstado('normal');
          return false;
        }
        setGuardarEstado('guardado');
        setGuardadoFlash(true);
        setFotosPendientes([]);
        limpiarParaNuevo();
        avisarPendientes();
        return true;
      }

      const resultado = await guardarConteo({
        usuario,
        codigo,
        cantidad,
        sector,
        columna,
        fila,
        casillero: null,
        posicion: null,
        linea,
        descripcion_auto: descripcionAuto,
        descripcion_manual: descripcionManual || null,
        tiene_sustitucion: tieneSust,
        sumar_a: null,
      });

      for (const archivo of fotosPendientes) {
        const path = await subirFoto(resultado.id, archivo.file, fotosRutas.length);
        setFotosRutas((prev) => [...prev, path]);
      }
      setGuardarEstado('guardado');
      setGuardadoFlash(true);
      setFotosPendientes([]);
      limpiarParaNuevo();
      return true;
    } catch {
      // Se cortó el internet en el medio: se guarda en el celular y se sube después
      try {
        const fotosBase64 = await Promise.all(
          fotosPendientes.map(async (f, i) => ({
            nombre: `foto-${i}.jpg`,
            base64: await archivoABase64(f.file),
          }))
        );
        const entro = agregarPendiente({
          tipo: 'conteo',
          id: `pend-${Date.now()}`,
          usuario,
          codigo,
          cantidad,
          sector,
          columna,
          fila,
          casillero: null,
          posicion: null,
          linea,
          descripcion_auto: descripcionAuto,
          descripcion_manual: descripcionManual || null,
          tiene_sustitucion: tieneSust,
          fotos: fotosBase64,
          guardado_en: new Date().toISOString(),
        });
        if (entro) {
          setGuardarEstado('guardado');
          setGuardadoFlash(true);
          setFotosPendientes([]);
          limpiarParaNuevo();
          avisarPendientes();
          return true;
        }
      } catch {
        // si tampoco se pudo en el celular, sigue al aviso de abajo
      }
      setGuardarEstado('normal');
      alert('No se pudo guardar. Revisá el internet.');
      return false;
    }
  };

  const confirmarSumarDuplicado = async () => {
    setDuplicadoAbierto(false);
    setGuardarEstado('guardando');
    try {
      const resultado = await guardarConteo({
        usuario,
        codigo,
        cantidad,
        sector,
        columna,
        fila,
        casillero: null,
        posicion: null,
        linea,
        descripcion_auto: descripcionAuto,
        descripcion_manual: descripcionManual || null,
        tiene_sustitucion: tieneSust,
        sumar_a: duplicado?.id ?? null,
      });
      for (const archivo of fotosPendientes) {
        await subirFoto(resultado.id, archivo.file, 0);
      }
      setGuardarEstado('guardado');
      setGuardadoFlash(true);
      setFotosPendientes([]);
      limpiarParaNuevo();
      // Si venía del cartel de "¿guardar?", se sigue con lo que se había pedido
      if (preguntaPendiente) {
        setPreguntaPendiente(false);
        void terminarPregunta(true);
      }
    } catch {
      setGuardarEstado('normal');
      alert('No se pudo guardar.');
      if (preguntaPendiente) {
        setPreguntaPendiente(false);
        setPreguntaPara('sig');
      }
    }
  };

  const cancelarDuplicado = () => {
    setDuplicadoAbierto(false);
    setGuardarEstado('normal');
  };

  // ¿Hay algo escrito que todavía no se guardó?
  const hayAlgoCargado = () =>
    codigo !== '' || descripcionManual.trim() !== '' || descAutoEscrito() || fotosPendientes.length > 0 || cantidad > 1;

  // La descripción automática también cuenta como dato cargado
  const descAutoEscrito = () => descripcionAuto !== null || descripcionAlternativa !== null;

  /** SIGUIENTE: deja todo listo para cargar OTRO artículo en la MISMA ubicación. */
  const manejarSIG = () => {
    if (guardarEstado !== 'guardado' && hayAlgoCargado()) {
      setPreguntaPara('sig');
      return;
    }
    limpiarParaNuevo();
  };

  const manejarVER = () => {
    if (guardarEstado !== 'guardado' && hayAlgoCargado()) {
      setPreguntaPara('ver');
      return;
    }
    window.dispatchEvent(new CustomEvent('ir-a-ver'));
  };

  /** Después de decidir en el cartel: guardar y seguir, o seguir sin guardar. */
  const terminarPregunta = (guardar: boolean) => {
    const para = preguntaPara;
    setPreguntaPara(null);
    setPreguntaPendiente(false);
    if (para === 'sig') {
      limpiarParaNuevo();
    } else if (para === 'ver') {
      window.dispatchEvent(new CustomEvent(guardar ? 'ir-a-ver' : 'ir-a-ver-sin-guardar'));
    }
  };

  const limpiarParaNuevo = () => {
    setCodigo('');
    setDescripcionAuto(null);
    setDescripcionAlternativa(null);
    setDescripcionManual('');
    setCantidad(1);
    setFotosPendientes([]);
    setFotosRutas([]);
    setTieneSust(false);
    setGuardarEstado('normal');
  };

  const nFotos = todasLasFotos().length;
  const indiceFoto = nFotos > 0 ? Math.min(Math.max(visorIndice, 0), nFotos - 1) : 0;
  const fotoActual = todasLasFotos()[indiceFoto] ?? null;

  // Recorrer las fotos del artículo sin abrir el visor
  const moverFoto = (delta: number) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (nFotos <= 1) return;
    setVisorIndice((i) => {
      const base = i >= 0 && i < nFotos ? i : 0;
      return (base + delta + nFotos) % nFotos;
    });
  };

  // Texto de la ubicacion para el cartel de "ya cargado en el mismo lugar"
  const textoMismoLugar = mismoLugar ? ubicacionTexto(mismoLugar) : '';

  return (
    <div
      className={`min-h-100dvh${pantallaCompleta ? ' app-pantalla-completa' : ''}`}
      style={{ background: 'var(--fondo)', color: 'var(--texto)', paddingBottom: '5.5rem' }}
    >
      {/* ─── Barra superior ─── */}
      <header className="barra-top">
        <div className="marca">
          <span className="logo">
            <img src="/logo-toyota.png" alt="Toyota" />
          </span>
          <span className="titulo">TOYOTA STOCK</span>
        </div>
        <div className="flex items-center gap-2">
          <button className="chip-c" type="button" onClick={() => setAbrirAgregarUsuario(true)}>
            <span className="avatar">
              <IconoUsuario size={16} />
            </span>
            {usuario}
          </button>
          <button className="btn-redondo" type="button" onClick={() => onAbrirOpciones?.(usuario)} title="Opciones">
            <IconoEngranaje size={20} />
          </button>
        </div>
      </header>

      <main className="mx-auto px-3 py-3" style={{ maxWidth: ANCHO_PANTALLA }}>
        {/* ─── Conteo cerrado: no se puede cargar ─── */}
        {trabado && (
          <div
            className="tarjeta-c p-4 mb-3 flex flex-col gap-2 items-center text-center"
            style={{ border: '1px solid var(--rojo)' }}
          >
            <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--rojo)' }}>EL CONTEO ESTÁ CERRADO</div>
            <p className="text-sm texto-medio" style={{ fontWeight: 600 }}>
              No se puede cargar ni editar. Si hay que corregir algo, Raúl tiene que reabrir el conteo desde Opciones.
            </p>
          </div>
        )}

        {/* ─── Tarjeta 1: ubicación + foto ─── */}
        <div className="tarjeta-c p-3 mb-3">
          <div className="flex gap-3">
            <div className="flex-1 min-w-0 flex flex-col gap-2">
              <Selector
                valor={sector}
                placeholder="Sector"
                icono={<IconoSector size={19} />}
                opciones={SECTORES.map((s) => ({ valor: s.valor, etiqueta: s.etiqueta }))}
                onCambio={onSectorCambio}
              />

              <Selector
                valor={columna === null ? '' : String(columna)}
                placeholder="Columna"
                icono={<IconoColumna size={19} />}
                opciones={COLUMNAS.map((c) => ({ valor: String(c), etiqueta: dos(c) }))}
                onCambio={onColumnaCambio}
              />

              <div className="flex items-center gap-2">
                <Selector
                  valor={fila === null ? '' : String(fila)}
                  placeholder="Fila"
                  icono={<IconoFila size={19} />}
                  opciones={FILAS.map((f) => ({ valor: String(f), etiqueta: dos(f) }))}
                  onCambio={onFilaCambio}
                />
                <div className="flex flex-col gap-1 flex-shrink-0">
                  <button type="button" className="btn-c w-8 h-8 text-sm" onClick={() => flechaFila(-1)}>
                    ▲
                  </button>
                  <button type="button" className="btn-c w-8 h-8 text-sm" onClick={() => flechaFila(1)}>
                    ▼
                  </button>
                </div>
              </div>

              {/* Línea: 1 = repuesto original (IJ), 2 = repuesto alternativo (AL) */}
              <Selector
                valor={String(linea)}
                placeholder="Línea"
                icono={<IconoSector size={19} />}
                opciones={[
                  { valor: '1', etiqueta: 'Línea 1 · Original (IJ)' },
                  { valor: '2', etiqueta: 'Línea 2 · Alternativa (AL)' },
                ]}
                onCambio={(v) => setLinea(v === '2' ? 2 : 1)}
              />
            </div>

            {/* Foto */}
            <div className="flex-shrink-0" style={{ width: 'min(12.5rem, 50%)', alignSelf: 'stretch' }}>
              <div
                className="foto-caja w-full"
                style={{ height: '100%', position: 'relative', overflow: 'hidden' }}
                onClick={() => (nFotos > 0 ? abrirVisor(indiceFoto) : sacarFoto())}
              >
                {fotoActual ? (
                  <>
                    {fotoActual.id.startsWith('subida-') ? (
                      <img
                        src={`${SUPABASE_URL}/storage/v1/object/public/fotos/${fotoActual.storage_path}`}
                        alt=""
                        className="w-full h-full object-cover rounded-2xl"
                      />
                    ) : (
                      <img src={fotoActual.storage_path} alt="" className="w-full h-full object-cover rounded-2xl" />
                    )}

                    {nFotos > 1 && (
                      <span
                        className="absolute"
                        style={{
                          top: '0.5rem',
                          left: '0.5rem',
                          background: 'rgba(10,11,13,0.6)',
                          color: '#fff',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '0.15rem 0.5rem',
                          borderRadius: 9999,
                        }}
                      >
                        {indiceFoto + 1} / {nFotos}
                      </span>
                    )}

                    <button
                      type="button"
                      className="foto-mas"
                      title="Sacar otra foto"
                      style={{ position: 'absolute', right: '0.6rem', top: '0.6rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        sacarFoto();
                      }}
                    >
                      <span style={{ fontSize: '1.4rem', fontWeight: 800, lineHeight: 1 }}>+</span>
                    </button>

                    {nFotos > 1 && (
                      <>
                        <button
                          type="button"
                          title="Foto anterior"
                          onClick={moverFoto(-1)}
                          className="btn-c"
                          style={{
                            position: 'absolute',
                            bottom: '0.5rem',
                            left: '0.5rem',
                            width: '2.2rem',
                            height: '2.2rem',
                            borderRadius: 9999,
                            background: 'rgba(10,11,13,0.65)',
                            color: '#FFFFFF',
                            border: 'none',
                            fontSize: '0.95rem',
                          }}
                        >
                          ◀
                        </button>
                        <button
                          type="button"
                          title="Foto siguiente"
                          onClick={moverFoto(1)}
                          className="btn-c"
                          style={{
                            position: 'absolute',
                            bottom: '0.5rem',
                            right: '0.5rem',
                            width: '2.2rem',
                            height: '2.2rem',
                            borderRadius: 9999,
                            background: 'rgba(10,11,13,0.65)',
                            color: '#FFFFFF',
                            border: 'none',
                            fontSize: '0.95rem',
                          }}
                        >
                          ▶
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <IconoImagen size={44} />
                    <button
                      type="button"
                      className="foto-mas"
                      title="Sacar foto"
                      onClick={(e) => {
                        e.stopPropagation();
                        sacarFoto();
                      }}
                    >
                      <span style={{ fontSize: '1.4rem', fontWeight: 800, lineHeight: 1 }}>+</span>
                    </button>
                    <span className="text-xs" style={{ fontWeight: 600 }}>
                      Foto del artículo
                    </span>
                  </>
                )}
              </div>
              {nFotos > 0 && (
                <div className="text-xs text-center mt-1 texto-sec">
                  {nFotos} {nFotos === 1 ? 'foto' : 'fotos'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* input oculto de cámara */}
        <input
          ref={inputCamaraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={agregarFotos}
          style={{ display: 'none' }}
        />

        {/* Aviso de sustitución */}
        {tieneSust && (
          <div
            className="mb-3 p-2 rounded-xl text-sm text-center"
            style={{
              background: 'var(--rojo-suave)',
              border: '1px solid var(--rojo)',
              color: 'var(--rojo)',
              fontWeight: 700,
            }}
          >
            ARTÍCULO CON SUSTITUCIÓN — VERIFICAR EXCEL
          </div>
        )}

        {/* ─── Tarjeta 2: código ─── */}
        <div className="tarjeta-c p-3 mb-3">
          <div className="flex items-center gap-2">
            {/* Si toco acentro: se abre el teclado del celular. Si toco el abc123: el teclado propio. */}
            <input
              value={codigo}
              onChange={(e) => onCodigoCambio(e.target.value)}
              onBlur={(e) => confirmarCodigo(e.currentTarget.value)}
              placeholder="Código del artículo"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              className="campo-c flex-1"
              style={{ height: '3.4rem', fontFamily: 'ui-monospace, Menlo, monospace', fontWeight: 700, textTransform: 'uppercase' }}
            />
            <button
              type="button"
              className="btn-c btn-rojo"
              style={{ height: '3.4rem', padding: '0 0.9rem', gap: '0.4rem' }}
              onClick={() => setTecladoAlfaAbierto(true)}
            >
              <IconoTeclado size={20} />
              <span style={{ fontWeight: 800, fontSize: '0.85rem' }}>abc123</span>
            </button>
          </div>
          {buscandoDescripcion && <div className="text-xs mt-2 texto-sec">Buscando…</div>}
          {!buscandoDescripcion && !esVacio && !descripcionAuto && codigo && (
            <div className="text-xs mt-2 texto-rojo">No se encontró en el catálogo</div>
          )}
        </div>

        {/* ─── Tarjeta 3: DESCRIPCION (obligatoria) ─── */}
        <div className="tarjeta-c p-3 mb-3">
          <div className="text-sm texto-sec mb-2" style={{ fontWeight: 700 }}>
            DESCRIPCION
          </div>
          <textarea
            value={descripcionManual}
            onChange={(e) => setDescripcionManual(e.target.value)}
            rows={3}
            placeholder="Escribí la descripción o cloná una de abajo..."
            className="campo-c"
            style={{ height: '5.5rem', fontSize: '1rem' }}
          />
        </div>

        {/* ─── Tarjeta 4: descripciones automáticas (no se escriben, se clonan) ─── */}
        <div className="tarjeta-c p-3 mb-3">
          <div className="flex flex-col" style={{ gap: '0.4rem' }}>
            <div
              className="w-full rounded-xl flex items-center gap-2 px-3"
              style={{
                minHeight: '3.4rem',
                background: 'var(--tarjeta-suave)',
                border: '1px solid var(--borde)',
              }}
            >
              <span
                className="flex-1 min-w-0 truncate"
                style={{
                  color: descripcionAuto ? 'var(--texto)' : 'var(--placeholder)',
                  fontWeight: 700,
                  fontSize: '0.98rem',
                }}
              >
                {descripcionAuto || 'Descripción (automática)'}
              </span>
              <button
                type="button"
                className="btn-c flex-shrink-0"
                style={{ width: '2.4rem', height: '2.4rem', borderRadius: '0.7rem' }}
                title="Clonar en DESCRIPCION"
                disabled={!descripcionAuto}
                onClick={() => descripcionAuto && setDescripcionManual(descripcionAuto)}
              >
                <IconoClonar size={17} />
              </button>
            </div>

            <div
              className="w-full rounded-xl flex items-center gap-2 px-3"
              style={{
                minHeight: '3.4rem',
                background: 'var(--tarjeta-suave)',
                border: '1px solid var(--borde)',
              }}
            >
              <span
                className="flex-1 min-w-0 truncate"
                style={{
                  color: descripcionAlternativa ? 'var(--texto)' : 'var(--placeholder)',
                  fontWeight: 700,
                  fontSize: '0.98rem',
                }}
              >
                {descripcionAlternativa || 'Descripción alternativa'}
              </span>
              <button
                type="button"
                className="btn-c flex-shrink-0"
                style={{ width: '2.4rem', height: '2.4rem', borderRadius: '0.7rem' }}
                title="Clonar en DESCRIPCION"
                disabled={!descripcionAlternativa}
                onClick={() => descripcionAlternativa && setDescripcionManual(descripcionAlternativa)}
              >
                <IconoClonar size={17} />
              </button>
            </div>
            {/* ---- Tercer cuadro: nombre alternativo TOYAKO ---- */}
            {descripcionToyako && (
              <div className="mt-2">
                <label className="block text-sm font-medium texto-sec mb-1">Nombre alternativo (TOYAKO)</label>
                <div
                  className="w-full rounded-xl flex items-center gap-2 px-3"
                  style={{
                    minHeight: '3.4rem',
                    background: 'var(--tarjeta-suave)',
                    border: '1px solid var(--borde)',
                  }}
                >
                  <span
                    className="flex-1 min-w-0 truncate"
                    style={{ color: 'var(--texto)', fontWeight: 700, fontSize: '0.98rem' }}
                  >
                    {descripcionToyako}
                  </span>
                  <button
                    type="button"
                    className="btn-c flex-shrink-0"
                    style={{ width: '2.4rem', height: '2.4rem', borderRadius: '0.7rem' }}
                    title="Clonar en DESCRIPCION"
                    onClick={() => setDescripcionManual(descripcionToyako ?? '')}
                  >
                    <IconoClonar size={17} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ─── Barra inferior (en modo RETIROS la maneja la app) ─── */}
      {!ocultarBarraInferior && (
      <div className="barra-bottom" style={desplazadaAbajo ? { bottom: '4.6rem' } : undefined}>
        <div
          style={{
            maxWidth: ANCHO_PANTALLA,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.6rem',
            width: '100%',
          }}
        >
          {/* Pantalla completa */}
          <button
            type="button"
            className="btn-c"
            style={{ width: '3.4rem', height: '3.4rem', flexShrink: 0 }}
            onClick={alternarPantallaCompleta}
            title={pantallaCompleta ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            <IconoPantallaCompleta size={20} salir={pantallaCompleta} />
          </button>

          <div className="cantidad-c">
            <button type="button" onClick={() => cambiarCantidad(-1)}>
              −
            </button>
            <button type="button" className="valor" onClick={abrirGrilla}>
              {cantidad}
            </button>
            <button type="button" onClick={() => cambiarCantidad(1)}>
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => void manejarGuardar()}
            disabled={guardarEstado === 'guardando'}
            className={guardadoFlash ? 'btn-c' : 'btn-c btn-rojo'}
            style={{ width: '3.4rem', height: '3.4rem' }}
            title="Guardar"
          >
            {guardarEstado === 'guardando' ? (
              <span style={{ fontSize: '0.6rem', fontWeight: 800 }}>…</span>
            ) : guardadoFlash ? (
              <span style={{ color: 'var(--exito, #2E7D32)', fontWeight: 800, fontSize: '0.6rem' }}>OK</span>
            ) : (
              <IconoGuardar size={22} />
            )}
          </button>

          <button
            type="button"
            onClick={manejarVER}
            className="btn-c"
            style={{ height: '3.4rem', padding: '0 1rem', fontWeight: 800 }}
          >
            VER
          </button>
          <button
            type="button"
            onClick={manejarSIG}
            className="btn-c"
            style={{ height: '3.4rem', padding: '0 1rem', fontWeight: 800 }}
          >
            SIG
          </button>

          {guardarEstado === 'guardando' && (
            <div className="barra-progreso-c" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, borderRadius: 0 }}>
              <span />
            </div>
          )}
        </div>
      </div>
      )}

      {/* ─── Teclados y grilla ─── */}
      {tecladoAlfaAbierto && (
        <TecladoAlfa
          valor={codigo}
          onCambio={onCodigoCambio}
          onListo={() => {
            setTecladoAlfaAbierto(false);
            confirmarCodigo();
          }}
          abierto
        />
      )}
      {tecladoNumAbierto && (
        <TecladoNum
          valor={cantidad}
          onCambio={(v) => setCantidad(Number(v) || 1)}
          onListo={() => setTecladoNumAbierto(false)}
          abierto
        />
      )}
      {grillaAbierta && (
        <GrillaCantidad
          abierto
          valor={cantidad}
          onSeleccionar={seleccionarCantidad}
          onCerrar={cerrarGrilla}
          onAbrirTecladoNum={() => setTecladoNumAbierto(true)}
        />
      )}

      {/* ─── Duplicado ─── */}
      {duplicadoAbierto && duplicado && (
        <AvisoDuplicado
          abierto
          duplicado={duplicado}
          cantidadNueva={cantidad}
          onSumar={confirmarSumarDuplicado}
          onCancelar={cancelarDuplicado}
          onCerrar={cancelarDuplicado}
        />
      )}

      {/* ─── Aviso: ya cargaste este articulo en este mismo lugar ─── */}
      {mismoLugar && (
        <Modal abierto titulo="¿Ya cargaste este artículo acá?" onCerrar={() => setMismoLugar(null)}>
          <div className="text-center">
            <p className="mb-3 texto-medio">
              El codigo <b>{mismoLugar.codigo}</b> ya esta cargado en <b>{textoMismoLugar}</b> con cantidad <b>{mismoLugar.cantidad}</b>.
            </p>
            <p className="text-sm texto-sec mb-4">
              Si es un artículo distinto que quedó en el mismo lugar, revisá el código. Si es el mismo y lo querés sumar, usa el aviso de duplicado.
            </p>
            <div className="flex flex-col gap-2">
              <button type="button" className="btn-c btn-rojo w-full" style={{ height: '3rem', fontWeight: 800 }} onClick={() => void manejarGuardar(true, true)}>
                GUARDAR IGUAL
              </button>
              <button type="button" className="btn-c w-full" style={{ height: '3rem' }} onClick={() => setMismoLugar(null)}>
                REVISAR
              </button>
            </div>
          </div>
        </Modal>
      )}
      {/* ─── Elegir / agregar usuario ─── */}
      {abrirAgregarUsuario && (
        <Modal abierto titulo="Usuario" onCerrar={() => setAbrirAgregarUsuario(false)}>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              {usuarios.map((u) => {
                const sel = u.nombre === usuario;
                return (
                  <button
                    key={u.id}
                    type="button"
                    className="btn-c w-full"
                    style={{
                      height: '3.2rem',
                      justifyContent: 'flex-start',
                      padding: '0 1rem',
                      fontWeight: sel ? 800 : 500,
                      background: sel ? 'var(--rojo)' : 'var(--tarjeta-suave)',
                      color: sel ? '#FFFFFF' : 'var(--texto)',
                      borderColor: sel ? 'var(--rojo)' : 'var(--borde)',
                    }}
                    onClick={() => {
                      setAbrirAgregarUsuario(false);
                      if (esRaul(u.nombre) && !raulEstaAutorizado()) {
                        setClaveRaul('');
                        setErrorClaveRaul(false);
                        setClaveRaulAbierta(true);
                        return;
                      }
                      onUsuarioCambio(u.nombre);
                    }}
                  >
                    {u.nombre}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2" style={{ borderTop: '1px solid var(--borde)', paddingTop: '0.75rem' }}>
              <input
                value={nuevoUsuario}
                onChange={(e) => setNuevoUsuario(e.target.value)}
                placeholder="Nombre del usuario"
                className="campo-c flex-1"
                style={{ height: '3rem' }}
              />
              <button type="button" className="btn-c btn-rojo" style={{ height: '3rem', padding: '0 0.9rem' }} onClick={agregarUsuarioHandler}>
                AGREGAR
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── Clave para entrar como Raúl (se recuerda en este dispositivo) ─── */}
      {claveRaulAbierta && (
        <Modal abierto titulo="Contraseña" onCerrar={() => setClaveRaulAbierta(false)} ancho="22rem">
          <div className="flex flex-col gap-3">
            <p className="text-sm texto-medio text-center" style={{ fontWeight: 600 }}>
              Ingresá la contraseña para usar el usuario Raúl.
            </p>
            <input
              value={claveRaul}
              onChange={(e) => {
                setClaveRaul(e.target.value.replace(/[^0-9]/g, ''));
                setErrorClaveRaul(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') verificarClaveRaul();
              }}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Contraseña"
              className="campo-c text-center"
              style={{ height: '3.4rem', fontSize: '1.5rem', fontWeight: 800, letterSpacing: '0.3rem' }}
            />
            {errorClaveRaul && (
              <p className="text-xs texto-rojo text-center" style={{ fontWeight: 700 }}>
                Contraseña incorrecta
              </p>
            )}
            <button type="button" className="btn-c btn-rojo w-full" style={{ height: '3.2rem' }} onClick={verificarClaveRaul}>
              INGRESAR
            </button>
          </div>
        </Modal>
      )}

      {/* ─── Preguntar antes de ir a VER/SIG ─── */}
      {preguntaPara && (
        <Modal abierto titulo="¿Guardar antes de continuar?" onCerrar={() => setPreguntaPara(null)}>
          <div className="text-center">
            <p className="mb-4 texto-medio">
              {preguntaPara === 'sig'
                ? 'Hay datos cargados en la pantalla. ¿Querés guardarlos antes de cargar el siguiente artículo?'
                : 'Hay datos cargados en la pantalla. ¿Querés guardarlos antes de ir a VER?'}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                className="btn-c btn-rojo w-full"
                style={{ height: '3rem' }}
                onClick={() => {
                  void manejarGuardar(true).then((ok) => {
                    if (ok) {
                      setPreguntaPara(null);
                      void terminarPregunta(true);
                    }
                    // Si no se pudo, queda el cartel de duplicado o el aviso de faltan datos;
                    // al resolver el duplicado se sigue con lo que se había pedido.
                  });
                }}
              >
                GUARDAR
              </button>
              <button
                type="button"
                className="btn-c w-full"
                style={{ height: '3rem' }}
                onClick={() => {
                  setPreguntaPara(null);
                  void terminarPregunta(false);
                }}
              >
                SEGUIR SIN GUARDAR
              </button>
              <button
                type="button"
                className="btn-c w-full"
                style={{ height: '3rem', background: 'transparent', border: 'none' }}
                onClick={() => {
                  setPreguntaPara(null);
                }}
              >
                CANCELAR
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── Visor de fotos ─── */}
      {visorAbierto && nFotos > 0 && (
        <Modal abierto onCerrar={cerrarVisor} ancho="26rem">
          <div className="flex flex-col items-center gap-4">
            <VisorFotos
              fotos={todasLasFotos()}
              indice={visorIndice}
              onCambioIndice={setVisorIndice}
              onBorrar={() => {
                const actual = todasLasFotos()[visorIndice];
                if (!actual) return;
                if (actual.id.startsWith('pendiente-')) {
                  borrarFotoPendiente(Number(actual.id.replace('pendiente-', '')));
                } else {
                  borrarFotoSubida(actual.storage_path);
                }
                setVisorIndice(Math.max(0, visorIndice - 1));
                if (todasLasFotos().length <= 1) cerrarVisor();
              }}
            />
            <button type="button" className="btn-c" style={{ padding: '0.6rem 1.6rem' }} onClick={cerrarVisor}>
              CERRAR
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
