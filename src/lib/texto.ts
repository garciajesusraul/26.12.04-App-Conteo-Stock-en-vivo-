/**
 * Normalización de códigos (una sola fuente de verdad, igual que fn_norm_codigo en SQL).
 * - mayúsculas
 * - sin acentos ni símbolos (guion incluido)
 * - un solo espacio entre palabras
 * - máximo 30 caracteres
 */
export function normalizarCodigo(txt: string): string {
  return (txt ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // saca tildes
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '') // saca guion y símbolos
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30);
}

export const claveCodigo = (txt: string) => normalizarCodigo(txt).replace(/ /g, '');

/** Dos dígitos: 3 -> "03". */
export const dosDigitos = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(Number(n)) ? '--' : String(n).padStart(2, '0');

/** Industria según la línea: 1 = original (IJ), 2 = alternativa (AL). */
export const industriaDeLinea = (linea: number | null | undefined) => (Number(linea) === 2 ? 'AL' : 'IJ');

/** Texto corto de la ubicación: "B-03-07". Las ubicaciones viejas se muestran como antes. */
export function ubicacionTexto(r: {
  sector: string;
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: string | null;
}): string {
  if (r.sector === 'ESCOBILLAS') {
    return `ESCOBILLAS${r.posicion ? ' · ' + r.posicion : ''}`;
  }
  if (r.sector === 'E' && r.casillero !== null) {
    return `E · FILA ${r.fila ?? '-'} · CASILLERO ${r.casillero}`;
  }
  if (r.columna === null || r.fila === null) {
    return `SECTOR ${r.sector}`;
  }
  return `${r.sector}-${dosDigitos(r.columna)}-${dosDigitos(r.fila)}`;
}

/**
 * Supabase devuelve fechas con zona (2026-12-01T12:14:56+00:00), pero las sumas
 * guardan con Z al final. Si ya trae zona NO hay que agregarle otra Z.
 */
function fechaDesdeISO(iso: string): Date | null {
  if (!iso) return null;
  const texto = String(iso).trim();
  const yaTieneZona = /(?:Z|[+-]\d{2}:\d{2})$/i.test(texto);
  const d = new Date(yaTieneZona ? texto : texto + 'Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatoFecha(iso: string): string {
  const d = fechaDesdeISO(iso);
  if (!d) return '';
  return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function soloFecha(iso: string): string {
  const d = fechaDesdeISO(iso);
  if (!d) return '';
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function soloHora(iso: string): string {
  const d = fechaDesdeISO(iso);
  if (!d) return '';
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}
