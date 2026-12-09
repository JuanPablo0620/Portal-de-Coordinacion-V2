/**
 * Bacheo contra Supabase (tablas de `0038_bacheo.sql`).
 *
 * A diferencia de los cortes, Bacheo NO se hidrata en el store global
 * (`repositorio.js` → `tienda.js`): lo lee y lo escribe su propio módulo, como
 * `/vigentes-supabase`. Dos razones:
 *
 *  - Pesa. Cada semana trae decenas de geometrías y el historial crece todas
 *    las semanas; cargarlo en cada pantalla del portal para que lo use una
 *    sola es tráfico sin sentido.
 *  - No tiene vida en el navegador. Nace en Supabase: no hay versión en el
 *    almacenamiento del navegador que sincronizar ni migrar, que es lo que justifica el
 *    repositorio para las demás colecciones.
 *
 * Ver `docs/decisiones/2026-11-17-bacheo-fuera-del-store.md`.
 */
import { supabase, supabaseConfigurado } from './supabaseClient.js';

export const bacheoDisponible = () => supabaseConfigurado;

function exigirSupabase() {
  if (!supabaseConfigurado) {
    throw new Error('Supabase no está configurado en este navegador: el módulo de Bacheo vive solo en la base.');
  }
}

/** Semanas publicadas, de la más nueva a la más vieja. Sin los trabajos. */
export async function listarSemanas() {
  exigirSupabase();
  const { data, error } = await supabase
    .from('bacheo_semanas')
    .select('id, lunes, desde, hasta, archivos, novedades, publicada_en')
    .order('lunes', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Los trabajos de una semana, en el orden de la planilla. */
export async function trabajosDeSemana(semanaId) {
  exigirSupabase();
  const { data, error } = await supabase
    .from('bacheo_trabajos')
    .select(
      'id, orden, cuadrilla, tipo, descripcion, localidad, localidad_planilla, fechas, tareas, m2, novedades, geometria, forma, ubicacion, nota',
    )
    .eq('semana_id', semanaId)
    .order('orden')
    .order('tipo');
  if (error) throw error;
  return data ?? [];
}

/**
 * Puntos de reclamos del sheet Escucha Activa (`0039_bacheo_reclamos.sql`).
 * Si la tabla todavía no se creó, devuelve vacío: queda el My Maps.
 */
export async function reclamosDelSheet() {
  if (!supabaseConfigurado) return [];
  const columnas = 'clave, ubicacion, localidad, precision_ubicacion, cantidad, lat, lng, fuente_al';
  const leer = (c) => supabase.from('bacheo_reclamos').select(c).order('clave');
  let { data, error } = await leer(`${columnas}, fecha`);
  // 42703: todavía no se corrió 0040 y la columna no existe.
  if (error?.code === '42703') ({ data, error } = await leer(columnas));
  if (error) {
    if (error.code === 'PGRST205' || error.code === '42P01') return [];
    throw error;
  }
  return (data ?? []).map(({ clave, precision_ubicacion, ...r }) => ({
    ...r,
    id: `sheet-${clave}`,
    precision: precision_ubicacion,
    reclamo: '',
    reporte: '',
    nota: '',
  }));
}

/**
 * Trabajos ubicados desde una fecha: lo justo para saber qué
 * reclamos ya tuvieron un trabajo cerca. Por páginas: Supabase corta en mil filas y
 * un corte callado dejaría reclamos grises que no lo son.
 */
export async function trabajosDesde(lunes) {
  exigirSupabase();
  const POR_PAGINA = 1000;
  const todos = [];
  for (let desde = 0; ; desde += POR_PAGINA) {
    const { data, error } = await supabase
      .from('bacheo_trabajos')
      .select('id, tipo, descripcion, localidad_planilla, fechas, geometria, bacheo_semanas!inner(lunes)')
      .gte('bacheo_semanas.lunes', lunes)
      .not('geometria', 'is', null)
      .order('id')
      .range(desde, desde + POR_PAGINA - 1);
    if (error) throw error;
    todos.push(...(data ?? []));
    if ((data ?? []).length < POR_PAGINA) return todos;
  }
}

/** La memoria de lugares revisados, como `Map` por clave. */
export async function cargarLugares() {
  exigirSupabase();
  const { data, error } = await supabase.from('bacheo_lugares').select('clave, geometria, forma, nota');
  if (error) throw error;
  return new Map((data ?? []).map((l) => [l.clave, l]));
}

/**
 * Publica (o reemplaza) una semana entera en una sola transacción.
 * @returns {Promise<string>} id de la semana
 */
export async function publicarSemana({ semana, trabajos, lugares }) {
  exigirSupabase();
  const { data, error } = await supabase.rpc('publicar_semana_bacheo', {
    p_semana: semana,
    p_trabajos: trabajos,
    p_lugares: lugares,
  });
  if (error) throw error;
  return data;
}
