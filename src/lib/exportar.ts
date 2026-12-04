import type { Registro } from './tipos';
import { SUPABASE_URL } from './supabase';
import { soloFecha, soloHora, ubicacionTexto, industriaDeLinea } from './texto';
import { listarMovimientos, resumenStock, type Movimiento, type FilaStock } from './retiros';
import { supabase } from './supabase';

export interface FilaExcel {
  fecha: string;
  hora: string;
  usuario: string;
  codigo: string;
  descripcion_auto: string;
  descripcion_manual: string;
  cantidad: number;
  cantidad_inicial: number;
  sumado: number;
  detalle_sumas: string;
  sector: string;
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: string | null;
  linea: number;
  industria: string;
  ubicacion: string;
  sustitucion: string;
  cant_fotos: number;
  _fotosPaths: string[];
}

/** Cantidad de columnas de foto: la mayor cantidad de fotos de un artículo (mínimo 6). */
function columnasDeFotos(registros: Registro[]): number {
  let max = 6;
  for (const r of registros) {
    const n = (r.fotos ?? []).length;
    if (n > max) max = n;
  }
  return max;
}

/** Hoja "Conteo": la de siempre, con las fotos adentro. */
async function hojaConteo(wb: any, registros: Registro[]) {
  const numFotos = columnasDeFotos(registros);

  const filas: FilaExcel[] = registros.map((r) => {
    const sumas = r.sumas ?? [];
    const totalSumado = sumas.reduce((acc, s) => acc + (s.cantidad || 0), 0);
    const detalle = sumas
      .map((s) => `+${s.cantidad} ${s.usuario} ${soloFecha(s.fecha)} ${soloHora(s.fecha)}`)
      .join(' · ');
    return {
      fecha: soloFecha(r.creado_en),
      hora: soloHora(r.creado_en),
      usuario: r.usuario,
      codigo: r.codigo,
      descripcion_auto: r.descripcion_auto ?? '',
      descripcion_manual: r.descripcion_manual ?? '',
      cantidad: r.cantidad,
      cantidad_inicial: r.cantidad_inicial,
      sumado: totalSumado,
      detalle_sumas: detalle,
      sector: r.sector === 'ESCOBILLAS' ? 'SECTOR ESCOBILLAS' : r.casillero !== null ? `SECTOR ${r.sector} (CLIPS)` : `SECTOR ${r.sector}`,
      columna: r.columna,
      fila: r.fila,
      casillero: r.casillero,
      posicion: r.posicion ?? '',
      linea: r.linea ?? 1,
      industria: industriaDeLinea(r.linea),
      ubicacion: ubicacionTexto(r),
      sustitucion: r.tiene_sustitucion ? 'SI' : 'NO',
      cant_fotos: (r.fotos ?? []).length,
      _fotosPaths: ((r.fotos ?? []) as Array<{ storage_path: string }>).map((f) => f.storage_path),
    };
  });

  const ws = wb.addWorksheet('Conteo');
  ws.properties.defaultColWidth = 14;
  ws.views = [{ freezePanes: 'A2' }];

  const headersBase = [
    'FECHA', 'HORA', 'USUARIO', 'CODIGO', 'DESCRIPCION AUTOMATICA', 'DESCRIPCION MANUAL',
    'CANTIDAD', 'CANTIDAD INICIAL', 'SUMADO', 'DETALLE DE SUMAS', 'SECTOR', 'COLUMNA',
    'FILA', 'CASILLERO', 'POSICION', 'LINEA', 'INDUSTRIA', 'UBICACION', 'SUSTITUCION',
  ];
  const headersFotos = Array.from({ length: numFotos }, (_, i) => `FOTO ${i + 1}`);
  const headers1 = [...headersBase, 'CANT. FOTOS', ...headersFotos];

  ws.addRow(headers1);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1565C0' } };
  ws.getRow(1).alignment = { horizontal: 'center', vertical: 'center' };
  ws.getRow(1).height = 24;

  const anchosBase = [12, 10, 14, 16, 22, 22, 10, 12, 8, 30, 14, 9, 8, 11, 10, 7, 10, 14, 12];
  headers1.forEach((_, i) => {
    ws.getColumn(i + 1).width = i < anchosBase.length ? anchosBase[i] : i === anchosBase.length ? 11 : 13;
  });

  const colPrimeraFoto = headersBase.length + 1;

  let filaExcel = 2;
  for (const f of filas) {
    const row = ws.addRow([
      f.fecha, f.hora, f.usuario, f.codigo, f.descripcion_auto, f.descripcion_manual,
      f.cantidad, f.cantidad_inicial, f.sumado, f.detalle_sumas, f.sector, f.columna ?? '',
      f.fila ?? '', f.casillero ?? '', f.posicion ?? '', f.linea, f.industria, f.ubicacion, f.sustitucion,
      f.cant_fotos,
      ...Array.from({ length: numFotos }, () => ''),
    ]);
    row.height = 70;

    // Una imagen por foto, dentro de su celda (sin texto de ruta)
    for (let i = 0; i < f._fotosPaths.length; i++) {
      const url = `${SUPABASE_URL}/storage/v1/object/public/fotos/${f._fotosPaths[i]}`;
      try {
        const resp = await fetch(url);
        if (!resp.ok) continue;
        const ab = await resp.arrayBuffer();
        const imageId = wb.addImage({
          buffer: new Uint8Array(ab),
          extension: 'jpeg',
        } as any);
        ws.addImage(imageId, {
          tl: { col: colPrimeraFoto + i, row: filaExcel - 1 },
          ext: { width: 78, height: 78 },
          editAs: 'oneCell',
        } as any);
      } catch {
        // si falla una foto, esa celda queda vacía pero el Excel sigue
      }
    }
    filaExcel++;
  }
}

/** Hoja "Stock al día": una línea por artículo, con el renglón CONTROL arriba. */
function hojaStockAlDia(wb: any, filas: FilaStock[], movimientos: Movimiento[], ingresosSinCatalogo: number) {
  const ws = wb.addWorksheet('Stock al día');
  ws.views = [{ freezePanes: 'A4' }];

  const unidadesTotales = filas.reduce((acc, f) => acc + f.stock_actual, 0);
  const enNegativo = filas.filter((f) => f.stock_actual < 0).length;
  const anulados = movimientos.filter((m) => m.anulado).length;

  // ---- Renglón CONTROL ----
  ws.addRow([
    'CONTROL',
    `Unidades totales: ${unidadesTotales}`,
    `Artículos en negativo: ${enNegativo}`,
    `Ingresos sin código en catálogo: ${ingresosSinCatalogo}`,
    `Movimientos: ${movimientos.length}`,
    `Movimientos anulados: ${anulados}`,
  ]);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE4002B' } };
  ws.getRow(1).height = 20;

  ws.addRow([`Stock al día · ${new Date().toLocaleString('es-AR')}`]);
  ws.getRow(2).font = { bold: true, italic: true };

  const headers = [
    'CODIGO', 'DESCRIPCION', 'DONDE ESTA', 'CONTADO', 'INGRESOS', 'DEVOLUCIONES', 'SALIDAS', 'STOCK ACTUAL',
  ];
  ws.addRow(headers);
  ws.getRow(3).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1565C0' } };
  ws.getRow(3).alignment = { horizontal: 'center', vertical: 'center' };
  ws.getRow(3).height = 24;

  const anchos = [16, 34, 30, 10, 10, 14, 10, 14];
  headers.forEach((_, i) => {
    ws.getColumn(i + 1).width = anchos[i] ?? 12;
  });

  for (const f of filas) {
    const row = ws.addRow([
      f.codigo,
      f.descripcion ?? '',
      f.donde_esta ?? '',
      f.contado,
      f.ingresos,
      f.devoluciones,
      f.salidas,
      f.stock_actual,
    ]);
    // En rojo: quedó en negativo, o se movió sin estar nunca en el conteo
    const negativo = f.stock_actual < 0;
    const sinConteo = f.contado === 0 && (f.salidas > 0 || f.devoluciones > 0 || f.ingresos > 0);
    if (negativo || sinConteo) {
      row.getCell(1).font = { bold: true, color: { argb: 'FFE4002B' } };
      row.getCell(8).font = { bold: true, color: { argb: 'FFE4002B' } };
      if (!f.descripcion) row.getCell(2).value = 'NO ESTÁ EN EL CATÁLOGO';
    }
  }
}

/** Hoja "MOVIMIENTOS": todos los retiros, devoluciones e ingresos. */
function hojaMovimientos(wb: any, movimientos: Movimiento[]) {
  const ws = wb.addWorksheet('MOVIMIENTOS');
  ws.views = [{ freezePanes: 'A2' }];

  const headers = [
    'FECHA', 'HORA', 'TIPO', 'CODIGO', 'DESCRIPCION AUTOMATICA', 'DESCRIPCION MANUAL',
    'CANTIDAD', 'QUEDA', 'QUIEN RETIRA', 'QUIEN CARGO', 'ANULADO', 'ANULADO POR', 'NOTA',
  ];
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1565C0' } };
  ws.getRow(1).alignment = { horizontal: 'center', vertical: 'center' };
  ws.getRow(1).height = 24;

  const anchos = [12, 10, 14, 16, 26, 26, 10, 10, 18, 16, 10, 16, 24];
  headers.forEach((_, i) => {
    ws.getColumn(i + 1).width = anchos[i] ?? 12;
  });

  for (const m of movimientos) {
    const row = ws.addRow([
      soloFecha(m.creado_en),
      soloHora(m.creado_en),
      m.tipo,
      m.codigo,
      m.descripcion_auto ?? '',
      m.descripcion_manual ?? '',
      m.cantidad,
      m.stock_despues ?? '',
      m.quien_retira ?? '',
      m.usuario,
      m.anulado ? 'SI' : 'NO',
      m.anulado_por ?? '',
      m.nota ?? '',
    ]);
    if (m.anulado) {
      row.font = { strike: true, color: { argb: 'FF8A94A6' } };
    }
  }
}

/** Excel de siempre (solo la hoja Conteo, con fotos). */
export async function generarExcelConFotos(registros: Registro[]): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  wb.creator = '26.11 APP CONTEO STOCK';
  wb.lastModifiedBy = '26.11 APP CONTEO STOCK';
  wb.created = new Date();
  wb.modified = new Date();

  await hojaConteo(wb, registros);

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Excel completo: Stock al día + MOVIMIENTOS + Conteo (con fotos). */
export async function generarExcelStock(registros: Registro[]): Promise<Blob> {
  const wb = new ExcelJS.Workbook();
  wb.creator = '26.11 APP CONTEO STOCK';
  wb.lastModifiedBy = '26.11 APP CONTEO STOCK';
  wb.created = new Date();
  wb.modified = new Date();

  // 1. Stock al día (los datos se piden a la base)
  let filasStock: FilaStock[] = [];
  let movimientos: Movimiento[] = [];
  let ingresosSinCatalogo = 0;
  try {
    filasStock = await resumenStock();
  } catch {
    // si falla, la hoja queda vacía y el Excel sigue
  }
  try {
    const { movimientos: lista } = await listarMovimientos({ limite: 1000 });
    movimientos = lista;
    // Cuántos ingresos tienen un código que no está en el catálogo
    const claves = [...new Set(movimientos.filter((m) => m.tipo === 'INGRESO').map((m) => m.codigo_key))];
    if (claves.length > 0) {
      const { data } = await (supabase as any)
        .from('articulos')
        .select('codigo_key')
        .in('codigo_key', claves.slice(0, 500));
      const existen = new Set((data ?? []).map((a: any) => a.codigo_key));
      ingresosSinCatalogo = claves.filter((c) => !existen.has(c)).length;
    }
  } catch {
    // si falla, el control queda en 0
  }

  hojaStockAlDia(wb, filasStock, movimientos, ingresosSinCatalogo);
  hojaMovimientos(wb, movimientos);
  await hojaConteo(wb, registros);

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Abre la hoja de compartir del celular con el Excel adjunto. Devuelve true si se pudo. */
export async function compartirArchivo(blob: Blob, nombre: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !(navigator as any).share) return false;
  try {
    const archivo = new File([blob], nombre, { type: blob.type });
    await (navigator as any).share({ files: [archivo], title: 'Conteo Stock', text: 'Conteo de stock' });
    return true;
  } catch {
    return false;
  }
}

/** Exportar a Excel: siempre descarga el archivo al celular. */
export async function compartirExcel(blob: Blob, nombre: string): Promise<void> {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}