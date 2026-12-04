export interface Registro {
  id: string;
  usuario: string;
  codigo: string;
  codigo_key: string;
  es_vacio: boolean;
  descripcion_auto: string | null;
  descripcion_manual: string | null;
  cantidad: number;
  cantidad_inicial: number;
  sumas: Array<{ cantidad: number; usuario: string; fecha: string }>;
  sector: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'ESCOBILLAS';
  columna: number | null;
  fila: number | null;
  casillero: number | null;
  posicion: 'I' | 'C' | 'D' | null;
  /** 1 = repuesto original (industria IJ), 2 = repuesto alternativo (industria AL). */
  linea: 1 | 2;
  tiene_sustitucion: boolean;
  creado_en: string;
  actualizado_en: string;
  fotos?: Array<{ id: string; storage_path: string; orden: number }>;
}

export interface Foto {
  id: string;
  registro_id: string;
  storage_path: string;
  orden: number;
  creado_en: string;
}

export interface Usuario {
  id: string;
  nombre: string;
}

export type Sector = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'ESCOBILLAS';
