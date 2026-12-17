/**
 * Mesas Operativas de Seguridad contra Supabase (tablas de `0041_seguridad.sql`).
 *
 * Igual que Bacheo, vive fuera del store global: lo lee y lo escribe su propio
 * módulo (`/seguridad`). Ver `docs/decisiones/2026-11-17-bacheo-fuera-del-store.md`.
 *
 * Hay una razón más que en Bacheo: estos datos NO pueden estar en el
 * almacenamiento del navegador ni en el código. El repositorio es público y el
 * JavaScript se descarga sin login; los casos por cuadra salen de informes de
 * la Secretaría de Seguridad. Viven solo en la base, detrás de RLS.
 * Ver `docs/decisiones/2026-12-16-mapa-seguridad.md`.
 */
import { supabase, supabaseConfigurado } from './supabaseClient.js';

export const seguridadDisponible = () => supabaseConfigurado;

function exigirSupabase() {
  if (!supabaseConfigurado) {
    throw new Error('Supabase no está configurado en este navegador: el módulo de Seguridad vive solo en la base.');
  }
}

/** Supabase devuelve 1.000 filas por pedido: los eventos se leen de a páginas. */
const PAGINA = 1000;

/**
 * Todo lo publicado menos los casos: `{ semanas, eventos }`. Son ~30 filas
 * por semana; un año entero son unas 1.500 y se piden de una vez.
 */
export async function leerSeries() {
  exigirSupabase();
  const { data: semanas, error } = await supabase
    .from('seguridad_semanas')
    .select('lunes, domingo, mesa, rol, operatividad, avisos, publicada_en')
    .order('lunes');
  if (error) throw error;
  const eventos = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error: e } = await supabase
      .from('seguridad_eventos')
      .select('lunes, tipo, clave, eventos')
      .order('lunes')
      .order('tipo')
      .order('clave')
      .range(desde, desde + PAGINA - 1);
    if (e) throw e;
    eventos.push(...(data ?? []));
    if (!data || data.length < PAGINA) break;
  }
  return { semanas: semanas ?? [], eventos };
}

/**
 * Puntos estimados de una semana (`0042`). Si la migración no se corrió todavía,
 * PostgREST responde que la tabla no existe: se devuelve vacío para que el resto
 * del módulo siga andando.
 */
export async function puntosDeSemana(lunes) {
  exigirSupabase();
  const { data, error } = await supabase
    .from('seguridad_puntos')
    .select('id, lat, lng, modalidad, detalle, caratulas, paginas, m_por_pixel')
    .eq('lunes', lunes);
  if (error) {
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw error;
  }
  return data ?? [];
}

/** Los casos con dirección de una semana (a nivel de cuadra), en el orden de carga. */
export async function casosDeSemana(lunes) {
  exigirSupabase();
  const { data, error } = await supabase
    .from('seguridad_casos')
    .select('id, orden, cuadra, localidad, categoria, lat, lng, ubicacion')
    .eq('lunes', lunes)
    .order('orden');
  if (error) throw error;
  return data ?? [];
}

/**
 * Publica una mesa entera en una sola transacción (o la reemplaza si ya se
 * publicó). Devuelve el lunes de su semana principal.
 */
export async function publicarMesa({ mesa, semanas, casos }) {
  exigirSupabase();
  const { data, error } = await supabase.rpc('publicar_mesa_seguridad', {
    p_mesa: mesa,
    p_semanas: semanas,
    p_casos: casos,
  });
  if (error) throw error;
  return data;
}
