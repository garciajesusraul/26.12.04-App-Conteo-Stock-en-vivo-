import { Modal } from './Modal';
import { ubicacionTexto, industriaDeLinea } from '../lib/texto';

export interface AvisoDuplicadoProps {
  abierto: boolean;
  duplicado: {
    codigo: string;
    descripcion_auto: string | null;
    cantidad: number;
    sector: string;
    columna: number | null;
    fila: number | null;
    casillero: number | null;
    posicion: string | null;
    linea?: number;
    usuario: string;
    creado_en: string;
    fotos: number;
  };
  cantidadNueva: number;
  onSumar: () => void;
  onCancelar: () => void;
  onCerrar: () => void;
}

export function AvisoDuplicado({
  abierto,
  duplicado,
  cantidadNueva,
  onSumar,
  onCancelar,
  onCerrar,
}: AvisoDuplicadoProps) {
  if (!abierto) return null;

  const ubicacion = ubicacionTexto(duplicado);

  const linea = (titulo: string, valor: string) => (
    <div className="flex items-center justify-between gap-3" style={{ padding: '0.35rem 0' }}>
      <span className="text-sm texto-sec" style={{ fontWeight: 600 }}>
        {titulo}
      </span>
      <span className="text-sm texto" style={{ fontWeight: 700, textAlign: 'right' }}>
        {valor}
      </span>
    </div>
  );

  return (
    <Modal abierto titulo="Este artículo ya está cargado" onCerrar={onCerrar} ancho="27rem">
      {/* Artículo */}
      <div
        className="p-3 mb-3 rounded-xl"
        style={{ background: 'var(--tarjeta-suave)', border: '1px solid var(--borde)' }}
      >
        <div style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontWeight: 800, fontSize: '1.15rem', color: 'var(--texto)' }}>
          {duplicado.codigo}
        </div>
        {duplicado.descripcion_auto && (
          <div className="text-sm texto-medio mt-1" style={{ fontWeight: 600 }}>
            {duplicado.descripcion_auto}
          </div>
        )}
      </div>

      {/* Datos del registro anterior */}
      <div className="flex flex-col" style={{ borderBottom: '1px solid var(--borde)', paddingBottom: '0.5rem' }}>
        {linea('Cantidad actual', String(duplicado.cantidad))}
        {linea('Línea', `${duplicado.linea ?? 1} · ${industriaDeLinea(duplicado.linea)}`)}
        {linea('Ubicación', ubicacion)}
        {linea('Lo cargó', duplicado.usuario)}
        {linea('Fecha', duplicado.creado_en)}
        {linea('Fotos', String(duplicado.fotos))}
      </div>

      {/* Pregunta y botones */}
      <div className="mt-3">
        <p className="text-sm texto mb-3" style={{ fontWeight: 700, textAlign: 'center' }}>
          ¿Sumar {cantidadNueva} unidad(es) al registro existente?
        </p>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-c btn-rojo" style={{ height: '3.2rem', fontSize: '1rem' }} onClick={onSumar}>
            SUMAR {cantidadNueva}
          </button>
          <button type="button" className="btn-c" style={{ height: '3.2rem', fontSize: '1rem' }} onClick={onCancelar}>
            CANCELAR
          </button>
        </div>
      </div>
    </Modal>
  );
}