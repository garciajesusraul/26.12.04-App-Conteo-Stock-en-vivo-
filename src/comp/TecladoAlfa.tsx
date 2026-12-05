import { useCallback, useEffect } from 'react';

export interface TecladoAlfaProps {
  valor: string;
  onCambio: (valor: string) => void;
  onListo: () => void;
  abierto: boolean;
}

const NUMEROS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const FILA_Q = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const FILA_A = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'];
const FILA_Z = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];

/** Teclado alfanumérico propio, tipo qwerty de celular. Acepta teclado físico de la PC. */
export function TecladoAlfa({ valor, onCambio, onListo, abierto }: TecladoAlfaProps) {
  const agregar = useCallback(
    (c: string) => {
      if (valor.length >= 30) return;
      onCambio(valor + c);
    },
    [valor, onCambio]
  );
  const borrar = useCallback(() => onCambio(valor.slice(0, -1)), [valor, onCambio]);
  const limpiar = useCallback(() => onCambio(''), [onCambio]);

  useEffect(() => {
    const manejar = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        onListo();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        borrar();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        agregar(' ');
        return;
      }
      const t = e.key.toUpperCase();
      if (/^[A-Z0-9Ñ]$/.test(t)) {
        e.preventDefault();
        agregar(t);
      }
    };
    document.addEventListener('keydown', manejar);
    return () => document.removeEventListener('keydown', manejar);
  }, [agregar, borrar, onListo]);

  if (!abierto) return null;

  return (
    <div className="teclado-pantalla">
      <div className="teclado-caja">
        {/* ─── Visor ─── */}
        <div className="p-3" style={{ borderBottom: '1px solid var(--borde)' }}>
          <div
            className="w-full rounded-xl flex items-center px-3"
            style={{
              minHeight: '4.2rem',
              background: 'var(--tarjeta)',
              border: '2px solid var(--rojo)',
              color: 'var(--texto)',
              fontSize: '2rem',
              fontWeight: 800,
              fontFamily: 'ui-monospace, Menlo, monospace',
              wordBreak: 'break-all',
            }}
          >
            {valor || <span style={{ color: 'var(--placeholder)', fontWeight: 500, fontSize: '1.2rem' }}>Escribí acá…</span>}
          </div>
          <div
            className="mt-2"
            style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--texto-medio)', lineHeight: 1.2 }}
          >
            Sin guiones ni símbolos
          </div>
        </div>

        {/* ─── Teclas ─── */}
        <div className="flex-1 overflow-y-auto p-2">
          {/* Números: 1-4, 5-9, 0 (más grandes) */}
          <div className="grid grid-cols-4 gap-1 mb-2">
            {NUMEROS.slice(0, 4).map((n) => (
              <button key={n} type="button" className="tecla-q num" onClick={() => agregar(n)}>
                {n}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1 mb-2">
            {NUMEROS.slice(4, 8).map((n) => (
              <button key={n} type="button" className="tecla-q num" onClick={() => agregar(n)}>
                {n}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1 mb-2">
            <span />
            <button type="button" className="tecla-q num" onClick={() => agregar('9')}>
              9
            </button>
            <button type="button" className="tecla-q num" onClick={() => agregar('0')}>
              0
            </button>
            <span />
          </div>

          {/* qwerty */}
          <div className="grid grid-cols-10 gap-1 mb-1">
            {FILA_Q.map((l) => (
              <button key={l} type="button" className="tecla-q" onClick={() => agregar(l)}>
                {l}
              </button>
            ))}
          </div>

          {/* asdf + Ñ (todo en una fila) */}
          <div className="grid grid-cols-10 gap-1 mb-1">
            {FILA_A.map((l) => (
              <button key={l} type="button" className="tecla-q" onClick={() => agregar(l)}>
                {l}
              </button>
            ))}
          </div>

          {/* zxcv */}
          <div className="flex gap-1 mb-1">
            {FILA_Z.map((l) => (
              <button
                key={l}
                type="button"
                className="tecla-q"
                style={{ flex: 1 }}
                onClick={() => agregar(l)}
              >
                {l}
              </button>
            ))}
          </div>

          {/* limpiar + espacio + borrar */}
          <div className="flex gap-1">
            <button
              type="button"
              className="tecla-q accion"
              style={{ flex: 1 }}
              onClick={limpiar}
              title="Limpiar todo"
            >
              LIMPIAR
            </button>
            <button
              type="button"
              className="tecla-q espacio"
              style={{ flex: 3 }}
              onClick={() => agregar(' ')}
              title="Espacio"
            >
              ESPACIO
            </button>
            <button
              type="button"
              className="tecla-q borrar"
              style={{ flex: 1 }}
              onClick={borrar}
              title="Borrar"
            >
              ⌫
            </button>
          </div>
        </div>

        {/* ─── Listo ─── */}
        <div className="p-2 pt-0">
          <button
            type="button"
            className="btn-c btn-rojo w-full"
            style={{ height: '3.4rem', fontSize: '1.15rem' }}
            onClick={onListo}
          >
            LISTO
          </button>
        </div>
      </div>
    </div>
  );
}
