-- ---------------------------------------------------------------------------
-- 0042_seguridad_puntos.sql — puntos estimados desde los mapas de las Mesas.  17/12/2026
--
-- Las Mesas Operativas traen mapas (capturas de Google Maps) con un punto por
-- hecho, de color según la modalidad: robo, hurto, tentativa. Son imagen, no
-- texto: un script de mapa-seguridad/ (repo de contexto, procesar_mesas.py)
-- alinea cada mapa con el plano de calles, detecta los puntos y les calcula
-- latitud y longitud. Un mismo hecho aparece en varios mapas (el de su
-- comisaría y el de su carátula): el script los une.
--
-- Son APROXIMADOS: margen de alrededor de una cuadra (más en los mapas del
-- partido entero, 15,7 m por píxel). La pantalla lo tiene que decir. No traen
-- dirección, nombres, número de causa ni relato: solo el punto y el tipo.
--
-- No se cargan desde la pantalla: el navegador no procesa las imágenes. Se
-- generan con el script y se cargan con un *.local.sql (ver docs/seguridad.md).
--
-- Es re-ejecutable.
-- ---------------------------------------------------------------------------

create table if not exists public.seguridad_puntos (
  id           uuid primary key default gen_random_uuid(),
  -- Semana principal de la mesa de la que sale el mapa.
  lunes        date not null references public.seguridad_semanas(lunes) on delete cascade,
  lat          double precision not null,
  lng          double precision not null,
  modalidad    text not null check (modalidad in ('Robo', 'Hurto', 'Tentativa')),
  -- Referencia del mapa tal como la escribe la mesa («Escruche en Finca»).
  detalle      text not null default '',
  -- Carátulas de los mapas donde aparece («Automotor», «Vía pública»…). Vacío
  -- si solo salió en el mapa de una comisaría o localidad.
  caratulas    text[] not null default '{}',
  mesa         text not null,
  paginas      integer[] not null default '{}',
  -- Escala del mapa más preciso donde apareció: da el margen de error.
  m_por_pixel  real
);

create index if not exists seguridad_puntos_lunes_idx on public.seguridad_puntos (lunes);

comment on table public.seguridad_puntos is
  'Puntos estimados desde las imágenes de los mapas de las Mesas Operativas. Aproximados, sin datos personales.';

alter table public.seguridad_puntos enable row level security;

drop policy if exists "lectura logueados" on public.seguridad_puntos;
create policy "lectura logueados" on public.seguridad_puntos
  for select to authenticated using (public.mi_rol() is not null);
drop policy if exists "escritura admin" on public.seguridad_puntos;
create policy "escritura admin" on public.seguridad_puntos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

notify pgrst, 'reload schema';
