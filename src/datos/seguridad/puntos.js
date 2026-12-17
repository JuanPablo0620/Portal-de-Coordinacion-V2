/**
 * Puntos estimados desde los mapas de las Mesas (`0042`): filtro por tipo.
 *
 * Es el filtro de la maqueta: por modalidad (el color del punto en el mapa de
 * la mesa) y por carátula (el mapa donde aparece: automotor, motovehículo, vía
 * pública…). Un punto puede tener varias carátulas si salió en varios mapas, y
 * ninguna si solo salió en el mapa de una comisaría o localidad: para esos está
 * la opción «sin carátula», así no desaparecen al filtrar.
 *
 * Los EVENTOS por zona no se filtran por tipo: las mesas dan el tipo solo para
 * el partido entero. Ver `docs/decisiones/2026-12-16-mapa-seguridad.md`.
 */

export const MODALIDADES = Object.freeze(['Robo', 'Hurto', 'Tentativa']);

export const SIN_CARATULA = 'sin';
export const TODAS = 'todas';

/** Carátulas presentes en los puntos, en orden alfabético, más «sin carátula» si hay. */
export function caratulasDe(puntos) {
  const todas = new Set();
  let alguna = false;
  for (const p of puntos) {
    if (!p.caratulas?.length) alguna = true;
    for (const c of p.caratulas ?? []) todas.add(c);
  }
  const lista = [...todas].sort((a, b) => a.localeCompare(b, 'es'));
  return alguna ? [...lista, SIN_CARATULA] : lista;
}

/**
 * @param {object[]} puntos
 * @param {{ modalidades: Set<string>, caratula: string }} filtro
 */
export function filtrarPuntos(puntos, { modalidades, caratula = TODAS }) {
  return puntos.filter((p) => {
    if (!modalidades.has(p.modalidad)) return false;
    if (caratula === TODAS) return true;
    if (caratula === SIN_CARATULA) return !p.caratulas?.length;
    return (p.caratulas ?? []).includes(caratula);
  });
}

/** `{ Robo: n, Hurto: n, Tentativa: n }`. */
export function contarPorModalidad(puntos) {
  const cuenta = Object.fromEntries(MODALIDADES.map((m) => [m, 0]));
  for (const p of puntos) if (p.modalidad in cuenta) cuenta[p.modalidad] += 1;
  return cuenta;
}

/**
 * Margen aproximado del punto, en metros: tres píxeles del mapa más preciso
 * donde salió (alineación más centro del punto), redondeado a 10 y nunca menos
 * de 30 m. Mapa del partido (15,7 m/píxel): 50 m.
 */
export const margenMetros = (p) => Math.max(30, Math.round(((p.m_por_pixel ?? 8) * 3) / 10) * 10);
