-- ===========================================================================
-- 10. VARIANTE "EN VIVO" — línea 1/2, grilla A-F / 0-15 y usuarios Victoria
-- Fecha: 04/12/2026
-- Es ADITIVO: no borra datos y la app de hoy sigue funcionando igual.
-- Correr TODO junto en Supabase -> SQL Editor -> Run.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. COLUMNA NUEVA: línea (1 = repuesto original, 2 = repuesto alternativo)
-- ---------------------------------------------------------------------------
alter table public.registros
  add column if not exists linea smallint not null default 1
  check (linea in (1, 2));

-- ---------------------------------------------------------------------------
-- 2. UBICACIÓN: se permite la grilla nueva (A-F, columna 0-15, fila 0-15)
--    Se dejan también las formas viejas (sector E con casillero y Escobillas)
--    para que la app de hoy siga guardando sin errores.
-- ---------------------------------------------------------------------------
alter table public.registros drop constraint if exists chk_ubicacion;

-- La tabla tambien tiene un candado viejo en la columna sector que solo deja
-- A-E y ESCOBILLAS: hay que sacarlo para que entre la F.
alter table public.registros drop constraint if exists registros_sector_check;
alter table public.registros add constraint registros_sector_check
  check (sector in ('A', 'B', 'C', 'D', 'E', 'F', 'ESCOBILLAS'));

alter table public.registros add constraint chk_ubicacion check (
     (sector in ('A','B','C','D','E','F')
        and columna is not null and columna between 0 and 15
        and fila    is not null and fila    between 0 and 15
        and casillero is null)
  or (sector = 'E'
        and fila is not null and fila between 1 and 12
        and casillero is not null and casillero between 1 and 10
        and columna is null)
  or (sector = 'ESCOBILLAS'
        and columna is null and fila is null and casillero is null)
);

-- ---------------------------------------------------------------------------
-- 3. FUNCIÓN DE GUARDAR: ahora recibe la línea
--    OJO: hay que borrar la versión vieja primero. Si no, Postgres crea dos
--    funciones con el mismo nombre y Supabase no sabe cuál usar.
-- ---------------------------------------------------------------------------
drop function if exists public.fn_guardar_conteo(
  text, text, integer, text, integer, integer, integer, text, text, text, boolean, uuid
);

create or replace function public.fn_guardar_conteo(
  p_usuario            text,
  p_codigo             text,
  p_cantidad           integer,
  p_sector             text,
  p_columna            integer,
  p_fila               integer,
  p_casillero          integer,
  p_posicion           text,
  p_descripcion_auto   text,
  p_descripcion_manual text,
  p_tiene_sustitucion  boolean,
  p_sumar_a            uuid default null,
  p_linea              integer default null
)
returns public.registros
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg    public.registros;
  v_norm   text;
  v_key    text;
  v_vacio  boolean;
  v_n      bigint;
begin
  if p_usuario is null or btrim(p_usuario) = '' then
    raise exception 'FALTA_USUARIO';
  end if;
  if p_cantidad is null or p_cantidad < 1 then
    raise exception 'CANTIDAD_INVALIDA';
  end if;

  -- ---- camino A: sumar a un registro que ya existe ------------------------
  -- (la línea no se toca: queda la que tenía el registro original)
  if p_sumar_a is not null then
    select * into v_reg from public.registros where id = p_sumar_a for update;
    if not found then
      raise exception 'REGISTRO_NO_EXISTE';
    end if;

    update public.registros
       set cantidad = cantidad + p_cantidad,
           sumas    = sumas || jsonb_build_array(
                        jsonb_build_object(
                          'cantidad', p_cantidad,
                          'usuario',  btrim(p_usuario),
                          'fecha',    to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
                        )),
           actualizado_en = now()
     where id = p_sumar_a
     returning * into v_reg;

    return v_reg;
  end if;

  -- ---- camino B: registro nuevo ------------------------------------------
  v_norm  := public.fn_norm_codigo(p_codigo);
  v_vacio := (v_norm = '');

  if v_vacio then
    v_n := nextval('public.seq_articulo_vacio');
    v_norm := 'ARTICULO VACIO ' || lpad(v_n::text, 3, '0');
    v_key  := 'VACIO:' || v_n::text;
  else
    v_key := replace(v_norm, ' ', '');
  end if;

  insert into public.registros (
    usuario, codigo, codigo_key, es_vacio,
    descripcion_auto, descripcion_manual,
    cantidad, cantidad_inicial,
    sector, columna, fila, casillero, posicion,
    linea,
    tiene_sustitucion
  ) values (
    btrim(p_usuario), v_norm, v_key, v_vacio,
    nullif(btrim(coalesce(p_descripcion_auto, '')), ''),
    nullif(btrim(coalesce(p_descripcion_manual, '')), ''),
    p_cantidad, p_cantidad,
    p_sector, p_columna, p_fila, p_casillero, p_posicion,
    coalesce(p_linea, 1),
    coalesce(p_tiene_sustitucion, false)
  )
  returning * into v_reg;

  return v_reg;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. USUARIOS NUEVOS: Victoria y Victoria 2 (solo miran la pantalla en vivo)
-- ---------------------------------------------------------------------------
insert into public.usuarios (nombre, entra, carga_conteo, edita, retira, es_admin)
select x, true, false, false, false, false
from (values ('Victoria'), ('Victoria 2')) as t(x)
where not exists (select 1 from public.usuarios u where u.nombre = t.x);

-- ---------------------------------------------------------------------------
-- 5. COMPROBACIÓN RÁPIDA (tiene que devolver todo OK)
-- ---------------------------------------------------------------------------
select
  (select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'registros' and column_name = 'linea') as columna_linea,
  (select count(*) from public.usuarios where nombre in ('Victoria', 'Victoria 2')) as usuarios_victoria;
