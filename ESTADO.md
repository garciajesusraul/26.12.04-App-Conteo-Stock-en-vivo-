# ESTADO — 26.11 APP CONTEO STOCK

## Para qué sirve

App web para celular (y PC) para contar stock en un depósito. Cada operario carga usuario, ubicación, código del artículo, cantidad y fotos. Todo se guarda online en Supabase y se ve al instante entre varios celulares. Al final se baja un Excel con las fotos adentro y se comparte por WhatsApp.

Dos pantallas:
1. **CARGA** — se registra el conteo.
2. **VER** — se revisa, se busca, se edita y se borra. En compa se ve como tabla.

## Cómo está armado

- **Frontend:** Vite 6 + React 18 + TypeScript + CSS propio (`src/estilos.css`, sin Tailwind).
- **Datos:** Supabase (proyecto `uwsrekhbcpccutipuwiz`).
- **Claves:** puestas DIRECTO en `src/lib/supabase.ts` (el Worker de Cloudflare no acepta variables de entorno para sitios estáticos). La clave es pública por diseño; la protección la da Supabase RLS.
- **Hosting:** Cloudflare Worker (NO Pages):
  - Producción: **`https://app-conteo-stock.garciajesusraul.workers.dev`** (el worker se llama `app-conteo-stock`; verificado que responde 200 el 30/11/2026)
  - Local: `http://localhost:5173` (o `http://192.168.9.12:5173` desde el celular en el mismo WiFi)
  - OJO: la dirección vieja `26-11-24-app-conteo-stock.garciajesusraul.workers.dev` NO EXISTE (da 404). Estaba mal anotada y por eso se creía que la app estaba caída.
- **Excel:** ExcelJS por CDN en `index.html`.

## Qué funciona hoy (verificado)

- App desplegada y andando en Cloudflare.
- Usuarios desde Supabase: Marco, Martín, Nicolás, Raúl.
- Catálogo 128.168 artículos (`90915YZZD2` → `FILTRO ACEITE`). Sustituciones 15.204.
- Pantalla CARGA con el layout del dibujo del usuario:
  - Usuario arriba (ancho completo)
  - App de **450 px de ancho** (medido del screenshot del usuario), cuadro de **FOTO arriba a la derecha de 200 x 235 px**, columna izquierda más angosta (como el screenshot)
  - La foto se saca con el botón **+** rojo que está dentro del cuadro (abre la cámara directo). **NO hay más botón "SACAR FOTO"**. Tocar la foto ya cargada abre el visor.
  - Si se sacaron varias fotos, el cuadro tiene flechas **◀ ▶** abajo para recorrerlas (con contador "1 / 3" arriba). El **+** pasó a la esquina superior derecha. Verificado con 3 fotos: 1/3 → 2/3 → 3/3 → vuelve al 1.
  - Título de la barra: **TOYOTA STOCK**, con el logo de Toyota (`public/logo-toyota.png`, 120x86, 19 KB: es el emblema plateado que el usuario adjuntó, recortado al dibujo). También está en el título de la pestaña (`index.html`).
  - Fila con flechas ▲ ▼ (en Escobillas **no se muestra Fila**, y Columna dice "No aplica")
  - Posición I / C / D
  - Código + botón `abc123` (teclado propio a pantalla completa, acepta teclado físico de la PC)
  - Cantidad **arranca en 1**; flechas ± y grilla 1-50 / 51-100
  - Descripción automática y a mano
  - Botones fijos GUARDAR / VER / SIG, los cuatro de la **misma altura** y el grupo **centrado** al ancho de la pantalla
  - A la izquierda del control de cantidad hay un botón de **pantalla completa**: al tocarlo entra (se esconde la barra de arriba) y al volver a tocarlo sale. Usa el fullscreen del navegador y, si el celular no lo permite (iPhone), usa un modo interno que oculta la barra superior.
  - Cuadro de la foto: **mitad del ancho de la tarjeta** y del **mismo alto que la columna de la izquierda** (queda como la imagen de referencia del usuario)
  - El cuadro del código acepta el **teclado del celular** (solo deja letras, números y espacios). El botón **abc123** sigue abriendo el teclado propio.
- **Tamaño de la app (⚙ Opciones):** desplegable de **50% a 150%**, arranca en **80%**. Todo (letras, botones, fotos, ancho) se achica o crece junto. Se guarda y se acuerda al cerrar.
- **Nuevo cuadro "Descripción alternativa":** abajo del de DESCRIPCION, con fondo gris y texto en negrita, consulta la tabla `nombres_sp` (Excel `Otra fuente de nombres\SpArticulos.xlsx`, 15.005 códigos) con la misma normalización del catálogo oficial. **No se guarda en el registro ni sale en VER/Excel** (solo se muestra al cargar). Cada cuadro automático (oficial y alternativo) tiene un botón de **clonar** que copia su texto a DESCRIPCION.
- **DESCRIPCION** (antes "Descripción a mano") va justo debajo del código y es **obligatoria** (se escribe o se clona). Verificado: clonar copia "FILTRO ACEITE" y GUARDAR con el cuadro vacío avisa "Faltan datos: Descripción…".
- **Búsqueda de descripciones arreglada (01/12/2026):** con el teclado del celular el último caracter a veces llegaba después del blur y el código parecía no existir. Ahora la búsqueda se dispara **sola 400 ms después de escribir** (sinNeed de salir del cuadro) y el blur toma el texto directo del input. Verificado con `90915yzzm3` en minúsculas y sin blur, y también con el teclado propio abc123.
- **Excel con "Invalid Date" arreglado (01/12/2026):** `soloFecha/soloHora/formatoFecha` en `src/lib/texto.ts` le agregaban una `Z` a fechas que Supabase ya devuelve con zona (`+00:00`). Ahora detectan si ya trae zona y no la duplican (y devuelven vacío si la fecha es inválida). Verificado exportando desde la app y leyendo el xlsx: "01/12/2026", "09:14 a. m."
- Botón **⚙ Opciones funciona** (callback desde `App.tsx`), abre panel con pantalla completa:
  - **Filtrado por usuario (01/12/2026):** por defecto se exporta/comparte **solo lo que cargó el usuario actual** (antes se exportaba todo). El usuario elegido en el chip ahora se guarda (`guardarUsuario`) y se pasa al abrir Opciones. **Raúl** (comparación sin tildes: "raul") ve una ventana con dos opciones: "SOLO LO QUE CARGUÉ YO" o "TODO LO DE TODOS LOS USUARIOS", sin ningún texto de administrador. Verificado: como Claudia salió un Excel vacío; como Raúl, "solo" dio 1 fila y "todos" dio 2 filas.
  - **Dos botones:** "EXPORTAR A EXCEL" (descarga el archivo) y "COMPARTIR POR WHATSAPP" (genera el Excel y abre la hoja de compartir del celular con el archivo adjunto; si no se puede, muestra un cartel con un botón verde "COMPARTIR EXCEL" que abre la hoja con un gesto fresco, y si falla descarga). OJO: desde una web no se puede poner el número automáticamente al compartir un archivo; el usuario elige WhatsApp y el contacto (el cartel le recuerda el 3576461465).
  - **Exportar a Excel**: **Una sola pestaña "Conteo"** (se eliminó la pestaña "Fotos"). Las fotos se ven como **imágenes embebidas** en columnas `FOTO 1`, `FOTO 2`… (tantas como la mayor cantidad de fotos de un artículo, mínimo 6). Se sacó la columna de texto con la ruta del archivo. Verificado: el xlsx tiene `xl/media/imageN.jpeg` y los anclas en las celdas correctas; openpyxl no lista las imágenes pero están en el archivo.
  - **Modo claro / oscuro como DESPLEGABLE** (Selector) — verificado que al elegir "Modo oscuro" se aplica de verdad (fondo `rgb(14,15,18)`)
  - **Tamaño de letra como desplegable**
- Botón de usuario (ej "Marco") abre modal con la lista de usuarios (Marco, Martín, Nicolás, Raúl) y el campo para agregar uno nuevo.
- **Claves de acceso (01/12/2026):**
  - Al arrancar la app se pide una clave **una sola vez por dispositivo** (por defecto **2026**). Se guarda `stock_desbloqueado`. Si está mal, muestra "Contraseña incorrecta".
  - **Raúl**, al elegirlo en la lista de usuarios, debe poner la clave **1123** la primera vez en ese dispositivo; después se recuerda (`stock_raul_autorizado`). Si está mal, no se cambia de usuario.
  - En Opciones de **Raúl** hay una sección "Contraseña de inicio" que muestra **"Clave actual: 2026"** con un botón de ojo para **ver/ocultar** la clave (por si se la olvida), y permite cambiarla (pide la actual y la nueva, mínimo 4 dígitos). Sin texto de "administrador".
  - **Pendiente:** el usuario dijo que más adelante explicará qué hacer cuando "Raúl cierre el conteo" (debería volver a pedir la clave de inicio; ya existe la función `bloquearApp()` en `src/lib/seguridad.ts` lista para usar).
- Pantalla VER: **rehecha con el estilo nuevo**. Buscador en vivo, últimos 50 + `Cargar más`, tabla en PC, y en el celular **fichas compactas de 128 px** (foto chica de 3.4rem flotando a la izquierda, el texto la rodea) con botones **Editar** y **Eliminar** en cada ficha. Editar abre el editor y Eliminar borra el registro (con confirmación). Verificado: editar abre, eliminar borra, las miniaturas de foto se ven.
- Grilla de cantidad (1-50 / 51-100): reescrita con el estilo nuevo, **fondo sólido** (panel blanco + teclas grises, el elegido en rojo). Antes usaba clases de Tailwind viejas y por eso se veía transparente.
- **Bichos de la foto y de VER, todos corregidos y verificados (30/11/2026):**
  - `subirFoto` subía el archivo al almacenamiento pero **no anotaba la foto en la tabla `fotos`** → no se veía ninguna miniatura. Ahora inserta la fila (`registro_id`, `storage_path`, `orden`).
  - La consulta pedía `fotos(orden)` y traía **solo el orden**, no la ruta → las fotos salían "undefined". Ahora pide `fotos(orden, storage_path)`.
  - `obtenerRegistro` usaba `fotos(order by orden asc)`, que es sintaxis inválida (error 400) → **por eso el botón EDITAR no abría nada**. Ahora usa `fotos(orden, storage_path)` y ordena en JS.
  - El buscador filtraba con `.or(...)` sobre `descripcion_auto/descripcion_manual`, que son NULL en los registros sin descripción → esos registros **desaparecían de la lista**. Ahora, sin texto de búsqueda, se muestran todos.
  - El input de la cámara tenía `multiple` (el flujo de cámara de algunos Android no cierra bien con `multiple`) y abría el visor automáticamente después de sacar. Ahora: una foto por vez, sin abrir el visor (se ve directo en el cuadro).
  - Las 3 fotos que ya estaban en el almacenamiento sin anotar se recuperaron con un INSERT directo a la tabla `fotos`.
- **Aviso de duplicado** y **editor de registros**: rehechos con el estilo nuevo (usan el `Modal` y las clases nuevas).
- Teclado del código (`abc123`): ahora es tipo **QWERTY de celular** (fila de números arriba, QWERTYUIOP / ASDFGHJKLÑ / ZXCVBNM), ocupa **todo el ancho** de la pantalla. Abajo: **LIMPIAR** (chico) — **ESPACIO** (ancho, al medio) — **⌫** (chico, a la derecha). Sigue aceptando el teclado físico de la PC.
  - La aclaración de abajo del visor quedó como **"Sin guiones ni símbolos"**, al doble de grande (1.5rem).
  - En compu se muestra como panel centrado de 430 x 660 (no estirado).

## Estilo nuevo (diseño de referencia `ultima.png`)

- Barra superior NEGRA (`--barra: #17181C`), tarjeta BLANCA, acento ROJO (`--rojo: #E4002B`).
- Iconos custom en `src/comp/Iconos.tsx` (SVG propio, sin emojis en botones nuevos).
- Nuevas clases CSS en `src/estilos.css`: `.tarjeta-c`, `.btn-c`, `.btn-rojo`, `.btn-redondo`, `.foto-caja`, `.barra-top`, `.barra-bottom`, `.cantidad-c`, `.tecla-c`, `.modal-fondo/.modal-caja/.modal-cabecera/.modal-cuerpo`, `.pantalla-completa`, `.barra-progreso-c`, `.grid-cols-5`, etc.

## Notas técnicas importantes

- El servidor de desarrollo de Vite **se quedó con CSS viejo** una vez (el navegador tenía 131 reglas y no aplicaba `max-w-md`). Se arregló matiendo el proceso de Vite y levantándolo de nuevo. **Si una clase nueva no aplica, reiniciar el dev server.**
- Las clases CSS útiles (Tailwind-like, hechas a mano) están en `src/estilos.css`: `.grid-cols-N`, `.max-w-md`, `.items-center`, colores semánticos, etc. Cuando se agregue una clase nueva al JSX, verificar que exista en el CSS.
- **El "404 de la nube" era una dirección mal anotada.** La app SIEMPRE estuvo andando: el worker es `app-conteo-stock` y su URL real es `https://app-conteo-stock.garciajesusraul.workers.dev`. La que había anotada (`26-11-24-...`) no existe. Verificado el 30/11/2026: responde 200 y sirve la última versión publicada desde GitHub (los deploys se hacen solos al pusear a `main`).
- **Clases viejas de Tailwind:** el proyecto ya NO usa Tailwind, tiene CSS propio en `src/estilos.css`. **TODOS los componentes fueron reescritos con el estilo nuevo** (30/11/2026): VER, aviso de duplicado, editor de registros, grilla, teclados, modal, panel de opciones y pantalla de exportar (en `App.tsx`). Quedaron 4 clases menores (`app`, `last:border-0`, `mt-0.5`, `py-2.5`) detectadas por el chequeo automático pero son marcadores o están escapadas en el CSS (falsos avisos).

## Hecho el lunes 30/11/2026 (verificado en local)

- Logo de Toyota + título TOYOTA STOCK.
- La app quedó de 450 px de ancho y el cuadro de foto de 200 x 235 (medido del screenshot del usuario).
- Corregidos y verificados 5 bichos: foto que no se anotaba en la base, ruta de foto que no se pedía en la consulta, EDITAR que no abría (consulta mal armada), registros sin descripción que no aparecían, y el flujo de la cámara (`multiple`).
- VER rehecha: fichas compactas de 128 px con la foto chica flotando, botones Editar y Eliminar que funcionan.
- Aviso de duplicado y editor rehechos con el estilo nuevo. En el editor, las miniaturas de fotos son del doble de grande (9 rem) y al tocar una se abre una ventana flotante con la foto ampliada y una **X roja**arriba a la derecha para cerrar. Tocando la ✕ de borrar no se abre la ventana (se detiene el clic).
- Las 3 fotos viejas que estaban sin anotar se recuperaron en la base.

## Pendiente para el lunes (anotado el 27/11/2026)

*(Los puntos 1, 2, 3 y 4 quedaron hechos el 30/11. Queda solo el 5.)*

5. Re-chequear el 404 de la URL en la nube (incidente de Cloudflare).

## Cómo probarlo

```powershell
cmd /c npm run dev     # http://localhost:5173
cmd /c npm run build   # compilar (debe pasar sin errores)
```

## Repo

GitHub privado: `https://github.com/garciajesusraul/26.11.24-APP-CONTEO-STOCK.git`
Rama `main`. Commits recientes:
- `40e421f` logo Toyota + título TOYOTA STOCK, app 450 px, VER/aviso/editor rehechos, 5 bichos corregidos
- `a23bc19` grilla de cantidad con fondo sólido, foto con botón + y cuadro más grande
- `42c74be` ajustes de pantalla CARGA, teclados, opciones con desplegable de letra
- `fe6c527` claves Supabase directo en el código
- `0324cde` Vite 6 para Cloudflare
- `f954adf` Fase 1: esqueleto completo

## Última actualización

05/12/2026 · RAUL26 — **Duplicados: dos colores en CARGA EN VIVO + teclado nuevo.**
- **Repetidos:** la primera aparición de un artículo queda normal; desde la segunda en adelante se pinta: **naranja** si el artículo tiene sumas (color configurable) y **rojo con texto amarillo** si todavía no sumó. Verificado con dos filas de `90915YZZM3`: la primera (`B-02-04`) normal y la segunda (`A-01-01`) roja/amarilla. La suma de prueba se revirtió. Se quitó la regla de pintar todas las ubicaciones del mismo artículo.
- **Teclado alfanumérico:** la **Ñ** va a la derecha de la L (QWERTY de 3 filas en vez de 4).
- **Teclado numérico:** 3 filas (`1-4`, `5-8`, `9` y `0` centrados), con teclas y números al doble de tamaño (`.tecla-q.num`: 4.2rem / 1.7rem). Se agregó la clase `.grid-cols-4` que faltaba, por eso los números aparecían de a uno por fila. Si el mismo artículo está en más de un lugar:
- Con suma (se usó SUMAR): filas **naranja** (`#F59E0B`, configurable en Configuración), texto oscuro y negrita.
- Sin suma: filas **roja** (`#DC2626`) con texto **amarillo** (`#FDE047`) y negrita.
El stock total por artículo se ve en cada renglón. Verificado con dos filas de `90915YZZM3` (`B-02-04` y `A-01-01`): sin suma quedaron `rgb(220,38,38)` / `rgb(253,224,71)` / peso 800; con una suma de prueba quedaron naranja y se revirtió.

05/12/2026 · RAUL26 — **Resaltado del artículo que suma (todas sus ubicaciones).** Si un artículo recibe una suma, se resaltan **todas** las filas de ese mismo artículo (aunque estén en sectores/ubicaciones distintos), con el color elegido en Configuración (default naranja `#F59E0B`), texto oscuro `#111827` y negrita (`fontWeight 800`). Verificado con dos filas de `90915YZZM3` en `B-02-04` y `A-01-01`: ambas quedaron `rgb(245,158,11)` / negrita / texto oscuro; la suma de prueba se revertió (`sumas = []`).

05/12/2026 · RAUL26 — **Configuración y mejoras de la pantalla EN VIVO.** Botón de engranaje arriba a la derecha con: espacio entre columnas, tamaño de letra, modo claro/oscuro, aviso con sonido cuando aparece una suma y color de las filas que tienen suma (default naranja `#F59E0B`). Todo se guarda en `localStorage` (`envivo_config`). Las filas de CARGA EN VIVO ahora van **de lo primero cargado a lo último** (antes al revés); las filas con suma se resaltan con el color elegido; la barra de desplazamiento de la lista es ancha (`.envivo-scroll` en `estilos.css`). Arriba, a la derecha: `ARTÍCULOS / A SIAC` (la de REGLONES se sacó por pedido del usuario).

- **Verificado en local:** el modal abre y los cambios se aplican y sobreviven un reload (letra 1.1→1.4 rem, tema claro, color); se restauró la config por defecto. Orden ascendente confirmado contra `creado_en` de Supabase. Fila con suma probada vía PATCH temporal (`rgb(245,158,11)`) y revertida (`sumas = []`). El sonido se arma con Web Audio API y suena solo cuando aparece una suma nueva (la primera carga no suena).

04/12/2026 · RAUL26 — **CARGA lista para el próximo artículo.** Después de GUARDAR (con internet, sin internet o al SUMAR a un duplicado) se limpian el código, la descripción manual/automática/alternativa, la cantidad (vuelve a 1) y las fotos, pero se mantiene la ubicación (sector/columna/fila) y la línea. El botón muestra un **OK** breve y vuelve al ícono. Verificado en local: guardado `PRUEBALIMPIEZA01` en `A-05-07` → quedó código/descripción vacíos, cantidad 1 y `A-05-07`; registro de prueba borrado de Supabase.

04/12/2026 · RAUL26 — **Columna de tildes en EN VIVO + deploy ligado a este repo.** En `EnVivo.tsx`, la tabla CARGA EN VIVO tiene una columna `✓` antes de Usuario: al tildar una fila, toda la fila queda tachada (los tildes se guardan en `localStorage` de esa PC y se recuerdan al recargar). Verificado en el navegador: tildar ZUNCHO tachó la fila y sobrevivió a un reload.

- **Cloudflare:** el Worker `app-conteo-stock` (URL `https://app-conteo-stock.garciajesusraul.workers.dev`) ya NO está conectado al repo viejo: se desconectó `26.11.24-APP-CONTEO-STOCK` y se conectó **`26.12.04-App-Conteo-Stock-en-vivo-`**, rama `main`, build `npm run build`, deploy `npx wrangler deploy`, raíz `/`, mismo token. El repo viejo queda como backup. La base sigue siendo la misma de Supabase (`uwsrekhbcpccutipuwiz`) porque las claves no cambiaron.
- **Ojo:** la app publicada era la versión vieja (tenía botones I/C/D). Con este push pasa a tener el desplegable **LÍNEA 1 (IJ) / LÍNEA 2 (AL)**, la grilla A–F / 00–15 y la pantalla de Victoria con sus tildes, todo en la misma URL.

04/12/2026 · RAUL26 — **PC nueva + Fase 4 y 5 terminadas.** Clonado el repo en `F:\2026  OPENCODE\26.12.04    app conteo vivo` (commit `a8a62f3`, 17:40). Instalados Git 2.56.1 y Node.js LTS 26.14.0; `npm install` (80 paquetes, 0 vulnerabilidades) y `npm run build` OK.

- **Hecho (Fase 4):** `src/lib/envivo.ts` (carga completa, cambios por `actualizado_en` cada 3 s, recompleta cada 60 s, cálculo de sumas y stock total) y `src/pantallas/EnVivo.tsx` (pantalla grande con pestañas **CARGA EN VIVO** y **ARTÍCULOS SUMADOS**, franja de últimas sumas, buscador, filtros por usuario/fecha, botón **BAJAR EXCEL** de los sumados filtrados, indicador EN VIVO y CERRAR SESIÓN).
- **Hecho (Fase 5):** en `src/App.tsx`, Victoria y Victoria 2 entran directo a `EnVivo` y no ven el resto de la app; cerrar sesión vuelve al login.
- **Verificado en local:** entrar como Victoria y como Victoria 2 con clave 2026 muestra la pantalla en vivo con 5 renglones reales, columnas Usuario / Línea / Artículo / Industria / Descripción / Stock Total / Ubicación, `B-03-07` y EN VIVO. CERRAR SESIÓN vuelve al login y el buscador filtra los renglones. El Excel de sumados se baja bien (probado sin sumas: 6,6 KB). La lógica de sumas se probó con datos de prueba en el navegador (sin tocar la base): stock total, últimas sumas ordenadas y filtros por usuario/fecha funcionan. **Regresión:** Marco entra a la app de siempre (VER) y no ve la pantalla nueva; CERRAR SESIÓN desde Opciones sigue pidiendo usuario y clave.
- **Base verificada (04/12):** el usuario corrió **`10b-arreglo-sector.sql`** en Supabase. Prueba con `fn_guardar_conteo`: `F-15-15` con línea 2 → `200 OK linea=2 sector=F`; sin línea (app vieja) → `200 OK linea=1 sector=F`. Los dos registros de prueba se borraron (consulta posterior devolvió `[]`).
- **Sigue pendiente:** probar el aviso `⚡ ... sumó ...` con una suma real desde el celular; probar la carga nueva desde el celular; y decidir el deploy (todavía no hay Worker para esta variante).

04/12/2026 · RAUL26 — **VARIANTE "EN VIVO" (esta carpeta).** Esta carpeta es la copia para la versión nueva, con su propio repo (`26.12.04-App-Conteo-Stock-en-vivo-`). La app de siempre sigue en su carpeta y no se toca.

- **Plan:** `PLAN-VARIANTE.md` (las 5 fases).
- **Hecho (Fase 2 y 3):**
  - Migración escrita en `10-variante-schema.sql`: columna `linea` (1/2), grilla A–F / columna 0–15 / fila 0–15, `fn_guardar_conteo` con `p_linea` y usuarios Victoria / Victoria 2. **Falta correrla en Supabase (SQL Editor).**
  - Pantalla CARGA: se sacaron los botones I / C / D, el casillero y Escobillas; ahora hay un desplegable **LÍNEA 1 (Original IJ) / LÍNEA 2 (Alternativa AL)**, sectores A–F y columna/fila del 00 al 15.
  - `EditorRegistro` (EDITAR en VER): misma grilla y línea.
  - `AvisoDuplicado`: muestra la línea.
  - Excel: columnas nuevas **LINEA** e **INDUSTRIA**; la ubicación sale como `B-03-07`.
  - El guardado sin internet también guarda la línea.
  - Victoria y Victoria 2 no aparecen en la lista de usuarios que cargan.
- **Falta (Fase 4 y 5):** pantalla grande de PC (CARGA EN VIVO + ARTÍCULOS SUMADOS) y que Victoria / Victoria 2 entren directo ahí.
- **Pendiente inmediato:** `10-variante-schema.sql` YA SE CORRIÓ (verificado: `columna_linea = 1`, `usuarios_victoria = 2`). Falta correr **`10b-arreglo-sector.sql`**: la tabla tenía otro candado viejo (`registros_sector_check`) que no deja entrar al sector F y el guardado con F daba error `23514`. Después, probar la carga nueva.
- **Instrucciones para seguir en otra PC:** `SEGUIR-ACA.md` (paso a paso de todo lo que falta).

04/12/2026 · RAUL26 — **Plan de la variante "en vivo" + arreglo de la pantalla de entrada.**

- **Plan guardado y pusheado:** `PLAN-VARIANTE.md` (commit `1ca9b27`). Es la variante para Victoria y Victoria 2: pantalla grande de PC con CARGA EN VIVO y ARTÍCULOS SUMADOS, LÍNEA 1/2 en lugar de I/C/D, grilla A–F / 0–15, misma base de Supabase y carpeta/repo nuevos (`26.12.04 App Conteo Stock (en vivo)`). El plan completo también está en `C:\Users\Usuario\.opencode\plan\PLAN-VARIANTE-EN-VIVO.md`.
- **Contraseña arreglada (commit `1b0ba3f`):** en la PC el cuadro de la contraseña no agarraba el foco y no se podía escribir. Ahora el cuadro se enfoca solo al abrir, se puede tocar en cualquier lado para escribir y abajo hay un **teclado numérico en pantalla** (1-9, 0, BORRAR, ⌫) para poner la clave con el mouse. La pantalla se puede desplazar para que el teclado del celular no la tape. Verificado en la nube: `index-BDDpR9QP.js` tiene el teclado y el autoFocus.
- **Pendiente:** probar la contraseña en la PC y en el celular (Raúl/1123 y usuario común/2026). Después arranca la Fase 1 del plan (clonar a la carpeta nueva cuando el usuario pase la URL del repo nuevo).

### Incidente del deploy (04/12/2026) — ARREGLADO

- **Síntoma:** la app publicada en Cloudflare se quedó con la versión de la mañana del 02/12. Los cambios de la tarde (pantalla EGRESOS compacta, multi-selección de Filtros y otros, resumen de retiros, guardado sin internet, TOYAKO) estaban en GitHub pero NO en la nube.
- **Causa:** el build de Cloudflare fallaba con `src/lib/retiros.ts: Cannot find module 'exceljs'`. El resumen de retiros hacía `await import('exceljs')`, pero ExcelJS **no es una dependencia del proyecto**: se carga por CDN en `index.html`. En la compu funcionaba porque una vez se instaló con `npm i exceljs --no-save` (que no toca el package.json), pero en la nube —que hace `npm clean-install`— ese paquete no existe.
- **Arreglo:** usar la global `(window as any).ExcelJS` en vez de importar el paquete.
- **Lección para no repetirlo:** si algo compila en la compu pero no en la nube, revisar **Actions de GitHub** antes de seguir. Y los módulos que use la app tienen que estar en `package.json` (o salir de la global del CDN).
- **Verificado (04/12/2026):** la nube sirve `index-DVZpd3hf.js` y tiene EGRESOS, multi-selección de filtros, resumen de retiros, guardado sin internet y TOYAKO.

02/12/2026 · RAUL26 — **RETIROS-INGRESOS: pantalla nueva, cierre de conteo, permisos y Excel con 3 hojas.** Todo armado y probado en local (verificado en el navegador). El plan completo quedó en `C:\Users\Usuario\.opencode\plan\26.11-CONTEO-PLAN-RETIROS-INGRESOS.md`.

Lo que se armó:

Lo que se armó:
- **Base (Supabase):** tablas nuevas `movimientos` (SALIDA / DEVOLUCION / INGRESO), `favoritos` (22 códigos semilla de FILTROS Y OTROS), `personas_retira` (10 nombres), `opciones` (estado del cierre, modo y bloqueo). Columnas nuevas en `usuarios` (entra, carga_conteo, edita, retira, es_admin) y en `registros` (origen). Funciones: `fn_stock_codigo`, `fn_resumen_stock`, `fn_movimiento_guardar`, `fn_movimiento_anular`, `fn_movimiento_masivo`, `fn_app_estado`, `fn_cierre_manual`, `fn_cierre_reabrir`, `fn_cierre_auto_config`, `fn_app_bloquear`, `fn_permisos_usuario`.
- **Pantalla RETIROS-INGRESOS** (`src/pantallas/Retiros.tsx`): pestaña RETIRO (SALE / VUELVE, artículo con cartel "HAY X", cantidad, descripción automática de SpArticulos con botón clonar, descripción manual, quién retira, GUARDAR RETIRO con cartel de confirmación y aviso si queda negativo) y pestaña INGRESO (solo Raúl: pegar la lista de compras con vista previa "CÓDIGO / DESCRIPCIÓN / CANTIDAD / HAY AHORA / QUEDA", tildes para excluir, CONFIRMAR todo-o-nada; y buscador de a uno por código o nombre como Google).
- **Ventana FILTROS Y OTROS** (`src/comp/VentanaFiltros.tsx`): 5 categorías, se ve con guion pero se busca sin guion, muestra "hay X" al lado. Al tocar un código solo completa el formulario, no guarda.
- **Opciones de Raúl** (`src/comp/PanelAdmin.tsx`): CERRAR CONTEO DE STOCK (sin contraseña, con cartel de confirmación), REABRIR CONTEO (con 1123 y aviso de no contar dos veces), cierre automático (activo/apagable y fecha cambiável, por defecto 05/12 22:00), BLOQUEAR APP, tabla de permisos (usuarios en columnas, permisos en filas, con tildes; la columna ENTRA de Raúl no se puede apagar), editor de FILTROS Y OTROS (con aviso "OK · hay X" o "NO ESTÁ EN EL CONTEO") y lista de quién retira.
- **Excel:** 3 hojas — "Stock al día" (con renglón CONTROL arriba: unidades totales, en negativo, ingresos sin catálogo, movimientos y anulados), "MOVIMIENTOS" (anulados tachados) y "Conteo" (la de siempre, con las fotos adentro).
- **App** (`src/App.tsx`): revisa el estado al abrir (`fn_app_estado`, hora del servidor), calcula los permisos del usuario, y en modo RETIROS muestra una barra de abajo con las pantallas disponibles (RETIROS-INGRESOS / VER / HACER STOCK). Raúl: RETIROS → VER → CARGA. Nicolás: RETIROS → VER (solo lectura). Marco, Martín y Claudia: no entran desde el 07/12.
- **Arreglo importante:** la pantalla CARGA arrancaba con el primer usuario de la lista y pisaba el usuario guardado. Ahora arranca con el que quedó guardado y avisa a la app cuando cambia (para recalcular permisos).

Verificado en local (navegador): cartel "HAY 1" al escribir el código; retiro guardado con cartel "saca 2 · quedan -1" y aviso de negativo; ANULAR deja el movimiento tachado y corrige el stock; FILTROS Y OTROS muestra "hay 41" y completa el formulario sin guardar; carga masiva de 3 renglones con vista previa y confirmación; buscador por "bujia" (sin tilde) encontrando "JUNTA TUBO BUJIA"; como Nicolás solo se ve la pestaña RETIRO, la barra dice RETIROS / VER y no puede anular movimientos de Raúl; VER en solo lectura sin botones de editar; el Excel descargado tiene las 3 hojas, el renglón CONTROL y 3 imágenes.

**PENDIENTE que el usuario corra en Supabase (SQL Editor):**
1. `07-retiros-schema.sql` — ya corrido el 01/12 (tablas, columnas, funciones y semillas).
2. `08-mejoras-schema.sql` — **FALTA CORRER**: la carga masiva guarda cuánto queda después, y la hoja "Stock al día" muestra la descripción de los ingresos.
3. **FALTA CORRER** la corrección de la hora del cierre automático: quedó en las 16:00 de Argentina en vez de las 22:00.
   ```sql
   update public.opciones set cierre_auto_fecha = '2026-12-06 01:00:00+00'::timestamptz where id = 1;
   ```

**Estado de la base ahora:** modo CONTEO, conteo ABIERTO, movimientos borrados después de la prueba (stock real: 90915YZZD2 = 1). Backup de los registros previo a los cambios en `backup/backup-registros.json` y `.csv`.

**Pruebas que FALTAN hacer (anotado el 01/12 para la próxima sesión):**
- [ ] Devolución (VUELVE): comprobar que el stock SUBE.
- [ ] Retirar un artículo que NO está en el conteo: se guarda igual y queda en rojo.
- [ ] Carga masiva con un código repetido: suma y avisa.
- [ ] Carga masiva con un código desconocido: pasa en rojo.
- [ ] Carga masiva que falla (cantidad inválida): no se guarda NINGÚN renglón.
- [ ] REABRIR CONTEO y volver a cerrar (se prueba con la clave 1123).
- [ ] Botón BLOQUEAR APP: que solo entre Raúl.
- [ ] Aviso del 07/12 si el conteo sigue abierto (no se pudo probar sin cambiar la fecha).
- [ ] Cierre automático: cambiar la fecha a una pasada y comprobar que cierre al abrir.
- [ ] Probar desde el celular (http://192.168.9.12:5173 con el dev server, o la app publicada).
- [ ] Después de publicar, recargar la app en los celulares (a veces queda la versión vieja guardada).

**Para probar en local:** `node scripts/probar-retiros.mjs activar` (deja la base en modo RETIROS con los permisos del 07/12 y el conteo cerrado) y al terminar `node scripts/probar-retiros.mjs restaurar` (vuelve todo como estaba).

### Hecho el 02/12/2026 (segunda tanda, todo verificado en el navegador)

- **MODO TOTAL / MODO NORMAL** (en Opciones de Raúl): en modo normal se cumplen las reglas y las fechas; en **modo total** Raúl puede abrir todas las pantallas (RETIROS-INGRESOS con la pestaña INGRESO, VER y HACER STOCK) aunque no haya llegado el 07/12, para ver cómo quedaron y probarlas. Se guarda en el dispositivo (`stock_modo_total`).
- **Pantalla VER rehecha:** los artículos van **agrupados** (si un código está cargado en 2 lugares se ve UNA sola ficha con la cantidad total). Tres botones por artículo: **ojo (VER)**, **EDITAR** y **ELIMINAR**. El ojo abre la ventana del artículo: fotos con flechas, el total, y abajo **"DÓNDE ESTÁ CARGADO"** con cada registro en texto (sector/columna/fila · unidades · usuario · fecha) y su botón EDITAR. Eliminar borra todos los lugares de ese artículo (avisa cuántos son). Los "ARTICULO VACIO" se muestran sueltos.
- **Botón SIG (SIGUIENTE):** ya no lleva a VER. Deja todo listo para cargar **otro artículo en la misma ubicación**: vacía el código, las descripciones, pone la cantidad en 1 y **mantiene sector/columna/fila/casillero**. Si hay cosas sin guardar, pregunta: GUARDAR (guarda y limpia) / SEGUIR SIN GUARDAR (descarta y limpia) / CANCELAR. Si al guardar aparece el aviso de duplicado, al resolverlo se sigue con lo pedido.
- **Entrada con usuario + contraseña:** la pantalla de bloqueo ahora pide **elegir el usuario (desplegable) Y la contraseña**; no se entra sin las dos. Para todos la contraseña es la de inicio (2026), para Raúl es la suya (1123).
- **CERRAR SESIÓN** en Opciones (para todos los usuarios): al cerrar, la próxima vez hay que elegir usuario y poner contraseña de nuevo.
- **"Contraseña de inicio"** ahora dice **"Contraseña de inicio de usuario común"**.
- **Filtros y otros: modo de edición.** Cada código tiene botón **EDITAR** (además de la ✕ para borrar). Al editar se cargan la categoría y el código en los campos de abajo y aparece **GUARDAR CAMBIOS** / CANCELAR. El código que se usa para buscar se calcula de la etiqueta: lo que va entre paréntesis es solo para leer ("90915-YZZD2 (PRUEBA)" busca "90915YZZD2", y "LSPE (LAMPARA PATENTE)" busca "LSPE"). Verificado: editar y guardar no rompió la búsqueda.
- **La app arranca en MODO OSCURO** (antes arrancaba en claro). Si alguien quiere claro, lo elige en Opciones y se respeta.
- **Campo del código en mayúsculas:** ya funcionaba (se vio en el navegador: escribir "90915yzzd2" muestra "90915YZZD2"); se le agregó `textTransform: uppercase` y `autoCapitalize` para que se vea en mayúscula siempre, también en la pantalla de retiros.
- **Arreglo:** la pantalla CARGA arrancaba con el primer usuario de la lista y pisaba el guardado; ahora arranca con el que quedó guardado y avisa a la app cuando cambia.
- **Arreglo:** `hayAlgoCargado` tenía `typeof cantidad === 'number'`, que siempre da verdadero, así que el cartel de "¿guardar?" aparecía hasta con la pantalla vacía. Ahora solo aparece si hay algo escrito.

**Pendiente del Excel:** el usuario vio una vez un renglón vacío en la hoja "Conteo". Se probó generar el Excel 3 veces (con y sin fotos, con las 3 hojas) y **nunca se pudo repetir**: los renglones salen siempre completos. Se cree que ese archivo salió de una versión vieja de la app guardada en el celular. Falta que el usuario exporte de nuevo con la app nueva y_confirme.

30/11/2026 · RAUL26 — Se agregó el cuadro de Descripción alternativa (fuente SpArticulos.xlsx) con botones clonar, se reordenaron los cuadros y DESCRIPCION pasó a ser obligatoria. El usuario ya creó la tabla `nombres_sp` en Supabase (SQL Editor, `filas = 0`) y se corrió `python importar-nombres-sp.py`: **11.334 nombres cargados** (de 15.005 filas; 3.671 se descartaron porque al normalizar el código se repetían). Verificado en el navegador: para `90915YZZD2` salen "FILTRO ACEITE" y "KIT FILTRO Y ACEITE 5W30 X 8LTS HILUX-SW4 2016-2025 ORIGINAL", y ambos botones clonar copian el texto a DESCRIPCION.

30/11/2026 · RAUL26 — Cierre del día. Verificado en local a 390 px de celular y en la nube (`app-conteo-stock.garciajesusraul.workers.dev`). Último cambio: pantalla de exportar a Excel con el estilo nuevo y revisión final de clases CSS. La base quedó SIN registros (se borró el de prueba); al cargar uno nuevo desde CARGA, el circuito completo (foto → guardar → VER → editar/eliminar) quedó probado y funcionando. Hecho hoy: tamaño de la app con desplegable de 50% a 150% (arranca en 80%; todas las medidas pasaron a rem para que todo se escale junto); cuadro de la foto a la mitad del ancho de la tarjeta y del alto de la columna izquierda; el cuadro del código acepta el teclado del celular (abc123 sigue con el teclado propio); arreglado el bucle que dejaba "Cargando…" en VER cuando no hay registros. OJO: el usuario borró su registro de prueba, la base quedó SIN registros. Pendiente: que cargue registros nuevos desde el celu.