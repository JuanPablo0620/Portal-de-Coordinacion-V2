-- ---------------------------------------------------------------------------
-- 0039_bacheo_reclamos.sql — reclamos de bacheo del sheet Escucha Activa.  02/12/2026
--
-- El My Maps del área cubre solo Caseros y Ciudadela. El resto de los reclamos
-- sale del sheet, que tiene datos personales: acá llega solo el punto, sin
-- nombres, teléfonos ni el texto del reclamo. Un renglón por punto.
--
-- Los datos NO van en el repo (es público): se cargan con un `*.local.sql`
-- generado por `Sistema-Seguimiento-Bacheo/exportar_portal.py`.
-- Es re-ejecutable.
-- ---------------------------------------------------------------------------
create table if not exists public.bacheo_reclamos (
  clave      text primary key,
  ubicacion  text not null,
  localidad  text not null default '',
  precision_ubicacion text not null default '',
  cantidad   integer not null default 1 check (cantidad > 0),
  lat        double precision not null,
  lng        double precision not null,
  fuente_al  date not null,
  updated_at timestamptz not null default now()
);

comment on table public.bacheo_reclamos is
  'Puntos de reclamos de bacheo del sheet Escucha Activa, sin datos personales. `fuente_al`: fecha del sheet bajado.';

alter table public.bacheo_reclamos enable row level security;
drop policy if exists "lectura logueados" on public.bacheo_reclamos;
create policy "lectura logueados" on public.bacheo_reclamos
  for select to authenticated using (public.mi_rol() is not null);
drop policy if exists "escritura admin" on public.bacheo_reclamos;
create policy "escritura admin" on public.bacheo_reclamos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

notify pgrst, 'reload schema';
