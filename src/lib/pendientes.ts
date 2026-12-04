/**
 * Guardado sin internet.
 *
 * Si el celular se queda sin señal, lo que se carga se guarda ACA (en el celular)
 * y se sube solo a Supabase cuando vuelve la conexión.
 *
 * Se guarda en localStorage. Las fotos van en base64 dentro del mismo registro,
 * así que no se pierde nada. Para no llenar la memoria, se avisa si se llena.
 */

const LS_PENDIENTES = 'stock_pendientes_v1';

export interface PendienteConteo {
  tipo: 'conteo';
  id: string;
  usuario: string;
  codigo: string;
  cantidad: number;
  sector: string;
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: string | null;
  linea: number;
  descripcion_auto: string | null;
  descripcion_manual: string | null;
  tiene_sustitucion: boolean;
  /** Fotos en base64, con el nombre con el que se van a subir. */
  fotos: Array<{ nombre: string; base64: string }>;
  guardado_en: string;
}

export interface PendienteMovimiento {
  tipo: 'movimiento';
  id: string;
  movimiento: 'SALIDA' | 'DEVOLUCION' | 'INGRESO';
  codigo: string;
  cantidad: number;
  descripcion_auto: string | null;
  descripcion_manual: string | null;
  quien_retira: string | null;
  usuario: string;
  nota: string | null;
  guardado_en: string;
}

export type Pendiente = PendienteConteo | PendienteMovimiento;

/** Convierte un archivo de la cámara en base64 (para poder guardarlo en el celular). */
export function archivoABase64(archivo: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => {
      const resultado = String(lector.result ?? '');
      // Se queda con la parte de base64 (sin el "data:image/jpeg;base64," de adelante)
      resolver(resultado.includes(',') ? resultado.split(',')[1] : resultado);
    };
    lector.onerror = () => rechazar(lector.error);
    lector.readAsDataURL(archivo);
  });
}

/** Convierte el base64 guardado en un archivo otra vez, para poder subirlo. */
function base64AArchivo(base64: string, nombre: string): File {
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new File([bytes], nombre, { type: 'image/jpeg' });
}

export function hayInternet(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function leerPendientes(): Pendiente[] {
  try {
    const txt = localStorage.getItem(LS_PENDIENTES);
    if (!txt) return [];
    const lista = JSON.parse(txt);
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function escribirPendientes(lista: Pendiente[]): boolean {
  try {
    localStorage.setItem(LS_PENDIENTES, JSON.stringify(lista));
    return true;
  } catch {
    // Se llenó la memoria del celular
    return false;
  }
}

/** Agrega algo a la cola. Devuelve false si no entró (memoria llena). */
export function agregarPendiente(p: Pendiente): boolean {
  const lista = leerPendientes();
  lista.push(p);
  return escribirPendientes(lista);
}

export function quitarPendiente(id: string) {
  escribirPendientes(leerPendientes().filter((p) => p.id !== id));
}

export function cuantosPendientes(): number {
  return leerPendientes().length;
}

/**
 * Sube todo lo que quedó guardado en el celular.
 * Devuelve cuántos se subieron y si alguno falló.
 */
export async function subirPendientes(): Promise<{ subidos: number; fallaron: number }> {
  const lista = leerPendientes();
  let subidos = 0;
  let fallaron = 0;

  for (const p of lista) {
    try {
      if (p.tipo === 'conteo') {
        const { guardarConteo } = await import('./api');
        const { subirFoto } = await import('./fotos');
        const registro = await guardarConteo({
          usuario: p.usuario,
          codigo: p.codigo,
          cantidad: p.cantidad,
          sector: p.sector as any,
          columna: p.columna,
          fila: p.fila,
          casillero: p.casillero,
          posicion: p.posicion as any,
          linea: p.linea ?? 1,
          descripcion_auto: p.descripcion_auto,
          descripcion_manual: p.descripcion_manual,
          tiene_sustitucion: p.tiene_sustitucion,
          sumar_a: null,
        });
        for (let i = 0; i < p.fotos.length; i++) {
          const archivo = base64AArchivo(p.fotos[i].base64, p.fotos[i].nombre);
          await subirFoto(registro.id, archivo, i);
        }
      } else {
        const { guardarMovimiento } = await import('./retiros');
        await guardarMovimiento({
          tipo: p.movimiento,
          codigo: p.codigo,
          cantidad: p.cantidad,
          descripcion_auto: p.descripcion_auto,
          descripcion_manual: p.descripcion_manual,
          quien_retira: p.quien_retira,
          usuario: p.usuario,
          nota: p.nota,
        });
      }
      quitarPendiente(p.id);
      subidos++;
    } catch {
      // Si falla uno, se queda en la cola y se prueba la próxima
      fallaron++;
    }
  }

  return { subidos, fallaron };
}