import { useState, useEffect, useRef } from 'react';
import { obtenerRegistro, actualizarRegistro, borrarRegistro } from '../lib/api';
import { subirFoto, borrarFotoStorage } from '../lib/fotos';
import { SUPABASE_URL } from '../lib/supabase';
import { Modal } from './Modal';
import type { Registro } from '../lib/tipos';

export interface EditorRegistroProps {
  abierto: boolean;
  registroId: string;
  onCerrar: () => void;
  onActualizado: () => void;
}

export function EditorRegistro({ abierto, registroId, onCerrar, onActualizado }: EditorRegistroProps) {
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [cargando, setCargando] = useState(true);
  const [fotosPendientes, setFotosPendientes] = useState<{ file: File; url: string }[]>([]);
  const [fotosParaBorrar, setFotosParaBorrar] = useState<string[]>([]);
  const [fotoAmpliada, setFotoAmpliada] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sector, setSector] = useState<Registro['sector']>('A');
  const [columna, setColumna] = useState<number | null>(null);
  const [fila, setFila] = useState<number | null>(null);
  const [linea, setLinea] = useState<1 | 2>(1);
  const [cantidad, setCantidad] = useState(1);
  const [descripcionManual, setDescripcionManual] = useState('');

  const inputFotosRef = useRef<HTMLInputElement>(null);

  const sectores: Array<'A' | 'B' | 'C' | 'D' | 'E' | 'F'> = ['A', 'B', 'C', 'D', 'E', 'F'];
  const numeros = Array.from({ length: 16 }, (_, i: number) => i);
  const dos = (n: number) => String(n).padStart(2, '0');

  useEffect(() => {
    let montado = true;
    async function cargar() {
      try {
        const r = await obtenerRegistro(registroId);
        if (!montado) return;
        if (r) {
          setRegistro(r);
          setSector(r.sector);
          setColumna(r.columna);
          setFila(r.fila);
          setLinea(r.linea === 2 ? 2 : 1);
          setCantidad(r.cantidad);
          setDescripcionManual(r.descripcion_manual ?? '');
        }
      } catch (e) {
        setError('No se pudo cargar el registro');
      } finally {
        if (montado) setCargando(false);
      }
    }
    cargar();
    return () => {
      montado = false;
    };
  }, [registroId]);

  if (!abierto) return null;

  const esVacio = registro?.es_vacio;

  const guardarCambios = async () => {
    setGuardando(true);
    try {
      const fotosActuales = (registro?.fotos ?? []).map((f) => f.storage_path);

      const rutasNuevas: string[] = [];
      for (const archivo of fotosPendientes) {
        const path = await subirFoto(registroId, archivo.file, rutasNuevas.length + fotosActuales.length - fotosParaBorrar.length);
        rutasNuevas.push(path);
      }

      await actualizarRegistro(registroId, {
        sector,
        columna,
        fila,
        casillero: null,
        posicion: null,
        linea,
        cantidad: Number(cantidad),
        descripcion_manual: descripcionManual || null,
      });

      for (const p of fotosParaBorrar) {
        await borrarFotoStorage(p);
      }

      setGuardando(false);
      onActualizado();
      onCerrar();
    } catch (e: any) {
      setGuardando(false);
      setError(e.message || 'Error al guardar cambios');
    }
  };

  const borrarRegistroCompleto = async () => {
    if (!window.confirm('¿Borrar este registro? No se puede deshacer.')) return;
    try {
      const paths = (registro?.fotos ?? []).map((f) => f.storage_path);
      await borrarRegistro(registroId, paths);
      onCerrar();
      onActualizado();
    } catch (e: any) {
      setError(e.message || 'Error al borrar');
    }
  };

  const agregarFotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(e.target.files ?? []);
    if (archivos.length > 0) {
      setFotosPendientes((prev) => [...prev, ...archivos.map((f) => ({ file: f, url: URL.createObjectURL(f) }))]);
    }
    e.target.value = '';
  };

  const quitarFotoPendiente = (i: number) => setFotosPendientes((prev) => prev.filter((_, idx) => idx !== i));

  const etiqueta = (texto: string) => (
    <div className="text-sm texto-sec mb-1" style={{ fontWeight: 700 }}>
      {texto}
    </div>
  );

  const opcion = (sel: boolean): React.CSSProperties => ({
    height: '2.9rem',
    fontSize: '0.95rem',
    fontWeight: sel ? 800 : 600,
    background: sel ? 'var(--rojo)' : 'var(--tarjeta-suave)',
    color: sel ? '#FFFFFF' : 'var(--texto)',
    borderColor: sel ? 'var(--rojo)' : 'var(--borde)',
  });

  return (
    <>
    <Modal abierto titulo="Editar registro" onCerrar={onCerrar} ancho="28rem">
      {cargando ? (
        <div className="text-center py-8 texto-sec">Cargando…</div>
      ) : !registro ? (
        <div className="text-center py-8 texto-sec">No se encontró el registro.</div>
      ) : (
        <div className="flex flex-col gap-3">
          {error && (
            <div
              className="p-2 rounded-xl text-sm"
              style={{ background: 'var(--rojo-suave)', border: '1px solid var(--rojo)', color: 'var(--rojo)', fontWeight: 700 }}
            >
              {error}
            </div>
          )}

          {/* Código (no se edita) */}
          <div>
            {etiqueta('Código')}
            <div
              className="w-full rounded-xl flex items-center px-3"
              style={{
                height: '3.2rem',
                background: 'var(--tarjeta-suave)',
                border: '1px solid var(--borde)',
                fontFamily: 'ui-monospace, Menlo, monospace',
                fontWeight: 800,
                fontSize: '1.1rem',
              }}
            >
              {registro.codigo}
              {esVacio && <span className="text-xs texto-sec" style={{ marginLeft: 8 }}>(SIN CÓDIGO)</span>}
            </div>
          </div>

          {/* Sector */}
          <div>
            {etiqueta('Sector')}
            <div className="grid grid-cols-3 gap-2">
              {sectores.map((s) => {
                const sel = sector === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSector(s)}
                    className="btn-c"
                    style={{
                      ...opcion(sel),
                      fontSize: '0.9rem',
                      padding: '0 0.2rem',
                    }}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Línea */}
          <div>
            {etiqueta('Línea')}
            <div className="grid grid-cols-2 gap-2">
              {([1, 2] as const).map((l) => {
                const sel = linea === l;
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLinea(l)}
                    className="btn-c"
                    style={{ ...opcion(sel), fontSize: '0.78rem', padding: '0 0.2rem' }}
                  >
                    LÍNEA {l} · {l === 1 ? 'ORIGINAL (IJ)' : 'ALTERNATIVA (AL)'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Columna */}
          <div>
            {etiqueta('Columna (00-15)')}
            <div className="grid grid-cols-8 gap-1">
              {numeros.map((c) => {
                const sel = columna === c;
                return (
                  <button key={c} type="button" onClick={() => setColumna(c)} className="btn-c" style={{ ...opcion(sel), fontSize: '0.75rem', height: '2.3rem' }}>
                    {dos(c)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fila */}
          <div>
            {etiqueta('Fila (00-15)')}
            <div className="grid grid-cols-8 gap-1">
              {numeros.map((f) => {
                const sel = fila === f;
                return (
                  <button key={f} type="button" onClick={() => setFila(f)} className="btn-c" style={{ ...opcion(sel), fontSize: '0.75rem', height: '2.3rem' }}>
                    {dos(f)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cantidad */}
          <div>
            {etiqueta('Cantidad')}
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-c"
                style={{ width: '3rem', height: '3rem', fontSize: '1.4rem' }}
                onClick={() => setCantidad(Math.max(1, cantidad - 1))}
              >
                −
              </button>
              <input
                type="number"
                min="1"
                value={cantidad}
                onChange={(e) => setCantidad(Math.max(1, Number(e.target.value) || 1))}
                className="campo-c text-center"
                style={{ width: '5rem', height: '3rem', fontWeight: 800, fontSize: '1.15rem' }}
              />
              <button
                type="button"
                className="btn-c"
                style={{ width: '3rem', height: '3rem', fontSize: '1.4rem' }}
                onClick={() => setCantidad(cantidad + 1)}
              >
                +
              </button>
            </div>
          </div>

          {/* Descripción a mano */}
          <div>
            {etiqueta('Descripción a mano')}
            <textarea
              value={descripcionManual}
              onChange={(e) => setDescripcionManual(e.target.value)}
              rows={2}
              placeholder="(opcional)"
              className="campo-c"
              style={{ height: '5rem', fontSize: '1rem' }}
            />
          </div>

          {/* Fotos */}
          <div>
            {etiqueta('Fotos')}
            <div className="flex flex-wrap gap-2 mb-2">
              {(registro.fotos ?? []).map((f, idx) => {
                const borrada = fotosParaBorrar.includes(f.storage_path);
                const url = `${SUPABASE_URL}/storage/v1/object/public/fotos/${f.storage_path}`;
                return (
                  <div
                    key={`f-${idx}`}
                    className="relative rounded-xl overflow-hidden bg-suave cursor-pointer"
                    style={{ width: '9rem', height: '9rem', opacity: borrada ? 0.35 : 1 }}
                    onClick={() => !borrada && setFotoAmpliada(url)}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFotosParaBorrar((prev) => (borrada ? prev.filter((p) => p !== f.storage_path) : [...prev, f.storage_path]));
                      }}
                      className="btn-c btn-rojo absolute"
                      style={{ top: 4, right: 4, width: '1.7rem', height: '1.7rem', borderRadius: 9999, padding: 0, fontSize: '0.75rem' }}
                    >
                      ✕
                    </button>
                  </div>
                );
              })}

              {fotosPendientes.map((a, idx) => (
                <div
                  key={`p-${idx}`}
                  className="relative rounded-xl overflow-hidden bg-suave cursor-pointer"
                  style={{ width: '9rem', height: '9rem' }}
                  onClick={() => setFotoAmpliada(a.url)}
                >
                  <img src={a.url} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      quitarFotoPendiente(idx);
                    }}
                    className="btn-c btn-rojo absolute"
                    style={{ top: 4, right: 4, width: '1.7rem', height: '1.7rem', borderRadius: 9999, padding: 0, fontSize: '0.75rem' }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <input
              ref={inputFotosRef}
              type="file"
              accept="image/*"
              multiple
              onChange={agregarFotos}
              style={{ display: 'none' }}
            />
            <button type="button" className="btn-c w-full" style={{ height: '2.9rem', fontSize: '0.9rem' }} onClick={() => inputFotosRef.current?.click()}>
              + AGREGAR FOTO
            </button>
          </div>

          {/* Botones */}
          <div className="grid grid-cols-2 gap-3 mt-1">
            <button type="button" className="btn-c" style={{ height: '3.2rem', fontSize: '1rem' }} onClick={onCerrar}>
              CANCELAR
            </button>
            <button
              type="button"
              className="btn-c btn-rojo"
              style={{ height: '3.2rem', fontSize: '1rem' }}
              onClick={guardarCambios}
              disabled={guardando}
            >
              {guardando ? 'GUARDANDO…' : 'GUARDAR'}
            </button>
          </div>

          <button
            type="button"
            className="w-full texto-cancelar"
            style={{ height: '2.6rem', fontSize: '0.85rem', fontWeight: 800, background: 'none', border: 'none', cursor: 'pointer' }}
            onClick={borrarRegistroCompleto}
          >
            ELIMINAR REGISTRO
          </button>
        </div>
      )}
    </Modal>

    {/* Foto ampliada, con una X roja para cerrar */}
    {fotoAmpliada && (
      <Modal abierto onCerrar={() => setFotoAmpliada(null)} ancho="36rem">
        <div className="relative">
          <img
            src={fotoAmpliada}
            alt=""
            className="w-full rounded-xl"
            style={{ maxHeight: '70dvh', objectFit: 'contain', background: 'var(--tarjeta-suave)' }}
          />
          <button
            type="button"
            onClick={() => setFotoAmpliada(null)}
            title="Cerrar"
            className="btn-c btn-rojo absolute"
            style={{ top: 8, right: 8, width: '2.4rem', height: '2.4rem', borderRadius: 9999, padding: 0, fontSize: '0.9rem' }}
          >
            ✕
          </button>
        </div>
      </Modal>
    )}
    </>
  );
}