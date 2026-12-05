/**
 * Datos para la pantalla "en vivo" (Fase 4).
 * No crea tablas nuevas: usa registros.sumas (jsonb) y registros.actualizado_en.
 */

import { supabase } from './supabase';
import { claveCodigo, industriaDeLinea, ubicacionTexto } from './texto';

export interface RegistroEnVivo {
  id: string;
  usuario: string;
  codigo: string;
  codigo_key?: string | null;
  descripcion_auto: string | null;
  descripcion_manual: string | null;
  cantidad: number;
  cantidad_inicial: number;
  sumas: Array<{ cantidad: number; usuario: string; fecha: string }>;
  sector: string;
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: string | null;
  linea: number | null;
  creado_en: string;
  actualizado_en: string;
}

export interface SumaReciente {
  id: string;
  usuario: string;
  cantidad: number;
  fecha: string;
  codigo: string;
  descripcion: string;
  ubicacion: string;
}

export interface ArticuloSumado {
  key: string;
  codigo: string;
  descripcion: string;
  total: number;
  veces: number;
  quienes: string;
}

const CAMPOS =
  'id,usuario,codigo,codigo_key,descripcion_auto,descripcion_manual,cantidad,cantidad_inicial,sumas,sector,columna,fila,casillero,posicion,linea,creado_en,actualizado_en';

const MAX_REGISTROS = 4000;

function normalizar(r: any): RegistroEnVivo {
  const sumas = Array.isArray(r?.sumas)
    ? r.sumas
        .filter((s: any) => s && Number(s.cantidad) > 0)
        .map((s: any) => ({
          cantidad: Number(s.cantidad) || 0,
          usuario: String(s.usuario ?? '').trim(),
          fecha: String(s.fecha ?? ''),
        }))
    : [];
  return {
    id: String(r.id),
    usuario: String(r.usuario ?? ''),
    codigo: String(r.codigo ?? ''),
    codigo_key: r.codigo_key ?? null,
    descripcion_auto: r.descripcion_auto ?? null,
    descripcion_manual: r.descripcion_manual ?? null,
    cantidad: Number(r.cantidad) || 0,
    cantidad_inicial: Number(r.cantidad_inicial) || 0,
    sumas,
    sector: String(r.sector ?? ''),
    columna: r.columna ?? null,
    fila: r.fila ?? null,
    casillero: r.casillero ?? null,
    posicion: r.posicion ?? null,
    linea: r.linea ?? null,
    creado_en: String(r.creado_en ?? ''),
    actualizado_en: String(r.actualizado_en ?? ''),
  };
}

const SIN_TILDES = (t: string) =>
  (t ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Fecha de una suma (las guarda el SQL como ISO con Z, sin zona hay que agregarla). */
export function fechaDeSuma(iso: string): Date | null {
  if (!iso) return null;
  const texto = String(iso).trim();
  const conZona = /(?:Z|[+-]\d{2}:\d{2})$/i.test(texto);
  const d = new Date(conZona ? texto : texto + 'Z');
  return Number.isNaN(d.getTime()) ? null : d;
}

export function descripcionDe(r: RegistroEnVivo): string {
  return r.descripcion_manual || r.descripcion_auto || '';
}

export function ubicacionDe(r: RegistroEnVivo): string {
  return ubicacionTexto({
    sector: r.sector,
    columna: r.columna,
    fila: r.fila,
    casillero: r.casillero,
    posicion: r.posicion,
  });
}

export function industriaDe(r: RegistroEnVivo): string {
  return industriaDeLinea(r.linea);
}

/** Clave del artículo, tolerando registros viejos sin codigo_key. */
export function keyArticulo(r: RegistroEnVivo): string {
  return r.codigo_key || claveCodigo(r.codigo) || r.codigo.toUpperCase();
}

/** Carga completa (se usa al entrar y cada 60 segundos para detectar borrados). */
export async function cargarTodoEnVivo(): Promise<RegistroEnVivo[]> {
  const todos: RegistroEnVivo[] = [];
  let offset = 0;
  const paso = 500;
  while (todos.length < MAX_REGISTROS) {
    const { data, error } = await (supabase as any)
      .from('registros')
      .select(CAMPOS)
      .order('creado_en', { ascending: false })
      .range(offset, offset + paso - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    todos.push(...(data as any[]).map(normalizar));
    if (data.length < paso) break;
    offset += paso;
  }
  return todos;
}

/** Solo lo que cambió desde la última consulta (cada 3 segundos). */
export async function cargarCambiosDesde(desdeISO: string): Promise<RegistroEnVivo[]> {
  const { data, error } = await (supabase as any)
    .from('registros')
    .select(CAMPOS)
    .gt('actualizado_en', desdeISO)
    .order('actualizado_en', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map(normalizar);
}

/** Stock total por artículo (suma de todas sus cantidades en todo el conteo). */
export function stockTotales(registros: RegistroEnVivo[]): Map<string, number> {
  const totales = new Map<string, number>();
  for (const r of registros) {
    const key = keyArticulo(r);
    totales.set(key, (totales.get(key) ?? 0) + r.cantidad);
  }
  return totales;
}

/** Últimas sumas, la más nueva primero. Cada suma lleva el artículo al que se sumó. */
export function ultimasSumas(registros: RegistroEnVivo[], tope = 20): SumaReciente[] {
  const salida: SumaReciente[] = [];
  for (const r of registros) {
    r.sumas.forEach((s, i) => {
      salida.push({
        id: `${r.id}-${i}`,
        usuario: s.usuario,
        cantidad: s.cantidad,
        fecha: s.fecha,
        codigo: r.codigo,
        descripcion: descripcionDe(r),
        ubicacion: ubicacionDe(r),
      });
    });
  }
  salida.sort((a, b) => {
    const da = fechaDeSuma(a.fecha)?.getTime() ?? 0;
    const db = fechaDeSuma(b.fecha)?.getTime() ?? 0;
    return db - da;
  });
  return salida.slice(0, tope);
}

export function usuariosQueSumaron(registros: RegistroEnVivo[]): string[] {
  const set = new Set<string>();
  for (const r of registros) for (const s of r.sumas) if (s.usuario) set.add(s.usuario);
  return [...set].sort((a, b) => SIN_TILDES(a).localeCompare(SIN_TILDES(b), 'es'));
}

export interface FiltroSumados {
  usuario?: string;
  fecha?: 'hoy' | '7dias' | 'todo';
  ahora?: Date;
}

/** Artículos con sumas, agrupados y con los filtros de usuario/fecha aplicados. */
export function calcularArticulosSumados(
  registros: RegistroEnVivo[],
  filtros: FiltroSumados = {},
): ArticuloSumado[] {
  const { usuario = '', fecha = 'todo', ahora = new Date() } = filtros;
  const uFiltro = SIN_TILDES(usuario);
  const hoy = new Date(ahora);
  hoy.setHours(0, 0, 0, 0);
  const desde7 = new Date(hoy.getTime() - 6 * 24 * 60 * 60 * 1000);

  type Agrupado = { codigo: string; descripcion: string; total: number; veces: number; porUsuario: Map<string, number> };
  const grupos = new Map<string, Agrupado>();

  for (const r of registros) {
    if (r.sumas.length === 0) continue;
    const key = keyArticulo(r);
    for (const s of r.sumas) {
      if (uFiltro && SIN_TILDES(s.usuario) !== uFiltro) continue;
      const d = fechaDeSuma(s.fecha);
      if (!d) continue;
      if (fecha === 'hoy' && d < hoy) continue;
      if (fecha === '7dias' && d < desde7) continue;

      let g = grupos.get(key);
      if (!g) {
        g = { codigo: r.codigo, descripcion: descripcionDe(r), total: 0, veces: 0, porUsuario: new Map() };
        grupos.set(key, g);
      }
      g.total += s.cantidad;
      g.veces += 1;
      g.porUsuario.set(s.usuario, (g.porUsuario.get(s.usuario) ?? 0) + s.cantidad);
    }
  }

  return [...grupos.entries()]
    .map(([key, g]) => ({
      key,
      codigo: g.codigo,
      descripcion: g.descripcion,
      total: g.total,
      veces: g.veces,
      quienes: [...g.porUsuario.entries()]
        .sort((a, b) => b[1] - a[1] || SIN_TILDES(a[0]).localeCompare(SIN_TILDES(b[0]), 'es'))
        .map(([u, c]) => `${u} +${c}`)
        .join(' · '),
    }))
    .sort((a, b) => b.total - a.total || a.codigo.localeCompare(b.codigo));
}
