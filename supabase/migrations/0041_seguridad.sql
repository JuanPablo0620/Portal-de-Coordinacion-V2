-- ---------------------------------------------------------------------------
-- 0041_seguridad.sql — mapa semanal de las Mesas Operativas de Seguridad.  16/12/2026
--
-- Todas las semanas la Secretaría de Seguridad presenta una «Mesa Operativa»
-- (PDF). El módulo /seguridad la lee en el navegador y publica lo que trae:
-- eventos por localidad y por comisaría, operatividad policial y los casos con
-- dirección. Hasta ahora eso se miraba solo en el PDF o en una maqueta armada
-- afuera del portal (mapa-seguridad/, Tomás, 04/11/2026).
--
-- Tres tablas:
--
--   seguridad_semanas  una fila por semana (la identifica su lunes), con la
--                      mesa de la que salió y la operatividad de esa semana
--   seguridad_eventos  eventos de la semana por localidad o por comisaría
--   seguridad_casos    casos con dirección, A NIVEL DE CUADRA
--
-- Cada mesa trae dos semanas: la anterior (de comparación) y la principal.
-- Si una semana ya vino en otra mesa, manda la más nueva: es la regla que usa
-- desde noviembre el mapa de mapa-seguridad/ y la que la Secretaría aplica
-- cuando corrige una cifra de una semana a la otra.
--
-- PRIVACIDAD. Este repositorio es público y el JavaScript del portal se puede
-- descargar sin login: por eso los datos viven acá, detrás de RLS, y nunca en
-- el código. Los casos se guardan como cuadra («Suipacha al 2100») o como
-- esquina, sin número de casa, sin nombres, sin número de causa y sin relato
-- del hecho. La interfaz no tiene campos para eso a propósito.
--
-- Es re-ejecutable.
-- ---------------------------------------------------------------------------

create table if not exists public.seguridad_semanas (
  lunes          date primary key,
  domingo        date not null,
  -- Nombre del PDF de la mesa de la que salieron los números de esta semana.
  mesa           text not null,
  -- 'principal' si la semana es la que la mesa reporta; 'comparacion' si es la
  -- anterior que trae para comparar. Una semana que solo vino como comparación
  -- puede no tener operatividad: la mesa la trae solo para su semana principal.
  rol            text not null default 'principal' check (rol in ('principal', 'comparacion')),
  -- `{ aprehendidos, autos_recuperados, motos_recuperadas, armas_secuestradas }`,
  -- o null si la mesa no la trae para esta semana.
  operatividad   jsonb,
  -- Avisos de la lectura que conviene que se vean: «las comisarías suman 167
  -- y el total dice 166». Son errores de la fuente, no del portal.
  avisos         jsonb not null default '[]'::jsonb,
  publicada_por  uuid references public.perfiles(id),
  publicada_en   timestamptz not null default now(),

  constraint seguridad_semanas_rango check (lunes < domingo)
);

comment on table public.seguridad_semanas is
  'Semanas de las Mesas Operativas de Seguridad publicadas desde /seguridad. Una por semana, identificada por su lunes.';


create table if not exists public.seguridad_eventos (
  lunes     date not null references public.seguridad_semanas(lunes) on delete cascade,
  tipo      text not null check (tipo in ('localidad', 'comisaria')),
  -- Localidad tal como la nombra la mesa («Remedios de Escalada») o número de
  -- comisaría como texto («1» a «12»).
  clave     text not null,
  eventos   integer not null check (eventos >= 0),
  primary key (lunes, tipo, clave)
);

comment on table public.seguridad_eventos is
  'Eventos consumados y tentados de una semana (bitácora + actas), por localidad o por comisaría.';


create table if not exists public.seguridad_casos (
  id          uuid primary key default gen_random_uuid(),
  -- Semana principal de la mesa que trae el caso.
  lunes       date not null references public.seguridad_semanas(lunes) on delete cascade,
  orden       integer not null default 0,
  -- «Suipacha al 2100» o «Yrigoyen y Colectora Gral. Paz». Nunca la altura exacta.
  cuadra      text not null,
  localidad   text not null default '',
  -- Una de las categorías con que la mesa agrupa las fichas (robo en finca,
  -- robo automotor, herido en ocasión de delito). Sin el relato del hecho.
  categoria   text not null default '',
  lat         double precision,
  lng         double precision,
  /*
   * De dónde salió la ubicación:
   *   automatica  resuelta contra el callejero oficial (mitad de cuadra o esquina)
   *   manual      marcada a mano en el mapa
   *   sin_ubicar  no se pudo; figura en la lista pero no en el mapa
   */
  ubicacion   text not null default 'sin_ubicar'
    check (ubicacion in ('automatica', 'manual', 'sin_ubicar')),
  created_at  timestamptz not null default now()
);

create index if not exists seguridad_casos_lunes_idx on public.seguridad_casos (lunes, orden);

comment on table public.seguridad_casos is
  'Casos con dirección de una Mesa Operativa, a nivel de cuadra. Sin datos personales ni relato.';


-- ---------------------------------------------------------------------------
-- Publicar una mesa, entera o nada.
--
-- p_semanas: `[{ lunes, domingo, rol, operatividad, avisos, eventos: [{ tipo, clave, eventos }] }]`
-- p_casos:   `[{ cuadra, localidad, categoria, lat, lng, ubicacion }]`, de la semana principal
-- p_mesa:    nombre del PDF
--
-- Volver a publicar la misma mesa reemplaza todo lo suyo. Una semana que ya
-- tenía operatividad y ahora viene como comparación (sin operatividad) la
-- conserva: la mesa nueva no la trae, no dice que sea cero.
-- ---------------------------------------------------------------------------
create or replace function public.publicar_mesa_seguridad(
  p_mesa    text,
  p_semanas jsonb,
  p_casos   jsonb default '[]'::jsonb
)
returns date
language plpgsql
security definer
set search_path = public
as $fn$
declare
  s          jsonb;
  v_lunes    date;
  v_principal date;
begin
  if not public.es_admin() then
    raise exception 'No tenés permiso para publicar las Mesas Operativas'
      using errcode = 'insufficient_privilege';
  end if;

  for s in select * from jsonb_array_elements(p_semanas) loop
    v_lunes := (s->>'lunes')::date;
    if s->>'rol' = 'principal' then v_principal := v_lunes; end if;

    insert into public.seguridad_semanas (lunes, domingo, mesa, rol, operatividad, avisos, publicada_por, publicada_en)
    values (
      v_lunes,
      (s->>'domingo')::date,
      p_mesa,
      coalesce(s->>'rol', 'principal'),
      case when jsonb_typeof(s->'operatividad') = 'object' then s->'operatividad' end,
      coalesce(s->'avisos', '[]'::jsonb),
      auth.uid(),
      now()
    )
    on conflict (lunes) do update set
      domingo       = excluded.domingo,
      mesa          = excluded.mesa,
      rol           = excluded.rol,
      operatividad  = coalesce(excluded.operatividad, public.seguridad_semanas.operatividad),
      avisos        = excluded.avisos,
      publicada_por = excluded.publicada_por,
      publicada_en  = excluded.publicada_en;

    delete from public.seguridad_eventos where lunes = v_lunes;
    insert into public.seguridad_eventos (lunes, tipo, clave, eventos)
    select v_lunes, e->>'tipo', e->>'clave', (e->>'eventos')::integer
    from jsonb_array_elements(coalesce(s->'eventos', '[]'::jsonb)) as e;
  end loop;

  if v_principal is null then
    raise exception 'La mesa no tiene semana principal';
  end if;

  delete from public.seguridad_casos where lunes = v_principal;
  insert into public.seguridad_casos (lunes, orden, cuadra, localidad, categoria, lat, lng, ubicacion)
  select
    v_principal,
    (orden - 1)::integer,
    c->>'cuadra',
    coalesce(c->>'localidad', ''),
    coalesce(c->>'categoria', ''),
    nullif(c->>'lat', '')::double precision,
    nullif(c->>'lng', '')::double precision,
    coalesce(c->>'ubicacion', 'sin_ubicar')
  from jsonb_array_elements(p_casos) with ordinality as x(c, orden);

  return v_principal;
end;
$fn$;

revoke all on function public.publicar_mesa_seguridad(text, jsonb, jsonb) from public, anon;
grant execute on function public.publicar_mesa_seguridad(text, jsonb, jsonb) to authenticated;


-- ---------------------------------------------------------------------------
-- Permisos: mismo criterio que Bacheo. Ve cualquiera con perfil; escribe
-- Coordinación (y admin). La publicación pasa por la función; la escritura
-- directa queda para es_admin() por si hay que corregir una fila suelta.
-- ---------------------------------------------------------------------------
alter table public.seguridad_semanas enable row level security;
alter table public.seguridad_eventos enable row level security;
alter table public.seguridad_casos   enable row level security;

drop policy if exists "lectura logueados" on public.seguridad_semanas;
create policy "lectura logueados" on public.seguridad_semanas
  for select to authenticated using (public.mi_rol() is not null);
drop policy if exists "escritura admin" on public.seguridad_semanas;
create policy "escritura admin" on public.seguridad_semanas
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "lectura logueados" on public.seguridad_eventos;
create policy "lectura logueados" on public.seguridad_eventos
  for select to authenticated using (public.mi_rol() is not null);
drop policy if exists "escritura admin" on public.seguridad_eventos;
create policy "escritura admin" on public.seguridad_eventos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "lectura logueados" on public.seguridad_casos;
create policy "lectura logueados" on public.seguridad_casos
  for select to authenticated using (public.mi_rol() is not null);
drop policy if exists "escritura admin" on public.seguridad_casos;
create policy "escritura admin" on public.seguridad_casos
  for all to authenticated using (public.es_admin()) with check (public.es_admin());

notify pgrst, 'reload schema';
