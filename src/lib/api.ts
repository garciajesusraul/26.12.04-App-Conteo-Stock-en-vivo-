import { supabase } from './supabase';
import type { Registro } from './tipos';

// ---------- Usuarios ----------
export async function listarUsuarios() {
  const { data, error } = await supabase.from('usuarios').select('id, nombre').order('nombre');
  if (error) throw error;
  return (data ?? []).map((u: any) => ({ id: u.id, nombre: u.nombre }));
}

export async function agregarUsuario(nombre: string) {
  const nombreLimpio = nombre.trim();
  if (!nombreLimpio) throw new Error('Nombre vacío');
  const { data, error } = await supabase
    .from('usuarios')
    .insert({ nombre: nombreLimpio })
    .select('id, nombre')
    .single();
  if (error) throw error;
  return { id: data.id, nombre: data.nombre };
}

// ---------- Catálogo ----------
export async function buscarDescripcion(codigo: string) {
  const key = (txt: string) =>
    (txt ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 30)
      .replace(/ /g, '');
  const { data, error } = await supabase
    .from('articulos')
    .select('descripcion')
    .eq('codigo_key', key(codigo))
    .limit(1);
  if (error) throw error;
  if (!data || data.length === 0) return null;
  return data[0].descripcion ?? null;
}

/** Nombre alternativo del listado SpArticulos (tabla nombres_sp). Nunca rompe la pantalla si la tabla no existe todavía. */
export async function buscarDescripcionAlternativa(codigo: string): Promise<string | null> {
  const key = (txt: string) =>
    (txt ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 30)
      .replace(/ /g, '');
  try {
    const { data, error } = await supabase
      .from('nombres_sp')
      .select('nombre')
      .eq('codigo_key', key(codigo))
      .limit(1);
    if (error) return null;
    return data?.[0]?.nombre ?? null;
  } catch {
    return null;
  }
}

/**
 * Nombre alternativo de los artículos TOYAKO (tabla toyako).
 * Son los códigos que terminan con cosas como .T, -TO, -CWK, .TH, etc.
 * Se busca el código tal cual se escribe, porque el Excel ya trae la terminación.
 */
export async function buscarToyako(codigo: string): Promise<string | null> {
  const key = (txt: string) =>
    (txt ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 30)
      .replace(/ /g, '');
  const k = key(codigo);
  if (!k) return null;
  try {
    const { data, error } = await supabase.from('toyako').select('nombre').eq('codigo_key', k).limit(1);
    if (error) return null;
    return data?.[0]?.nombre ?? null;
  } catch {
    return null;
  }
}

// ---------- Sustituciones ----------
export async function tieneSustitucion(codigo: string) {
  const key = (txt: string) =>
    (txt ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 30)
      .replace(/ /g, '');
  const { count, error } = await supabase
    .from('sustituciones')
    .select('*', { head: true, count: 'exact' })
    .eq('codigo_key', key(codigo));
  if (error) throw error;
  return (count ?? 0) > 0;
}

// ---------- Duplicados ----------
export interface Duplicado {
  id: string;
  codigo: string;
  cantidad: number;
  cantidad_inicial: number;
  sector: Registro['sector'];
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: Registro['posicion'];
  linea: number;
  usuario: string;
  creado_en: string;
  fotos: number;
  tiene_sustitucion: boolean;
  descripcion_auto: string | null;
  descripcion_manual: string | null;
}

export async function buscarDuplicado(codigo: string): Promise<Duplicado[]> {
  const { data, error } = await supabase.rpc('fn_buscar_duplicado', { p_codigo: codigo });
  if (error) throw error;
  const arr: Duplicado[] = (data ?? []).map((d: any) => ({
    id: d.id,
    codigo: d.codigo,
    cantidad: d.cantidad,
    cantidad_inicial: d.cantidad_inicial,
    sector: d.sector,
    columna: d.columna ?? null,
    fila: d.fila ?? null,
    casillero: d.casillero ?? null,
    posicion: d.posicion ?? null,
    linea: d.linea ?? 1,
    usuario: d.usuario,
    creado_en: d.creado_en,
    fotos: d.fotos ?? 0,
    tiene_sustitucion: d.tiene_sustitucion ?? false,
    descripcion_auto: d.descripcion_auto ?? null,
    descripcion_manual: d.descripcion_manual ?? null,
  }));
  return arr;
}

/**
 * Busca si el MISMO artículo ya está cargado en el MISMO lugar
 * (mismo sector, columna, fila, casillero, posición y línea).
 * Sirve para avisar antes de guardar: contando, es el error más fácil de hacer.
 */
export async function buscarMismoLugar(params: {
  codigo: string;
  sector: string;
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: string | null;
  linea: number;
}): Promise<Registro | null> {
  const key = (params.codigo ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30)
    .replace(/ /g, '');
  if (!key) return null;

  let q: any = supabase
    .from('registros')
    .select('*')
    .eq('codigo_key', key)
    .eq('es_vacio', false)
    .eq('sector', params.sector)
    .eq('linea', params.linea);

  // Cada sector usa distintas cosas para la ubicación
  if (params.sector === 'E') {
    q = q.eq('fila', params.fila).eq('casillero', params.casillero);
  } else if (params.sector === 'ESCOBILLAS') {
    // Escobillas no tiene columna ni fila: se compara por posición
    if (params.posicion) q = q.eq('posicion', params.posicion);
  } else {
    q = q.eq('columna', params.columna).eq('fila', params.fila);
    if (params.posicion) q = q.eq('posicion', params.posicion);
  }

  const { data, error } = await q.order('creado_en', { ascending: false }).limit(1);
  if (error) return null;
  return (data && data.length > 0 ? (data[0] as Registro) : null);
}

// ---------- Guardar / sumar ----------
export interface GuardarConteoResult extends Registro {}

export async function guardarConteo(params: {
  usuario: string;
  codigo: string;
  cantidad: number;
  sector: Registro['sector'];
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: Registro['posicion'];
  linea: number;
  descripcion_auto: string | null;
  descripcion_manual: string | null;
  tiene_sustitucion: boolean;
  sumar_a: string | null;
}): Promise<GuardarConteoResult> {
  const { data, error } = await supabase.rpc('fn_guardar_conteo', {
    p_usuario: params.usuario,
    p_codigo: params.codigo,
    p_cantidad: params.cantidad,
    p_sector: params.sector,
    p_columna: params.columna,
    p_fila: params.fila,
    p_casillero: params.casillero,
    p_posicion: params.posicion,
    p_descripcion_auto: params.descripcion_auto,
    p_descripcion_manual: params.descripcion_manual,
    p_tiene_sustitucion: params.tiene_sustitucion,
    p_sumar_a: params.sumar_a,
    p_linea: params.linea,
  });
  if (error) throw error;
  return data as GuardarConteoResult;
}

// ---------- Registros (listado para VER) ----------
export async function listarTodosRegistros(): Promise<Registro[]> {
  const todos: Registro[] = [];
  let offset = 0;
  const paso = 500;
  while (true) {
    const { data, error } = await (supabase as any)
      .from('registros')
      .select('*')
      .order('creado_en', { ascending: false })
      .range(offset, offset + paso - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    for (const r of data as any[]) {
      todos.push({ ...r, fotos: [] } as Registro);
    }
    if (data.length < paso) break;
    offset += paso;
  }

  // Traer fotos de todos los registros en una consulta aparte
  try {
    const { data: fotosData, error: fotosError } = await (supabase as any)
      .from('fotos')
      .select('registro_id, storage_path, orden');
    if (!fotosError && fotosData) {
      const fotosPorRegistro: Record<string, any[]> = {};
      for (const f of fotosData as any[]) {
        if (!fotosPorRegistro[f.registro_id]) fotosPorRegistro[f.registro_id] = [];
        fotosPorRegistro[f.registro_id].push(f);
      }
      for (const r of todos) {
        r.fotos = fotosPorRegistro[r.id] ?? [];
      }
    }
  } catch {
    // si falla la carga de fotos, se dejan vacías
  }

  return todos;
}

/** Ordena las fotos por el campo orden (vienen sin ordenar desde PostgREST). */
function ordenarFotos(r: any): Registro {
  const fotos = Array.isArray(r.fotos) ? r.fotos : [];
  fotos.sort((a: any, b: any) => (a.orden ?? 0) - (b.orden ?? 0));
  return { ...r, fotos } as Registro;
}

export async function listarRegistros(params: {
  limite?: number;
  offset?: number;
  buscar?: string;
}) {
  const { limite = 50, offset = 0, buscar = '' } = params;
  const texto = buscar.trim();
  let q: any = (supabase as any).from('registros').select('*, fotos(orden, storage_path)', { count: 'exact' });

  // Sin texto de bqueda se muestran TODOS (antes los registros sin descripcion quedaban afuera)
  if (texto) {
    const b = `%${texto}%`;
    q = q.or(`codigo.ilike.${b},descripcion_auto.ilike.${b},descripcion_manual.ilike.${b}`);
  }

  q = q.order('creado_en', { ascending: false }).range(offset, offset + limite - 1);

  const resultado: any = await q;
  const data = resultado.data;
  const error = resultado.error;
  const count = resultado.count;
  if (error) throw error;

  const registros: Registro[] = (data ?? []).map(ordenarFotos);

  return { registros, total: count ?? 0 };
}

export async function obtenerRegistro(id: string) {
  const { data, error } = await (supabase as any)
    .from('registros')
    .select('*, fotos(orden, storage_path)')
    .eq('id', id)
    .single();
  if (error) throw error;
  if (!data) return null;
  return ordenarFotos(data);
}

export async function actualizarRegistro(id: string, cambios: Partial<Registro>) {
  const { error } = await supabase.from('registros').update(cambios).eq('id', id);
  if (error) throw error;
}

export async function borrarRegistro(id: string, fotoPaths: string[]) {
  if (fotoPaths.length > 0) {
    await supabase.storage.from('fotos').remove(fotoPaths);
  }
  const { error } = await supabase.from('registros').delete().eq('id', id);
  if (error) throw error;
}
