-- ---------------------------------------------------------------------------
-- 0040_bacheo_reclamos_fecha.sql — fecha del reclamo.  03/12/2026
--
-- Un trabajo anterior solo cuenta para un reclamo si se hizo después de que entró.
-- Si un punto junta varios, va la fecha del último. Nula: el sheet no la tiene.
-- Es re-ejecutable.
-- ---------------------------------------------------------------------------
alter table public.bacheo_reclamos add column if not exists fecha date;
notify pgrst, 'reload schema';
