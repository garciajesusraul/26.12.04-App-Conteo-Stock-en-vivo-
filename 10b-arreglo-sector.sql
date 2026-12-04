-- ===========================================================================
-- 10b. ARREGLO: dejar entrar al sector F
-- La tabla tenia un candado viejo (registros_sector_check) que solo permitia
-- A, B, C, D, E y ESCOBILLAS. Habia que sacarlo para que entre la F.
-- Correr en Supabase -> SQL Editor -> Run.
-- ===========================================================================

alter table public.registros drop constraint if exists registros_sector_check;

alter table public.registros add constraint registros_sector_check
  check (sector in ('A', 'B', 'C', 'D', 'E', 'F', 'ESCOBILLAS'));

-- Comprobacion: tiene que devolver 1
select count(*) as candado_sector
from pg_constraint
where conrelid = 'public.registros'::regclass
  and conname = 'registros_sector_check';
