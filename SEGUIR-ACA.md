# SEGUIR ACÁ — Variante "en vivo"

Última actualización: 04/12/2026 · RAUL26
Carpeta original: `C:\Users\Usuario\Desktop\GENERAL\Opencode\26.12.04 App Conteo Stock (en vivo)`
Carpeta en la PC nueva: `F:\2026  OPENCODE\26.12.04    app conteo vivo` (clon de `a8a62f3`, con Fases 4 y 5 ya hechas)
Repo: `https://github.com/garciajesusraul/26.12.04-App-Conteo-Stock-en-vivo-.git`
Base: la misma de siempre (`uwsrekhbcpccutipuwiz`).

---

## 1. Dónde quedamos

| Fase | Estado |
|---|---|
| 0. Arreglo de la contraseña (app de hoy) | ✅ Hecho y publicado |
| 1. Clon + repo nuevo | ✅ Hecho |
| 2. Base: columna `linea`, grilla A–F / 0–15, usuarios Victoria | ✅ `10b-arreglo-sector.sql` corrido y verificado (`F-15-15` línea 2 → 200) |
| 3. Pantalla de carga: LÍNEA 1/2, sectores A–F, 00–15 | ✅ Hecho (sin probar todavía) |
| 4. Pantalla grande de PC (CARGA EN VIVO + ARTÍCULOS SUMADOS) | ✅ Hecho en la PC nueva (`src/lib/envivo.ts` + `src/pantallas/EnVivo.tsx`) |
| 5. Que Victoria y Victoria 2 entren directo a esa pantalla | ✅ Hecho en `src/App.tsx` |

**Base:** `10-variante-schema.sql` corrió (`columna_linea = 1`, `usuarios_victoria = 2`) y `10b-arreglo-sector.sql` ya se corrió: el guardado en `F-15-15` con línea 2 da `200 OK` y sin línea da `200 OK linea=1`. Los registros de prueba se borraron.

---

## 2. Primer paso en la PC nueva (5 minutos)

### 2.1 Traer el proyecto
```bash
git clone https://github.com/garciajesusraul/26.12.04-App-Conteo-Stock-en-vivo-.git "26.12.04 App Conteo Stock (en vivo)"
cd "26.12.04 App Conteo Stock (en vivo)"
npm install
```

### 2.2 Correr el arreglo del sector en Supabase
1. Entrar a **supabase.com/dashboard** → proyecto → **SQL Editor**.
2. Pegar esto y apretar **Run**:

```sql
alter table public.registros drop constraint if exists registros_sector_check;

alter table public.registros add constraint registros_sector_check
  check (sector in ('A', 'B', 'C', 'D', 'E', 'F', 'ESCOBILLAS'));

select count(*) as candado_sector
from pg_constraint
where conrelid = 'public.registros'::regclass
  and conname = 'registros_sector_check';
```

3. Tiene que devolver `candado_sector = 1`.

### 2.3 Probar que la base acepta la grilla nueva
Con el servidor apagado, correr desde la carpeta del proyecto:

```bash
node -e "const B='https://uwsrekhbcpccutipuwiz.supabase.co',K='sb_publishable_g7X-YgQ5ft30MqJwM5MK8w_sIzwlsU2',H={apikey:K,Authorization:'Bearer '+K,'Content-Type':'application/json'};const rpc=(b)=>fetch(B+'/rest/v1/rpc/fn_guardar_conteo',{method:'POST',headers:H,body:JSON.stringify(b)}).then(async r=>({ok:r.ok,status:r.status,data:await r.json().catch(()=>null)}));(async()=>{const base={p_usuario:'PRUEBA',p_cantidad:2,p_sector:'F',p_columna:15,p_fila:15,p_casillero:null,p_posicion:null,p_descripcion_auto:null,p_descripcion_manual:'PRUEBA LINEA',p_tiene_sustitucion:false,p_sumar_a:null};const a=await rpc({...base,p_codigo:'PRUEBALINEA2',p_linea:2});console.log('linea 2:',a.status,a.ok?'OK linea='+a.data.linea:'FALLA '+JSON.stringify(a.data));const b=await rpc({...base,p_codigo:'PRUEBALINEA1'});console.log('sin linea (app vieja):',b.status,b.ok?'OK linea='+b.data.linea:'FALLA '+JSON.stringify(b.data));for(const id of [a.data&&a.data.id,b.data&&b.data.id].filter(Boolean)){await fetch(B+'/rest/v1/registros?id=eq.'+id,{method:'DELETE',headers:H});}console.log('registros de prueba borrados')})()"
```

Tiene que decir `linea 2: 200 OK linea=2` y `sin linea (app vieja): 200 OK linea=1`.

### 2.4 Probar la pantalla
```bash
npm run dev
```
Abrir http://localhost:5173 y revisar:
- [ ] En CARGA hay un desplegable **Línea 1 · Original (IJ)** / **Línea 2 · Alternativa (AL)**.
- [ ] Los sectores son A, B, C, D, E y F.
- [ ] Columna y fila van del **00 al 15**.
- [ ] No están más los botones I / C / D, ni Escobillas, ni casillero.
- [ ] Guardar un artículo en **F-15-15** con **Línea 2** y ver en Supabase que quede `linea = 2`.
- [ ] En VER, el botón EDITAR abre la misma grilla y deja cambiar la línea.
- [ ] El Excel trae las columnas **LINEA** e **INDUSTRIA** y la ubicación `B-03-07`.
- [ ] Victoria y Victoria 2 no aparecen en la lista de usuarios que cargan.
- [ ] La app de siempre (la otra carpeta) sigue cargando normal.

Borrar los registros de prueba de Supabase al terminar.

---

## 3. Lo que sigue (Fase 4): pantalla grande de PC

Crear `src/pantallas/EnVivo.tsx` y `src/lib/envivo.ts`.

**Diseño pedido:**

- Solo para los usuarios **Victoria** y **Victoria 2** (comparar sin tildes ni mayúsculas).
- Arriba: título, fecha/hora, botón **CERRAR SESIÓN** y un indicador **EN VIVO**.
- Dos pestañas:

### CARGA EN VIVO
Tabla ancha con estas columnas exactas:

| Usuario | Línea | Artículo | Industria | Descripción | Stock Total | Ubicación |
|---|---|---|---|---|---|---|

- **Industria**: `IJ` si línea 1, `AL` si línea 2.
- **Stock Total**: suma de todas las cantidades de ese artículo en todo el conteo.
- **Ubicación**: `B-03-07`.
- Se ven los últimos 200 renglones, el más nuevo arriba, con buscador.
- Arriba de la tabla, una franja con las **últimas sumas**:
  `⚡ Nicolás sumó 3 — 90915YZZD2 FILTRO ACEITE (B-03-07)` (últimas 20).

### ARTÍCULOS SUMADOS
Solo los artículos con sumas:

| Artículo | Descripción | Total sumado | Veces | Quiénes sumaron |
|---|---|---|---|---|

- **Quiénes sumaron**: `Nicolás +3 · Dani +1`.
- Filtro por usuario y por fecha (hoy / últimos 7 días / todo).

**De dónde salen las sumas:** no hay que crear tabla. `registros.sumas` (jsonb) ya guarda `{cantidad, usuario, fecha}` cada vez que alguien usa SUMAR.

**Actualización:** cada 3 segundos pedir solo lo que cambió (`actualizado_en` mayor a la última consulta) y cada 60 segundos una carga completa. No hace falta configurar nada en Supabase.

---

## 4. Lo que sigue (Fase 5): entrada de Victoria

En `src/App.tsx`, después del login:

```ts
const esSoloMirar = /^victoria\s*2?$/i.test(usuarioActual.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim());
if (esSoloMirar) return <EnVivo usuario={usuarioActual} onCerrarSesion={...} />;
```

- Entran con la contraseña común (2026).
- No ven el resto de la app.
- El botón CERRAR SESIÓN usa `cerrarSesion()` de `src/lib/seguridad.ts`.

---

## 5. Cuidados (no romper nada)

- **No volver a importar `exceljs` como paquete.** Se carga por CDN (`window.ExcelJS`). Ya rompió el deploy una vez.
- **La función `fn_guardar_conteo` hay que borrarla antes de recrearla** (si no quedan dos versiones y Supabase no sabe cuál usar). Ya está resuelto en `10-variante-schema.sql`.
- **La base es compartida** con la app de hoy: no borrar datos ni columnas.
- **Deploy (04/12/2026):** el Worker `app-conteo-stock` (misma URL de siempre) ya está conectado a **este repo**, rama `main`, build `npm run build`, deploy `npx wrangler deploy`. El repo viejo quedó como backup. La base de Supabase es la misma (`uwsrekhbcpccutipuwiz`).
- Antes de cerrar cada tanda, actualizar `ESTADO.md`.

---

## 6. Archivos que se tocaron en la parte 1

- `10-variante-schema.sql` (migración, ya corrida)
- `10b-arreglo-sector.sql` (**falta correr**)
- `src/lib/tipos.ts` (sector F + `linea`)
- `src/lib/texto.ts` (`ubicacionTexto` = `B-03-07`, `industriaDeLinea`)
- `src/lib/api.ts` (`linea` en duplicados, mismo lugar y guardar)
- `src/lib/pendientes.ts` (línea en el guardado sin internet)
- `src/lib/exportar.ts` (columnas LINEA e INDUSTRIA)
- `src/pantallas/Carga.tsx` (LÍNEA 1/2, sectores A–F, 00–15)
- `src/comp/EditorRegistro.tsx` (misma grilla al editar)
- `src/comp/AvisoDuplicado.tsx` (muestra la línea)
- `src/estilos.css` (`grid-cols-8`)
- `ESTADO.md`

Commits: `b93f75a` (parte 1) y el que sigue con `10b`.
